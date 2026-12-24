"""
MRP110 Suite — Daily Receipt Processing (AS/400 SERVSRC: MRP110, MRP111, MRP112, MRP113).
- MRP110: Parts Cash (LCPSDHMX, CJSATP='24') -> GL 410/'P'
- MRP111: Service Cash/Credit Card (ASEAREPX, EASATP='24') -> GL 410/'S'
- MRP112: Parts Credit (LCPSDHMX, CJSATP='25') -> AR BIKAM1 (125)
- MRP113: Service Credit (ASEAREPX, EASATP='25') -> AR BIKAM1 (125)
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.mrp_common import (
    find_existing_gl_headers, get_allowed_branch, get_prtf_meta,
    match_existing_gl_doc_no, preview_gl_lines, write_gl_voucher,
)
from app.api.service_center.service_common import (
    allocate_gl_doc_no, ebcdic_order_sql, f, fmt_doc, i,
    parse_dmy_components, s,
)


def _compute_ar_subtotals(entries: List[Dict[str, Any]], section_key: str) -> Dict[str, Any]:
    filtered = [x for x in entries if x.get("section_key") == section_key]
    by_date_map: Dict[str, Dict[str, Any]] = {}
    for x in filtered:
        dt = x["doc_date"]
        g = by_date_map.setdefault(dt, {"doc_date": dt, "count": 0, "before_vat": 0.0, "vat_amt": 0.0, "total_amt": 0.0})
        g["count"] += 1
        g["before_vat"] = round(g["before_vat"] + x["before_vat"], 2)
        g["vat_amt"] = round(g["vat_amt"] + x["vat_amt"], 2)
        g["total_amt"] = round(g["total_amt"] + x["total_amt"], 2)
    return {
        "by_date": list(by_date_map.values()),
        "grand_total": {
            "count": len(filtered),
            "before_vat": round(sum(x["before_vat"] for x in filtered), 2),
            "vat_amt": round(sum(x["vat_amt"] for x in filtered), 2),
            "total_amt": round(sum(x["total_amt"] for x in filtered), 2),
        },
    }


def _insert_ar_if_absent(
    db: Session, *, yar2: int, cmp_c: str, brn_c: str, dno_s: str,
    obss_cust: str, idt6: int, dep: str, tot: float,
) -> bool:
    exists_ar = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKAM1"
            WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c
              AND TRIM("BRNAM1")=:b AND TRIM("DCDAM1")='125'
              AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=0
            LIMIT 1
        """),
        {"y": yar2, "c": cmp_c, "b": brn_c, "dno": dno_s},
    ).fetchone()
    if exists_ar:
        return False
    db.execute(
        text("""
            INSERT INTO iszdta."BIKAM1" (
                "STSAM1","YARAM1","CMPAM1","BRNAM1","DCDAM1","DNOAM1","SEQAM1",
                "CNOAM1","IDTAM1","DDTAM1","DEPAM1","ATPAM1","CYTAM1","CYRAM1",
                "ACYAM1","AMTAM1","BCYAM1","BALAM1","PRCAM1","PRTAM1","CRTAM1",
                "SDTAM1","CPDAM1","ORDAM1","FLGAM1","ABBAM1"
            ) VALUES (
                'A',:y,:c,:b,'125',:dno,0,:cno,:idt,:idt,:dep,'D','BHT',1,
                :tot,:tot,:tot,:tot,'U','Y',30,0,0,0,'N','MRI'
            )
        """),
        {
            "y": yar2, "c": cmp_c, "b": brn_c, "dno": dno_s[:30],
            "cno": obss_cust[:7], "idt": idt6, "dep": dep, "tot": tot,
        },
    )
    return True


