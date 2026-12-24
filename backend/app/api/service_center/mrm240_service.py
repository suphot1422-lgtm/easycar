"""
MRM240 Service — เจ้าหนี้ค่าบริการ (Maintain Monthly A/P Voucher - Service)
Table: iszdta.ASDGREPX (DGDOCD='602', NO GL 411 lock).
Filters by DGINDT (วันที่ใบแจ้งหนี้). Keeps DGDCNO and DGRPNO strictly separate.
Always populates DGEYNB = 2-digit month of DGINDT for downstream MRP132.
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
        "year": i(r["DGEXNB"]),
        "seq": i(r["DGINSQ"]) or 1,
        "company_code": s(r["DGDYCD"]),
        "branch_code": s(r["DGC8CD"]),
        "doc_no": s(r["DGDCNO"]),
        "doc_date": fmt_ymd8(r["DGINDT"]),
        "party_code": s(r["DGVEND"]),
        "party_name": s(r["DGNAME"]),
        "ref_no": s(r["DGRPNO"]),  # Do NOT fallback-mask blank DGRPNO with DGDCNO
        "rec_date": fmt_ymd8(r["DGRCDT"]),
        "before_vat": round(f(r["DGHEVA"]), 2),
        "vat_amt": round(f(r["DGA3VA"]), 2),
        "total_amt": round(f(r["DGA0VA"]), 2),
        "cost_amt": 0.0,
        "parts_cost": 0.0,
        "acc_cost": 0.0,
        "sale_type": "1",
        "status": s(r["sts"]) or "A",
    }


def list_mrm240(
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

    d1 = parse_optional_ymd8(date_from, "วันที่ใบแจ้งหนี้ (เริ่มต้น)")
    d2 = parse_optional_ymd8(date_to, "วันที่ใบแจ้งหนี้ (สิ้นสุด)") if date_to else d1

    where: List[str] = ['1=1']
    params: Dict[str, Any] = {"limit": limit}
    if cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("DGDYCD",\'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("DGC8CD",\'\')) = :brn')
        params["brn"] = brn_c
    if d1 is not None:
        where.append('COALESCE("DGINDT",0) >= :d1')
        params["d1"] = d1
    if d2 is not None:
        where.append('COALESCE("DGINDT",0) <= :d2')
        params["d2"] = d2
    if sts_f != "ALL":
        where.append('COALESCE(NULLIF(TRIM("DGSTAT"),\'\'),\'A\') = :sts')
        params["sts"] = sts_f

    order_doc = ebcdic_order_sql('"DGDCNO"')
    rows = db.execute(
        text(f"""
            SELECT "DGEXNB","DGINSQ","DGDYCD","DGC8CD","DGDOCD","DGDCNO","DGINDT",
                   "DGVEND","DGNAME","DGRPNO","DGRCDT","DGHEVA","DGA3VA","DGA0VA",
                   COALESCE(NULLIF(TRIM("DGSTAT"),''),'A') AS sts
            FROM iszdta."ASDGREPX"
            WHERE {' AND '.join(where)}
            ORDER BY "DGINDT" ASC, {order_doc}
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


