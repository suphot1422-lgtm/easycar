"""
Service layer for RPM240C — Red Plate Cheque Clearing by Due Date
(BIKYM5 '175', BIKRT7 '175', BIKNB1 '991', GSKGT1/GSKGMM '991').
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.red_plates.red_common import (
    ddmmyy_to_yymmdd,
    f,
    fmt_doc,
    i,
    insert_dual_gl,
    load_bikcde_map,
    load_customer_cache,
    lookup_gskac1,
    next_biknb1_doc_no,
    s,
    validate_yymmdd,
    void_dual_gl,
    yymmdd_to_ddmmyy,
)


def _parse_month_yymm(raw: Optional[str]) -> Optional[int]:
    """Parse 'MM/YY', 'MM/YYYY', 'DD/MM/YY', 'YYYY-MM-DD', or 'YYMM' into YYMM integer."""
    if not raw or not str(raw).strip():
        return None
    t = str(raw).strip()
    if "/" in t:
        parts = [p.strip() for p in t.split("/")]
        if len(parts) == 2 and all(p.isdigit() for p in parts):
            mm, yr = int(parts[0]), int(parts[1])
            if yr >= 2400:
                yr -= 543
            if 1 <= mm <= 12:
                return (yr % 100) * 100 + mm
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            ymd = ddmmyy_to_yymmdd(t)
            return ymd // 100 if ymd else None
    if "-" in t:
        ymd = ddmmyy_to_yymmdd(t)
        return ymd // 100 if ymd else None
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 4:
        p1, p2 = int(digits[0:2]), int(digits[2:4])
        if 1 <= p1 <= 12 and p2 >= 15:
            return p2 * 100 + p1
        if 1 <= p2 <= 12:
            return p1 * 100 + p2
    ymd = ddmmyy_to_yymmdd(t)
    return ymd // 100 if ymd else None


def list_pending_cheques(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    bank_code: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """List pending cheques from BIKYM5 where PRTYM5='Y' and STS!='I'."""
    bk_map = load_bikcde_map(db, "BK")
    resolve_cust = load_customer_cache(db)

    conds = [
        'TRIM(COALESCE("DCDYM5", \'\')) = \'175\'',
        'TRIM(COALESCE("PRTYM5", \'\')) = \'Y\'',
        'COALESCE(TRIM("STSYM5"), \'\') != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPYM5") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNYM5") = :brn')
        params["brn"] = s(branch_code)
    if bank_code and bank_code.upper() not in ("ALL", ""):
        conds.append('TRIM(COALESCE("BNKYM5", \'\')) = :bnk')
        params["bnk"] = s(bank_code)

    rows = db.execute(text(f"""
        SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
               TRIM(COALESCE("DCDYM5", '')), "DNOYM5", COALESCE("SEQYM5", 1),
               "IDTYM5", "CDTYM5", TRIM(COALESCE("BNKYM5", '')),
               TRIM(COALESCE("NTEYM5", '')), TRIM(COALESCE("NTYYM5", '')),
               TRIM(COALESCE("CNOYM5", '')), TRIM(COALESCE("SERYM5", '')),
               COALESCE("AMTYM5", 0)
        FROM iszdta."BIKYM5"
        WHERE {" AND ".join(conds)}
        ORDER BY "CDTYM5" ASC, TRIM(COALESCE("BNKYM5", '')) ASC,
                 TRIM(COALESCE("NTEYM5", '')) ASC, "DNOYM5" ASC
    """), params).fetchall()

    q = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        yar, cmp_c, brn_c, dcd, dno, seq = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5])
        idt, cdt, bnk, nte, nty = i(r[6]), i(r[7]), s(r[8]), s(r[9]), s(r[10])
        cno, ser, amt = s(r[11]), s(r[12]), round(f(r[13]), 2)
        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        bname = bk_map.get(bnk, {}).get("tnm", bnk)
        item = {
            "yar": yar,
            "company_code": cmp_c,
            "branch_code": brn_c,
            "doc_code": dcd,
            "doc_no": fmt_doc(dno),
            "doc_no_num": dno,
            "seq_no": seq,
            "doc_date": yymmdd_to_ddmmyy(idt),
            "cheque_date": yymmdd_to_ddmmyy(cdt),
            "cheque_date_num": cdt,
            "bank_code": bnk,
            "bank_name": bname,
            "cheque_no": nte,
            "nty_code": nty,
            "customer_code": cno,
            "customer_name": cust_nm,
            "chassis_no": ser,
            "amount": amt,
            "status_label": "รอหักบัญชี",
        }
        if q:
            hay = " ".join(
                str(item[k]) for k in (
                    "cheque_no", "doc_no", "customer_code", "customer_name",
                    "chassis_no", "bank_code", "bank_name"
                )
            ).lower()
            if q not in hay:
                continue
        items.append(item)

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(it["amount"] for it in items), 2),
    }


def _load_gl_991_and_rt7_maps(db: Session) -> Tuple[
    Dict[Tuple[int, str, str, str, int, str], Tuple[int, int, int, int]],
    Dict[Tuple[int, str, str, str, int], Tuple[int, int]],
]:
    """Build GSKGT1('991') map and BIKRT7 fallback map for cleared cheques."""
    gl_map: Dict[Tuple[int, str, str, str, int, str], Tuple[int, int, int, int]] = {}
    for r in db.execute(text("""
        SELECT "YARGT1", "PRDGT1", TRIM(COALESCE("CMPGT1", '')), TRIM(COALESCE("BRNGT1", '')),
               TRIM(COALESCE("RCDGT1", '')), TRIM(COALESCE("RNOGT1", '')),
               TRIM(COALESCE("RVCGT1", '')), "DNOGT1", "DDTGT1"
        FROM iszdta."GSKGT1"
        WHERE TRIM(COALESCE("DCDGT1", '')) = '991'
          AND TRIM(COALESCE("RCDGT1", '')) = '175'
          AND COALESCE(TRIM("STSGT1"), '') != 'I'
        ORDER BY "SEQGT1" ASC
    """)).fetchall():
        rno_int = i(r[5])
        key = (i(r[0]), s(r[2]), s(r[3]), s(r[4]), rno_int, s(r[6]))
        if key not in gl_map:
            gl_map[key] = (i(r[7]), i(r[8]), i(r[0]), i(r[1]))

    rt7_map: Dict[Tuple[int, str, str, str, int], Tuple[int, int]] = {}
    for r in db.execute(text("""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               TRIM(COALESCE("DCDRT7", '')), "DNORT7", COALESCE("RGDRT7", 0), "IDTRT7"
        FROM iszdta."BIKRT7"
        WHERE TRIM(COALESCE("DCDRT7", '')) = '175'
          AND COALESCE("SEQRT7", 1) = 1
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
    """)).fetchall():
        rt7_map[(i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]))] = (i(r[5]), i(r[6]))

    return gl_map, rt7_map


def _parse_filter_ymd(raw: Optional[str]) -> Optional[int]:
    if not raw or not str(raw).strip():
        return None
    t = str(raw).strip()
    if "/" in t or "-" in t:
        return ddmmyy_to_yymmdd(t)
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        yy, mm, dd = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        if 15 <= yy <= 49 and 1 <= mm <= 12 and 1 <= dd <= 31:
            return int(digits)
    return ddmmyy_to_yymmdd(t)


def list_cleared_cheques(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    bank_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    cheque_date: Optional[str] = None,
    month_year: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    action_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """List cleared cheques from BIKYM5 (DCD='175', PRTYM5!='Y') enriched with GSKGT1('991') & BIKRT7."""
    bk_map = load_bikcde_map(db, "BK")
    resolve_cust = load_customer_cache(db)
    gl_map, rt7_map = _load_gl_991_and_rt7_maps(db)

    st_f = s(status_filter).upper() or "ALL"
    act_f = s(action_filter).upper() or "ALL"
    conds = [
        'TRIM(COALESCE("DCDYM5", \'\')) = \'175\'',
        'TRIM(COALESCE("PRTYM5", \'\')) != \'Y\'',
    ]
    if st_f in ("ACTIVE", "A", "CLEARED"):
        conds.append('COALESCE(TRIM("STSYM5"), \'\') != \'I\'')
    elif st_f in ("CANCELLED", "I"):
        conds.append('TRIM(COALESCE("STSYM5", \'\')) = \'I\'')

    params: Dict[str, Any] = {}
    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPYM5") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNYM5") = :brn')
        params["brn"] = s(branch_code)
    if bank_code and bank_code.upper() not in ("ALL", ""):
        conds.append('TRIM(COALESCE("BNKYM5", \'\')) = :bnk')
        params["bnk"] = s(bank_code)

    f_ymd = _parse_filter_ymd(date_from)
    t_ymd = _parse_filter_ymd(date_to)
    if f_ymd or t_ymd:
        if f_ymd:
            conds.append('COALESCE(NULLIF("DDTYM5", 0), "CDTYM5") >= :f_ymd')
            params["f_ymd"] = f_ymd
        if t_ymd:
            conds.append('COALESCE(NULLIF("DDTYM5", 0), "CDTYM5") <= :t_ymd')
            params["t_ymd"] = t_ymd
    else:
        target_yymm = _parse_month_yymm(month_year or cheque_date)
        if target_yymm is not None:
            conds.append('FLOOR("CDTYM5" / 100) = :yymm')
            params["yymm"] = target_yymm

    rows = db.execute(text(f"""
        SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
               TRIM(COALESCE("DCDYM5", '')), "DNOYM5", COALESCE("SEQYM5", 1),
               "IDTYM5", "CDTYM5", "DDTYM5", TRIM(COALESCE("BNKYM5", '')),
               TRIM(COALESCE("NTEYM5", '')), TRIM(COALESCE("NTYYM5", '')),
               TRIM(COALESCE("CNOYM5", '')), TRIM(COALESCE("SERYM5", '')),
               COALESCE("AMTYM5", 0), COALESCE(TRIM("STSYM5"), '')
        FROM iszdta."BIKYM5"
        WHERE {" AND ".join(conds)}
        ORDER BY COALESCE(NULLIF("DDTYM5", 0), "CDTYM5") DESC,
                 TRIM(COALESCE("BNKYM5", '')) ASC, "DNOYM5" DESC
    """), params).fetchall()

    q = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        yar, cmp_c, brn_c, dcd, dno, seq = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5])
        idt, cdt, ddt = i(r[6]), i(r[7]), i(r[8])
        bnk, nte, nty = s(r[9]), s(r[10]), s(r[11])
        cno, ser, amt, raw_sts = s(r[12]), s(r[13]), round(f(r[14]), 2), s(r[15])
        is_active = raw_sts != "I"
        is_cancellable = is_active
        if act_f in ("CANCELLABLE", "EDITABLE") and not is_cancellable:
            continue
        if act_f == "VIEW_ONLY" and is_cancellable:
            continue

        gl_hit = (
            gl_map.get((yar, cmp_c, brn_c, dcd, dno, cno))
            or gl_map.get((yar + 1, cmp_c, brn_c, dcd, dno, cno))
        )
        rt7_hit = rt7_map.get((yar, cmp_c, brn_c, dcd, dno))

        gl_dno = gl_hit[0] if gl_hit else (rt7_hit[0] if rt7_hit else 0)
        gl_ddt = gl_hit[1] if gl_hit else (ddt or (rt7_hit[1] if rt7_hit else 0))
        gl_yar = gl_hit[2] if gl_hit else (gl_ddt // 10000 if gl_ddt > 0 else yar)
        gl_prd = gl_hit[3] if gl_hit else ((gl_ddt // 100) % 100 if gl_ddt > 0 else 0)
        clr_ymd = ddt or gl_ddt or (rt7_hit[1] if rt7_hit else 0)

        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        bname = bk_map.get(bnk, {}).get("tnm", bnk)
        item = {
            "yar": yar,
            "company_code": cmp_c,
            "branch_code": brn_c,
            "doc_code": dcd,
            "doc_no": fmt_doc(dno),
            "doc_no_num": dno,
            "seq_no": seq,
            "doc_date": yymmdd_to_ddmmyy(idt),
            "cheque_date": yymmdd_to_ddmmyy(cdt),
            "cheque_date_num": cdt,
            "clear_date": yymmdd_to_ddmmyy(clr_ymd),
            "clear_date_num": clr_ymd,
            "bank_code": bnk,
            "bank_name": bname,
            "cheque_no": nte,
            "nty_code": nty,
            "customer_code": cno,
            "customer_name": cust_nm,
            "chassis_no": ser,
            "amount": amt,
            "gl_doc_no": fmt_doc(gl_dno) if gl_dno > 0 else "",
            "gl_doc_no_num": gl_dno,
            "gl_doc_date": yymmdd_to_ddmmyy(gl_ddt),
            "gl_doc_date_ymd": gl_ddt,
            "gl_yar": gl_yar,
            "gl_prd": gl_prd,
            "status_flag": "A" if is_active else "I",
            "status_text": "ปกติ" if is_active else "ยกเลิก",
            "status_label": "ปกติ" if is_active else "ยกเลิก",
            "is_cancellable": is_cancellable,
        }
        if q:
            hay = " ".join(
                str(item[k]) for k in (
                    "cheque_no", "doc_no", "gl_doc_no", "customer_code",
                    "customer_name", "chassis_no", "bank_code", "bank_name"
                )
            ).lower()
            if q not in hay:
                continue
        items.append(item)

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(it["amount"] for it in items), 2),
    }


def get_cleared_cheque_detail(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    seq: int = 1,
) -> Dict[str, Any]:
    """Return detail + GSKGT1('991') GL lines for a cleared cheque (BIKYM5 DCD='175')."""
    row = db.execute(text("""
        SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
               TRIM(COALESCE("DCDYM5", '')), "DNOYM5", COALESCE("SEQYM5", 1),
               "IDTYM5", "CDTYM5", "DDTYM5", TRIM(COALESCE("BNKYM5", '')),
               TRIM(COALESCE("NTEYM5", '')), TRIM(COALESCE("NTYYM5", '')),
               TRIM(COALESCE("PAYYM5", '')), TRIM(COALESCE("CNOYM5", '')),
               TRIM(COALESCE("SERYM5", '')), COALESCE("AMTYM5", 0),
               COALESCE(TRIM("STSYM5"), ''), TRIM(COALESCE("PRTYM5", ''))
        FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM(COALESCE("DCDYM5", '')) = '175' AND "DNOYM5" = :dno
          AND COALESCE("SEQYM5", 1) = :seq
        LIMIT 1
    """), {"yar": yar, "cmp": s(cmp_c), "brn": s(brn_c), "dno": dno, "seq": seq}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเช็คเลขที่เอกสาร {fmt_doc(dno)}")

    bk_map = load_bikcde_map(db, "BK")
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    resolve_cust = load_customer_cache(db)
    cmp_val, brn_val = s(row[1]), s(row[2])
    company_name = cm_map.get(cmp_val, {}).get("tnm", cmp_val) or cmp_val
    branch_name = (
        bn_map.get(f"{cmp_val}{brn_val}", {}).get("tnm")
        or bn_map.get(f"99{brn_val}", {}).get("tnm")
        or brn_val
    )

    dcd, idt, cdt, ddt = s(row[3]), i(row[6]), i(row[7]), i(row[8])
    bnk, nte, nty, pay = s(row[9]), s(row[10]), s(row[11]), s(row[12])
    cno, ser, amt, raw_sts, prt_flag = s(row[13]), s(row[14]), round(f(row[15]), 2), s(row[16]), s(row[17])
    is_active = raw_sts != "I"
    is_cleared = prt_flag != "Y"

    gl_hit = db.execute(text("""
        SELECT "DNOGT1", "DDTGT1", "YARGT1", "PRDGT1"
        FROM iszdta."GSKGT1"
        WHERE "YARGT1" IN (:yar, :yar_next)
          AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
          AND TRIM(COALESCE("DCDGT1", '')) = '991'
          AND TRIM(COALESCE("RCDGT1", '')) = :dcd
          AND (
              LPAD(TRIM(COALESCE("RNOGT1", '')), 6, '0') = :rno_fmt
              OR TRIM(COALESCE("RNOGT1", '')) = :rno_raw
          )
          AND TRIM(COALESCE("RVCGT1", '')) = :rvc
          AND COALESCE(TRIM("STSGT1"), '') != 'I'
        ORDER BY "YARGT1" DESC, "SEQGT1" ASC LIMIT 1
    """), {
        "yar": yar, "yar_next": yar + 1,
        "cmp": s(row[1]), "brn": s(row[2]), "dcd": dcd,
        "rno_fmt": fmt_doc(dno), "rno_raw": str(dno), "rvc": cno,
    }).fetchone()

    rt7_hit = db.execute(text("""
        SELECT COALESCE("RGDRT7", 0), "IDTRT7" FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND TRIM("DCDRT7") = :dcd AND "DNORT7" = :dno AND COALESCE("SEQRT7", 1) = 1
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
        LIMIT 1
    """), {"yar": yar, "cmp": s(row[1]), "brn": s(row[2]), "dcd": dcd, "dno": dno}).fetchone()

    gl_dno = i(gl_hit[0]) if gl_hit else (i(rt7_hit[0]) if rt7_hit else 0)
    gl_ddt = i(gl_hit[1]) if gl_hit else (ddt or (i(rt7_hit[1]) if rt7_hit else 0))
    gl_yar = i(gl_hit[2]) if gl_hit else (gl_ddt // 10000 if gl_ddt > 0 else yar)
    gl_prd = i(gl_hit[3]) if gl_hit else ((gl_ddt // 100) % 100 if gl_ddt > 0 else 0)

    gl_lines: List[Dict[str, Any]] = []
    if gl_dno > 0 and 1 <= gl_prd <= 12:
        g_rows = db.execute(text("""
            SELECT "SEQGT1", TRIM(COALESCE("PFXGT1", '')),
                   TRIM(COALESCE("AGPGT1", '')) || TRIM(COALESCE("ASGGT1", '')) ||
                   TRIM(COALESCE("ATPGT1", '')) || TRIM(COALESCE("ARNGT1", '')),
                   TRIM(COALESCE("DCRGT1", '')), COALESCE("AMTGT1", 0),
                   TRIM(COALESCE("NARGT1", '')), COALESCE(TRIM("STSGT1"), '')
            FROM iszdta."GSKGT1"
            WHERE "YARGT1" = :yar AND "PRDGT1" = :prd
              AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND TRIM(COALESCE("DCDGT1", '')) = '991' AND "DNOGT1" = :dno
            ORDER BY "SEQGT1" ASC
        """), {"yar": gl_yar, "prd": gl_prd, "cmp": s(row[1]), "brn": s(row[2]), "dno": gl_dno}).fetchall()
        for g in g_rows:
            acct = s(g[2])
            dcr = s(g[3]).upper()
            gamt = round(f(g[4]), 2)
            ac_info = lookup_gskac1(db, cmp_val, acct)
            acct_name = (
                (ac_info.get("thai_name") or ac_info.get("eng_name") or "")
                if isinstance(ac_info, dict)
                else s(ac_info)
            )
            gl_lines.append({
                "seq": i(g[0]),
                "prefix": s(g[1]),
                "acct_code": acct,
                "acct_name": acct_name,
                "dcr": dcr,
                "debit_amount": gamt if dcr == "D" else 0.0,
                "credit_amount": gamt if dcr == "C" else 0.0,
                "narration": s(g[5]),
                "status": "I" if s(g[6]) == "I" else "A",
            })

    clr_ymd = ddt or gl_ddt or (i(rt7_hit[1]) if rt7_hit else 0)
    return {
        "yar": yar,
        "company_code": cmp_val,
        "company_name": company_name,
        "branch_code": brn_val,
        "branch_name": branch_name,
        "doc_code": dcd,
        "doc_no": fmt_doc(dno),
        "doc_no_num": dno,
        "seq_no": i(row[5]),
        "doc_date": yymmdd_to_ddmmyy(idt),
        "cheque_date": yymmdd_to_ddmmyy(cdt),
        "clear_date": yymmdd_to_ddmmyy(clr_ymd),
        "bank_code": bnk,
        "bank_name": bk_map.get(bnk, {}).get("tnm", bnk),
        "cheque_no": nte,
        "nty_code": nty,
        "pay_in_type": pay or "L",
        "customer_code": cno,
        "customer_name": resolve_cust(cno, s(row[2])).get("name", "") or cno,
        "chassis_no": ser,
        "amount": amt,
        "gl_doc_no": fmt_doc(gl_dno) if gl_dno > 0 else "",
        "gl_doc_no_num": gl_dno,
        "gl_doc_date": yymmdd_to_ddmmyy(gl_ddt),
        "gl_doc_date_ymd": gl_ddt,
        "gl_yar": gl_yar,
        "gl_prd": gl_prd,
        "status_flag": "A" if is_active else "I",
        "status_text": "ปกติ" if is_active else "ยกเลิก",
        "is_cancellable": is_active and is_cleared,
        "gl_lines": gl_lines,
    }


def _lock_ym5_row(db: Session, item: Dict[str, Any]) -> Any:
    yar = i(item.get("yar"))
    cmp_c = s(item.get("company_code"))
    brn_c = s(item.get("branch_code"))
    dcd = s(item.get("doc_code") or "175")
    if dcd != "175":
        raise HTTPException(status_code=400, detail="รองรับเฉพาะเอกสารเช็คเบิกทดรองป้ายแดง (175) เท่านั้น")
    dno = i(item.get("doc_no_num") or item.get("doc_no"))
    seq = i(item.get("seq_no") or 1)
    row = db.execute(text("""
        SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
               TRIM(COALESCE("DCDYM5", '')), "DNOYM5", COALESCE("SEQYM5", 1),
               TRIM(COALESCE("PRTYM5", '')), TRIM(COALESCE("CNOYM5", '')),
               "IDTYM5", "CDTYM5", "DDTYM5", TRIM(COALESCE("BNKYM5", '')),
               TRIM(COALESCE("NTEYM5", '')), TRIM(COALESCE("NTYYM5", '')),
               TRIM(COALESCE("PAYYM5", '')), TRIM(COALESCE("CYTYM5", 'BHT')),
               COALESCE("CYRYM5", 1), TRIM(COALESCE("ATPYM5", 'C')),
               COALESCE("AMTYM5", 0), COALESCE(TRIM("STSYM5"), '')
        FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM("DCDYM5") = :dcd AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = :seq
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq}).fetchone()
    if not row or s(row[19]) == "I":
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเช็คเลขที่เอกสาร {fmt_doc(dno)}")
    return row


