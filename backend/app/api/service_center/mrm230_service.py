"""
MRM230 Service — เจ้าหนี้ค่าอะไหล่ (Maintain Monthly A/P Voucher - Parts)
Table: iszdta.LBPINACX (B1DOCD='602', NO GL 411 lock).
Filters by B1RCDT (วันที่รับเอกสาร); writes both B1RCDT and B1IDDT.
"""
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.mirai_voucher_common import (
    audit_stamps,
    build_summary,
    filter_items_by_search,
    normalize_status_filter,
    normalize_status_value,
    normalize_year2,
    parse_optional_ymd8,
    parse_required_ymd8,
    resolve_save_mode,
    safe_opt_int,
    validate_company_branch,
    validate_num_11_2,
    validate_num_9_2,
)
from app.api.service_center.service_common import (
    ebcdic_order_sql,
    f,
    fmt_ymd8,
    i,
    s,
)

DOC_CODE = "602"


def _row_to_item(r: Any) -> Dict[str, Any]:
    return {
        "year": i(r["B1YEAR"]),
        "seq": i(r["B1INSQ"]) or 1,
        "company_code": s(r["B1DEPT"]),
        "branch_code": s(r["B1CB09"]),
        "doc_no": s(r["B1INVN"]),
        "doc_date": fmt_ymd8(r["B1INDT"]),
        "party_code": s(r["B1VEND"]),
        "party_name": s(r["B1NAME"]),
        "ref_no": s(r["B1TXNO"]),
        "rec_date": fmt_ymd8(r["B1RCDT"]),
        "before_vat": round(f(r["B1BAMT"]), 2),
        "vat_amt": round(f(r["B1VAMT"]), 2),
        "total_amt": round(f(r["B1CGAB"]), 2),
        "cost_amt": 0.0,
        "parts_cost": 0.0,
        "acc_cost": 0.0,
        "sale_type": "1",
        "status": s(r["sts"]) or "A",
    }