def lookup_mrm240(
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
            SELECT "DGEXNB","DGINSQ","DGDYCD","DGC8CD","DGDOCD","DGDCNO","DGINDT",
                   "DGVEND","DGNAME","DGRPNO","DGRCDT","DGHEVA","DGA3VA","DGA0VA",
                   COALESCE(NULLIF(TRIM("DGSTAT"),''),'A') AS sts
            FROM iszdta."ASDGREPX"
            WHERE COALESCE("DGEXNB",0) = :y
              AND TRIM(COALESCE("DGDYCD",'')) = :c
              AND TRIM(COALESCE("DGC8CD",'')) = :b
              AND TRIM(COALESCE("DGDOCD",'')) = :dcd
              AND TRIM(COALESCE("DGDCNO",'')) = :dno
            ORDER BY COALESCE("DGINSQ", 1) ASC
            LIMIT 1
        """),
        {"y": y2, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": dno},
    ).mappings().first()
    if not row:
        return {"found": False, "item": None}
    return {"found": True, "item": _row_to_item(row)}


def save_mrm240(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c, brn_c = validate_company_branch(db, payload.get("company_code", ""), payload.get("branch_code", ""))
    doc_no = s(payload.get("doc_no"))[:15]
    if not doc_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบกำกับภาษี")

    inv_dt = parse_required_ymd8(payload.get("doc_date"), "วันที่ใบแจ้งหนี้")
    rec_dt = parse_required_ymd8(payload.get("rec_date"), "วันที่รับเอกสาร")
    yar2 = (inv_dt // 10000) % 100
    mon2 = (inv_dt // 100) % 100  # CRITICAL: DGEYNB required by MRP132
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
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบสั่งซ่อม")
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
            SELECT "DGEXNB","DGINSQ","DGDCNO"
            FROM iszdta."ASDGREPX"
            WHERE COALESCE("DGEXNB",0) = :y
              AND TRIM(COALESCE("DGDYCD",'')) = :c
              AND TRIM(COALESCE("DGC8CD",'')) = :b
              AND TRIM(COALESCE("DGDOCD",'')) = :dcd
              AND TRIM(COALESCE("DGDCNO",'')) = :dno
        """
        p: Dict[str, Any] = {"y": y_val, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": d_no}
        if sq is not None:
            sql += ' AND COALESCE("DGINSQ",1) = :sq'
            p["sq"] = sq
        return db.execute(text(sql + ' ORDER BY COALESCE("DGINSQ",1) ASC LIMIT 1'), p).mappings().first()

    target_existing = _find_by_key(yar2, doc_no, None)
    orig_row = None
    if mode == "update":
        oy = normalize_year2(orig_year) if orig_year is not None else yar2
        orig_row = _find_by_key(oy, orig_doc_no, orig_seq)
        if not orig_row:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารเดิมที่ต้องการแก้ไข")
        key_changed = (yar2 != i(orig_row["DGEXNB"]) or doc_no != s(orig_row["DGDCNO"]))
        if key_changed and target_existing:
            raise HTTPException(status_code=409, detail=f"พบเลขที่ใบกำกับภาษี {doc_no} ในปี {yar2:02d} อยู่แล้ว")
    elif mode == "create":
        if target_existing:
            raise HTTPException(status_code=409, detail=f"พบเลขที่ใบกำกับภาษี {doc_no} ในปี {yar2:02d} อยู่แล้ว กรุณาใช้โหมดแก้ไข")
    else:
        orig_row = target_existing

    vals: Dict[str, Any] = {
        "y": yar2, "m": mon2, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": doc_no, "sts": sts,
        "dt": inv_dt, "rdt": rec_dt, "pc": party_code, "pn": party_name,
        "bef": bef, "vat": vat, "tot": tot, "ref": ref_no, "usr": usr, "prdt": prdt, "tim": tim,
    }
    if orig_row:
        seq_out = i(orig_row["DGINSQ"]) or 1
        vals.update({"oy": i(orig_row["DGEXNB"]), "od": s(orig_row["DGDCNO"]), "osq": seq_out})
        db.execute(
            text("""
                UPDATE iszdta."ASDGREPX"
                SET "DGSTAT"=:sts,"DGEXNB"=:y,"DGEYNB"=:m,"DGDCNO"=:dno,"DGINDT"=:dt,
                    "DGVEND"=:pc,"DGNAME"=:pn,"DGRPNO"=:ref,
                    "DGHEVA"=:bef,"DGA3VA"=:vat,"DGA0VA"=:tot,"DGRCDT"=:rdt,
                    "DGUSER"=:usr,"DGPRDT"=:prdt,"DGTIME"=:tim
                WHERE COALESCE("DGEXNB",0)=:oy AND TRIM(COALESCE("DGDYCD",''))=:c
                  AND TRIM(COALESCE("DGC8CD",''))=:b AND TRIM(COALESCE("DGDOCD",''))=:dcd
                  AND TRIM(COALESCE("DGDCNO",''))=:od AND COALESCE("DGINSQ",1)=:osq
            """),
            vals,
        )
    else:
        seq_out = 1
        db.execute(
            text("""
                INSERT INTO iszdta."ASDGREPX" (
                    "DGSTAT","DGEXNB","DGEYNB","DGDYCD","DGC8CD","DGINSQ","DGDOCD","DGDCNO",
                    "DGINDT","DGRPNO","DGVEND","DGNAME","DGHEVA","DGA3VA","DGA0VA",
                    "DGRCDT","DGUSER","DGPRDT","DGTIME"
                ) VALUES (
                    :sts,:y,:m,:c,:b,1,:dcd,:dno,:dt,:ref,:pc,:pn,:bef,:vat,:tot,:rdt,:usr,:prdt,:tim
                )
            """),
            vals,
        )
    db.commit()
    return {
        "ok": True, "doc_no": doc_no, "year": yar2, "month": mon2, "seq": seq_out,
        "company_code": cmp_c, "branch_code": brn_c, "total_amt": tot, "status": sts,
    }
