"""
MRM220 Service — รับเงินค่าบริการ (Maintain Daily Received Voucher - Service)
Table: iszdta.ASEAREPX (EADOCD='171', GL Lock 411/'S').
"""
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.mirai_voucher_common import (
    audit_stamps,
    build_summary,
    filter_items_by_search,
    gl_lock_for_filter,
    gl_lock_for_ymd8,
    normalize_status_filter,
    normalize_status_value,
    normalize_year2,
    parse_optional_ymd8,
    parse_required_ymd8,
    resolve_save_mode,
    safe_opt_int,
    validate_company_branch,
    validate_num_11_2,
)
from app.api.service_center.service_common import (
    ebcdic_order_sql,
    f,
    fmt_ymd8,
    i,
    s,
)

DOC_CODE = "171"
VAT_FLAG = "S"


def _row_to_item(r: Any) -> Dict[str, Any]:
    return {
        "year": i(r["EAYEAR"]),
        "seq": i(r["EADSEQ"]) or 1,
        "company_code": s(r["EADYCD"]),
        "branch_code": s(r["EAC8CD"]),
        "doc_no": s(r["EADNNO"]),
        "doc_date": fmt_ymd8(r["EAAADT"]),
        "party_code": s(r["EACUST"]),
        "party_name": s(r["EACNAM"]),
        "ref_no": s(r["EAINVN"]),
        "rec_date": fmt_ymd8(r["EAAADT"]),
        "before_vat": round(f(r["EANCVA"]), 2),
        "vat_amt": round(f(r["EATUVA"]), 2),
        "total_amt": round(f(r["EANAVA"]), 2),
        "cost_amt": 0.0,
        "parts_cost": round(f(r["EATOTP"]), 2),
        "acc_cost": round(f(r["EATOTA"]), 2),
        "sale_type": "1" if s(r["EASATP"]) == "24" else "2",
        "status": s(r["sts"]) or "A",
    }