def list_mrm230(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: str = "00",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: str = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
) -> Dict[str, Any]:
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    sts_f = normalize_status_filter(status)

    d1 = parse_optional_ymd8(date_from, "วันที่รับเอกสาร (เริ่มต้น)")
    d2 = parse_optional_ymd8(date_to, "วันที่รับเอกสาร (สิ้นสุด)") if date_to else d1

    where: List[str] = ['1=1']
    params: Dict[str, Any] = {"limit": limit}
    if cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("B1DEPT",\'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("B1CB09",\'\')) = :brn')
        params["brn"] = brn_c
    if d1 is not None:
        where.append('COALESCE("B1RCDT",0) >= :d1')
        params["d1"] = d1
    if d2 is not None:
        where.append('COALESCE("B1RCDT",0) <= :d2')
        params["d2"] = d2
    if sts_f != "ALL":
        where.append('COALESCE(NULLIF(TRIM("B1STAT"),\'\'),\'A\') = :sts')
        params["sts"] = sts_f

    order_doc = ebcdic_order_sql('"B1INVN"')
    rows = db.execute(
        text(f"""
            SELECT "B1YEAR","B1INSQ","B1DEPT","B1CB09","B1DOCD","B1INVN","B1INDT",
                   "B1VEND","B1NAME","B1TXNO","B1RCDT","B1BAMT","B1VAMT","B1CGAB",
                   COALESCE(NULLIF(TRIM("B1STAT"),''),'A') AS sts
            FROM iszdta."LBPINACX"
            WHERE {' AND '.join(where)}
            ORDER BY "B1RCDT" ASC, {order_doc}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items = filter_items_by_search([_row_to_item(r) for r in rows], search)
    return {
        "total": len(items),
        "is_gl_locked": False,
        "summary": build_summary(items),
        "items": items,
    }


def lookup_mrm230(
    db: Session,
    year: int,
    company_code: str,
    branch_code: str,
    doc_no: str,
) -> Dict[str, Any]:
    y2 = normalize_year2(year)
    cmp_c, brn_c, dno = s(company_code), s(branch_code), s(doc_no)
    if not cmp_c or not brn_c or not dno:
        return {"found": False, "item": None}
    row = db.execute(
        text("""
            SELECT "B1YEAR","B1INSQ","B1DEPT","B1CB09","B1DOCD","B1INVN","B1INDT",
                   "B1VEND","B1NAME","B1TXNO","B1RCDT","B1BAMT","B1VAMT","B1CGAB",
                   COALESCE(NULLIF(TRIM("B1STAT"),''),'A') AS sts
            FROM iszdta."LBPINACX"
            WHERE COALESCE("B1YEAR",0) = :y
              AND TRIM(COALESCE("B1DEPT",'')) = :c
              AND TRIM(COALESCE("B1CB09",'')) = :b
              AND TRIM(COALESCE("B1DOCD",'')) = :dcd
              AND TRIM(COALESCE("B1INVN",'')) = :dno
            ORDER BY COALESCE("B1INSQ", 1) ASC
            LIMIT 1
        """),
        {"y": y2, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": dno},
    ).mappings().first()
    if not row:
        return {"found": False, "item": None}
    return {"found": True, "item": _row_to_item(row)}


def save_mrm230(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c, brn_c = validate_company_branch(db, payload.get("company_code", ""), payload.get("branch_code", ""))
    doc_no = s(payload.get("doc_no"))[:15]
    if not doc_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบกำกับภาษี")

    inv_dt = parse_required_ymd8(payload.get("doc_date"), "วันที่ใบกำกับภาษี")
    rec_dt = parse_required_ymd8(payload.get("rec_date"), "วันที่รับเอกสาร")
    yar2 = (rec_dt // 10000) % 100
    sts = normalize_status_value(payload.get("status"))

    party_code = s(payload.get("party_code"))[:10]
    party_name = s(payload.get("party_name"))[:60]
    ref_no = s(payload.get("ref_no"))[:15]
    bef = validate_num_11_2(payload.get("before_vat"), "ยอดเงินก่อนภาษี")
    if not party_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้จำหน่าย")
    if not party_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อผู้จำหน่าย")
    if not ref_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบแจ้งหนี้อ้างอิง")
    if bef == 0:
        raise HTTPException(status_code=400, detail="ยอดเงินก่อนภาษีต้องไม่เท่ากับศูนย์")

    vat = validate_num_9_2(payload.get("vat_amt"), "ภาษีมูลค่าเพิ่ม")
    tot = validate_num_9_2(round(bef + vat, 2), "ยอดรวมทั้งสิ้น")
    usr, prdt, tim = audit_stamps(payload)

    mode = resolve_save_mode(payload)
    orig_year = safe_opt_int(payload.get("orig_year"))
    orig_seq = safe_opt_int(payload.get("orig_seq"))
    orig_doc_no = s(payload.get("orig_doc_no"))[:15] or doc_no

    def _find_by_key(y_val: int, d_no: str, sq: Optional[int]):
        sql = """
            SELECT "B1YEAR","B1INSQ","B1INVN"
            FROM iszdta."LBPINACX"
            WHERE COALESCE("B1YEAR",0) = :y
              AND TRIM(COALESCE("B1DEPT",'')) = :c
              AND TRIM(COALESCE("B1CB09",'')) = :b
              AND TRIM(COALESCE("B1DOCD",'')) = :dcd
              AND TRIM(COALESCE("B1INVN",'')) = :dno
        """
        p: Dict[str, Any] = {"y": y_val, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": d_no}
        if sq is not None:
            sql += ' AND COALESCE("B1INSQ",1) = :sq'
            p["sq"] = sq
        return db.execute(text(sql + ' ORDER BY COALESCE("B1INSQ",1) ASC LIMIT 1'), p).mappings().first()

    target_existing = _find_by_key(yar2, doc_no, None)
    orig_row = None
    if mode == "update":
        oy = normalize_year2(orig_year) if orig_year is not None else yar2
        orig_row = _find_by_key(oy, orig_doc_no, orig_seq)
        if not orig_row:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารเดิมที่ต้องการแก้ไข")
        key_changed = (yar2 != i(orig_row["B1YEAR"]) or doc_no != s(orig_row["B1INVN"]))
        if key_changed and target_existing:
            raise HTTPException(status_code=409, detail=f"พบเลขที่ใบกำกับภาษี {doc_no} ในปี {yar2:02d} อยู่แล้ว")
    elif mode == "create":
        if target_existing:
            raise HTTPException(status_code=409, detail=f"พบเลขที่ใบกำกับภาษี {doc_no} ในปี {yar2:02d} อยู่แล้ว กรุณาใช้โหมดแก้ไข")
    else:
        orig_row = target_existing

    vals: Dict[str, Any] = {
        "y": yar2, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": doc_no, "sts": sts,
        "dt": inv_dt, "rdt": rec_dt, "pc": party_code, "pn": party_name,
        "bef": bef, "vat": vat, "tot": tot, "ref": ref_no, "usr": usr, "prdt": prdt, "tim": tim,
    }
    if orig_row:
        seq_out = i(orig_row["B1INSQ"]) or 1
        vals.update({"oy": i(orig_row["B1YEAR"]), "od": s(orig_row["B1INVN"]), "osq": seq_out})
        db.execute(
            text("""
                UPDATE iszdta."LBPINACX"
                SET "B1STAT"=:sts,"B1YEAR"=:y,"B1INVN"=:dno,"B1INDT"=:dt,"B1VEND"=:pc,"B1NAME"=:pn,
                    "B1BAMT"=:bef,"B1VAMT"=:vat,"B1CGAB"=:tot,"B1TXNO"=:ref,
                    "B1RCDT"=:rdt,"B1IDDT"=:rdt,"B1USER"=:usr,"B1PRDT"=:prdt,"B1TIME"=:tim
                WHERE COALESCE("B1YEAR",0)=:oy AND TRIM(COALESCE("B1DEPT",''))=:c
                  AND TRIM(COALESCE("B1CB09",''))=:b AND TRIM(COALESCE("B1DOCD",''))=:dcd
                  AND TRIM(COALESCE("B1INVN",''))=:od AND COALESCE("B1INSQ",1)=:osq
            """),
            vals,
        )
    else:
        seq_out = 1
        db.execute(
            text("""
                INSERT INTO iszdta."LBPINACX" (
                    "B1STAT","B1YEAR","B1DEPT","B1CB09","B1DOCD","B1INVN","B1INSQ",
                    "B1INDT","B1TXNO","B1VEND","B1NAME","B1IDDT","B1BAMT","B1VAMT",
                    "B1CGAB","B1RCDT","B1USER","B1PRDT","B1TIME"
                ) VALUES (
                    :sts,:y,:c,:b,:dcd,:dno,1,:dt,:ref,:pc,:pn,:rdt,:bef,:vat,:tot,:rdt,:usr,:prdt,:tim
                )
            """),
            vals,
        )
    db.commit()
    return {
        "ok": True, "doc_no": doc_no, "year": yar2, "seq": seq_out,
        "company_code": cmp_c, "branch_code": brn_c, "total_amt": tot, "status": sts,
    }
