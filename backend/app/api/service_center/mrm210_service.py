"""
MRM210 / MRM220 / MRM230 / MRM240 Service — ตรวจสอบ/แก้ไขเอกสารนำเข้าประจำวัน/เดือน
- MRM210: รับเงินค่าอะไหล่ (LCPSDHMX + LCPSDHMD, GL Lock 411/'P')
- MRM220: รับเงินค่าบริการ (ASEAREPX, GL Lock 411/'S')
- MRM230: เจ้าหนี้ค่าอะไหล่ (LBPINACX)
- MRM240: เจ้าหนี้ค่าบริการ (ASDGREPX)
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    check_gl_411_lock, f, fmt_ymd8, i, now_hhmmss,
    parse_date_to_ymd8, parse_dmy_components, s, today_ymd6,
)


def _gl_lock_flag(db: Session, prog: str, cmp_code: str, brn_code: str, date_str: Optional[str]) -> bool:
    if prog not in ("mrm210", "mrm220"):
        return False
    comps = parse_dmy_components(date_str)
    if not comps:
        return False
    vat_flag = "P" if prog == "mrm210" else "S"
    return check_gl_411_lock(db, cmp_code, brn_code, comps[0], comps[1], vat_flag)


def list_mirai_vouchers(
    db: Session,
    *,
    prog: str,
    company_code: str = "99",
    branch_code: str = "00",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    sale_type: str = "1",
    search: Optional[str] = None,
    limit: int = 500,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code) or "99", s(branch_code)
    d1 = parse_date_to_ymd8(date_from)
    d2 = parse_date_to_ymd8(date_to) if date_to else d1
    satp = "24" if sale_type == "1" else "25"
    is_locked = _gl_lock_flag(db, prog, cmp_c, brn_c, date_from)

    params: Dict[str, Any] = {"cmp": cmp_c, "limit": limit}
    items: List[Dict[str, Any]] = []

    if prog == "mrm210":
        where = ['TRIM(COALESCE("CJDEPT",\'\')) = :cmp', 'TRIM(COALESCE("CJSATP",\'\')) = :satp']
        params["satp"] = satp
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE("CJBRCD",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE("CJDNDT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE("CJDNDT",0) <= :d2')
            params["d2"] = d2
        rows = db.execute(
            text(f"""
                SELECT "CJYEAR","CJDEPT","CJBRCD","CJDOCD","CJDNNO","CJDNDT",
                       "CJCUST","CJCNAM","CJINVN","CJXAMT","CJVAMT","CJTOTN","CJTOTC",
                       "CJSATP",COALESCE(NULLIF(TRIM("CJSTAT"),''),'A') AS sts
                FROM iszdta."LCPSDHMX"
                WHERE {' AND '.join(where)}
                ORDER BY "CJDNDT" DESC, "CJDNNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            items.append({
                "year": i(r["CJYEAR"]), "company_code": s(r["CJDEPT"]), "branch_code": s(r["CJBRCD"]),
                "doc_no": s(r["CJDNNO"]), "doc_date": fmt_ymd8(r["CJDNDT"]),
                "party_code": s(r["CJCUST"]), "party_name": s(r["CJCNAM"]),
                "ref_no": s(r["CJINVN"]), "rec_date": fmt_ymd8(r["CJDNDT"]),
                "before_vat": round(f(r["CJXAMT"]), 2), "vat_amt": round(f(r["CJVAMT"]), 2),
                "total_amt": round(f(r["CJTOTN"]), 2), "cost_amt": round(f(r["CJTOTC"]), 2),
                "parts_cost": 0.0, "acc_cost": 0.0,
                "sale_type": "1" if s(r["CJSATP"]) == "24" else "2",
                "status": s(r["sts"]) or "A",
            })

    elif prog == "mrm220":
        where = ['TRIM(COALESCE("EADYCD",\'\')) = :cmp', 'TRIM(COALESCE("EASATP",\'\')) = :satp']
        params["satp"] = satp
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE("EAC8CD",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE("EAAADT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE("EAAADT",0) <= :d2')
            params["d2"] = d2
        rows = db.execute(
            text(f"""
                SELECT "EAYEAR","EADYCD","EAC8CD","EADOCD","EADNNO","EAAADT",
                       "EACUST","EACNAM","EAINVN","EANCVA","EATUVA","EANAVA",
                       "EATOTP","EATOTA","EASATP",COALESCE(NULLIF(TRIM("EASTAT"),''),'A') AS sts
                FROM iszdta."ASEAREPX"
                WHERE {' AND '.join(where)}
                ORDER BY "EAAADT" DESC, "EADNNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            items.append({
                "year": i(r["EAYEAR"]), "company_code": s(r["EADYCD"]), "branch_code": s(r["EAC8CD"]),
                "doc_no": s(r["EADNNO"]), "doc_date": fmt_ymd8(r["EAAADT"]),
                "party_code": s(r["EACUST"]), "party_name": s(r["EACNAM"]),
                "ref_no": s(r["EAINVN"]), "rec_date": fmt_ymd8(r["EAAADT"]),
                "before_vat": round(f(r["EANCVA"]), 2), "vat_amt": round(f(r["EATUVA"]), 2),
                "total_amt": round(f(r["EANAVA"]), 2), "cost_amt": 0.0,
                "parts_cost": round(f(r["EATOTP"]), 2), "acc_cost": round(f(r["EATOTA"]), 2),
                "sale_type": "1" if s(r["EASATP"]) == "24" else "2",
                "status": s(r["sts"]) or "A",
            })

    elif prog == "mrm230":
        where = ['TRIM(COALESCE("B1DEPT",\'\')) = :cmp']
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE("B1CB09",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE("B1RCDT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE("B1RCDT",0) <= :d2')
            params["d2"] = d2
        rows = db.execute(
            text(f"""
                SELECT "B1YEAR","B1DEPT","B1CB09","B1DOCD","B1INVN","B1INDT",
                       "B1VEND","B1NAME","B1TXNO","B1RCDT","B1BAMT","B1VAMT","B1CGAB",
                       COALESCE(NULLIF(TRIM("B1STAT"),''),'A') AS sts
                FROM iszdta."LBPINACX"
                WHERE {' AND '.join(where)}
                ORDER BY "B1RCDT" DESC, "B1INVN"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            items.append({
                "year": i(r["B1YEAR"]), "company_code": s(r["B1DEPT"]), "branch_code": s(r["B1CB09"]),
                "doc_no": s(r["B1INVN"]), "doc_date": fmt_ymd8(r["B1INDT"]),
                "party_code": s(r["B1VEND"]), "party_name": s(r["B1NAME"]),
                "ref_no": s(r["B1TXNO"]), "rec_date": fmt_ymd8(r["B1RCDT"]),
                "before_vat": round(f(r["B1BAMT"]), 2), "vat_amt": round(f(r["B1VAMT"]), 2),
                "total_amt": round(f(r["B1CGAB"]), 2), "cost_amt": 0.0,
                "parts_cost": 0.0, "acc_cost": 0.0, "sale_type": "1",
                "status": s(r["sts"]) or "A",
            })

    elif prog == "mrm240":
        where = ['TRIM(COALESCE("DGDYCD",\'\')) = :cmp']
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE("DGC8CD",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE("DGINDT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE("DGINDT",0) <= :d2')
            params["d2"] = d2
        rows = db.execute(
            text(f"""
                SELECT "DGEXNB","DGDYCD","DGC8CD","DGDOCD","DGDCNO","DGINDT",
                       "DGVEND","DGNAME","DGRPNO","DGRCDT","DGHEVA","DGA3VA","DGA0VA",
                       COALESCE(NULLIF(TRIM("DGSTAT"),''),'A') AS sts
                FROM iszdta."ASDGREPX"
                WHERE {' AND '.join(where)}
                ORDER BY "DGINDT" DESC, "DGDCNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            items.append({
                "year": i(r["DGEXNB"]), "company_code": s(r["DGDYCD"]), "branch_code": s(r["DGC8CD"]),
                "doc_no": s(r["DGDCNO"]), "doc_date": fmt_ymd8(r["DGINDT"]),
                "party_code": s(r["DGVEND"]), "party_name": s(r["DGNAME"]),
                "ref_no": s(r["DGRPNO"]) or s(r["DGDCNO"]), "rec_date": fmt_ymd8(r["DGRCDT"]),
                "before_vat": round(f(r["DGHEVA"]), 2), "vat_amt": round(f(r["DGA3VA"]), 2),
                "total_amt": round(f(r["DGA0VA"]), 2), "cost_amt": 0.0,
                "parts_cost": 0.0, "acc_cost": 0.0, "sale_type": "1",
                "status": s(r["sts"]) or "A",
            })

    q_low = s(search).lower()
    if q_low:
        items = [
            x for x in items
            if q_low in f"{x['doc_no']} {x['party_code']} {x['party_name']} {x['ref_no']}".lower()
        ]

    active = [x for x in items if x["status"] == "A"]
    return {
        "total": len(items),
        "is_gl_locked": is_locked,
        "summary": {
            "active_count": len(active),
            "before_vat": round(sum(x["before_vat"] for x in active), 2),
            "vat_amt": round(sum(x["vat_amt"] for x in active), 2),
            "total_amt": round(sum(x["total_amt"] for x in active), 2),
            "cost_amt": round(sum(x["cost_amt"] for x in active), 2),
        },
        "items": items,
    }


def upsert_mirai_voucher(db: Session, *, prog: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = s(payload.get("company_code")) or "99"
    brn_c = s(payload.get("branch_code")) or "00"
    doc_no = s(payload.get("doc_no"))
    if not doc_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เอกสาร")

    ymd8 = parse_date_to_ymd8(payload.get("doc_date"))
    if ymd8 is None:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสารให้ถูกต้อง")
    yar2 = (ymd8 // 10000) % 100

    if _gl_lock_flag(db, prog, cmp_c, brn_c, payload.get("doc_date")):
        raise HTTPException(status_code=400, detail="งวดเดือนนี้ถูกโอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถแก้ไขได้")

    sts = s(payload.get("status")).upper() or "A"
    if sts not in ("A", "I"):
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น ปกติ หรือ ยกเลิก เท่านั้น")

    party_code = s(payload.get("party_code"))
    party_name = s(payload.get("party_name"))
    ref_no = s(payload.get("ref_no"))
    if not party_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อลูกค้า/ผู้จำหน่าย")

    bef = round(f(payload.get("before_vat")), 2)
    vat = round(f(payload.get("vat_amt")), 2)
    tot = round(bef + vat, 2)
    usr = (s(payload.get("user_id")) or "ADMIN")[:10]
    prdt, tim = today_ymd6(), now_hhmmss()

    if prog == "mrm210":
        satp = "24" if s(payload.get("sale_type")) != "2" else "25"
        cst = round(f(payload.get("cost_amt")), 2)
        exists = db.execute(
            text('SELECT 1 FROM iszdta."LCPSDHMX" WHERE COALESCE("CJYEAR",0)=:y AND TRIM("CJDEPT")=:c AND TRIM("CJBRCD")=:b AND TRIM("CJDOCD")=\'171\' AND TRIM("CJDNNO")=:dno AND COALESCE("CJDSEQ",0)=1 LIMIT 1'),
            {"y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no},
        ).fetchone()
        vals = {
            "y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no[:15], "sts": sts, "dt": ymd8,
            "pc": party_code[:14], "pn": party_name[:80], "satp": satp, "bef": bef, "vat": vat,
            "tot": tot, "cst": cst, "ref": ref_no[:15], "usr": usr, "prdt": prdt, "tim": tim,
        }
        if exists:
            db.execute(
                text("""
                    UPDATE iszdta."LCPSDHMX"
                    SET "CJSTAT"=:sts,"CJDNDT"=:dt,"CJCUST"=:pc,"CJCNAM"=:pn,"CJSATP"=:satp,
                        "CJPAYX"='01',"CJPROC"='Y',"CJPRNT"='U',"CJXAMT"=:bef,"CJVAMT"=:vat,
                        "CJTOTN"=:tot,"CJTOTC"=:cst,"CJINVN"=:ref,"CJUSER"=:usr,"CJPRDT"=:prdt,"CJTIME"=:tim
                    WHERE COALESCE("CJYEAR",0)=:y AND TRIM("CJDEPT")=:c AND TRIM("CJBRCD")=:b
                      AND TRIM("CJDOCD")='171' AND TRIM("CJDNNO")=:dno AND COALESCE("CJDSEQ",0)=1
                """),
                vals,
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."LCPSDHMX" (
                        "CJSTAT","CJYEAR","CJDEPT","CJBRCD","CJDOCD","CJDNNO","CJDSEQ",
                        "CJDNDT","CJCUST","CJCNAM","CJSATP","CJPAYX","CJPROC","CJPRNT",
                        "CJXAMT","CJVAMT","CJTOTN","CJTOTC","CJINVN","CJUSER","CJPRDT","CJTIME"
                    ) VALUES (
                        :sts,:y,:c,:b,'171',:dno,1,:dt,:pc,:pn,:satp,'01','Y','U',
                        :bef,:vat,:tot,:cst,:ref,:usr,:prdt,:tim
                    )
                """),
                vals,
            )

    elif prog == "mrm220":
        if not party_code or not ref_no or bef == 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า เลขที่ใบกำกับอ้างอิง และยอดเงินก่อนภาษีให้ครบถ้วน")
        satp = "24" if s(payload.get("sale_type")) != "2" else "25"
        payx = "01" if satp == "24" else "02"
        pcost = round(f(payload.get("parts_cost")), 2)
        acost = round(f(payload.get("acc_cost")), 2)
        exists = db.execute(
            text('SELECT 1 FROM iszdta."ASEAREPX" WHERE COALESCE("EAYEAR",0)=:y AND TRIM("EADYCD")=:c AND TRIM("EAC8CD")=:b AND TRIM("EADOCD")=\'171\' AND TRIM("EADNNO")=:dno AND COALESCE("EADSEQ",0)=1 LIMIT 1'),
            {"y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no},
        ).fetchone()
        vals = {
            "y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no[:15], "sts": sts, "dt": ymd8,
            "pc": party_code[:12], "pn": party_name[:80], "satp": satp, "payx": payx,
            "bef": bef, "vat": vat, "tot": tot, "pcost": pcost, "acost": acost,
            "ref": ref_no[:15], "usr": usr, "prdt": prdt, "tim": tim,
        }
        if exists:
            db.execute(
                text("""
                    UPDATE iszdta."ASEAREPX"
                    SET "EASTAT"=:sts,"EAAADT"=:dt,"EACUST"=:pc,"EACNAM"=:pn,"EASATP"=:satp,"EAPAYX"=:payx,
                        "EAPROC"='Y',"EAPRNT"='U',"EANCVA"=:bef,"EATUVA"=:vat,"EANAVA"=:tot,
                        "EATOTP"=:pcost,"EATOTA"=:acost,"EAINVN"=:ref,"EAUSER"=:usr,"EAPRDT"=:prdt,"EATIME"=:tim
                    WHERE COALESCE("EAYEAR",0)=:y AND TRIM("EADYCD")=:c AND TRIM("EAC8CD")=:b
                      AND TRIM("EADOCD")='171' AND TRIM("EADNNO")=:dno AND COALESCE("EADSEQ",0)=1
                """),
                vals,
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."ASEAREPX" (
                        "EASTAT","EAYEAR","EADYCD","EAC8CD","EADOCD","EADNNO","EADSEQ",
                        "EAAADT","EACUST","EACNAM","EASATP","EAPAYX","EAPROC","EAPRNT",
                        "EANCVA","EATUVA","EANAVA","EATOTP","EATOTA","EAINVN","EAUSER","EAPRDT","EATIME"
                    ) VALUES (
                        :sts,:y,:c,:b,'171',:dno,1,:dt,:pc,:pn,:satp,:payx,'Y','U',
                        :bef,:vat,:tot,:pcost,:acost,:ref,:usr,:prdt,:tim
                    )
                """),
                vals,
            )

    elif prog == "mrm230":
        if not party_code or not ref_no or bef == 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้จำหน่าย เลขที่ใบกำกับภาษี และยอดก่อนภาษีให้ครบถ้วน")
        rec_dt = parse_date_to_ymd8(payload.get("rec_date")) or ymd8
        yar2 = (rec_dt // 10000) % 100
        exists = db.execute(
            text('SELECT 1 FROM iszdta."LBPINACX" WHERE COALESCE("B1YEAR",0)=:y AND TRIM("B1DEPT")=:c AND TRIM("B1CB09")=:b AND TRIM("B1DOCD")=\'602\' AND TRIM("B1INVN")=:dno LIMIT 1'),
            {"y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no},
        ).fetchone()
        vals = {
            "y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no[:15], "sts": sts, "dt": ymd8,
            "rdt": rec_dt, "pc": party_code[:10], "pn": party_name[:60], "bef": bef,
            "vat": vat, "tot": tot, "ref": ref_no[:15], "usr": usr, "prdt": prdt, "tim": tim,
        }
        if exists:
            db.execute(
                text("""
                    UPDATE iszdta."LBPINACX"
                    SET "B1STAT"=:sts,"B1INDT"=:dt,"B1VEND"=:pc,"B1NAME"=:pn,
                        "B1BAMT"=:bef,"B1VAMT"=:vat,"B1CGAB"=:tot,"B1TXNO"=:ref,
                        "B1RCDT"=:rdt,"B1IDDT"=:rdt,"B1USER"=:usr,"B1PRDT"=:prdt,"B1TIME"=:tim
                    WHERE COALESCE("B1YEAR",0)=:y AND TRIM("B1DEPT")=:c AND TRIM("B1CB09")=:b
                      AND TRIM("B1DOCD")='602' AND TRIM("B1INVN")=:dno
                """),
                vals,
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."LBPINACX" (
                        "B1STAT","B1YEAR","B1DEPT","B1CB09","B1DOCD","B1INVN","B1INSQ",
                        "B1INDT","B1TXNO","B1VEND","B1NAME","B1IDDT","B1BAMT","B1VAMT",
                        "B1CGAB","B1RCDT","B1USER","B1PRDT","B1TIME"
                    ) VALUES (
                        :sts,:y,:c,:b,'602',:dno,1,:dt,:ref,:pc,:pn,:rdt,:bef,:vat,:tot,:rdt,:usr,:prdt,:tim
                    )
                """),
                vals,
            )

    elif prog == "mrm240":
        if not party_code or not ref_no or bef == 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้จำหน่าย เลขที่ใบสั่งซ่อม และยอดก่อนภาษีให้ครบถ้วน")
        rec_dt = parse_date_to_ymd8(payload.get("rec_date")) or ymd8
        exists = db.execute(
            text('SELECT 1 FROM iszdta."ASDGREPX" WHERE COALESCE("DGEXNB",0)=:y AND TRIM("DGDYCD")=:c AND TRIM("DGC8CD")=:b AND TRIM("DGDOCD")=\'602\' AND TRIM("DGDCNO")=:dno LIMIT 1'),
            {"y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no},
        ).fetchone()
        vals = {
            "y": yar2, "c": cmp_c, "b": brn_c, "dno": doc_no[:15], "sts": sts, "dt": ymd8,
            "rdt": rec_dt, "pc": party_code[:10], "pn": party_name[:60], "bef": bef,
            "vat": vat, "tot": tot, "ref": ref_no[:15], "usr": usr, "prdt": prdt, "tim": tim,
        }
        if exists:
            db.execute(
                text("""
                    UPDATE iszdta."ASDGREPX"
                    SET "DGSTAT"=:sts,"DGINDT"=:dt,"DGVEND"=:pc,"DGNAME"=:pn,"DGRPNO"=:ref,
                        "DGHEVA"=:bef,"DGA3VA"=:vat,"DGA0VA"=:tot,"DGRCDT"=:rdt,
                        "DGUSER"=:usr,"DGPRDT"=:prdt,"DGTIME"=:tim
                    WHERE COALESCE("DGEXNB",0)=:y AND TRIM("DGDYCD")=:c AND TRIM("DGC8CD")=:b
                      AND TRIM("DGDOCD")='602' AND TRIM("DGDCNO")=:dno
                """),
                vals,
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."ASDGREPX" (
                        "DGSTAT","DGEXNB","DGDYCD","DGC8CD","DGINSQ","DGDOCD","DGDCNO",
                        "DGINDT","DGRPNO","DGVEND","DGNAME","DGHEVA","DGA3VA","DGA0VA",
                        "DGRCDT","DGUSER","DGPRDT","DGTIME"
                    ) VALUES (
                        :sts,:y,:c,:b,1,'602',:dno,:dt,:ref,:pc,:pn,:bef,:vat,:tot,:rdt,:usr,:prdt,:tim
                    )
                """),
                vals,
            )

    db.commit()
    return {"ok": True, "doc_no": doc_no, "total_amt": tot, "status": sts}
