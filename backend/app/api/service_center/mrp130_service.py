"""
MRP130 Suite — Monthly A/P Processing (AS/400 SERVSRC: MRP130, MRP131, MRP132).
- MRP130: Parts Monthly A/P (LBPINACX) -> BIKYM1/BIKPV1 + optional GL 412/'P'
- MRP131: Service DGRPNO deduplication pre-pass (/1, /2 at pos 14-15 in ASDGREPX)
- MRP132: Service Monthly A/P (ASDGREPX) -> BIKYM1('I')/BIKPV1('600') + optional GL 412/'S'
"""
from typing import Any, Dict, List, Optional, Set, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.mrp_common import (
    find_existing_gl_headers, get_allowed_branch, get_prtf_meta,
    match_existing_gl_doc_no, month_period_bounds, preview_gl_lines,
    resolve_vendor, vendor_map, write_gl_voucher, ymd8_to_ymd6,
)
from app.api.service_center.service_common import (
    allocate_gl_doc_no, ebcdic_order_sql, f, fmt_doc, fmt_ymd8, i,
    parse_mmyyyy, s,
)


def _is_branch_ap_locked(db: Session, yar2: int, cmp_c: str, brn_c: str, ym1_doc: str) -> bool:
    """AS/400 CHKSTS: check once per branch whether any S-MM/YYYY row is already paid or reserved."""
    return bool(db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKYM1"
            WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c
              AND TRIM("BRNYM1")=:b AND TRIM("DCDYM1")='602'
              AND LEFT(TRIM(COALESCE("DNOYM1",'')), 9) = :dno
              AND (COALESCE("AMTYM1",0) <> COALESCE("BALYM1",0)
                   OR COALESCE("AMTYM1",0) <> COALESCE("AVBYM1",0))
            LIMIT 1
        """),
        {"y": yar2, "c": cmp_c, "b": brn_c, "dno": ym1_doc[:9]},
    ).fetchone())


def _run_mrp131_dedupe(
    db: Session, cmp_c: str, brn_c: Optional[str], yyyymm: int, *, persist: bool,
) -> Dict[str, str]:
    """AS/400 MRP131: consecutive rows sharing DGRPNO[1..13] get /1, /2, ... at pos 14-15."""
    use_brn = bool(brn_c and brn_c.upper() != "ALL")
    brn_f = ' AND TRIM(COALESCE("DGC8CD",\'\')) = :brn' if use_brn else ""
    params: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
    if use_brn:
        params["brn"] = brn_c
    rows = db.execute(
        text(f"""
            SELECT ctid::text AS row_ctid, COALESCE("DGRPNO",'') AS grp_no
            FROM iszdta."ASDGREPX"
            WHERE TRIM("DGDYCD")=:cmp AND TRIM("DGSTAT")='A'
              AND FLOOR(COALESCE("DGINDT",0)/100) = :ym {brn_f}
            ORDER BY "DGRPNO", "DGDCNO", ctid
        """),
        params,
    ).fetchall()

    deduped: Dict[str, str] = {}
    prev_base = ""
    dup_seq = 0
    for row_ctid, raw_grp in rows:
        orig = s(raw_grp)
        base13 = orig[:13]
        if base13 and base13 == prev_base:
            dup_seq += 1
            new_no = f"{base13:<13}/{dup_seq}"[:15].rstrip()
        else:
            prev_base = base13
            dup_seq = 0
            new_no = orig
        deduped[row_ctid] = new_no
        if persist and new_no != orig:
            db.execute(
                text('UPDATE iszdta."ASDGREPX" SET "DGRPNO" = :new_no WHERE ctid = CAST(:row_ctid AS tid)'),
                {"new_no": new_no, "row_ctid": row_ctid},
            )
    return deduped


def process_mrp130(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    month_year: str = "",
    select: str = "ALL",   # 1=อะไหล่, 2=บริการ, ALL=ทั้งหมด
    update_gl: bool = False,
    preview: bool = True,
    user_id: str = "ADMIN",
    report_type: str = "1",
) -> Dict[str, Any]:
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    allowed_brn = get_allowed_branch(db, user_id)
    if allowed_brn and brn_c and brn_c.upper() != "ALL" and brn_c != allowed_brn:
        raise HTTPException(status_code=403, detail=f"ผู้ใช้งานไม่มีสิทธิ์ประมวลผลสาขา {brn_c}")
    effective_brn = allowed_brn if (allowed_brn and (not brn_c or brn_c.upper() == "ALL")) else brn_c

    ym = parse_mmyyyy(month_year)
    if not ym:
        raise HTTPException(status_code=400, detail="กรุณาระบุเดือน/ปี ให้ถูกต้อง (เช่น 01/2026 หรือ 01/69)")
    yr4, mo = ym
    yar2 = yr4 % 100
    yyyymm = yr4 * 100 + mo
    ddt6, period_from, period_to, my_lbl = month_period_bounds(yr4, mo)
    use_brn = bool(effective_brn and effective_brn.upper() != "ALL")
    vmap = vendor_map(db)

    ap_entries: List[Dict[str, Any]] = []
    gl_vouchers: List[Dict[str, Any]] = []
    modes: List[str] = []
    locked_branches: List[str] = []
    unmapped_vendors_set: Set[str] = set()

    # 1. MRP130: Parts Monthly A/P -> BIKYM1 / BIKPV1 + optional GL 412/'P'
    if select in ("1", "ALL"):
        brn_f = ' AND TRIM(COALESCE("B1CB09",\'\')) = :brn' if use_brn else ""
        p_sql: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
        if use_brn:
            p_sql["brn"] = effective_brn
        rows = db.execute(
            text(f"""
                SELECT "B1CB09","B1INVN","B1INDT","B1TXNO","B1VEND","B1NAME","B1IDDT","B1RCDT",
                       "B1BAMT","B1VAMT","B1CGAB"
                FROM iszdta."LBPINACX"
                WHERE TRIM("B1DEPT")=:cmp AND TRIM("B1STAT")='A'
                  AND FLOOR(COALESCE("B1RCDT",0)/100) = :ym {brn_f}
                ORDER BY {ebcdic_order_sql('"B1CB09"')}, {ebcdic_order_sql('"B1VEND"')}, "B1RCDT", "B1TXNO"
            """),
            p_sql,
        ).mappings().all()

        ym1_doc = f"S-{mo:02d}/{yr4}"
        lock_cache: Dict[str, bool] = {}
        deleted_branches: Set[str] = set()
        by_branch: Dict[str, Dict[str, Any]] = {}
        by_branch_vendor: Dict[Tuple[str, str], Dict[str, Any]] = {}

        for r in rows:
            b = s(r["B1CB09"])
            if b not in lock_cache:
                is_locked = _is_branch_ap_locked(db, yar2, cmp_c, b, ym1_doc)
                lock_cache[b] = is_locked
                if is_locked:
                    locked_branches.append(b)
            is_locked = lock_cache[b]

            # DELYM1: on commit, delete ALL vendors' S-MM/YYYY rows once per unlocked branch
            if not preview and not is_locked and b not in deleted_branches:
                db.execute(
                    text("""
                        DELETE FROM iszdta."BIKYM1"
                        WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c
                          AND TRIM("BRNYM1")=:b AND TRIM("DCDYM1")='602'
                          AND LEFT(TRIM(COALESCE("DNOYM1",'')), 9) = :dno
                    """),
                    {"y": yar2, "c": cmp_c, "b": b, "dno": ym1_doc[:9]},
                )
                deleted_branches.add(b)

            vend_mirai = s(r["B1VEND"])
            wvend_ap = resolve_vendor(vmap, "P", vend_mirai, "")
            wvend_gl = wvend_ap or "99905"
            if not wvend_ap and vend_mirai:
                unmapped_vendors_set.add(vend_mirai)
            bef, vat, tot = round(f(r["B1BAMT"]), 2), round(f(r["B1VAMT"]), 2), round(f(r["B1CGAB"]), 2)
            indt6, rcdt6, iddt6 = ymd8_to_ymd6(i(r["B1INDT"])), ymd8_to_ymd6(i(r["B1RCDT"])), ymd8_to_ymd6(i(r["B1IDDT"]))
            ap_entries.append({
                "section": "อะไหล่", "branch_code": b, "mirai_vendor": vend_mirai,
                "obss_vendor": wvend_ap, "gl_vendor": wvend_gl,
                "vendor_name": s(r["B1NAME"]), "doc_no": s(r["B1TXNO"]),
                "inv_date": fmt_ymd8(r["B1INDT"]), "ref_no": s(r["B1INVN"]),
                "rec_date": fmt_ymd8(r["B1RCDT"]),
                "before_vat": bef, "vat_amt": vat, "total_amt": tot,
                "is_unmapped": not bool(wvend_ap), "is_locked": is_locked,
            })

            # Overwrite last-row vendor/invno/dates (AS/400 RPG keeps last record's values)
            gb = by_branch.setdefault(b, {"bef": 0.0, "vat": 0.0, "tot": 0.0, "rvc": "", "rno": ""})
            gb["bef"] += bef; gb["vat"] += vat; gb["tot"] += tot
            gb["rvc"] = wvend_gl
            gb["rno"] = s(r["B1INVN"])

            if not is_locked:
                gv = by_branch_vendor.setdefault((b, wvend_ap), {"tot": 0.0, "indt": 0, "rcdt": 0, "iddt": 0})
                gv["tot"] += tot
                gv["indt"] = indt6; gv["rcdt"] = rcdt6; gv["iddt"] = iddt6

            if not preview and not is_locked and wvend_ap:
                ex_pv = db.execute(
                    text("""
                        SELECT 1 FROM iszdta."BIKPV1"
                        WHERE COALESCE("YARPV1",0)=:y AND TRIM("CMPPV1")=:c AND TRIM("BRNPV1")=:b
                          AND TRIM("VNOPV1")=:v AND TRIM("RCDPV1")='602'
                          AND TRIM("RNOPV1")=:rno AND COALESCE("RSQPV1",0)=1
                        LIMIT 1
                    """),
                    {"y": yar2, "c": cmp_c, "b": b, "v": wvend_ap, "rno": s(r["B1TXNO"])},
                ).fetchone()
                if not ex_pv:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKPV1" (
                                "STSPV1","YARPV1","CMPPV1","BRNPV1","DEPPV1","RCDPV1","RNOPV1","RSQPV1",
                                "RDVPV1","VNOPV1","ORTPV1","SDTPV1","CRTPV1","TTPPV1","RDCPV1",
                                "RDNPV1","RSEPV1","RDTPV1","DDTPV1","SHPPV1","SBNPV1","CYTPV1","CYRPV1",
                                "AC1PV1","AC2PV1","AT1PV1","AT2PV1","VAMPV1",
                                "VTEPV1","VPCPV1","VATPV1","VUPPV1","PRTPV1","ABBPV1"
                            ) VALUES (
                                'A',:y,:c,:b,'02','602',:rno,1,:rdv,:v,'P',:rcd,30,'C','412',
                                0,0,:rcd,:iddt,:c,:b,'BHT',1,
                                :tot,0,:bef,0,:vat,'1',7,:vflg,'N','N','MRI'
                            )
                        """),
                        {
                            "y": yar2, "c": cmp_c, "b": b, "rno": s(r["B1TXNO"])[:15],
                            "rdv": indt6, "v": wvend_ap[:5], "rcd": rcdt6, "iddt": iddt6,
                            "tot": tot, "bef": round(tot - vat, 2), "vat": vat,
                            "vflg": "Y" if vat != 0 else "N",
                        },
                    )

        if not preview:
            for (b, wvend_ap), gv in by_branch_vendor.items():
                if not wvend_ap or lock_cache.get(b, False):
                    continue
                tot_v = round(gv["tot"], 2)
                db.execute(
                    text("""
                        INSERT INTO iszdta."BIKYM1" (
                            "STSYM1","YARYM1","CMPYM1","BRNYM1","VNOYM1","DCDYM1","DNOYM1","SEQYM1",
                            "DEPYM1","IDTYM1","RDTYM1","DDTYM1","CRTYM1","PRTYM1","PRCYM1","ATPYM1",
                            "CYTYM1","CYRYM1","FLGYM1","ABBYM1","ACYYM1","BCYYM1","AVCYM1","BALYM1","AMTYM1","AVBYM1"
                        ) VALUES (
                            'A',:y,:c,:b,:v,'602',:dno,0,'02',:idt,:rdt,:ddt,0,'Y','U','D',
                            'BHT',1,'N','MRI',:tot,:tot,:tot,:tot,:tot,:tot
                        )
                    """),
                    {
                        "y": yar2, "c": cmp_c, "b": b, "v": wvend_ap[:5], "dno": ym1_doc,
                        "idt": gv["indt"], "rdt": gv["rcdt"], "ddt": gv["iddt"], "tot": tot_v,
                    },
                )

        if update_gl:
            for b, gb in by_branch.items():
                if round(gb["bef"], 2) == 0:
                    continue
                pfx = f"{b}02"
                bef, vat, tot = round(gb["bef"], 2), round(gb["vat"], 2), round(gb["bef"] + gb["vat"], 2)
                rvc = gb["rvc"] or "99905"
                # AS/400 MRP130: CHQGMM = WVEND on seq 3 & 4
                lines = [
                    ("072200", pfx, "D", bef, ""),
                    ("912200", pfx, "C", bef, ""),
                    ("911200", pfx, "D", bef, rvc),
                    ("530200", pfx, "C", tot, rvc),
                    ("541000", pfx, "D", vat, ""),
                ]
                headers = find_existing_gl_headers(db, yar2, cmp_c, b, mo, "412", ddt6, "P")
                matched_dno = match_existing_gl_doc_no(headers, nar_contains="บันทึกซื้ออะไหล่", account_code="530200")
                modes.append("พิมพ์ซ้ำ" if matched_dno else "บันทึกใหม่")
                nar = f"บันทึกซื้ออะไหล่ ประจำเดือน {my_lbl}"
                if preview:
                    dno_lbl = fmt_doc(matched_dno) if matched_dno else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(preview_gl_lines(
                        db, cmp_c=cmp_c, brn_c=b, dcd="412", dno_label=dno_lbl, ddt6=ddt6,
                        nar=nar, rvc=rvc, rno=gb["rno"], lines=lines, report_type=report_type,
                    ))
                else:
                    dno = matched_dno if matched_dno else allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "412")
                    gl_vouchers.extend(write_gl_voucher(
                        db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="412", dno=dno,
                        ddt6=ddt6, vat="P", rvc=rvc, rno=gb["rno"], nar=nar,
                        lines=lines, usr=user_id, report_type=report_type,
                    ))


    # 2. MRP131 pre-pass + MRP132: Service Monthly A/P -> BIKYM1('I') / BIKPV1('600') + optional GL 412/'S'
    if select in ("2", "ALL"):
        deduped_map = _run_mrp131_dedupe(db, cmp_c, effective_brn, yyyymm, persist=not preview)
        brn_f = ' AND TRIM(COALESCE("DGC8CD",\'\')) = :brn' if use_brn else ""
        p_sql = {"cmp": cmp_c, "ym": yyyymm}
        if use_brn:
            p_sql["brn"] = effective_brn
        rows = db.execute(
            text(f"""
                SELECT ctid::text AS row_ctid,
                       "DGC8CD","DGDCNO","DGINDT","DGRPNO","DGVEND","DGNAME","DGHEVA","DGA3VA","DGA0VA"
                FROM iszdta."ASDGREPX"
                WHERE TRIM("DGDYCD")=:cmp AND TRIM("DGSTAT")='A'
                  AND FLOOR(COALESCE("DGINDT",0)/100) = :ym {brn_f}
                ORDER BY {ebcdic_order_sql('"DGC8CD"')}, {ebcdic_order_sql('"DGVEND"')}, "DGINDT", "DGDCNO"
            """),
            p_sql,
        ).mappings().all()

        by_branch_s: Dict[str, Dict[str, Any]] = {}
        for r in rows:
            b = s(r["DGC8CD"])
            vend_mirai = s(r["DGVEND"])
            wvend_mapped = resolve_vendor(vmap, "S", vend_mirai, "")
            wvend = wvend_mapped or "99906"
            if not wvend_mapped and vend_mirai:
                unmapped_vendors_set.add(vend_mirai)
            bef, vat, tot = round(f(r["DGHEVA"]), 2), round(f(r["DGA3VA"]), 2), round(f(r["DGA0VA"]), 2)
            # Use deduped DGRPNO directly (NO fallback masking blank DGRPNO with DGDCNO)
            rno_s = deduped_map.get(r["row_ctid"], s(r["DGRPNO"]))
            dt6 = ymd8_to_ymd6(i(r["DGINDT"]))

            ap_entries.append({
                "section": "บริการ", "branch_code": b, "mirai_vendor": vend_mirai,
                "obss_vendor": wvend_mapped, "gl_vendor": wvend,
                "vendor_name": s(r["DGNAME"]), "doc_no": s(r["DGDCNO"]),
                "inv_date": fmt_ymd8(r["DGINDT"]), "ref_no": rno_s,
                "rec_date": fmt_ymd8(r["DGINDT"]),
                "before_vat": bef, "vat_amt": vat, "total_amt": tot,
                "is_unmapped": not bool(wvend_mapped), "is_locked": False,
            })

            gb = by_branch_s.setdefault(b, {"bef": 0.0, "vat": 0.0, "tot": 0.0, "rvc": ""})
            gb["bef"] += bef; gb["vat"] += vat; gb["tot"] += tot
            gb["rvc"] = wvend  # last row wins

            if not preview:
                ex_ym = db.execute(
                    text("""
                        SELECT 1 FROM iszdta."BIKYM1"
                        WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c AND TRIM("BRNYM1")=:b
                          AND TRIM("VNOYM1")=:v AND TRIM("DCDYM1")='602' AND TRIM("DNOYM1")=:rno
                        LIMIT 1
                    """),
                    {"y": yar2, "c": cmp_c, "b": b, "v": wvend, "rno": rno_s},
                ).fetchone()
                if not ex_ym:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKYM1" (
                                "STSYM1","YARYM1","CMPYM1","BRNYM1","VNOYM1","DCDYM1","DNOYM1","SEQYM1",
                                "DEPYM1","IDTYM1","RDTYM1","DDTYM1","CRTYM1","PRTYM1","PRCYM1","ATPYM1",
                                "CYTYM1","CYRYM1","FLGYM1","ABBYM1","ACYYM1","BCYYM1","AVCYM1","BALYM1","AMTYM1","AVBYM1"
                            ) VALUES (
                                'I',:y,:c,:b,:v,'602',:rno,0,'03',:dt,:dt,:dt,0,'Y','U','D',
                                'BHT',1,'N','MXX',:tot,:tot,:tot,:tot,:tot,:tot
                            )
                        """),
                        {"y": yar2, "c": cmp_c, "b": b, "v": wvend[:5], "rno": rno_s[:15], "dt": dt6, "tot": tot},
                    )
                ex_pv = db.execute(
                    text("""
                        SELECT 1 FROM iszdta."BIKPV1"
                        WHERE COALESCE("YARPV1",0)=:y AND TRIM("CMPPV1")=:c AND TRIM("BRNPV1")=:b
                          AND TRIM("VNOPV1")=:v AND TRIM("RCDPV1")='600'
                          AND TRIM("RNOPV1")=:rno AND COALESCE("RSQPV1",0)=1
                        LIMIT 1
                    """),
                    {"y": yar2, "c": cmp_c, "b": b, "v": wvend, "rno": rno_s},
                ).fetchone()
                if not ex_pv:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKPV1" (
                                "STSPV1","YARPV1","CMPPV1","BRNPV1","DEPPV1","RCDPV1","RNOPV1","RSQPV1",
                                "RDVPV1","VNOPV1","ORTPV1","SDTPV1","CRTPV1","TTPPV1","RDCPV1",
                                "RDNPV1","RSEPV1","RDTPV1","DDTPV1","SHPPV1","SBNPV1","CYTPV1","CYRPV1",
                                "AC1PV1","AC2PV1","AT1PV1","AT2PV1","VAMPV1",
                                "VTEPV1","VPCPV1","VATPV1","VUPPV1","PRTPV1","ABBPV1"
                            ) VALUES (
                                'A',:y,:c,:b,'03','600',:rno,1,:dt,:v,'P',:dt,30,'C','412',
                                0,0,:dt,:dt,:c,:b,'BHT',1,
                                :tot,0,:tot,0,:vat,'1',7,:vflg,'N','N','MXX'
                            )
                        """),
                        {
                            "y": yar2, "c": cmp_c, "b": b, "rno": rno_s[:15], "dt": dt6,
                            "v": wvend[:5], "tot": tot, "vat": vat, "vflg": "Y" if vat != 0 else "N",
                        },
                    )

        if update_gl:
            for b, gb in by_branch_s.items():
                if round(gb["tot"], 2) == 0:
                    continue
                pfx = f"{b}03"
                bef, vat, tot = round(gb["bef"], 2), round(gb["vat"], 2), round(gb["tot"], 2)
                rvc = gb["rvc"] or "99906"
                lines = [("911300", pfx, "D", bef), ("093000", pfx, "D", vat), ("530300", pfx, "C", tot)]
                headers = find_existing_gl_headers(db, yar2, cmp_c, b, mo, "412", ddt6, "S")
                matched_dno = match_existing_gl_doc_no(headers, nar_contains="บันทึกสั่งจ้างร้านนอก", account_code="530300")
                modes.append("พิมพ์ซ้ำ" if matched_dno else "บันทึกใหม่")
                nar = f"บันทึกสั่งจ้างร้านนอก ประจำเดือน {my_lbl}"
                if preview:
                    dno_lbl = fmt_doc(matched_dno) if matched_dno else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(preview_gl_lines(
                        db, cmp_c=cmp_c, brn_c=b, dcd="412", dno_label=dno_lbl, ddt6=ddt6,
                        nar=nar, rvc=rvc, rno="", lines=lines, report_type=report_type,
                    ))
                else:
                    dno = matched_dno if matched_dno else allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "412")
                    gl_vouchers.extend(write_gl_voucher(
                        db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="412", dno=dno,
                        ddt6=ddt6, vat="S", rvc=rvc, rno="", nar=nar,
                        lines=lines, usr=user_id, report_type=report_type,
                    ))

    if not preview:
        db.commit()

    total_dr = round(sum(x["dr_amt"] for x in gl_vouchers), 2)
    total_cr = round(sum(x["cr_amt"] for x in gl_vouchers), 2)
    is_balanced = abs(total_dr - total_cr) < 0.005
    mode_lbl = " / ".join(sorted(set(modes))) if modes else "ปกติ"
    meta = get_prtf_meta(
        db, cmp_c, brn_c or "ALL", "412", period_from, period_to, mode_lbl,
        is_balanced=is_balanced, report_type=report_type,
    )
    return {
        **meta,
        "preview": preview,
        "mode_label": mode_lbl,
        "gl_count": len(gl_vouchers),
        "ap_count": len(ap_entries),
        "locked_branches": sorted(set(locked_branches)),
        "unmapped_vendors": sorted(unmapped_vendors_set),
        "total_dr": total_dr,
        "total_cr": total_cr,
        "total_ap": round(sum(x["total_amt"] for x in ap_entries), 2),
        "gl_vouchers": gl_vouchers,
        "ar_entries": [],
        "ap_entries": ap_entries,
    }
