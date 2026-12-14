"""
MRM250 Service — รับเงินเครดิตโน้ตล่วงหน้า (Advance Credit Note / Deposit Matching)
Tables: BIKAM1 (DCD='125'), ASEAREPX, BIKCM1, BIKNB1 ('999'), BIKAM2, BIKRT2, BIKAM3.
AS/400 Sign Convention:
- Credit Notes in BIKAM1 have BALAM1 < 0; Invoices have BALAM1 > 0.
- API accepts positive match amount `amt > 0`, applies `wpay = -amt` so:
  - Invoice BALAM1 += wpay (decreases toward 0)
  - Credit Note BALAM1 -= wpay (moves toward 0)
  - BIKAM3 ARCAM3 -= wpay
  - BIKAM2 & BIKRT2 store wpay under running Doc No. from BIKNB1 ('999').
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    allocate_biknb1, f, fmt_doc, fmt_ymd6, i, peek_next_biknb1, s,
)


def list_customer_matching_data(
    db: Session,
    *,
    company_code: str = "99",
    branch_code: str = "00",
    customer_code: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_c, brn_c, cno_c = s(company_code) or "99", s(branch_code) or "00", s(customer_code)

    dep_rows = db.execute(
        text('SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'DP\'')
    ).fetchall()
    dep_map = {s(r[0]): s(r[1]) for r in dep_rows}

    customer_info = None
    if cno_c:
        cr = db.execute(
            text("""
                SELECT TRIM("CNOCM1") AS code,
                       TRIM(COALESCE("TNMCM1", COALESCE("ENMCM1",''))) AS name,
                       TRIM(COALESCE("TA1CM1",'')) AS addr1,
                       TRIM(COALESCE("TA2CM1",'')) AS addr2
                FROM iszdta."BIKCM1"
                WHERE TRIM("CNOCM1") = :c
                LIMIT 1
            """),
            {"c": cno_c},
        ).mappings().first()
        if cr:
            customer_info = dict(cr)

    where_cn = [
        'TRIM(COALESCE(a."CMPAM1",\'\')) = :cmp',
        'TRIM(COALESCE(a."BRNAM1",\'\')) = :brn',
        'TRIM(COALESCE(a."DCDAM1",\'\')) = \'125\'',
        'COALESCE(a."BALAM1", 0) < 0',
        'COALESCE(NULLIF(TRIM(a."STSAM1"),\'\'),\'A\') = \'A\'',
    ]
    where_inv = [
        'TRIM(COALESCE(a."CMPAM1",\'\')) = :cmp',
        'TRIM(COALESCE(a."BRNAM1",\'\')) = :brn',
        'TRIM(COALESCE(a."DCDAM1",\'\')) = \'125\'',
        'COALESCE(a."SEQAM1", 0) = 0',
        'COALESCE(a."BALAM1", 0) > 0',
        'COALESCE(NULLIF(TRIM(a."STSAM1"),\'\'),\'A\') = \'A\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_c, "brn": brn_c}
    if cno_c:
        where_cn.append('TRIM(COALESCE(a."CNOAM1",\'\')) = :cno')
        where_inv.append('TRIM(COALESCE(a."CNOAM1",\'\')) = :cno')
        params["cno"] = cno_c

    cn_rows = db.execute(
        text(f"""
            SELECT a."YARAM1",a."CMPAM1",a."BRNAM1",a."CNOAM1",a."DEPAM1",a."DCDAM1",
                   a."DNOAM1",a."SEQAM1",a."IDTAM1",a."AMTAM1",a."BALAM1",
                   TRIM(COALESCE(c."TNMCM1",'')) AS cust_name,
                   COALESCE(e."EANCVA",0) AS bef_vat, COALESCE(e."EATUVA",0) AS vat_amt,
                   COALESCE(e."EANAVA",0) AS ea_total
            FROM iszdta."BIKAM1" a
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(a."CNOAM1")
            LEFT JOIN iszdta."ASEAREPX" e
              ON COALESCE(e."EAYEAR",0) = COALESCE(a."YARAM1",0)
             AND TRIM(COALESCE(e."EADYCD",'')) = TRIM(COALESCE(a."CMPAM1",''))
             AND TRIM(COALESCE(e."EAC8CD",'')) = TRIM(COALESCE(a."BRNAM1",''))
             AND TRIM(COALESCE(e."EADOCD",'')) = '171'
             AND TRIM(COALESCE(e."EADNNO",'')) = TRIM(COALESCE(a."DNOAM1",''))
             AND COALESCE(e."EADSEQ",0) = 1
            WHERE {' AND '.join(where_cn)}
            ORDER BY a."IDTAM1" DESC, a."DNOAM1"
            LIMIT 200
        """),
        params,
    ).mappings().all()

    inv_rows = db.execute(
        text(f"""
            SELECT a."YARAM1",a."CMPAM1",a."BRNAM1",a."CNOAM1",a."DEPAM1",a."DCDAM1",
                   a."DNOAM1",a."SEQAM1",a."IDTAM1",a."CYTAM1",a."CYRAM1",a."AMTAM1",a."BALAM1",
                   TRIM(COALESCE(c."TNMCM1",'')) AS cust_name
            FROM iszdta."BIKAM1" a
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(a."CNOAM1")
            WHERE {' AND '.join(where_inv)}
            ORDER BY a."IDTAM1", a."DNOAM1"
            LIMIT 200
        """),
        params,
    ).mappings().all()

    credit_notes = [
        {
            "year": i(r["YARAM1"]),
            "company_code": s(r["CMPAM1"]),
            "branch_code": s(r["BRNAM1"]),
            "customer_code": s(r["CNOAM1"]),
            "customer_name": s(r["cust_name"]),
            "department_code": s(r["DEPAM1"]),
            "department_name": dep_map.get(s(r["DEPAM1"]), s(r["DEPAM1"])),
            "doc_code": s(r["DCDAM1"]),
            "doc_no": s(r["DNOAM1"]),
            "seq": i(r["SEQAM1"]),
            "doc_date": fmt_ymd6(r["IDTAM1"]),
            "doc_date_raw": i(r["IDTAM1"]),
            "before_vat": round(f(r["bef_vat"]), 2),
            "vat_amt": round(f(r["vat_amt"]), 2),
            "amount": round(abs(f(r["AMTAM1"])), 2),
            "balance": round(abs(f(r["BALAM1"])), 2),
            "raw_balance": round(f(r["BALAM1"]), 2),
        }
        for r in cn_rows
    ]

    invoices = [
        {
            "year": i(r["YARAM1"]),
            "company_code": s(r["CMPAM1"]),
            "branch_code": s(r["BRNAM1"]),
            "customer_code": s(r["CNOAM1"]),
            "customer_name": s(r["cust_name"]),
            "department_code": s(r["DEPAM1"]),
            "department_name": dep_map.get(s(r["DEPAM1"]), s(r["DEPAM1"])),
            "doc_code": s(r["DCDAM1"]),
            "doc_no": s(r["DNOAM1"]),
            "seq": i(r["SEQAM1"]),
            "doc_date": fmt_ymd6(r["IDTAM1"]),
            "currency": s(r["CYTAM1"]) or "BHT",
            "rate": f(r["CYRAM1"]) or 1.0,
            "amount": round(f(r["AMTAM1"]), 2),
            "balance": round(f(r["BALAM1"]), 2),
        }
        for r in inv_rows
    ]

    next_match_no = ""
    if credit_notes:
        dt = credit_notes[0]["doc_date_raw"]
        if dt > 0:
            next_match_no = fmt_doc(peek_next_biknb1(db, dt // 10000, cmp_c, brn_c, "999", (dt // 100) % 100))

    return {
        "customer": customer_info,
        "next_match_no": next_match_no,
        "credit_notes": credit_notes,
        "invoices": invoices,
    }


def apply_credit_note_match(db: Session, *, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = s(payload.get("company_code")) or "99"
    brn_c = s(payload.get("branch_code")) or "00"
    cno_c = s(payload.get("customer_code"))
    cn_year = i(payload.get("cn_year"))
    cn_no = s(payload.get("cn_doc_no"))
    cn_seq = i(payload.get("cn_seq"))
    inv_year = i(payload.get("inv_year"))
    inv_no = s(payload.get("inv_doc_no"))
    amt = round(f(payload.get("amount")), 2)

    if not cno_c or not cn_no or not inv_no:
        raise HTTPException(status_code=400, detail="กรุณาเลือกลูกค้า เครดิตโน้ต และใบแจ้งหนี้ให้ครบถ้วน")
    if amt <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนเงินที่ต้องการตัดยอดมากกว่า 0")

    cn_row = db.execute(
        text("""
            SELECT "YARAM1","DEPAM1","IDTAM1","BALAM1","CYRAM1","REGAM1","AREAM1","SUBAM1","AMPAM1","CTPAM1"
            FROM iszdta."BIKAM1"
            WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c AND TRIM("BRNAM1")=:b
              AND TRIM("DCDAM1")='125' AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=:sq
              AND TRIM("CNOAM1")=:cno
            LIMIT 1
        """),
        {"y": cn_year, "c": cmp_c, "b": brn_c, "dno": cn_no, "sq": cn_seq, "cno": cno_c},
    ).mappings().first()
    if not cn_row:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารเครดิตโน้ตที่ระบุ")

    cn_bal = abs(round(f(cn_row["BALAM1"]), 2))
    if cn_bal <= 0:
        raise HTTPException(status_code=400, detail="เครดิตโน้ตนี้ไม่มียอดคงเหลือสำหรับตัดชำระ")
    if amt > cn_bal:
        raise HTTPException(status_code=400, detail=f"ยอดที่ระบุ ({amt:,.2f}) มากกว่ายอดคงเหลือเครดิตโน้ต ({cn_bal:,.2f})")

    inv_row = db.execute(
        text("""
            SELECT "YARAM1","DEPAM1","IDTAM1","BALAM1","BCYAM1","CYRAM1"
            FROM iszdta."BIKAM1"
            WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c AND TRIM("BRNAM1")=:b
              AND TRIM("DCDAM1")='125' AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=0
              AND TRIM("CNOAM1")=:cno
            LIMIT 1
        """),
        {"y": inv_year, "c": cmp_c, "b": brn_c, "dno": inv_no, "cno": cno_c},
    ).mappings().first()
    if not inv_row:
        raise HTTPException(status_code=404, detail="ไม่พบใบแจ้งหนี้ค้างชำระที่ระบุ")

    inv_bal = round(f(inv_row["BALAM1"]), 2)
    if inv_bal <= 0:
        raise HTTPException(status_code=400, detail="ใบแจ้งหนี้นี้ไม่มียอดค้างชำระ")
    if amt > inv_bal:
        raise HTTPException(status_code=400, detail=f"ยอดที่ระบุ ({amt:,.2f}) มากกว่ายอดค้างชำระใบแจ้งหนี้ ({inv_bal:,.2f})")

    idt_cn = i(cn_row["IDTAM1"])
    yar2 = idt_cn // 10000 if idt_cn > 0 else cn_year
    mon = (idt_cn // 100) % 100 if idt_cn > 0 else 1
    match_dno = allocate_biknb1(db, yar2, cmp_c, brn_c, "999", mon)

    wpay = -amt
    rate = f(inv_row["CYRAM1"]) or 1.0
    wcur = round(wpay * rate, 2)
    cn_dep = s(cn_row["DEPAM1"])

    max_seq = db.execute(
        text("""
            SELECT COALESCE(MAX("SEQAM2"), 0) FROM iszdta."BIKAM2"
            WHERE COALESCE("YARAM2",0)=:y AND TRIM("CMPAM2")=:c AND TRIM("BRNAM2")=:b
              AND TRIM("DCDAM2")='125' AND TRIM("DNOAM2")=:dno
        """),
        {"y": yar2, "c": cmp_c, "b": brn_c, "dno": str(match_dno)},
    ).scalar() or 0
    next_seq = i(max_seq) + 1

    db.execute(
        text("""
            INSERT INTO iszdta."BIKAM2" (
                "STSAM2","YARAM2","CNOAM2","CMPAM2","RDTAM2","RDCAM2","RDNAM2","RSQAM2",
                "BRNAM2","DEPAM2","PRTAM2","IDTAM2","DCDAM2","DNOAM2","SEQAM2",
                "ATPAM2","ACYAM2","AMTAM2","SERAM2"
            ) VALUES (
                'A',:y,:cno,:c,:rdt,'125',:inv_no,0,
                :b,:dep,'Y',:idt,'125',:dno,:seq,
                'C',:wcur,:wpay,:cn_no
            )
        """),
        {
            "y": yar2, "cno": cno_c, "c": cmp_c, "rdt": i(inv_row["IDTAM1"]),
            "inv_no": inv_no[:30], "b": brn_c, "dep": cn_dep, "idt": idt_cn,
            "dno": str(match_dno)[:30], "seq": next_seq, "wcur": wcur, "wpay": wpay, "cn_no": cn_no[:20],
        },
    )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKRT2" (
                "STSRT2","YARRT2","CMPRT2","BRNRT2","CNORT2","RDCRT2","RDNRT2","RSQRT2",
                "RDTRT2","RRCRT2","DEPRT2","PTPRT2","IDTRT2","DCDRT2","DNORT2","SEQRT2",
                "CYTRT2","CYRRT2","ATPRT2","CATRT2","AMTRT2","TGLRT2","TCFRT2"
            ) VALUES (
                'A',:y,:c,:b,:cno,'125',:inv_no,0,
                :rdt,:cn_no,:dep,'P',:idt,'125',:dno,:seq,
                'BHT',:rate,'C',:wcur,:wpay,'N','N'
            )
        """),
        {
            "y": yar2, "c": cmp_c, "b": brn_c, "cno": cno_c, "inv_no": inv_no[:15],
            "rdt": i(inv_row["IDTAM1"]), "cn_no": cn_no[:3], "dep": cn_dep, "idt": idt_cn,
            "dno": match_dno, "seq": next_seq, "rate": rate, "wcur": wcur, "wpay": wpay,
        },
    )

    new_inv_bal = round(inv_bal + wpay, 2)
    db.execute(
        text("""
            UPDATE iszdta."BIKAM1"
            SET "BALAM1" = :nb,
                "BCYAM1" = COALESCE("BCYAM1",0) + :wcur,
                "PRCAM1" = CASE WHEN :nb = 0 THEN 'P' ELSE "PRCAM1" END
            WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c AND TRIM("BRNAM1")=:b
              AND TRIM("DCDAM1")='125' AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=0
              AND TRIM("CNOAM1")=:cno
        """),
        {"nb": new_inv_bal, "wcur": wcur, "y": inv_year, "c": cmp_c, "b": brn_c, "dno": inv_no, "cno": cno_c},
    )

    new_cn_bal = round(f(cn_row["BALAM1"]) - wpay, 2)
    db.execute(
        text("""
            UPDATE iszdta."BIKAM1"
            SET "BALAM1" = :nb,
                "PRCAM1" = 'P',
                "PRTAM1" = CASE WHEN :nb = 0 THEN 'N' ELSE "PRTAM1" END
            WHERE COALESCE("YARAM1",0)=:y AND TRIM("CMPAM1")=:c AND TRIM("BRNAM1")=:b
              AND TRIM("DCDAM1")='125' AND TRIM("DNOAM1")=:dno AND COALESCE("SEQAM1",0)=:sq
              AND TRIM("CNOAM1")=:cno
        """),
        {"nb": new_cn_bal, "y": cn_year, "c": cmp_c, "b": brn_c, "dno": cn_no, "sq": cn_seq, "cno": cno_c},
    )

    db.execute(
        text("""
            UPDATE iszdta."BIKAM3"
            SET "ARCAM3" = COALESCE("ARCAM3",0) - :wpay
            WHERE TRIM("CNOAM3")=:cno AND TRIM("ACCAM3")=:acc
        """),
        {"wpay": wpay, "cno": cno_c, "acc": f"{cmp_c}{cn_dep}"},
    )

    db.commit()
    return {
        "ok": True,
        "match_doc_no": fmt_doc(match_dno),
        "matched_amount": amt,
        "invoice_after_balance": new_inv_bal,
        "cn_after_balance": abs(new_cn_bal),
    }
