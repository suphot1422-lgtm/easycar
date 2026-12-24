"""
MRP120 Suite — Monthly A/R Processing (AS/400 SERVSRC: MRP120, MRP121).
- MRP120: Parts Monthly A/R (LCPSDHMX, CJSATP<>'99') -> GL 411/'P' + BIKCDE XX/411 VA1CDE (DDMMYY)
- MRP121: Service Monthly A/R (ASEAREPX, EASATP<>'99') -> GL 411/'S' (BEFAMT = TOTAMT - VATAMT)
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.mrp_common import (
    find_existing_gl_headers, get_allowed_branch, get_prtf_meta,
    match_existing_gl_doc_no, month_period_bounds, preview_gl_lines, write_gl_voucher,
)
from app.api.service_center.service_common import (
    allocate_gl_doc_no, ebcdic_order_sql, f, fmt_doc,
    parse_mmyyyy, s, today_dmy6,
)


def process_mrp120(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    month_year: str = "",
    select: str = "ALL",   # 1=อะไหล่, 2=บริการ, ALL=ทั้งหมด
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

    gl_vouchers: List[Dict[str, Any]] = []
    modes: List[str] = []
    updated_lock_date = False

    # 1. MRP120: Parts Monthly A/R -> GL 411 / VAT='P'
    if select in ("1", "ALL"):
        brn_f = ' AND TRIM(COALESCE("CJBRCD",\'\')) = :brn' if use_brn else ""
        p_sql: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
        if use_brn:
            p_sql["brn"] = effective_brn
        src_rows = db.execute(
            text(f"""
                SELECT TRIM("CJBRCD") AS brn, TRIM(COALESCE("CJSATP",'')) AS satp,
                       COALESCE("CJXAMT",0) AS xamt, COALESCE("CJVAMT",0) AS vamt,
                       COALESCE("CJTOTN",0) AS totn, COALESCE("CJTOTC",0) AS totc,
                       TRIM(COALESCE("CJINVN",'')) AS invn
                FROM iszdta."LCPSDHMX"
                WHERE TRIM("CJDEPT")=:cmp AND TRIM(COALESCE("CJSATP",''))<>'99' AND TRIM("CJSTAT")='A'
                  AND FLOOR(COALESCE("CJDNDT",0)/100) = :ym {brn_f}
                ORDER BY {ebcdic_order_sql('"CJBRCD"')}, "CJDNDT", "CJDNNO"
            """),
            p_sql,
        ).fetchall()

        by_brn: Dict[str, Dict[str, Any]] = {}
        for b_raw, satp_raw, xamt, vamt, totn, totc, invn in src_rows:
            b, satp = s(b_raw), s(satp_raw)
            g = by_brn.setdefault(b, {
                "b_cash": 0.0, "v_cash": 0.0, "t_cash": 0.0, "c_cash": 0.0,
                "b_cred": 0.0, "v_cred": 0.0, "t_cred": 0.0, "c_cred": 0.0,
                "last_inv": "",
            })
            if satp == "24":
                g["b_cash"] += f(xamt); g["v_cash"] += f(vamt)
                g["t_cash"] += f(totn); g["c_cash"] += f(totc)
            elif satp == "25":
                g["b_cred"] += f(xamt); g["v_cred"] += f(vamt)
                g["t_cred"] += f(totn); g["c_cred"] += f(totc)
            if s(invn):
                g["last_inv"] = s(invn)  # last CJINVN per branch

        for b, r in by_brn.items():
            pfx = f"{b}02"
            headers = find_existing_gl_headers(db, yar2, cmp_c, b, mo, "411", ddt6, "P")
            vouchers_spec = [
                (r["t_cash"], r["b_cash"], r["v_cash"], r["c_cash"], "2222222", "050200", "810200",
                 f"บันทึกขายอะไหล่เงินสด เดือน {my_lbl}", "บันทึกขายอะไหล่เงินสด"),
                (r["t_cred"], r["b_cred"], r["v_cred"], r["c_cred"], "2992299", "050210", "810210",
                 f"บันทึกขายอะไหล่เงินเชื่อ เดือน {my_lbl}", "บันทึกขายอะไหล่เงินเชื่อ"),
            ]
            for tot, bef, vat, cst, rvc, a_ar, a_rev, nar, match_nar in vouchers_spec:
                if round(tot, 2) == 0:
                    continue
                matched_dno = match_existing_gl_doc_no(headers, nar_contains=match_nar, account_code=a_ar, rvc=rvc)
                modes.append("พิมพ์ซ้ำ" if matched_dno else "บันทึกใหม่")
                lines = [
                    (a_ar, pfx, "D", tot), (a_rev, pfx, "C", bef), ("542000", pfx, "C", vat),
                    ("912200", pfx, "D", cst), ("072200", pfx, "C", cst),
                ]
                if preview:
                    dno_lbl = fmt_doc(matched_dno) if matched_dno else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(preview_gl_lines(
                        db, cmp_c=cmp_c, brn_c=b, dcd="411", dno_label=dno_lbl, ddt6=ddt6,
                        nar=nar, rvc=rvc, rno=r["last_inv"], lines=lines, report_type=report_type,
                    ))
                else:
                    dno = matched_dno if matched_dno else allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "411")
                    gl_vouchers.extend(write_gl_voucher(
                        db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="411", dno=dno,
                        ddt6=ddt6, vat="P", rvc=rvc, rno=r["last_inv"], nar=nar,
                        lines=lines, usr=user_id, report_type=report_type,
                    ))
                    # Update lock date in DDMMYY format (today_dmy6) ONLY on new 411/'P' posting
                    if not matched_dno and not updated_lock_date:
                        db.execute(
                            text("""
                                UPDATE iszdta."BIKCDE"
                                SET "VA1CDE" = :dt
                                WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='XX' AND TRIM("CNOCDE")='411'
                            """),
                            {"dt": today_dmy6()},
                        )
                        updated_lock_date = True

    # 2. MRP121: Service Monthly A/R -> GL 411 / VAT='S' (BEFAMT = TOTAMT - VATAMT)
    if select in ("2", "ALL"):
        brn_f = ' AND TRIM(COALESCE("EAC8CD",\'\')) = :brn' if use_brn else ""
        p_sql = {"cmp": cmp_c, "ym": yyyymm}
        if use_brn:
            p_sql["brn"] = effective_brn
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
                ORDER BY {ebcdic_order_sql('TRIM("EAC8CD")')}
            """),
            p_sql,
        ).mappings().all()

        for r in rows:
            b = s(r["brn"])
            pfx = f"{b}03"
            headers = find_existing_gl_headers(db, yar2, cmp_c, b, mo, "411", ddt6, "S")
            vouchers_spec = [
                (f(r["t_cash"]), f(r["v_cash"]), "050300", "810300",
                 f"บันทึกขายค่าบริการเงินสด เดือน {my_lbl}", "บันทึกขายค่าบริการเงินสด"),
                (f(r["t_cred"]), f(r["v_cred"]), "050310", "810310",
                 f"บันทึกขายค่าบริการเงินเชื่อ เดือน {my_lbl}", "บันทึกขายค่าบริการเงินเชื่อ"),
            ]
            for tot, vat, a_ar, a_rev, nar, match_nar in vouchers_spec:
                if round(tot, 2) == 0:
                    continue
                bef = round(tot - vat, 2)
                matched_dno = match_existing_gl_doc_no(headers, nar_contains=match_nar, account_code=a_ar)
                modes.append("พิมพ์ซ้ำ" if matched_dno else "บันทึกใหม่")
                lines = [(a_ar, pfx, "D", tot), (a_rev, pfx, "C", bef), ("542000", pfx, "C", vat)]
                if preview:
                    dno_lbl = fmt_doc(matched_dno) if matched_dno else "(ใบสำคัญใหม่)"
                    gl_vouchers.extend(preview_gl_lines(
                        db, cmp_c=cmp_c, brn_c=b, dcd="411", dno_label=dno_lbl, ddt6=ddt6,
                        nar=nar, rvc="2333333", rno="", lines=lines, report_type=report_type,
                    ))
                else:
                    dno = matched_dno if matched_dno else allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "411")
                    gl_vouchers.extend(write_gl_voucher(
                        db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="411", dno=dno,
                        ddt6=ddt6, vat="S", rvc="2333333", rno="", nar=nar,
                        lines=lines, usr=user_id, report_type=report_type,
                    ))

    if not preview:
        db.commit()

    total_dr = round(sum(x["dr_amt"] for x in gl_vouchers), 2)
    total_cr = round(sum(x["cr_amt"] for x in gl_vouchers), 2)
    is_balanced = abs(total_dr - total_cr) < 0.005
    mode_lbl = " / ".join(sorted(set(modes))) if modes else "ปกติ"
    meta = get_prtf_meta(
        db, cmp_c, brn_c or "ALL", "411", period_from, period_to, mode_lbl,
        is_balanced=is_balanced, report_type=report_type,
    )
    return {
        **meta,
        "preview": preview,
        "mode_label": mode_lbl,
        "gl_count": len(gl_vouchers),
        "ar_count": 0,
        "total_dr": total_dr,
        "total_cr": total_cr,
        "gl_vouchers": gl_vouchers,
        "ar_entries": [],
        "ap_entries": [],
    }