def clear_cheques_batch(
    db: Session,
    *,
    clear_date: str,
    selected_items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Batch clear pending cheques: BIKYM5, BIKNB1('991'), GSKGT1/GSKGMM, BIKRT7."""
    clear_ymd = ddmmyy_to_yymmdd(clear_date)
    if not validate_yymmdd(clear_ymd):
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่หักบัญชีที่ถูกต้อง (รูปแบบ วว/ดด/ปป)")
    if not selected_items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเช็คอย่างน้อย 1 รายการ")

    clear_yy = clear_ymd // 10000
    clear_mm = (clear_ymd // 100) % 100
    resolve_cust = load_customer_cache(db)
    gl_doc_nos: List[str] = []
    cleared_items: List[Dict[str, Any]] = []
    total_amt = 0.0

    for item in selected_items:
        row = _lock_ym5_row(db, item)
        yar, cmp_c, brn_c, dcd, dno, seq = i(row[0]), s(row[1]), s(row[2]), s(row[3]), i(row[4]), i(row[5])
        if s(row[6]) != "Y":
            raise HTTPException(status_code=400, detail=f"เช็คเลขที่เอกสาร {fmt_doc(dno)} ถูกหักบัญชีไปแล้ว")

        cno, idt, cdt = s(row[7]), i(row[8]), i(row[9])
        bnk, nte, nty, pay = s(row[11]), s(row[12]), s(row[13]), s(row[14])
        cyt, cyr, atp, amt = s(row[15]) or "BHT", f(row[16]) or 1.0, s(row[17]) or "C", round(f(row[18]), 2)

        db.execute(text("""
            UPDATE iszdta."BIKYM5"
            SET "PRTYM5" = 'N', "PRCYM5" = 'P', "CQPYM5" = 'P',
                "CQSYM5" = 'P', "DDTYM5" = :clr_ymd, "FLGYM5" = 'N'
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = :dcd AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = :seq
        """), {"clr_ymd": clear_ymd, "yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq})

        gl_dno = 0
        if amt != 0:
            gl_dno = next_biknb1_doc_no(db, clear_yy, cmp_c, brn_c, "991", clear_mm, commit_increment=True)
            cust_info = resolve_cust(cno, brn_c)
            cust_nm = cust_info.get("short_name") or cust_info.get("name") or cno
            nar = f"จ่ายชำระหนี้ {cust_nm}"
            pfx = f"{brn_c}00"
            cr_acct = "021310 " if bnk == "SCB" else "021211 "
            for seq_gl, acct, dcr in ((1, "028000 ", "D"), (2, cr_acct, "C")):
                insert_dual_gl(
                    db, yar=clear_yy, cmp_code=cmp_c, brn_code=brn_c, prd=clear_mm,
                    dcd="991", dno=gl_dno, seq=seq_gl, ddt=clear_ymd, pfx=pfx,
                    acct_code=acct, dcr=dcr, amt=amt, nar=nar,
                    rvc=cno, rcd=dcd, rno=fmt_doc(dno), rsq=0, rdt=idt, chq=nte,
                )
            gl_doc_nos.append(fmt_doc(gl_dno))

        rt7_exists = db.execute(text("""
            SELECT COUNT(*) FROM iszdta."BIKRT7"
            WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
              AND TRIM("DCDRT7") = :dcd AND "DNORT7" = :dno AND COALESCE("SEQRT7", 1) = 1
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno}).scalar() or 0

        rt7_params = {
            "yar": yar, "cmp": cmp_c[:2], "brn": brn_c[:2], "cno": cno[:7],
            "idt": clear_ymd, "dcd": dcd[:3], "dno": dno, "cyt": cyt[:3], "cyr": cyr,
            "atp": atp[:1], "amt": amt, "ddt": cdt, "pin": pay[:1], "bak": bnk[:3],
            "nte": nte[:8], "nty": nty[:1], "rgd": gl_dno,
        }
        if rt7_exists > 0:
            db.execute(text("""
                UPDATE iszdta."BIKRT7"
                SET "STSRT7"='A',"CNORT7"=:cno,"REGRT7"='',"RGNRT7"=0,"PRVRT7"='',"RORRT7"=0,
                    "DEPRT7"='01',"PTPRT7"='C',"IDTRT7"=:idt,"CYTRT7"=:cyt,"CYRRT7"=:cyr,
                    "TYPRT7"='',"ATPRT7"=:atp,"CATRT7"=:amt,"AMTRT7"=:amt,"CTPRT7"='',
                    "DDTRT7"=:ddt,"PINRT7"=:pin,"BAKRT7"=:bak,"NOTRT7"=:nte,"NTYRT7"=:nty,
                    "TGLRT7"='Y',"TCFRT7"='Y',"RGCRT7"='991',"RGDRT7"=:rgd,"RGSRT7"=0
                WHERE "YARRT7"=:yar AND TRIM("CMPRT7")=:cmp AND TRIM("BRNRT7")=:brn
                  AND TRIM("DCDRT7")=:dcd AND "DNORT7"=:dno AND COALESCE("SEQRT7", 1)=1
            """), rt7_params)
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKRT7" (
                    "STSRT7","YARRT7","CMPRT7","BRNRT7","CNORT7","REGRT7","RGNRT7","PRVRT7",
                    "RORRT7","DEPRT7","PTPRT7","IDTRT7","DCDRT7","DNORT7","SEQRT7","CYTRT7",
                    "CYRRT7","TYPRT7","ATPRT7","CATRT7","AMTRT7","CTPRT7","DDTRT7","PINRT7",
                    "BAKRT7","NOTRT7","NTYRT7","TGLRT7","TCFRT7","RGCRT7","RGDRT7","RGSRT7"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:cno,'',0,'',
                    0,'01','C',:idt,:dcd,:dno,1,:cyt,
                    :cyr,'',:atp,:amt,:amt,'',:ddt,:pin,
                    :bak,:nte,:nty,'Y','Y','991',:rgd,0
                )
            """), rt7_params)

        cleared_items.append({
            "doc_no": fmt_doc(dno),
            "cheque_no": nte,
            "gl_doc_no": fmt_doc(gl_dno) if gl_dno > 0 else "",
            "amount": amt,
        })
        total_amt = round(total_amt + amt, 2)

    db.commit()
    return {
        "success": True,
        "cleared_count": len(selected_items),
        "gl_doc_nos": gl_doc_nos,
        "cleared_items": cleared_items,
        "total_amount": total_amt,
        "message": f"บันทึกหักบัญชีเช็คจำนวน {len(selected_items)} ฉบับ สำเร็จเรียบร้อยแล้ว",
    }


def cancel_clear_cheques_batch(
    db: Session,
    *,
    selected_items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Cancel cleared cheques: revert BIKYM5 to 'Y'/'U', void BIKRT7 & GSKGT1/GSKGMM ('991')."""
    if not selected_items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเช็คที่ต้องการยกเลิกอย่างน้อย 1 รายการ")

    total_amt = 0.0
    for item in selected_items:
        row = _lock_ym5_row(db, item)
        yar, cmp_c, brn_c, dcd, dno, seq = i(row[0]), s(row[1]), s(row[2]), s(row[3]), i(row[4]), i(row[5])
        if s(row[6]) == "Y":
            raise HTTPException(status_code=400, detail=f"เช็คเลขที่เอกสาร {fmt_doc(dno)} ยังไม่ได้หักบัญชี")

        cno = s(row[7])
        ddt_ym5 = i(row[10])
        amt = round(f(row[18]), 2)

        db.execute(text("""
            UPDATE iszdta."BIKYM5"
            SET "PRTYM5" = 'Y', "PRCYM5" = 'U', "CQPYM5" = 'U',
                "CQSYM5" = 'O', "DDTYM5" = 0, "FLGYM5" = 'N'
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = :dcd AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = :seq
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq})

        rt7_info = db.execute(text("""
            SELECT COALESCE("RGDRT7", 0), "IDTRT7" FROM iszdta."BIKRT7"
            WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
              AND TRIM("DCDRT7") = :dcd AND "DNORT7" = :dno AND COALESCE("SEQRT7", 1) = 1
              AND COALESCE(TRIM("STSRT7"), '') != 'I'
            LIMIT 1
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno}).fetchone()

        db.execute(text("""
            UPDATE iszdta."BIKRT7" SET "STSRT7" = 'I'
            WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
              AND TRIM("DCDRT7") = :dcd AND "DNORT7" = :dno AND COALESCE("SEQRT7", 1) = 1
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno})

        gl_dno = i(item.get("gl_doc_no_num"))
        gl_yy = i(item.get("gl_yar"))
        gl_mm = i(item.get("gl_prd"))
        if gl_dno <= 0 or gl_mm <= 0:
            gl_row = db.execute(text("""
                SELECT "DNOGT1", "YARGT1", "PRDGT1" FROM iszdta."GSKGT1"
                WHERE "YARGT1" IN (:yar, :yar_next)
                  AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
                  AND TRIM(COALESCE("DCDGT1", '')) = '991'
                  AND TRIM(COALESCE("RCDGT1", '')) = :dcd
                  AND (
                      LPAD(TRIM(COALESCE("RNOGT1", '')), 6, '0') = :rno_fmt
                      OR TRIM(COALESCE("RNOGT1", '')) = :rno_raw
                  )
                  AND TRIM(COALESCE("RVCGT1", '')) = :rvc
                  AND COALESCE(TRIM("STSGT1"), '') != 'I'
                ORDER BY "YARGT1" DESC LIMIT 1
            """), {
                "yar": yar,
                "yar_next": yar + 1,
                "cmp": cmp_c,
                "brn": brn_c,
                "dcd": dcd,
                "rno_fmt": fmt_doc(dno),
                "rno_raw": str(dno),
                "rvc": cno,
            }).fetchone()
            if gl_row:
                gl_dno, gl_yy, gl_mm = i(gl_row[0]), i(gl_row[1]), i(gl_row[2])
            elif rt7_info and i(rt7_info[0]) > 0:
                gl_dno = i(rt7_info[0])
                dt_ref = i(item.get("gl_doc_date_ymd")) or i(rt7_info[1]) or ddt_ym5
                if dt_ref > 0:
                    gl_yy, gl_mm = dt_ref // 10000, (dt_ref // 100) % 100

        if gl_dno > 0 and 1 <= gl_mm <= 12:
            void_dual_gl(
                db, yar=gl_yy, cmp_code=cmp_c, brn_code=brn_c, prd=gl_mm, dcd="991", dno=gl_dno
            )
        total_amt = round(total_amt + amt, 2)

    db.commit()
    return {
        "success": True,
        "cancelled_count": len(selected_items),
        "total_amount": total_amt,
        "message": f"ยกเลิกการหักบัญชีเช็คจำนวน {len(selected_items)} ฉบับ คืนสถานะรอหักบัญชีสำเร็จ",
    }