def list_mrm220(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: str = "00",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    sale_type: str = "1",
    status: str = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
) -> Dict[str, Any]:
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code)
    satp = "24" if s(sale_type) != "2" else "25"
    sts_f = normalize_status_filter(status)

    d1 = parse_optional_ymd8(date_from, "วันที่รับเงิน (เริ่มต้น)")
    d2 = parse_optional_ymd8(date_to, "วันที่รับเงิน (สิ้นสุด)") if date_to else d1
    is_locked = gl_lock_for_filter(db, cmp_c, brn_c, date_from, VAT_FLAG)

    where = ['TRIM(COALESCE("EASATP",\'\')) = :satp']
    params: Dict[str, Any] = {"satp": satp, "limit": limit}
    if cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("EADYCD",\'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("EAC8CD",\'\')) = :brn')
        params["brn"] = brn_c
    if d1 is not None:
        where.append('COALESCE("EAAADT",0) >= :d1')
        params["d1"] = d1
    if d2 is not None:
        where.append('COALESCE("EAAADT",0) <= :d2')
        params["d2"] = d2
    if sts_f != "ALL":
        where.append('COALESCE(NULLIF(TRIM("EASTAT"),\'\'),\'A\') = :sts')
        params["sts"] = sts_f

    order_doc = ebcdic_order_sql('"EADNNO"')
    rows = db.execute(
        text(f"""
            SELECT "EAYEAR","EADSEQ","EADYCD","EAC8CD","EADOCD","EADNNO","EAAADT",
                   "EACUST","EACNAM","EAINVN","EANCVA","EATUVA","EANAVA",
                   "EATOTP","EATOTA","EASATP",
                   COALESCE(NULLIF(TRIM("EASTAT"),''),'A') AS sts
            FROM iszdta."ASEAREPX"
            WHERE {' AND '.join(where)}
            ORDER BY "EAAADT" ASC, {order_doc}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = filter_items_by_search([_row_to_item(r) for r in rows], search)
    return {
        "total": len(items),
        "is_gl_locked": is_locked,
        "summary": build_summary(items, include_service_costs=True),
        "items": items,
    }


def lookup_mrm220(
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
            SELECT "EAYEAR","EADSEQ","EADYCD","EAC8CD","EADOCD","EADNNO","EAAADT",
                   "EACUST","EACNAM","EAINVN","EANCVA","EATUVA","EANAVA",
                   "EATOTP","EATOTA","EASATP",
                   COALESCE(NULLIF(TRIM("EASTAT"),''),'A') AS sts
            FROM iszdta."ASEAREPX"
            WHERE COALESCE("EAYEAR",0) = :y
              AND TRIM(COALESCE("EADYCD",'')) = :c
              AND TRIM(COALESCE("EAC8CD",'')) = :b
              AND TRIM(COALESCE("EADOCD",'')) = :dcd
              AND TRIM(COALESCE("EADNNO",'')) = :dno
            ORDER BY COALESCE("EADSEQ", 1) ASC
            LIMIT 1
        """),
        {"y": y2, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": dno},
    ).mappings().first()
    if not row:
        return {"found": False, "item": None}
    return {"found": True, "item": _row_to_item(row)}


def save_mrm220(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c, brn_c = validate_company_branch(db, payload.get("company_code", ""), payload.get("branch_code", ""))
    doc_no = s(payload.get("doc_no"))[:15]
    if not doc_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบรับเงิน")

    ymd8 = parse_required_ymd8(payload.get("doc_date"), "วันที่รับเงิน")
    yar2 = (ymd8 // 10000) % 100
    sts = normalize_status_value(payload.get("status"))

    party_code = s(payload.get("party_code"))[:12]
    party_name = s(payload.get("party_name"))[:80]
    ref_no = s(payload.get("ref_no"))[:15]
    bef = validate_num_11_2(payload.get("before_vat"), "ยอดเงินก่อนภาษี")
    if not party_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    if not party_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อลูกค้า")
    if not ref_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบกำกับภาษีอ้างอิง")
    if bef == 0:
        raise HTTPException(status_code=400, detail="ยอดเงินก่อนภาษีต้องไม่เท่ากับศูนย์")

    vat = validate_num_11_2(payload.get("vat_amt"), "ภาษีมูลค่าเพิ่ม")
    tot = validate_num_11_2(round(bef + vat, 2), "ยอดรวมทั้งสิ้น")
    pcost = validate_num_11_2(payload.get("parts_cost"), "ต้นทุนอะไหล่")
    acost = validate_num_11_2(payload.get("acc_cost"), "ต้นทุนวัสดุตกแต่ง")
    satp = "24" if s(payload.get("sale_type")) != "2" else "25"
    payx = "01" if satp == "24" else "02"
    usr, prdt, tim = audit_stamps(payload)

    if gl_lock_for_ymd8(db, cmp_c, brn_c, ymd8, VAT_FLAG):
        raise HTTPException(status_code=400, detail="งวดเดือนของวันที่ใหม่ถูกโอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถบันทึกได้")

    mode = resolve_save_mode(payload)
    orig_year = safe_opt_int(payload.get("orig_year"))
    orig_seq = safe_opt_int(payload.get("orig_seq"))
    orig_doc_no = s(payload.get("orig_doc_no"))[:15] or doc_no

    def _find_by_key(y_val: int, d_no: str, sq: Optional[int]):
        sql = """
            SELECT "EAYEAR","EADSEQ","EADNNO","EAAADT"
            FROM iszdta."ASEAREPX"
            WHERE COALESCE("EAYEAR",0) = :y
              AND TRIM(COALESCE("EADYCD",'')) = :c
              AND TRIM(COALESCE("EAC8CD",'')) = :b
              AND TRIM(COALESCE("EADOCD",'')) = :dcd
              AND TRIM(COALESCE("EADNNO",'')) = :dno
        """
        p: Dict[str, Any] = {"y": y_val, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": d_no}
        if sq is not None:
            sql += ' AND COALESCE("EADSEQ",1) = :sq'
            p["sq"] = sq
        return db.execute(text(sql + ' ORDER BY COALESCE("EADSEQ",1) ASC LIMIT 1'), p).mappings().first()

    target_existing = _find_by_key(yar2, doc_no, None)
    orig_row = None
    if mode == "update":
        oy = normalize_year2(orig_year) if orig_year is not None else yar2
        orig_row = _find_by_key(oy, orig_doc_no, orig_seq)
        if not orig_row:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารเดิมที่ต้องการแก้ไข")
        if gl_lock_for_ymd8(db, cmp_c, brn_c, i(orig_row["EAAADT"]), VAT_FLAG):
            raise HTTPException(status_code=400, detail="งวดเดือนของเอกสารเดิมถูกโอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถแก้ไขได้")
        key_changed = (yar2 != i(orig_row["EAYEAR"]) or doc_no != s(orig_row["EADNNO"]))
        if key_changed and target_existing:
            raise HTTPException(status_code=409, detail=f"พบเลขที่เอกสาร {doc_no} ในปี {yar2:02d} อยู่แล้ว")
    elif mode == "create":
        if target_existing:
            raise HTTPException(status_code=409, detail=f"พบเลขที่เอกสาร {doc_no} ในปี {yar2:02d} อยู่แล้ว กรุณาใช้โหมดแก้ไข")
    else:
        orig_row = target_existing
        if orig_row and gl_lock_for_ymd8(db, cmp_c, brn_c, i(orig_row["EAAADT"]), VAT_FLAG):
            raise HTTPException(status_code=400, detail="งวดเดือนของเอกสารเดิมถูกโอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถแก้ไขได้")

    vals: Dict[str, Any] = {
        "y": yar2, "c": cmp_c, "b": brn_c, "dcd": DOC_CODE, "dno": doc_no, "sts": sts,
        "dt": ymd8, "pc": party_code, "pn": party_name, "satp": satp, "payx": payx,
        "bef": bef, "vat": vat, "tot": tot, "pcost": pcost, "acost": acost,
        "ref": ref_no, "usr": usr, "prdt": prdt, "tim": tim,
    }
    if orig_row:
        seq_out = i(orig_row["EADSEQ"]) or 1
        vals.update({"oy": i(orig_row["EAYEAR"]), "od": s(orig_row["EADNNO"]), "osq": seq_out})
        db.execute(
            text("""
                UPDATE iszdta."ASEAREPX"
                SET "EASTAT"=:sts,"EAYEAR"=:y,"EADNNO"=:dno,"EAAADT"=:dt,"EACUST"=:pc,"EACNAM"=:pn,
                    "EASATP"=:satp,"EAPAYX"=:payx,"EAPROC"='Y',"EAPRNT"='U',
                    "EANCVA"=:bef,"EATUVA"=:vat,"EANAVA"=:tot,"EATOTP"=:pcost,"EATOTA"=:acost,
                    "EAINVN"=:ref,"EAUSER"=:usr,"EAPRDT"=:prdt,"EATIME"=:tim
                WHERE COALESCE("EAYEAR",0)=:oy AND TRIM(COALESCE("EADYCD",''))=:c
                  AND TRIM(COALESCE("EAC8CD",''))=:b AND TRIM(COALESCE("EADOCD",''))=:dcd
                  AND TRIM(COALESCE("EADNNO",''))=:od AND COALESCE("EADSEQ",1)=:osq
            """),
            vals,
        )
    else:
        seq_out = 1
        db.execute(
            text("""
                INSERT INTO iszdta."ASEAREPX" (
                    "EASTAT","EAYEAR","EADYCD","EAC8CD","EADOCD","EADNNO","EADSEQ",
                    "EAAADT","EACUST","EACNAM","EASATP","EAPAYX","EAPROC","EAPRNT",
                    "EANCVA","EATUVA","EANAVA","EATOTP","EATOTA","EAINVN","EAUSER","EAPRDT","EATIME"
                ) VALUES (
                    :sts,:y,:c,:b,:dcd,:dno,1,:dt,:pc,:pn,:satp,:payx,'Y','U',
                    :bef,:vat,:tot,:pcost,:acost,:ref,:usr,:prdt,:tim
                )
            """),
            vals,
        )
    db.commit()
    return {
        "ok": True, "doc_no": doc_no, "year": yar2, "seq": seq_out,
        "company_code": cmp_c, "branch_code": brn_c, "total_amt": tot, "status": sts,
    }
