"""
MRP140 — Monthly Internal Transfer Cost Processing (AS/400 SERVSRC: MRP140).
- Reads ASEAREPD -> GL 413/'I' (2 vouchers per branch: parts + materials)
- Reprint mode: reads actual saved GSKGT1 rows (even when ASEAREPD is empty) and NEVER overwrites!
- MRP141 (External Inter-Branch Transfer) remains disabled (matches MRP140S DSPATR(ND)).
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.mrp_common import (
    find_existing_gl, find_existing_gl_branches, get_allowed_branch,
    get_prtf_meta, load_saved_gl_vouchers, month_period_bounds,
    preview_gl_lines, write_gl_voucher,
)
from app.api.service_center.service_common import (
    allocate_gl_doc_no, ebcdic_order_sql, f, parse_mmyyyy, s,
)


def process_mrp140(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    month_year: str = "",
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

    brn_f = ' AND TRIM(COALESCE("EDC8CD",\'\')) = :brn' if use_brn else ""
    p_sql: Dict[str, Any] = {"cmp": cmp_c, "ym": yyyymm}
    if use_brn:
        p_sql["brn"] = effective_brn

    src_rows = db.execute(
        text(f"""
            SELECT TRIM("EDC8CD") AS brn,
                   SUM(COALESCE("EDTOTP",0)) AS parts_cost,
                   SUM(COALESCE("EDTOTA",0)) AS mat_cost
            FROM iszdta."ASEAREPD"
            WHERE TRIM("EDDYCD")=:cmp AND FLOOR(COALESCE("EDAADT",0)/100) = :ym {brn_f}
            GROUP BY TRIM("EDC8CD")
            ORDER BY {ebcdic_order_sql('TRIM("EDC8CD")')}
        """),
        p_sql,
    ).fetchall()

    src_by_brn: Dict[str, Dict[str, float]] = {
        s(b): {"parts": f(pc), "mat": f(mc)} for b, pc, mc in src_rows if s(b)
    }

    # Include branches that already have saved GSKGT1 413/'I' rows (even if ASEAREPD is empty)
    if use_brn:
        existing_brns = [effective_brn] if find_existing_gl(db, yar2, cmp_c, effective_brn, mo, "413", ddt6, "I") else []
    else:
        existing_brns = find_existing_gl_branches(db, yar2, cmp_c, mo, "413", ddt6, "I")

    all_branches: List[str] = list(dict.fromkeys([*existing_brns, *src_by_brn.keys()]))

    gl_vouchers: List[Dict[str, Any]] = []
    modes: List[str] = []
    for b in all_branches:
        existing_docs = find_existing_gl(db, yar2, cmp_c, b, mo, "413", ddt6, "I")
        if existing_docs:
            # Reprint mode: read actual saved GSKGT1 rows and NEVER overwrite them
            modes.append("พิมพ์ซ้ำ")
            gl_vouchers.extend(load_saved_gl_vouchers(
                db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="413",
                ddt6=ddt6, vat="I", report_type=report_type,
            ))
            continue

        costs = src_by_brn.get(b)
        if not costs:
            continue
        specs = [
            (round(costs["parts"], 2), f"บันทึกโอนอะไหล่ให้ศูนย์บริการ เดือน {my_lbl}"),
            (round(costs["mat"], 2), f"บันทึกโอนวัสดุให้ศูนย์บริการ เดือน {my_lbl}"),
        ]
        if all(c == 0 for c, _ in specs):
            continue
        modes.append("บันทึกใหม่")
        for cst, nar in specs:
            if cst == 0:
                continue
            lines = [
                ("911200", f"{b}03", "D", cst), ("911200", f"{b}02", "C", cst),
                ("912200", f"{b}02", "D", cst), ("072200", f"{b}02", "C", cst),
            ]
            if preview:
                gl_vouchers.extend(preview_gl_lines(
                    db, cmp_c=cmp_c, brn_c=b, dcd="413", dno_label="(ใบสำคัญใหม่)",
                    ddt6=ddt6, nar=nar, rvc="", rno="", lines=lines, report_type=report_type,
                ))
            else:
                dno = allocate_gl_doc_no(db, yar2, cmp_c, b, mo, "413")
                gl_vouchers.extend(write_gl_voucher(
                    db, yar2=yar2, cmp_c=cmp_c, brn_c=b, prd=mo, dcd="413", dno=dno,
                    ddt6=ddt6, vat="I", rvc="", rno="", nar=nar,
                    lines=lines, usr=user_id, report_type=report_type,
                ))

    if not preview:
        db.commit()

    total_dr = round(sum(x["dr_amt"] for x in gl_vouchers), 2)
    total_cr = round(sum(x["cr_amt"] for x in gl_vouchers), 2)
    is_balanced = abs(total_dr - total_cr) < 0.005
    mode_lbl = " / ".join(sorted(set(modes))) if modes else "ปกติ"
    meta = get_prtf_meta(
        db, cmp_c, brn_c or "ALL", "413", period_from, period_to, mode_lbl,
        is_balanced=is_balanced, report_type=report_type,
    )
    return {
        **meta,
        "preview": preview,
        "mode_label": mode_lbl,
        "gl_count": len(gl_vouchers),
        "total_dr": total_dr,
        "total_cr": total_cr,
        "gl_vouchers": gl_vouchers,
        "ar_entries": [],
        "ap_entries": [],
    }