def _ar_exists(db: Session, yar2: int, cmp_c: str, brn_c: str, dno_s: str) -> bool:
    return bool(db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKAM1"
            WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c
              AND TRIM("BRNAM1")=:b AND TRIM("DCDAM1")='125'
              AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=0
            LIMIT 1
        """),
        {"y": yar2, "c": cmp_c, "b": brn_c, "dno": dno_s},
    ).fetchone())


def process_mrp110(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    doc_date: str = "",
    select: str = "ALL",   # 1=อะไหล่, 2=บริการ, 3=ขายเชื่อลูกหนี้, ALL=ทั้งหมด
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

    comps = parse_dmy_components(doc_date)
    if not comps:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสารให้ถูกต้อง (วว/ดด/ปป)")
    yr4, mo, dy = comps
    yar2 = yr4 % 100
    ymd8 = yr4 * 10000 + mo * 100 + dy
    ymd6 = yar2 * 10000 + mo * 100 + dy
    dmy_lbl = f"{dy:02d}/{mo:02d}/{yar2:02d}"
    dmy8_lbl = f"{dy:02d}/{mo:02d}/{yr4:04d}"

    # User-approved bank debit account: 020110 for CMP 77, else 020310 (matches live migrated GSKGT1)
    dr_acct = "020110" if cmp_c == "77" else "020310"

    gl_vouchers: List[Dict[str, Any]] = []
    ar_entries: List[Dict[str, Any]] = []
    modes: List[str] = []
    p_base: Dict[str, Any] = {"cmp": cmp_c, "dt": ymd8}
    use_brn = bool(effective_brn and effective_brn.upper() != "ALL")
    if use_brn:
        p_base["brn"] = effective_brn

    # 1. MRP110: Parts Cash -> GL 410 / VAT='P' (guard FDTE# >= 20051000)
    if select in ("1", "ALL") and ymd8 >= 20051000:
        brn_f = ' AND TRIM(COALESCE("CJBRCD",\'\')) = :brn' if use_brn else ""
        src_rows = db.execute(
            text(f"""
                SELECT TRIM("CJBRCD") AS brn, COALESCE("CJTOTN",0) AS tot, TRIM(COALESCE("CJINVN",'')) AS inv
                FROM iszdta."LCPSDHMX"
                WHERE TRIM("CJDEPT")=:cmp AND TRIM("CJSATP")='24' AND TRIM("CJSTAT")='A'
                  AND COALESCE("CJDNDT",0)=:dt {brn_f}
                ORDER BY {ebcdic_order_sql('"CJBRCD"')}, "CJDNNO"
            """),
            p_base,
        ).fetchall()
        grouped_p: Dict[str, Dict[str, Any]] = {}
        for b_raw, tot_raw, inv_raw in src_rows:
            b = s(b_raw)
            g = grouped_p.setdefault(b, {"tot": 0.0, "inv": ""})
            g["tot"] += f(tot_raw)
            if s(inv_raw):
                g["inv"] = s(inv_raw)  # last non-empty CJINVN
        for b, g in grouped_p.items():
            amt = round(g["tot"], 2)
            if amt == 0:
                continue
            headers = find_existing_gl_headers(db, yar2, cmp_c, b, mo, "410", ymd6, "P")
            matched_dno = match_existing_gl_doc_no(
                headers, nar_contains="รับชำระค่าอะไหล่เงินสด", rvc="2222222", account_code="050200",
            )
            modes.append("พิมพ์ซ้ำ" if matched_dno else "บันทึกใหม่")
            nar = f"รับชำระค่าอะไหล่เงินสด วันที่ {dmy_lbl}"
            lines = [(dr_acct, f"{b}00", "D", amt), ("050200", f"{b}02", "C", amt)]
            if preview:
                dno_lbl = fmt_doc(matched_dno) if matched_dno else "(ใบสำคัญใหม่)"
                gl_vouchers.extend(preview_gl_lines(
                    db, cmp_c=cmp_c, brn_c=b, dcd="410", dno_label=dno_lbl, ddt6=ymd6,
                    nar=nar, rvc="2222222", rno=g["inv"], lines=lines, report_type=report_type,
                ))
            else:
                dno = matched_dno if matched_dno else allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "410")
                gl_vouchers.extend(write_gl_voucher(
                    db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="410", dno=dno,
                    ddt6=ymd6, vat="P", rvc="2222222", rno=g["inv"], nar=nar,
                    lines=lines, usr=user_id, report_type=report_type,
                ))


    # 2. MRP111: Service Cash & Credit Card -> GL 410 / VAT='S' (guard FDTE# >= 20051000)
    if select in ("2", "ALL") and ymd8 >= 20051000:
        brn_f_ea = ' AND TRIM(COALESCE("EAC8CD",\'\')) = :brn' if use_brn else ""
        rows = db.execute(
            text(f"""
                SELECT TRIM("EAC8CD") AS brn,
                       SUM(CASE WHEN TRIM(COALESCE("EAPAYX",''))='01' THEN COALESCE("EANAVA",0) ELSE 0 END) AS cash_amt,
                       SUM(CASE WHEN TRIM(COALESCE("EAPAYX",''))<>'01' THEN COALESCE("EANAVA",0) ELSE 0 END) AS card_amt
                FROM iszdta."ASEAREPX"
                WHERE TRIM("EADYCD")=:cmp AND TRIM("EASATP")='24' AND TRIM("EASTAT")='A'
                  AND COALESCE("EAAADT",0)=:dt {brn_f_ea}
                GROUP BY TRIM("EAC8CD")
                ORDER BY {ebcdic_order_sql('TRIM("EAC8CD")')}
            """),
            p_base,
        ).fetchall()
        for b_raw, cash_a, card_a in rows:
            b = s(b_raw)
            headers = find_existing_gl_headers(db, yar2, cmp_c, b, mo, "410", ymd6, "S")
            # Deterministic match by narration prefix (NEVER positional enumerate index!)
            specs = [
                (f(cash_a), f"รับชำระค่าบริการเงินสด วันที่ {dmy_lbl}", "รับชำระค่าบริการเงินสด"),
                (f(card_a), f"ชำระค่าบริการเครดิตการ์ด วันที่ {dmy_lbl}", "ชำระค่าบริการเครดิตการ์ด"),
            ]
            for amt_raw, nar, match_key in specs:
                amt = round(amt_raw, 2)
                if amt == 0:
                    continue
                matched_dno = match_existing_gl_doc_no(headers, nar_contains=match_key)
                modes.append("พิมพ์ซ้ำ" if matched_dno else "บันทึกใหม่")
                lines = [(dr_acct, f"{b}00", "D", amt), ("050300", f"{b}03", "C", amt)]
                if preview:
                    dno_lbl = fmt_doc(matched_dno) if matched_dno else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(preview_gl_lines(
                        db, cmp_c=cmp_c, brn_c=b, dcd="410", dno_label=dno_lbl, ddt6=ymd6,
                        nar=nar, rvc="2333333", rno="", lines=lines, report_type=report_type,
                    ))
                else:
                    dno = matched_dno if matched_dno else allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "410")
                    gl_vouchers.extend(write_gl_voucher(
                        db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="410", dno=dno,
                        ddt6=ymd6, vat="S", rvc="2333333", rno="", nar=nar,
                        lines=lines, usr=user_id, report_type=report_type,
                    ))

    # 3. MRP112 & MRP113: Credit Sales -> AR BIKAM1 (DCD='125') with LATERAL LIMIT 1 lookup
    if select in ("3", "ALL"):
        brn_f_cj = ' AND TRIM(COALESCE(x."CJBRCD",\'\')) = :brn' if use_brn else ""
        p_rows = db.execute(
            text(f"""
                SELECT x."CJBRCD",x."CJDNNO",x."CJCUST",x."CJCNAM",x."CJINVN",
                       x."CJXAMT",x."CJVAMT",x."CJTOTN",
                       COALESCE(cmx.obss_cust, '') AS obss_cust
                FROM iszdta."LCPSDHMX" x
                LEFT JOIN LATERAL (
                    SELECT TRIM(COALESCE(m."CNOCMX",'')) AS obss_cust
                    FROM iszdta."BIKCMX" m
                    WHERE TRIM(COALESCE(m."TAXCMX",'')) <> ''
                      AND TRIM(m."TAXCMX") = TRIM(COALESCE(x."CJCUST",''))
                    LIMIT 1
                ) cmx ON TRUE
                WHERE TRIM(x."CJDEPT")=:cmp AND TRIM(x."CJSATP")='25' AND TRIM(x."CJSTAT")='A'
                  AND COALESCE(x."CJDNDT",0)=:dt {brn_f_cj}
                ORDER BY {ebcdic_order_sql('x."CJBRCD"')}, x."CJDNNO"
            """),
            p_base,
        ).mappings().all()
        for r in p_rows:
            b, dno_s = s(r["CJBRCD"]), s(r["CJDNNO"])
            obss_c = s(r["obss_cust"])
            tot = round(f(r["CJTOTN"]), 2)
            existed = _ar_exists(db, yar2, cmp_c, b, dno_s)
            if not preview and not existed:
                _insert_ar_if_absent(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, dno_s=dno_s, obss_cust=obss_c, idt6=ymd6, dep="02", tot=tot)
            ar_entries.append({
                "section": "อะไหล่", "section_key": "parts", "branch_code": b,
                "doc_no": dno_s, "doc_date": dmy8_lbl,
                "mirai_cust": s(r["CJCUST"]), "obss_cust": obss_c,
                "cust_name": s(r["CJCNAM"]), "ref_inv": s(r["CJINVN"]),
                "before_vat": round(f(r["CJXAMT"]), 2),
                "vat_amt": round(f(r["CJVAMT"]), 2), "total_amt": tot,
                "already_posted": existed, "is_unmapped": not bool(obss_c),
            })

        brn_f_ea = ' AND TRIM(COALESCE(x."EAC8CD",\'\')) = :brn' if use_brn else ""
        s_rows = db.execute(
            text(f"""
                SELECT x."EAC8CD",x."EADNNO",x."EACUST",x."EACNAM",x."EAINVN",
                       x."EANCVA",x."EATUVA",x."EANAVA",
                       COALESCE(cmx.obss_cust, '') AS obss_cust
                FROM iszdta."ASEAREPX" x
                LEFT JOIN LATERAL (
                    SELECT TRIM(COALESCE(m."CNOCMX",'')) AS obss_cust
                    FROM iszdta."BIKCMX" m
                    WHERE TRIM(COALESCE(m."PSCCMX",'')) <> ''
                      AND TRIM(m."PSCCMX") = TRIM(COALESCE(x."EACUST",''))
                    LIMIT 1
                ) cmx ON TRUE
                WHERE TRIM(x."EADYCD")=:cmp AND TRIM(x."EASATP")='25' AND TRIM(x."EASTAT")='A'
                  AND COALESCE(x."EAAADT",0)=:dt {brn_f_ea}
                ORDER BY {ebcdic_order_sql('x."EAC8CD"')}, x."EADNNO"
            """),
            p_base,
        ).mappings().all()
        for r in s_rows:
            b, dno_s = s(r["EAC8CD"]), s(r["EADNNO"])
            obss_c = s(r["obss_cust"])
            tot = round(f(r["EANAVA"]), 2)
            existed = _ar_exists(db, yar2, cmp_c, b, dno_s)
            if not preview and not existed:
                _insert_ar_if_absent(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, dno_s=dno_s, obss_cust=obss_c, idt6=ymd6, dep="03", tot=tot)
            ar_entries.append({
                "section": "บริการ", "section_key": "service", "branch_code": b,
                "doc_no": dno_s, "doc_date": dmy8_lbl,
                "mirai_cust": s(r["EACUST"]), "obss_cust": obss_c,
                "cust_name": s(r["EACNAM"]), "ref_inv": s(r["EAINVN"]),
                "before_vat": round(f(r["EANCVA"]), 2),
                "vat_amt": round(f(r["EATUVA"]), 2), "total_amt": tot,
                "already_posted": existed, "is_unmapped": not bool(obss_c),
            })

    if not preview:
        db.commit()

    total_dr = round(sum(x["dr_amt"] for x in gl_vouchers), 2)
    total_cr = round(sum(x["cr_amt"] for x in gl_vouchers), 2)
    is_balanced = abs(total_dr - total_cr) < 0.005
    mode_lbl = " / ".join(sorted(set(modes))) if modes else "ปกติ"
    unmapped_count = sum(1 for x in ar_entries if x.get("is_unmapped"))
    already_posted_count = sum(1 for x in ar_entries if x.get("already_posted"))
    meta = get_prtf_meta(
        db, cmp_c, brn_c or "ALL", "410", dmy_lbl, dmy_lbl, mode_lbl,
        is_balanced=is_balanced, report_type=report_type,
    )
    return {
        **meta,
        "preview": preview,
        "mode_label": mode_lbl,
        "gl_count": len(gl_vouchers),
        "ar_count": len(ar_entries),
        "unmapped_count": unmapped_count,
        "already_posted_count": already_posted_count,
        "total_dr": total_dr,
        "total_cr": total_cr,
        "total_ar": round(sum(x["total_amt"] for x in ar_entries), 2),
        "ar_subtotals": {
            "parts": _compute_ar_subtotals(ar_entries, "parts"),
            "service": _compute_ar_subtotals(ar_entries, "service"),
        },
        "gl_vouchers": gl_vouchers,
        "ar_entries": ar_entries,
        "ap_entries": [],
    }
