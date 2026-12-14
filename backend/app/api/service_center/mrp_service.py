"""
MRP110 / MRP120 / MRP130 / MRP140 Processing Services (AS/400 SERVSRC)
- MRP110: ประมวลผลระบบรับเงินประจำวัน (Parts/Service -> GL 410, Credit -> AR BIKAM1 125)
- MRP120: ประมวลผลระบบตั้งลูกหนี้ประจำเดือน (Parts/Service -> GL 411 + BIKCDE XX/411)
- MRP130: ประมวลผลระบบตั้งเจ้าหนี้ประจำเดือน (Parts/Service -> AP BIKYM1/BIKPV1 + optional GL 412)
- MRP140: ประมวลผลระบบโอนสินค้าประจำเดือน (Internal Transfer Cost ASEAREPD -> GL 413/I)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    f, fmt_doc, fmt_ymd6, fmt_ymd8, i, month_end_day, now_hhmmss,
    parse_date_to_ymd8, parse_dmy_components, parse_mmyyyy, s, today_ymd6,
)


def _acc_map(db: Session, cmp_code: str) -> Dict[str, str]:
    rows = db.execute(
        text("""
            SELECT TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1") AS code,
                   TRIM(COALESCE("TNMAC1", COALESCE("ENMAC1",''))) AS nm
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("CMPAC1",'')) = :cmp
        """),
        {"cmp": cmp_code},
    ).fetchall()
    return {s(r[0]): s(r[1]) for r in rows}


def _next_gl_doc_no(db: Session, yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str) -> int:
    mx = db.execute(
        text("""
            SELECT COALESCE(MAX("DNOGT1"), 0)
            FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND TRIM(COALESCE("BRNGT1",''))=:b AND COALESCE("PRDGT1",0)=:p
              AND TRIM(COALESCE("DCDGT1",''))=:dcd
        """),
        {"y": yar2, "c": cmp_c, "b": brn_c, "p": prd, "dcd": dcd},
    ).scalar() or 0
    if i(mx) > 0:
        return i(mx) + 1
    return prd * 10000 + 1


def _find_existing_gl(db: Session, yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, ddt6: int, vat: str) -> List[int]:
    rows = db.execute(
        text("""
            SELECT DISTINCT "DNOGT1" FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND TRIM(COALESCE("BRNGT1",''))=:b AND COALESCE("PRDGT1",0)=:p
              AND TRIM(COALESCE("DCDGT1",''))=:dcd AND COALESCE("DDTGT1",0)=:ddt
              AND TRIM(COALESCE("VATGT1",''))=:vat
            ORDER BY "DNOGT1"
        """),
        {"y": yar2, "c": cmp_c, "b": brn_c, "p": prd, "dcd": dcd, "ddt": ddt6, "vat": vat},
    ).fetchall()
    return [i(r[0]) for r in rows]


def _write_gl_voucher(
    db: Session, *,
    yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, dno: int, ddt6: int,
    vat: str, rvc: str, rno: str, nar: str, lines: List[Tuple[str, str, str, float]],
    usr: str,
) -> List[Dict[str, Any]]:
    """Replace lines in GSKGT1 & GSKGMM for (yar, cmp, brn, prd, dcd, dno)."""
    key_p = {"y": yar2, "c": cmp_c, "b": brn_c, "p": prd, "dcd": dcd, "dno": dno}
    db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE COALESCE("YARGT1",0)=:y AND TRIM("CMPGT1")=:c AND TRIM("BRNGT1")=:b AND COALESCE("PRDGT1",0)=:p AND TRIM("DCDGT1")=:dcd AND COALESCE("DNOGT1",0)=:dno'), key_p)
    db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE COALESCE("YARGMM",0)=:y AND TRIM("CMPGMM")=:c AND TRIM("BRNGMM")=:b AND COALESCE("PRDGMM",0)=:p AND TRIM("DCDGMM")=:dcd AND COALESCE("DNOGMM",0)=:dno'), key_p)

    udt, tim = today_ymd6(), now_hhmmss()
    acc_names = _acc_map(db, cmp_c)
    out: List[Dict[str, Any]] = []
    for seq_idx, (acct6, pfx, dcr, amt) in enumerate(lines, start=1):
        amt_r = round(amt, 2)
        if amt_r == 0:
            continue
        a = acct6.strip().ljust(6)
        params = {
            "y": yar2, "c": cmp_c, "b": brn_c, "p": prd, "dcd": dcd, "dno": dno,
            "seq": seq_idx, "ddt": ddt6, "nar": nar[:40], "rvc": rvc[:7], "rno": rno[:15],
            "pfx": pfx[:6], "agp": a[0], "asg": a[1], "atp": a[2:4], "arn": a[4:6].ljust(3),
            "dcr": dcr, "amt": amt_r, "vat": vat[:1], "usr": usr[:10], "udt": udt, "tim": tim,
        }
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
                    "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
                    "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1",
                    "CHQGT1","BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1"
                ) VALUES (
                    'A',:y,:c,:b,:p,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,'',:rno,0,0,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,'',0,:vat,'N',:usr,:udt,:tim
                )
            """),
            params,
        )
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
                    "BATGMM","DDTGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
                    "PFXGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DCRGMM","AMTGMM",
                    "CHQGMM","BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM"
                ) VALUES (
                    'A',:y,:c,:b,:p,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,'',:rno,0,0,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,'',0,:vat,'N',:usr,:udt,:tim
                )
            """),
            params,
        )
        out.append({
            "doc_code": dcd,
            "doc_no": fmt_doc(dno),
            "doc_date": fmt_ymd6(ddt6),
            "branch_code": brn_c,
            "seq": seq_idx,
            "prefix": pfx,
            "account_code": f"{a[0]}-{a[1]}-{a[2:4]}-{a[4:6]}",
            "account_name": acc_names.get(a.strip(), ""),
            "dcr": dcr,
            "dr_amt": amt_r if dcr == "D" else 0.0,
            "cr_amt": amt_r if dcr == "C" else 0.0,
            "narration": nar,
            "ref_code": rvc,
        })
    return out


def _preview_lines(
    db: Session, *, cmp_c: str, brn_c: str, dcd: str, dno_label: str,
    ddt6: int, nar: str, rvc: str, lines: List[Tuple[str, str, str, float]],
) -> List[Dict[str, Any]]:
    acc_names = _acc_map(db, cmp_c)
    out = []
    for idx, (acct6, pfx, dcr, amt) in enumerate(lines, start=1):
        amt_r = round(amt, 2)
        if amt_r == 0:
            continue
        a = acct6.strip().ljust(6)
        out.append({
            "doc_code": dcd, "doc_no": dno_label, "doc_date": fmt_ymd6(ddt6),
            "branch_code": brn_c, "seq": idx, "prefix": pfx,
            "account_code": f"{a[0]}-{a[1]}-{a[2:4]}-{a[4:6]}",
            "account_name": acc_names.get(a.strip(), ""),
            "dcr": dcr, "dr_amt": amt_r if dcr == "D" else 0.0, "cr_amt": amt_r if dcr == "C" else 0.0,
            "narration": nar, "ref_code": rvc,
        })
    return out


def process_mrp110(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    doc_date: str = "",
    select: str = "ALL",   # 1=อะไหล่, 2=บริการ, 3=ขายเชื่อลูกหนี้, ALL=ทั้งหมด
    preview: bool = True,
    user_id: str = "ADMIN",
) -> Dict[str, Any]:
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    comps = parse_dmy_components(doc_date)
    if not comps:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสารให้ถูกต้อง (วว/ดด/ปป)")
    yr4, mo, dy = comps
    yar2 = yr4 % 100
    ymd8 = yr4 * 10000 + mo * 100 + dy
    ymd6 = yar2 * 10000 + mo * 100 + dy
    dmy_lbl = f"{dy:02d}/{mo:02d}/{yar2:02d}"

    gl_vouchers: List[Dict[str, Any]] = []
    ar_entries: List[Dict[str, Any]] = []
    modes: List[str] = []

    brn_filter = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("CJBRCD",\'\')) = :brn'
    p_base: Dict[str, Any] = {"cmp": cmp_c, "dt": ymd8}
    if brn_filter:
        p_base["brn"] = brn_c

    # 1. Parts Cash -> GL 410 / VAT='P'
    if select in ("1", "ALL"):
        rows = db.execute(
            text(f"""
                SELECT TRIM("CJBRCD") AS brn, SUM(COALESCE("CJTOTN",0)) AS tot, MAX(TRIM(COALESCE("CJINVN",''))) AS inv
                FROM iszdta."LCPSDHMX"
                WHERE TRIM("CJDEPT")=:cmp AND TRIM("CJSATP")='24' AND TRIM("CJSTAT")='A'
                  AND COALESCE("CJDNDT",0)=:dt {brn_filter}
                GROUP BY TRIM("CJBRCD")
                ORDER BY TRIM("CJBRCD")
            """),
            p_base,
        ).fetchall()
        dr_acct = "020110" if cmp_c == "77" else "020510"
        for b, tot, inv in rows:
            amt = round(f(tot), 2)
            if amt == 0:
                continue
            existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "410", ymd6, "P")
            modes.append("พิมพ์ซ้ำ" if existing else "บันทึกใหม่")
            nar = f"รับชำระค่าอะไหล่เงินสด วันที่ {dmy_lbl}"
            lines = [(dr_acct, f"{b}00", "D", amt), ("050200", f"{b}02", "C", amt)]
            if preview:
                dno_lbl = fmt_doc(existing[0]) if existing else "(ใบสำคัญใหม่)"
                gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="410", dno_label=dno_lbl, ddt6=ymd6, nar=nar, rvc="2222222", lines=lines))
            else:
                dno = existing[0] if existing else _next_gl_doc_no(db, yar2, cmp_c, b, mo, "410")
                gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="410", dno=dno, ddt6=ymd6, vat="P", rvc="2222222", rno=s(inv), nar=nar, lines=lines, usr=user_id))

    # 2. Service Cash / Credit Card -> GL 410 / VAT='S'
    if select in ("2", "ALL"):
        brn_f_ea = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("EAC8CD",\'\')) = :brn'
        rows = db.execute(
            text(f"""
                SELECT TRIM("EAC8CD") AS brn,
                       SUM(CASE WHEN TRIM(COALESCE("EAPAYX",''))='01' THEN COALESCE("EANAVA",0) ELSE 0 END) AS cash_amt,
                       SUM(CASE WHEN TRIM(COALESCE("EAPAYX",''))<>'01' THEN COALESCE("EANAVA",0) ELSE 0 END) AS card_amt
                FROM iszdta."ASEAREPX"
                WHERE TRIM("EADYCD")=:cmp AND TRIM("EASATP")='24' AND TRIM("EASTAT")='A'
                  AND COALESCE("EAAADT",0)=:dt {brn_f_ea}
                GROUP BY TRIM("EAC8CD")
                ORDER BY TRIM("EAC8CD")
            """),
            p_base,
        ).fetchall()
        dr_acct = "020110" if cmp_c == "77" else "020510"
        for b, cash_a, card_a in rows:
            existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "410", ymd6, "S")
            modes.append("พิมพ์ซ้ำ" if existing else "บันทึกใหม่")
            for idx_v, (amt_raw, nar_prefix) in enumerate([
                (f(cash_a), "รับชำระค่าบริการเงินสด วันที่"),
                (f(card_a), "ชำระค่าบริการเครดิตการ์ด วันที่"),
            ]):
                amt = round(amt_raw, 2)
                if amt == 0:
                    continue
                nar = f"{nar_prefix} {dmy_lbl}"
                lines = [(dr_acct, f"{b}00", "D", amt), ("050300", f"{b}03", "C", amt)]
                if preview:
                    dno_lbl = fmt_doc(existing[idx_v]) if idx_v < len(existing) else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="410", dno_label=dno_lbl, ddt6=ymd6, nar=nar, rvc="2333333", lines=lines))
                else:
                    dno = existing[idx_v] if idx_v < len(existing) else _next_gl_doc_no(db, yar2, cmp_c, b, mo, "410")
                    gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="410", dno=dno, ddt6=ymd6, vat="S", rvc="2333333", rno="", nar=nar, lines=lines, usr=user_id))

    # 3. Credit Sales (Parts & Service) -> AR BIKAM1 (DCD='125')
    if select in ("3", "ALL"):
        brn_f_cj = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE(x."CJBRCD",\'\')) = :brn'
        p_rows = db.execute(
            text(f"""
                SELECT x."CJBRCD",x."CJDNNO",x."CJCUST",x."CJCNAM",x."CJINVN",x."CJXAMT",x."CJVAMT",x."CJTOTN",
                       TRIM(COALESCE(m."CNOCMX",'')) AS obss_cust
                FROM iszdta."LCPSDHMX" x
                LEFT JOIN iszdta."BIKCMX" m ON TRIM(m."TAXCMX") = TRIM(x."CJCUST")
                WHERE TRIM(x."CJDEPT")=:cmp AND TRIM(x."CJSATP")='25' AND TRIM(x."CJSTAT")='A'
                  AND COALESCE(x."CJDNDT",0)=:dt {brn_f_cj}
                ORDER BY x."CJBRCD", x."CJDNNO"
            """),
            p_base,
        ).mappings().all()
        for r in p_rows:
            b, dno_s, tot = s(r["CJBRCD"]), s(r["CJDNNO"]), round(f(r["CJTOTN"]), 2)
            ar_entries.append({
                "section": "อะไหล่", "branch_code": b, "doc_no": dno_s, "doc_date": dmy_lbl,
                "mirai_cust": s(r["CJCUST"]), "obss_cust": s(r["obss_cust"]), "cust_name": s(r["CJCNAM"]),
                "ref_inv": s(r["CJINVN"]), "before_vat": round(f(r["CJXAMT"]), 2),
                "vat_amt": round(f(r["CJVAMT"]), 2), "total_amt": tot,
            })
            if not preview:
                exists_ar = db.execute(
                    text('SELECT 1 FROM iszdta."BIKAM1" WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c AND TRIM("BRNAM1")=:b AND TRIM("DCDAM1")=\'125\' AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=0 LIMIT 1'),
                    {"y": yar2, "c": cmp_c, "b": b, "dno": dno_s},
                ).fetchone()
                if not exists_ar:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKAM1" (
                                "STSAM1","YARAM1","CMPAM1","BRNAM1","DCDAM1","DNOAM1","SEQAM1",
                                "CNOAM1","IDTAM1","DDTAM1","DEPAM1","ATPAM1","CYTAM1","CYRAM1",
                                "ACYAM1","AMTAM1","BCYAM1","BALAM1","PRCAM1","PRTAM1","CRTAM1","FLGAM1","ABBAM1"
                            ) VALUES (
                                'A',:y,:c,:b,'125',:dno,0,:cno,:idt,:idt,'02','D','BHT',1,
                                :tot,:tot,:tot,:tot,'U','Y',30,'N','MRI'
                            )
                        """),
                        {"y": yar2, "c": cmp_c, "b": b, "dno": dno_s[:30], "cno": s(r["obss_cust"])[:7], "idt": ymd6, "tot": tot},
                    )

        brn_f_ea = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE(x."EAC8CD",\'\')) = :brn'
        s_rows = db.execute(
            text(f"""
                SELECT x."EAC8CD",x."EADNNO",x."EACUST",x."EACNAM",x."EAINVN",x."EANCVA",x."EATUVA",x."EANAVA",
                       TRIM(COALESCE(m."CNOCMX",'')) AS obss_cust
                FROM iszdta."ASEAREPX" x
                LEFT JOIN iszdta."BIKCMX" m ON TRIM(m."PSCCMX") = TRIM(x."EACUST")
                WHERE TRIM(x."EADYCD")=:cmp AND TRIM(x."EASATP")='25' AND TRIM(x."EASTAT")='A'
                  AND COALESCE(x."EAAADT",0)=:dt {brn_f_ea}
                ORDER BY x."EAC8CD", x."EADNNO"
            """),
            p_base,
        ).mappings().all()
        for r in s_rows:
            b, dno_s, tot = s(r["EAC8CD"]), s(r["EADNNO"]), round(f(r["EANAVA"]), 2)
            ar_entries.append({
                "section": "บริการ", "branch_code": b, "doc_no": dno_s, "doc_date": dmy_lbl,
                "mirai_cust": s(r["EACUST"]), "obss_cust": s(r["obss_cust"]), "cust_name": s(r["EACNAM"]),
                "ref_inv": s(r["EAINVN"]), "before_vat": round(f(r["EANCVA"]), 2),
                "vat_amt": round(f(r["EATUVA"]), 2), "total_amt": tot,
            })
            if not preview:
                exists_ar = db.execute(
                    text('SELECT 1 FROM iszdta."BIKAM1" WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c AND TRIM("BRNAM1")=:b AND TRIM("DCDAM1")=\'125\' AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=0 LIMIT 1'),
                    {"y": yar2, "c": cmp_c, "b": b, "dno": dno_s},
                ).fetchone()
                if not exists_ar:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKAM1" (
                                "STSAM1","YARAM1","CMPAM1","BRNAM1","DCDAM1","DNOAM1","SEQAM1",
                                "CNOAM1","IDTAM1","DDTAM1","DEPAM1","ATPAM1","CYTAM1","CYRAM1",
                                "ACYAM1","AMTAM1","BCYAM1","BALAM1","PRCAM1","PRTAM1","CRTAM1","FLGAM1","ABBAM1"
                            ) VALUES (
                                'A',:y,:c,:b,'125',:dno,0,:cno,:idt,:idt,'03','D','BHT',1,
                                :tot,:tot,:tot,:tot,'U','Y',30,'N','MRI'
                            )
                        """),
                        {"y": yar2, "c": cmp_c, "b": b, "dno": dno_s[:30], "cno": s(r["obss_cust"])[:7], "idt": ymd6, "tot": tot},
                    )

    if not preview:
        db.commit()

    return {
        "preview": preview,
        "mode_label": " / ".join(sorted(set(modes))) if modes else "ปกติ",
        "gl_count": len(gl_vouchers),
        "ar_count": len(ar_entries),
        "total_dr": round(sum(x["dr_amt"] for x in gl_vouchers), 2),
        "total_cr": round(sum(x["cr_amt"] for x in gl_vouchers), 2),
        "total_ar": round(sum(x["total_amt"] for x in ar_entries), 2),
        "gl_vouchers": gl_vouchers,
        "ar_entries": ar_entries,
        "ap_entries": [],
    }


def process_mrp120(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    month_year: str = "",
    select: str = "ALL",   # 1=อะไหล่, 2=บริการ, ALL=ทั้งหมด
    preview: bool = True,
    user_id: str = "ADMIN",
) -> Dict[str, Any]:
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    ym = parse_mmyyyy(month_year)
    if not ym:
        raise HTTPException(status_code=400, detail="กรุณาระบุเดือน/ปี ให้ถูกต้อง (เช่น 01/2026 หรือ 01/69)")
    yr4, mo = ym
    yar2 = yr4 % 100
    yyyymm = yr4 * 100 + mo
    eom = month_end_day(yr4, mo)
    ddt6 = yar2 * 10000 + mo * 100 + eom
    my_lbl = f"{mo:02d}/{yar2:02d}"

    gl_vouchers: List[Dict[str, Any]] = []
    modes: List[str] = []

    if select in ("1", "ALL"):
        brn_f = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("CJBRCD",\'\')) = :brn'
        p_sql: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
        if brn_f:
            p_sql["brn"] = brn_c
        rows = db.execute(
            text(f"""
                SELECT TRIM("CJBRCD") AS brn,
                       SUM(CASE WHEN TRIM("CJSATP")='24' THEN COALESCE("CJXAMT",0) ELSE 0 END) AS b_cash,
                       SUM(CASE WHEN TRIM("CJSATP")='24' THEN COALESCE("CJVAMT",0) ELSE 0 END) AS v_cash,
                       SUM(CASE WHEN TRIM("CJSATP")='24' THEN COALESCE("CJTOTN",0) ELSE 0 END) AS t_cash,
                       SUM(CASE WHEN TRIM("CJSATP")='24' THEN COALESCE("CJTOTC",0) ELSE 0 END) AS c_cash,
                       SUM(CASE WHEN TRIM("CJSATP")='25' THEN COALESCE("CJXAMT",0) ELSE 0 END) AS b_cred,
                       SUM(CASE WHEN TRIM("CJSATP")='25' THEN COALESCE("CJVAMT",0) ELSE 0 END) AS v_cred,
                       SUM(CASE WHEN TRIM("CJSATP")='25' THEN COALESCE("CJTOTN",0) ELSE 0 END) AS t_cred,
                       SUM(CASE WHEN TRIM("CJSATP")='25' THEN COALESCE("CJTOTC",0) ELSE 0 END) AS c_cred
                FROM iszdta."LCPSDHMX"
                WHERE TRIM("CJDEPT")=:cmp AND TRIM(COALESCE("CJSATP",''))<>'99' AND TRIM("CJSTAT")='A'
                  AND FLOOR(COALESCE("CJDNDT",0)/100) = :ym {brn_f}
                GROUP BY TRIM("CJBRCD")
                ORDER BY TRIM("CJBRCD")
            """),
            p_sql,
        ).mappings().all()

        for r in rows:
            b = s(r["brn"])
            pfx = f"{b}02"
            existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "411", ddt6, "P")
            modes.append("พิมพ์ซ้ำ" if existing else "บันทึกใหม่")
            vouchers_spec = [
                (f(r["t_cash"]), f(r["b_cash"]), f(r["v_cash"]), f(r["c_cash"]), "2222222", "050200", "810200", f"บันทึกขายอะไหล่เงินสด เดือน {my_lbl}"),
                (f(r["t_cred"]), f(r["b_cred"]), f(r["v_cred"]), f(r["c_cred"]), "2992299", "050210", "810210", f"บันทึกขายอะไหล่เงินเชื่อ เดือน {my_lbl}"),
            ]
            v_idx = 0
            for tot, bef, vat, cst, rvc, a_ar, a_rev, nar in vouchers_spec:
                if round(tot, 2) == 0:
                    continue
                lines = [
                    (a_ar, pfx, "D", tot), (a_rev, pfx, "C", bef), ("542000", pfx, "C", vat),
                    ("912200", pfx, "D", cst), ("072200", pfx, "C", cst),
                ]
                if preview:
                    dno_lbl = fmt_doc(existing[v_idx]) if v_idx < len(existing) else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="411", dno_label=dno_lbl, ddt6=ddt6, nar=nar, rvc=rvc, lines=lines))
                else:
                    dno = existing[v_idx] if v_idx < len(existing) else _next_gl_doc_no(db, yar2, cmp_c, b, mo, "411")
                    gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="411", dno=dno, ddt6=ddt6, vat="P", rvc=rvc, rno="", nar=nar, lines=lines, usr=user_id))
                    if not existing:
                        db.execute(
                            text('UPDATE iszdta."BIKCDE" SET "VA1CDE"=:dt WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'XX\' AND TRIM("CNOCDE")=\'411\''),
                            {"dt": today_ymd6()},
                        )
                v_idx += 1

    if select in ("2", "ALL"):
        brn_f = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("EAC8CD",\'\')) = :brn'
        p_sql = {"cmp": cmp_c, "ym": yyyymm}
        if brn_f:
            p_sql["brn"] = brn_c
        rows = db.execute(
            text(f"""
                SELECT TRIM("EAC8CD") AS brn,
                       SUM(CASE WHEN TRIM("EASATP")='24' THEN COALESCE("EANAVA",0) ELSE 0 END) AS t_cash,
                       SUM(CASE WHEN TRIM("EASATP")='24' THEN COALESCE("EATUVA",0) ELSE 0 END) AS v_cash,
                       SUM(CASE WHEN TRIM("EASATP")<>'24' THEN COALESCE("EANAVA",0) ELSE 0 END) AS t_cred,
                       SUM(CASE WHEN TRIM("EASATP")<>'24' THEN COALESCE("EATUVA",0) ELSE 0 END) AS v_cred
                FROM iszdta."ASEAREPX"
                WHERE TRIM("EADYCD")=:cmp AND TRIM(COALESCE("EASATP",''))<>'99' AND TRIM("EASTAT")='A'
                  AND FLOOR(COALESCE("EAAADT",0)/100) = :ym {brn_f}
                GROUP BY TRIM("EAC8CD")
                ORDER BY TRIM("EAC8CD")
            """),
            p_sql,
        ).mappings().all()

        for r in rows:
            b = s(r["brn"])
            pfx = f"{b}03"
            existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "411", ddt6, "S")
            modes.append("พิมพ์ซ้ำ" if existing else "บันทึกใหม่")
            vouchers_spec = [
                (f(r["t_cash"]), f(r["v_cash"]), "050300", "810300", f"บันทึกขายค่าบริการเงินสด เดือน {my_lbl}"),
                (f(r["t_cred"]), f(r["v_cred"]), "050310", "810310", f"บันทึกขายค่าบริการเงินเชื่อ เดือน {my_lbl}"),
            ]
            v_idx = 0
            for tot, vat, a_ar, a_rev, nar in vouchers_spec:
                if round(tot, 2) == 0:
                    continue
                bef = round(tot - vat, 2)
                lines = [(a_ar, pfx, "D", tot), (a_rev, pfx, "C", bef), ("542000", pfx, "C", vat)]
                if preview:
                    dno_lbl = fmt_doc(existing[v_idx]) if v_idx < len(existing) else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="411", dno_label=dno_lbl, ddt6=ddt6, nar=nar, rvc="2333333", lines=lines))
                else:
                    dno = existing[v_idx] if v_idx < len(existing) else _next_gl_doc_no(db, yar2, cmp_c, b, mo, "411")
                    gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="411", dno=dno, ddt6=ddt6, vat="S", rvc="2333333", rno="", nar=nar, lines=lines, usr=user_id))
                v_idx += 1

    if not preview:
        db.commit()

    return {
        "preview": preview,
        "mode_label": " / ".join(sorted(set(modes))) if modes else "ปกติ",
        "gl_count": len(gl_vouchers),
        "ar_count": 0,
        "total_dr": round(sum(x["dr_amt"] for x in gl_vouchers), 2),
        "total_cr": round(sum(x["cr_amt"] for x in gl_vouchers), 2),
        "gl_vouchers": gl_vouchers,
        "ar_entries": [],
        "ap_entries": [],
    }


def _vendor_map(db: Session) -> Dict[Tuple[str, str], str]:
    rows = db.execute(
        text('SELECT TRIM("TYPVM5"), TRIM("VN1VM5"), TRIM("VN2VM5") FROM iszdta."BIKVM5" WHERE COALESCE(NULLIF(TRIM("STSVM5"),\'\'),\'A\')=\'A\'')
    ).fetchall()
    return {(s(r[0]), s(r[1])): s(r[2]) for r in rows}


def _resolve_vendor(vmap: Dict[Tuple[str, str], str], primary_typ: str, vcode: str, fallback: str) -> str:
    other_typ = "S" if primary_typ == "P" else "P"
    return vmap.get((primary_typ, vcode)) or vmap.get((other_typ, vcode)) or fallback


def _ymd8_to_ymd6(ymd8: int) -> int:
    if ymd8 <= 0:
        return 0
    return ymd8 % 1000000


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
) -> Dict[str, Any]:
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    ym = parse_mmyyyy(month_year)
    if not ym:
        raise HTTPException(status_code=400, detail="กรุณาระบุเดือน/ปี ให้ถูกต้อง (เช่น 01/2026 หรือ 01/69)")
    yr4, mo = ym
    yar2 = yr4 % 100
    yyyymm = yr4 * 100 + mo
    eom = month_end_day(yr4, mo)
    ddt6 = yar2 * 10000 + mo * 100 + eom
    my_lbl = f"{mo:02d}/{yar2:02d}"
    vmap = _vendor_map(db)

    ap_entries: List[Dict[str, Any]] = []
    gl_vouchers: List[Dict[str, Any]] = []
    modes: List[str] = []

    # 1. Parts AP -> BIKYM1 / BIKPV1 + optional GL 412/'P'
    if select in ("1", "ALL"):
        brn_f = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("B1CB09",\'\')) = :brn'
        p_sql: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
        if brn_f:
            p_sql["brn"] = brn_c
        rows = db.execute(
            text(f"""
                SELECT "B1CB09","B1INVN","B1INDT","B1TXNO","B1VEND","B1NAME","B1IDDT","B1RCDT",
                       "B1BAMT","B1VAMT","B1CGAB"
                FROM iszdta."LBPINACX"
                WHERE TRIM("B1DEPT")=:cmp AND TRIM("B1STAT")='A'
                  AND FLOOR(COALESCE("B1RCDT",0)/100) = :ym {brn_f}
                ORDER BY "B1CB09","B1VEND","B1RCDT","B1TXNO"
            """),
            p_sql,
        ).mappings().all()

        ym1_doc = f"S-{mo:02d}/{yr4}"
        by_branch: Dict[str, Dict[str, Any]] = {}
        by_branch_vendor: Dict[Tuple[str, str], Dict[str, Any]] = {}

        for r in rows:
            b = s(r["B1CB09"])
            vend_mirai = s(r["B1VEND"])
            wvend_ap = _resolve_vendor(vmap, "P", vend_mirai, "")
            wvend_gl = _resolve_vendor(vmap, "P", vend_mirai, "99905")
            bef, vat, tot = round(f(r["B1BAMT"]), 2), round(f(r["B1VAMT"]), 2), round(f(r["B1CGAB"]), 2)
            ap_entries.append({
                "section": "อะไหล่", "branch_code": b, "mirai_vendor": vend_mirai,
                "obss_vendor": wvend_ap or wvend_gl, "vendor_name": s(r["B1NAME"]),
                "doc_no": s(r["B1TXNO"]), "inv_date": fmt_ymd8(r["B1INDT"]),
                "ref_no": s(r["B1INVN"]), "rec_date": fmt_ymd8(r["B1RCDT"]),
                "before_vat": bef, "vat_amt": vat, "total_amt": tot,
            })
            gb = by_branch.setdefault(b, {"bef": 0.0, "vat": 0.0, "tot": 0.0, "rvc": wvend_gl, "rno": s(r["B1INVN"])})
            gb["bef"] += bef; gb["vat"] += vat; gb["tot"] += tot
            gv = by_branch_vendor.setdefault((b, wvend_ap), {"tot": 0.0, "indt": _ymd8_to_ymd6(i(r["B1INDT"])), "rcdt": _ymd8_to_ymd6(i(r["B1RCDT"])), "iddt": _ymd8_to_ymd6(i(r["B1IDDT"]))})
            gv["tot"] += tot

            if not preview and wvend_ap:
                chk_paid = db.execute(
                    text('SELECT 1 FROM iszdta."BIKYM1" WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c AND TRIM("BRNYM1")=:b AND TRIM("DCDYM1")=\'602\' AND TRIM("DNOYM1")=:dno AND (COALESCE("AMTYM1",0)<>COALESCE("BALYM1",0) OR COALESCE("AMTYM1",0)<>COALESCE("AVBYM1",0)) LIMIT 1'),
                    {"y": yar2, "c": cmp_c, "b": b, "dno": ym1_doc},
                ).fetchone()
                if not chk_paid:
                    ex_pv = db.execute(
                        text('SELECT 1 FROM iszdta."BIKPV1" WHERE COALESCE("YARPV1",0)=:y AND TRIM("CMPPV1")=:c AND TRIM("BRNPV1")=:b AND TRIM("VNOPV1")=:v AND TRIM("RCDPV1")=\'602\' AND TRIM("RNOPV1")=:rno AND COALESCE("RSQPV1",0)=1 LIMIT 1'),
                        {"y": yar2, "c": cmp_c, "b": b, "v": wvend_ap, "rno": s(r["B1TXNO"])},
                    ).fetchone()
                    if not ex_pv:
                        db.execute(
                            text("""
                                INSERT INTO iszdta."BIKPV1" (
                                    "STSPV1","YARPV1","CMPPV1","BRNPV1","DEPPV1","RCDPV1","RNOPV1","RSQPV1",
                                    "RDVPV1","VNOPV1","ORTPV1","SDTPV1","CRTPV1","TTPPV1","RDCPV1","RDTPV1",
                                    "DDTPV1","SHPPV1","SBNPV1","CYTPV1","CYRPV1","AC1PV1","AT1PV1","VAMPV1",
                                    "VTEPV1","VPCPV1","VATPV1","VUPPV1","PRTPV1","ABBPV1"
                                ) VALUES (
                                    'A',:y,:c,:b,'02','602',:rno,1,:rdv,:v,'P',:rcd,30,'C','412',:rcd,
                                    :iddt,:c,:b,'BHT',1,:tot,:bef,:vat,'1',7,:vflg,'N','N','MRI'
                                )
                            """),
                            {
                                "y": yar2, "c": cmp_c, "b": b, "rno": s(r["B1TXNO"])[:15],
                                "rdv": _ymd8_to_ymd6(i(r["B1INDT"])), "v": wvend_ap[:5],
                                "rcd": _ymd8_to_ymd6(i(r["B1RCDT"])), "iddt": _ymd8_to_ymd6(i(r["B1IDDT"])),
                                "tot": tot, "bef": round(tot - vat, 2), "vat": vat,
                                "vflg": "Y" if vat != 0 else "N",
                            },
                        )

        if not preview:
            for (b, wvend_ap), gv in by_branch_vendor.items():
                if not wvend_ap:
                    continue
                chk_paid = db.execute(
                    text('SELECT 1 FROM iszdta."BIKYM1" WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c AND TRIM("BRNYM1")=:b AND TRIM("DCDYM1")=\'602\' AND TRIM("DNOYM1")=:dno AND (COALESCE("AMTYM1",0)<>COALESCE("BALYM1",0) OR COALESCE("AMTYM1",0)<>COALESCE("AVBYM1",0)) LIMIT 1'),
                    {"y": yar2, "c": cmp_c, "b": b, "dno": ym1_doc},
                ).fetchone()
                if not chk_paid:
                    db.execute(
                        text('DELETE FROM iszdta."BIKYM1" WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c AND TRIM("BRNYM1")=:b AND TRIM("VNOYM1")=:v AND TRIM("DCDYM1")=\'602\' AND TRIM("DNOYM1")=:dno'),
                        {"y": yar2, "c": cmp_c, "b": b, "v": wvend_ap, "dno": ym1_doc},
                    )
                    tot_v = round(gv["tot"], 2)
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKYM1" (
                                "STSYM1","YARYM1","CMPYM1","BRNYM1","VNOYM1","DCDYM1","DNOYM1","SEQYM1",
                                "DEPYM1","IDTYM1","RDTYM1","DDTYM1","PRTYM1","PRCYM1","ATPYM1","CYTYM1","CYRYM1",
                                "FLGYM1","ABBYM1","ACYYM1","BCYYM1","AVCYM1","BALYM1","AMTYM1","AVBYM1"
                            ) VALUES (
                                'A',:y,:c,:b,:v,'602',:dno,0,'02',:idt,:rdt,:ddt,'Y','U','D','BHT',1,
                                'N','MRI',:tot,:tot,:tot,:tot,:tot,:tot
                            )
                        """),
                        {"y": yar2, "c": cmp_c, "b": b, "v": wvend_ap[:5], "dno": ym1_doc, "idt": gv["indt"], "rdt": gv["rcdt"], "ddt": gv["iddt"], "tot": tot_v},
                    )

        if update_gl:
            for b, gb in by_branch.items():
                if round(gb["bef"], 2) == 0:
                    continue
                pfx = f"{b}02"
                bef, vat, tot = round(gb["bef"], 2), round(gb["vat"], 2), round(gb["bef"] + gb["vat"], 2)
                lines = [
                    ("072200", pfx, "D", bef), ("912200", pfx, "C", bef), ("911200", pfx, "D", bef),
                    ("530200", pfx, "C", tot), ("541000", pfx, "D", vat),
                ]
                existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "412", ddt6, "P")
                modes.append("พิมพ์ซ้ำ" if existing else "บันทึกใหม่")
                nar = f"บันทึกซื้ออะไหล่ ประจำเดือน {my_lbl}"
                if preview:
                    dno_lbl = fmt_doc(existing[0]) if existing else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="412", dno_label=dno_lbl, ddt6=ddt6, nar=nar, rvc=gb["rvc"], lines=lines))
                else:
                    dno = existing[0] if existing else _next_gl_doc_no(db, yar2, cmp_c, b, mo, "412")
                    gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="412", dno=dno, ddt6=ddt6, vat="P", rvc=gb["rvc"], rno=gb["rno"], nar=nar, lines=lines, usr=user_id))


    # 2. Service AP -> BIKYM1 / BIKPV1 + optional GL 412/'S'
    if select in ("2", "ALL"):
        brn_f = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("DGC8CD",\'\')) = :brn'
        p_sql = {"cmp": cmp_c, "ym": yyyymm}
        if brn_f:
            p_sql["brn"] = brn_c
        rows = db.execute(
            text(f"""
                SELECT "DGC8CD","DGDCNO","DGINDT","DGRPNO","DGVEND","DGNAME","DGHEVA","DGA3VA","DGA0VA"
                FROM iszdta."ASDGREPX"
                WHERE TRIM("DGDYCD")=:cmp AND TRIM("DGSTAT")='A'
                  AND FLOOR(COALESCE("DGINDT",0)/100) = :ym {brn_f}
                ORDER BY "DGC8CD","DGVEND","DGINDT","DGDCNO"
            """),
            p_sql,
        ).mappings().all()

        by_branch_s: Dict[str, Dict[str, Any]] = {}
        for r in rows:
            b = s(r["DGC8CD"])
            vend_mirai = s(r["DGVEND"])
            wvend = _resolve_vendor(vmap, "S", vend_mirai, "99906")
            bef, vat, tot = round(f(r["DGHEVA"]), 2), round(f(r["DGA3VA"]), 2), round(f(r["DGA0VA"]), 2)
            rno_s = s(r["DGRPNO"]) or s(r["DGDCNO"])
            ap_entries.append({
                "section": "บริการ", "branch_code": b, "mirai_vendor": vend_mirai,
                "obss_vendor": wvend, "vendor_name": s(r["DGNAME"]),
                "doc_no": s(r["DGDCNO"]), "inv_date": fmt_ymd8(r["DGINDT"]),
                "ref_no": rno_s, "rec_date": fmt_ymd8(r["DGINDT"]),
                "before_vat": bef, "vat_amt": vat, "total_amt": tot,
            })
            gb = by_branch_s.setdefault(b, {"bef": 0.0, "vat": 0.0, "tot": 0.0, "rvc": wvend})
            gb["bef"] += bef; gb["vat"] += vat; gb["tot"] += tot

            if not preview:
                dt6 = _ymd8_to_ymd6(i(r["DGINDT"]))
                ex_ym = db.execute(
                    text('SELECT 1 FROM iszdta."BIKYM1" WHERE COALESCE("YARYM1",0)=:y AND TRIM("CMPYM1")=:c AND TRIM("BRNYM1")=:b AND TRIM("VNOYM1")=:v AND TRIM("DCDYM1")=\'602\' AND TRIM("DNOYM1")=:rno LIMIT 1'),
                    {"y": yar2, "c": cmp_c, "b": b, "v": wvend, "rno": rno_s},
                ).fetchone()
                if not ex_ym:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKYM1" (
                                "STSYM1","YARYM1","CMPYM1","BRNYM1","VNOYM1","DCDYM1","DNOYM1","SEQYM1",
                                "DEPYM1","IDTYM1","RDTYM1","DDTYM1","PRTYM1","PRCYM1","ATPYM1","CYTYM1","CYRYM1",
                                "FLGYM1","ABBYM1","ACYYM1","BCYYM1","AVCYM1","BALYM1","AMTYM1","AVBYM1"
                            ) VALUES (
                                'I',:y,:c,:b,:v,'602',:rno,0,'03',:dt,:dt,:dt,'Y','U','D','BHT',1,
                                'N','MXX',:tot,:tot,:tot,:tot,:tot,:tot
                            )
                        """),
                        {"y": yar2, "c": cmp_c, "b": b, "v": wvend[:5], "rno": rno_s[:15], "dt": dt6, "tot": tot},
                    )
                ex_pv = db.execute(
                    text('SELECT 1 FROM iszdta."BIKPV1" WHERE COALESCE("YARPV1",0)=:y AND TRIM("CMPPV1")=:c AND TRIM("BRNPV1")=:b AND TRIM("VNOPV1")=:v AND TRIM("RCDPV1")=\'600\' AND TRIM("RNOPV1")=:rno AND COALESCE("RSQPV1",0)=1 LIMIT 1'),
                    {"y": yar2, "c": cmp_c, "b": b, "v": wvend, "rno": rno_s},
                ).fetchone()
                if not ex_pv:
                    db.execute(
                        text("""
                            INSERT INTO iszdta."BIKPV1" (
                                "STSPV1","YARPV1","CMPPV1","BRNPV1","DEPPV1","RCDPV1","RNOPV1","RSQPV1",
                                "RDVPV1","VNOPV1","ORTPV1","SDTPV1","CRTPV1","TTPPV1","RDCPV1","RDTPV1",
                                "DDTPV1","SHPPV1","SBNPV1","CYTPV1","CYRPV1","AC1PV1","AT1PV1","VAMPV1",
                                "VTEPV1","VPCPV1","VATPV1","VUPPV1","PRTPV1","ABBPV1"
                            ) VALUES (
                                'A',:y,:c,:b,'03','600',:rno,1,:dt,:v,'P',:dt,30,'C','412',:dt,
                                :dt,:c,:b,'BHT',1,:tot,:tot,:vat,'1',7,:vflg,'N','N','MXX'
                            )
                        """),
                        {"y": yar2, "c": cmp_c, "b": b, "rno": rno_s[:15], "dt": dt6, "v": wvend[:5], "tot": tot, "vat": vat, "vflg": "Y" if vat != 0 else "N"},
                    )

        if update_gl:
            for b, gb in by_branch_s.items():
                if round(gb["tot"], 2) == 0:
                    continue
                pfx = f"{b}03"
                bef, vat, tot = round(gb["bef"], 2), round(gb["vat"], 2), round(gb["tot"], 2)
                lines = [("911300", pfx, "D", bef), ("093000", pfx, "D", vat), ("530300", pfx, "C", tot)]
                existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "412", ddt6, "S")
                modes.append("พิมพ์ซ้ำ" if existing else "บันทึกใหม่")
                nar = f"บันทึกสั่งจ้างงานนอก ประจำเดือน {my_lbl}"
                if preview:
                    dno_lbl = fmt_doc(existing[0]) if existing else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="412", dno_label=dno_lbl, ddt6=ddt6, nar=nar, rvc=gb["rvc"], lines=lines))
                else:
                    dno = existing[0] if existing else _next_gl_doc_no(db, yar2, cmp_c, b, mo, "412")
                    gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="412", dno=dno, ddt6=ddt6, vat="S", rvc=gb["rvc"], rno="", nar=nar, lines=lines, usr=user_id))

    if not preview:
        db.commit()

    return {
        "preview": preview,
        "mode_label": " / ".join(sorted(set(modes))) if modes else "ปกติ",
        "gl_count": len(gl_vouchers),
        "ap_count": len(ap_entries),
        "total_dr": round(sum(x["dr_amt"] for x in gl_vouchers), 2),
        "total_cr": round(sum(x["cr_amt"] for x in gl_vouchers), 2),
        "total_ap": round(sum(x["total_amt"] for x in ap_entries), 2),
        "gl_vouchers": gl_vouchers,
        "ar_entries": [],
        "ap_entries": ap_entries,
    }


def process_mrp140(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    month_year: str = "",
    preview: bool = True,
    user_id: str = "ADMIN",
) -> Dict[str, Any]:
    """MRP140: โอนต้นทุนสินค้าภายในให้ศูนย์บริการรายเดือน (ASEAREPD -> GL 413/'I')."""
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    ym = parse_mmyyyy(month_year)
    if not ym:
        raise HTTPException(status_code=400, detail="กรุณาระบุเดือน/ปี ให้ถูกต้อง (เช่น 01/2026 หรือ 01/69)")
    yr4, mo = ym
    yar2 = yr4 % 100
    yyyymm = yr4 * 100 + mo
    eom = month_end_day(yr4, mo)
    ddt6 = yar2 * 10000 + mo * 100 + eom
    my_lbl = f"{mo:02d}/{yar2:02d}"

    brn_f = "" if not brn_c or brn_c.upper() == "ALL" else ' AND TRIM(COALESCE("EDC8CD",\'\')) = :brn'
    p_sql: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
    if brn_f:
        p_sql["brn"] = brn_c

    rows = db.execute(
        text(f"""
            SELECT TRIM("EDC8CD") AS brn,
                   SUM(COALESCE("EDTOTP",0)) AS parts_cost,
                   SUM(COALESCE("EDTOTA",0)) AS mat_cost
            FROM iszdta."ASEAREPD"
            WHERE TRIM("EDDYCD")=:cmp AND FLOOR(COALESCE("EDAADT",0)/100) = :ym {brn_f}
            GROUP BY TRIM("EDC8CD")
            ORDER BY TRIM("EDC8CD")
        """),
        p_sql,
    ).fetchall()

    gl_vouchers: List[Dict[str, Any]] = []
    modes: List[str] = []
    for b, p_cst, m_cst in rows:
        existing = _find_existing_gl(db, yar2, cmp_c, b, mo, "413", ddt6, "I")
        is_reprint = len(existing) > 0
        modes.append("พิมพ์ซ้ำ" if is_reprint else "บันทึกใหม่")
        specs = [
            (f(p_cst), f"บันทึกโอนอะไหล่ให้ศูนย์บริการ เดือน {my_lbl}"),
            (f(m_cst), f"บันทึกโอนวัสดุให้ศูนย์บริการ เดือน {my_lbl}"),
        ]
        v_idx = 0
        for cst_raw, nar in specs:
            cst = round(cst_raw, 2)
            if cst == 0:
                continue
            lines = [
                ("911200", f"{b}03", "D", cst), ("911200", f"{b}02", "C", cst),
                ("912200", f"{b}02", "D", cst), ("072200", f"{b}02", "C", cst),
            ]
            if preview or is_reprint:
                dno_lbl = fmt_doc(existing[v_idx]) if v_idx < len(existing) else "(ใบสำคัญใหม่)"
                gl_vouchers.extend(_preview_lines(db, cmp_c=cmp_c, brn_c=b, dcd="413", dno_label=dno_lbl, ddt6=ddt6, nar=nar, rvc="", lines=lines))
            else:
                dno = _next_gl_doc_no(db, yar2, cmp_c, b, mo, "413")
                gl_vouchers.extend(_write_gl_voucher(db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="413", dno=dno, ddt6=ddt6, vat="I", rvc="", rno="", nar=nar, lines=lines, usr=user_id))
            v_idx += 1

    if not preview:
        db.commit()

    return {
        "preview": preview,
        "mode_label": " / ".join(sorted(set(modes))) if modes else "ปกติ",
        "gl_count": len(gl_vouchers),
        "total_dr": round(sum(x["dr_amt"] for x in gl_vouchers), 2),
        "total_cr": round(sum(x["cr_amt"] for x in gl_vouchers), 2),
        "gl_vouchers": gl_vouchers,
        "ar_entries": [],
        "ap_entries": [],
    }
