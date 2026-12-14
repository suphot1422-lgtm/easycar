"""
MRM130 (Doc 414: รับเงินมัดจำล่วงหน้า) & MRM260 (Doc 415: รับเงินอื่นๆ) + Print MRM131/MRM261.
Writes: BIKRTY, BIKNB1, GSKGT1, GSKGMM, and (for 414 only) BIKYM1.
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    allocate_biknb1, f, fmt_doc, fmt_ymd6, i, now_hhmmss,
    parse_date_to_ymd6, peek_next_biknb1, s, thai_baht_text, today_ymd6,
)

PAY_METHOD_LABELS = {"1": "เงินสด", "2": "เงินโอน", "3": "เช็ค", "4": "บัตรเครดิต"}
PRINT_PAY_LABELS = {"1": "เงินสด", "2": "เช็ค", "3": "เช็ค", "4": "บัตร"}
BRANCH_PREFIX = {"00": "RY-", "01": "PD-", "02": "BP-"}
CASH_BANK_DEFAULT = {
    "99": "SBH", "00": "SUR", "01": "SB1", "02": "SB2", "03": "SB3",
    "04": "SB4", "05": "SB5", "06": "SB6", "07": "SB7", "08": "SB8", "09": "SK9",
}


def _type_desc(doc_code: str, pay_type: str) -> str:
    if doc_code == "415":
        return "รับเงินค่าน้ำมันดำ" if pay_type == "1" else "รับเงินค่าอื่นๆ"
    return "รับเงินมัดจำค่าอะไหล่" if pay_type == "1" else "รับเงินค่า EXCESS"


def list_receipts(
    db: Session,
    *,
    doc_code: str,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
) -> Dict[str, Any]:
    eff_cmp = "88" if doc_code == "415" else s(company_code)
    where = ['TRIM(COALESCE("RGCRTY",\'\')) = :dcd']
    params: Dict[str, Any] = {"dcd": doc_code, "limit": limit}

    if eff_cmp and eff_cmp.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPRTY",\'\')) = :cmp')
        params["cmp"] = eff_cmp
    if s(branch_code) and s(branch_code).upper() != "ALL":
        where.append('TRIM(COALESCE("BRNRTY",\'\')) = :brn')
        params["brn"] = s(branch_code)
    d1, d2 = parse_date_to_ymd6(date_from), parse_date_to_ymd6(date_to)
    if d1 is not None:
        where.append('COALESCE("IDTRTY", 0) >= :d1')
        params["d1"] = d1
    if d2 is not None:
        where.append('COALESCE("IDTRTY", 0) <= :d2')
        params["d2"] = d2
    if s(status) and s(status).upper() != "ALL":
        if s(status).upper() == "A":
            where.append("COALESCE(NULLIF(TRIM(\"STSRTY\"), ''), 'A') = 'A'")
        else:
            where.append('TRIM(COALESCE("STSRTY",\'\')) = :sts')
            params["sts"] = s(status).upper()

    rows = db.execute(
        text(f"""
            SELECT COALESCE(NULLIF(TRIM("STSRTY"), ''), 'A') AS sts,
                   "YARRTY","CMPRTY","BRNRTY","DNORTY","IDTRTY","TCFRTY","CNORTY",
                   "TNMRTY","NTYRTY","BAKRTY","NOTRTY","DDTRTY","AMTRTY","NARRTY","RGCRTY"
            FROM iszdta."BIKRTY"
            WHERE {' AND '.join(where)}
            ORDER BY "YARRTY" DESC, "IDTRTY" DESC, "DNORTY" DESC
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    q_low = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        brn = s(r["BRNRTY"])
        dno = i(r["DNORTY"])
        tcf = s(r["TCFRTY"]) or "1"
        nty = s(r["NTYRTY"]) or "1"
        item = {
            "year": i(r["YARRTY"]),
            "company_code": s(r["CMPRTY"]),
            "branch_code": brn,
            "receipt_no": fmt_doc(dno),
            "receipt_no_int": dno,
            "print_no": f"{BRANCH_PREFIX.get(brn, '')}{fmt_doc(dno)}",
            "receipt_date": fmt_ymd6(r["IDTRTY"]),
            "pay_type": tcf,
            "pay_type_label": _type_desc(doc_code, tcf),
            "customer_code": s(r["CNORTY"]),
            "customer_name": s(r["TNMRTY"]),
            "pay_method": nty,
            "pay_method_label": PAY_METHOD_LABELS.get(nty, nty),
            "bank_code": s(r["BAKRTY"]),
            "cheque_no": s(r["NOTRTY"]),
            "due_date": fmt_ymd6(r["DDTRTY"]),
            "amount": round(f(r["AMTRTY"]), 2),
            "narration": s(r["NARRTY"]),
            "status": s(r["sts"]) or "A",
        }
        if q_low and q_low not in " ".join([
            item["receipt_no"], item["print_no"], item["customer_code"],
            item["customer_name"], item["cheque_no"], item["narration"],
        ]).lower():
            continue
        items.append(item)

    active_total = round(sum(x["amount"] for x in items if x["status"] == "A"), 2)
    return {"total": len(items), "total_active_amount": active_total, "items": items}


def get_receipt_detail(db: Session, *, doc_code: str, year: int, company_code: str, branch_code: str, receipt_no: int) -> Dict[str, Any]:
    r = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSRTY"), ''), 'A') AS sts,
                   "YARRTY","CMPRTY","BRNRTY","DNORTY","IDTRTY","TCFRTY","CNORTY",
                   "TNMRTY","TA1RTY","TA2RTY","TAXRTY","NTYRTY","PINRTY","BAKRTY",
                   "NOTRTY","DDTRTY","AMTRTY","NARRTY","DEPRTY","RGCRTY"
            FROM iszdta."BIKRTY"
            WHERE COALESCE("YARRTY",0)=:y AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
            LIMIT 1
        """),
        {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dcd": doc_code, "dno": receipt_no},
    ).mappings().first()
    if not r:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลใบรับเงินที่ระบุ")

    idt = i(r["IDTRTY"])
    prd = (idt // 100) % 100 if idt > 0 else 1
    gl_rows = db.execute(
        text("""
            SELECT g."SEQGT1", g."AGPGT1", g."ASGGT1", g."ATPGT1", g."ARNGT1",
                   g."PFXGT1", g."DCRGT1", g."AMTGT1", g."NARGT1",
                   TRIM(COALESCE(a."TNMAC1", COALESCE(a."ENMAC1",''))) AS acc_name
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" a
              ON TRIM(a."CMPAC1") = TRIM(g."CMPGT1")
             AND TRIM(a."AGPAC1") = TRIM(g."AGPGT1")
             AND TRIM(a."ASGAC1") = TRIM(g."ASGGT1")
             AND TRIM(a."ATPAC1") = TRIM(g."ATPGT1")
             AND TRIM(a."ARNAC1") = TRIM(g."ARNGT1")
            WHERE COALESCE(g."YARGT1",0)=:y AND TRIM(COALESCE(g."CMPGT1",''))=:c
              AND TRIM(COALESCE(g."BRNGT1",''))=:b AND COALESCE(g."PRDGT1",0)=:prd
              AND TRIM(COALESCE(g."DCDGT1",''))=:dcd AND COALESCE(g."DNOGT1",0)=:dno
            ORDER BY g."SEQGT1"
        """),
        {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "prd": prd, "dcd": doc_code, "dno": receipt_no},
    ).mappings().all()

    is_cancellable = (s(r["sts"]) == "A")
    if doc_code == "414" and is_cancellable:
        ym1_dno = f"{year:02d}/414-{receipt_no:06d}"
        ym1 = db.execute(
            text("""
                SELECT COALESCE("AMTYM1",0), COALESCE("BALYM1",0), COALESCE("AVBYM1",0)
                FROM iszdta."BIKYM1"
                WHERE COALESCE("YARYM1",0)=:y AND TRIM(COALESCE("CMPYM1",''))=:c
                  AND TRIM(COALESCE("BRNYM1",''))=:b AND TRIM(COALESCE("VNOYM1",''))='99909'
                  AND TRIM(COALESCE("DCDYM1",''))='602' AND TRIM(COALESCE("DNOYM1",''))=:dno
                LIMIT 1
            """),
            {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dno": ym1_dno},
        ).fetchone()
        if ym1 and (round(f(ym1[0]), 2) != round(f(ym1[1]), 2) or round(f(ym1[0]), 2) != round(f(ym1[2]), 2)):
            is_cancellable = False

    brn = s(r["BRNRTY"])
    cmp_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": company_code.strip()},
    ).fetchone()
    bn_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE",\'\')), TRIM(COALESCE("ENMCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bc LIMIT 1'),
        {"bc": f"{company_code.strip()}{brn}"},
    ).fetchone()
    bk_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:bk LIMIT 1'),
        {"bk": s(r["BAKRTY"])},
    ).fetchone()

    amt = round(f(r["AMTRTY"]), 2)
    tcf = s(r["TCFRTY"]) or "1"
    nty = s(r["NTYRTY"]) or "1"
    return {
        "year": year,
        "company_code": s(r["CMPRTY"]),
        "company_name": s(cmp_row[0]) if cmp_row else "",
        "branch_code": brn,
        "branch_name": s(bn_row[0]) if bn_row else "",
        "branch_abbr": s(bn_row[1]) if bn_row else "",
        "receipt_no": fmt_doc(r["DNORTY"]),
        "receipt_no_int": i(r["DNORTY"]),
        "print_no": f"{BRANCH_PREFIX.get(brn, '')}{fmt_doc(r['DNORTY'])}",
        "receipt_date": fmt_ymd6(idt),
        "pay_type": tcf,
        "pay_type_label": _type_desc(doc_code, tcf),
        "customer_code": s(r["CNORTY"]),
        "customer_name": s(r["TNMRTY"]),
        "address_1": s(r["TA1RTY"]),
        "address_2": s(r["TA2RTY"]),
        "tax_id": s(r["TAXRTY"]),
        "pay_method": nty,
        "pay_method_label": PAY_METHOD_LABELS.get(nty, nty),
        "print_pay_label": PRINT_PAY_LABELS.get(nty, "เงินสด"),
        "check_area": s(r["PINRTY"]),
        "bank_code": s(r["BAKRTY"]),
        "bank_name": s(bk_row[0]) if bk_row else "",
        "cheque_no": s(r["NOTRTY"]),
        "due_date": fmt_ymd6(r["DDTRTY"]),
        "amount": amt,
        "amount_thai": thai_baht_text(amt),
        "narration": s(r["NARRTY"]),
        "status": s(r["sts"]) or "A",
        "is_cancellable": is_cancellable,
        "gl_entries": [
            {
                "seq": i(g["SEQGT1"]),
                "account_code": f"{s(g['AGPGT1'])}-{s(g['ASGGT1'])}-{s(g['ATPGT1'])}-{s(g['ARNGT1'])}",
                "account_name": s(g["acc_name"]),
                "prefix": s(g["PFXGT1"]),
                "dcr": s(g["DCRGT1"]),
                "amount": round(f(g["AMTGT1"]), 2),
                "narration": s(g["NARGT1"]),
            }
            for g in gl_rows
        ],
    }


def preview_next_receipt_no(db: Session, *, doc_code: str, company_code: str, branch_code: str, receipt_date: str) -> Dict[str, Any]:
    eff_cmp = "88" if doc_code == "415" else s(company_code) or "99"
    eff_brn = s(branch_code) or "00"
    ymd = parse_date_to_ymd6(receipt_date) or today_ymd6()
    yar = ymd // 10000
    mon = (ymd // 100) % 100
    nxt = peek_next_biknb1(db, yar, eff_cmp, eff_brn, doc_code, mon)
    return {"next_receipt_no": fmt_doc(nxt), "year": yar, "month": mon}


def create_receipt(db: Session, *, doc_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    eff_cmp = "88" if doc_code == "415" else s(payload.get("company_code"))
    eff_brn = s(payload.get("branch_code"))
    if not eff_cmp:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if not eff_brn:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขา")

    ymd = parse_date_to_ymd6(payload.get("receipt_date"))
    if ymd is None:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่รับเงินให้ถูกต้อง (วว/ดด/ปป)")
    yar = ymd // 10000
    mon = (ymd // 100) % 100
    if not (1 <= mon <= 12):
        raise HTTPException(status_code=400, detail="เดือนของวันที่รับเงินไม่ถูกต้อง")

    # Date lock check BIKCDE ('1','DA',doc_code)
    da_row = db.execute(
        text('SELECT COALESCE("VA1CDE",0) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'DA\' AND TRIM("CNOCDE")=:dcd LIMIT 1'),
        {"dcd": doc_code},
    ).fetchone()
    if da_row and i(da_row[0]) > 0 and ymd < i(da_row[0]):
        raise HTTPException(status_code=400, detail="วันที่รับเงินน้อยกว่าวันที่ปิดงวดบันทึกข้อมูลที่กำหนดไว้")

    pay_type = s(payload.get("pay_type")) or "1"
    if doc_code == "415":
        cno = "2880088" if pay_type == "1" else "2880099"
    else:
        cno = s(payload.get("customer_code")) or "2992299"

    cname = s(payload.get("customer_name"))
    addr1 = s(payload.get("address_1"))
    addr2 = s(payload.get("address_2"))
    tax_id = s(payload.get("tax_id"))
    if not cname:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อลูกค้า")
    if not addr1:
        raise HTTPException(status_code=400, detail="กรุณาระบุที่อยู่บรรทัดที่ 1")

    amt = round(f(payload.get("amount")), 2)
    if amt <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนเงินรับมากกว่า 0")

    pay_method = s(payload.get("pay_method")) or "1"
    if pay_method not in ("1", "2", "3", "4"):
        raise HTTPException(status_code=400, detail="กรุณาเลือกวิธีการชำระเงิน (เงินสด / เงินโอน / เช็ค / บัตรเครดิต)")

    bank_code = s(payload.get("bank_code"))
    cheque_no = s(payload.get("cheque_no"))
    check_area = s(payload.get("check_area")).upper()
    due_ymd = parse_date_to_ymd6(payload.get("due_date"))

    if pay_method in ("1", "4"):
        if cheque_no or due_ymd or check_area:
            raise HTTPException(status_code=400, detail="ชำระด้วยเงินสดหรือบัตรเครดิต ต้องไม่ระบุเลขที่เช็ค วันครบกำหนด หรือเขตเช็ค")
        if pay_method == "1" and not bank_code:
            bank_code = CASH_BANK_DEFAULT.get(eff_brn, "")
        due_ymd = 0
    else:
        if due_ymd is None:
            raise HTTPException(status_code=400, detail="ชำระด้วยเงินโอนหรือเช็ค กรุณาระบุวันที่ครบกำหนดให้ถูกต้อง")
        if not cheque_no:
            raise HTTPException(status_code=400, detail="ชำระด้วยเงินโอนหรือเช็ค กรุณาระบุเลขที่เช็ค/เลขที่อ้างอิง")
        if check_area not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาเลือกพื้นที่เช็ค (L = ในเขต / U = ต่างจังหวัด)")
        dup = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKAM1"
                WHERE TRIM(COALESCE("CMPAM1",''))=:c AND TRIM(COALESCE("BRNAM1",''))=:b
                  AND TRIM(COALESCE("BNKAM1",''))=:bk AND TRIM(COALESCE("NTEAM1",''))=:chq
                LIMIT 1
            """),
            {"c": eff_cmp, "b": eff_brn, "bk": bank_code, "chq": cheque_no},
        ).fetchone()
        if dup:
            raise HTTPException(status_code=400, detail=f"เลขที่เช็ค/อ้างอิง {cheque_no} ของธนาคาร {bank_code} มีอยู่ในระบบแล้ว")

    if not bank_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสธนาคาร")
    bk_row = db.execute(
        text('SELECT COALESCE("VA1CDE",0) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:bk LIMIT 1'),
        {"bk": bank_code},
    ).fetchone()
    if not bk_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคาร {bank_code} ในระบบ")

    bank_acct = f"{i(bk_row[0]):06d}"
    if doc_code == "415":
        cr_acct = "860970" if pay_type == "1" else "860975"
        nar = cname[:50]
    else:
        cr_acct = "578000"
        nar = f"{cname}  {_type_desc('414', pay_type)}"[:50]

    dep_code = "02" if pay_type == "1" else "03"
    pfx = f"{eff_brn}{dep_code}"
    dno = allocate_biknb1(db, yar, eff_cmp, eff_brn, doc_code, mon)
    abb_dc = db.execute(
        text('SELECT TRIM(COALESCE("ABBCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'DC\' AND TRIM("CNOCDE")=:dcd LIMIT 1'),
        {"dcd": doc_code},
    ).fetchone()
    abb_str = s(abb_dc[0]) if abb_dc else doc_code

    db.execute(
        text("""
            INSERT INTO iszdta."BIKRTY" (
                "STSRTY","YARRTY","CMPRTY","BRNRTY","CNORTY","TNMRTY","TA1RTY","TA2RTY","TAXRTY",
                "DEPRTY","PTPRTY","IDTRTY","DCDRTY","DNORTY","SEQRTY","CYTRTY","CYRRTY",
                "ATPRTY","CATRTY","AMTRTY","DDTRTY","PINRTY","BAKRTY","NOTRTY","NTYRTY",
                "TGLRTY","RGCRTY","RGDRTY","RGSRTY","TCFRTY","NARRTY"
            ) VALUES (
                'A', :yar, :cmp, :brn, :cno, :tnm, :ta1, :ta2, :tax,
                :dep, 'P', :idt, '176', :dno, 1, 'BHT', 1,
                'C', :amt, :amt, :ddt, :pin, :bak, :chq, :nty,
                'N', :rgc, :dno, 1, :tcf, :nar
            )
        """),
        {
            "yar": yar, "cmp": eff_cmp, "brn": eff_brn, "cno": cno[:7],
            "tnm": cname[:50], "ta1": addr1[:50], "ta2": addr2[:50], "tax": tax_id[:13],
            "dep": dep_code, "idt": ymd, "dno": dno, "amt": amt, "ddt": due_ymd,
            "pin": check_area[:1], "bak": bank_code[:3], "chq": cheque_no[:8],
            "nty": pay_method, "rgc": doc_code, "tcf": pay_type, "nar": nar,
        },
    )

    usr = s(payload.get("user_id")) or "ADMIN"
    udt, tim = today_ymd6(), now_hhmmss()
    gl_lines = [
        (1, bank_acct[0], bank_acct[1], bank_acct[2:4], bank_acct[4:6].ljust(3), "D"),
        (2, cr_acct[0], cr_acct[1], cr_acct[2:4], cr_acct[4:6].ljust(3), "C"),
    ]
    for seq, agp, asg, atp, arn, dcr in gl_lines:
        common_gl = {
            "yar": yar, "cmp": eff_cmp, "brn": eff_brn, "prd": mon, "dcd": doc_code,
            "dno": dno, "seq": seq, "ddt": ymd, "nar": nar, "rvc": cno[:7],
            "pfx": pfx, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
            "dcr": dcr, "amt": amt, "chq": cheque_no[:10], "usr": usr[:10], "udt": udt, "tim": tim,
        }
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
                    "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
                    "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1",
                    "CHQGT1","BNOGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                    0,:ddt,:nar,:rvc,'102','',0,0,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,
                    :chq,0,'N',:usr,:udt,:tim
                )
            """),
            common_gl,
        )
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
                    "BATGMM","DDTGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
                    "PFXGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DCRGMM","AMTGMM",
                    "CHQGMM","BNOGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                    0,:ddt,:nar,:rvc,'102','',0,0,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,
                    :chq,0,'N',:usr,:udt,:tim
                )
            """),
            common_gl,
        )

    if doc_code == "414":
        ym1_dno = f"{yar:02d}/414-{dno:06d}"
        db.execute(
            text("""
                INSERT INTO iszdta."BIKYM1" (
                    "STSYM1","YARYM1","CMPYM1","BRNYM1","VNOYM1","DCDYM1","DNOYM1","SEQYM1",
                    "DEPYM1","IDTYM1","PRTYM1","PRCYM1","ATPYM1","CYTYM1","CYRYM1",
                    "FLGYM1","DDTYM1","CDTYM1","ABBYM1","ACYYM1","BCYYM1","AVCYM1",
                    "BALYM1","AMTYM1","AVBYM1","PINYM1","BNKYM1","NTEYM1","NTPYM1"
                ) VALUES (
                    'A',:yar,:cmp,:brn,'99909','602',:ym1_dno,0,
                    :dep,:idt,'Y','U','D','BHT',1,
                    'N',:ddt,:ddt,:abb,:amt,:amt,:amt,
                    :amt,:amt,:amt,:pin,:bak,:chq,:nty
                )
            """),
            {
                "yar": yar, "cmp": eff_cmp, "brn": eff_brn, "ym1_dno": ym1_dno,
                "dep": dep_code, "idt": ymd, "ddt": due_ymd, "abb": abb_str[:3],
                "amt": amt, "pin": check_area[:1], "bak": bank_code[:3],
                "chq": cheque_no[:15], "nty": pay_method,
            },
        )

    db.commit()
    return get_receipt_detail(db, doc_code=doc_code, year=yar, company_code=eff_cmp, branch_code=eff_brn, receipt_no=dno)


def cancel_receipt(db: Session, *, doc_code: str, year: int, company_code: str, branch_code: str, receipt_no: int) -> Dict[str, Any]:
    r = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSRTY"), ''), 'A') AS sts, "IDTRTY"
            FROM iszdta."BIKRTY"
            WHERE COALESCE("YARRTY",0)=:y AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
            LIMIT 1
        """),
        {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dcd": doc_code, "dno": receipt_no},
    ).fetchone()
    if not r:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินที่ต้องการยกเลิก")
    if s(r[0]) == "I":
        raise HTTPException(status_code=400, detail="ใบรับเงินนี้ถูกยกเลิกไปแล้ว")

    if doc_code == "414":
        ym1_dno = f"{year:02d}/414-{receipt_no:06d}"
        ym1 = db.execute(
            text("""
                SELECT COALESCE("AMTYM1",0), COALESCE("BALYM1",0), COALESCE("AVBYM1",0)
                FROM iszdta."BIKYM1"
                WHERE COALESCE("YARYM1",0)=:y AND TRIM(COALESCE("CMPYM1",''))=:c
                  AND TRIM(COALESCE("BRNYM1",''))=:b AND TRIM(COALESCE("VNOYM1",''))='99909'
                  AND TRIM(COALESCE("DCDYM1",''))='602' AND TRIM(COALESCE("DNOYM1",''))=:dno
                LIMIT 1
            """),
            {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dno": ym1_dno},
        ).fetchone()
        if ym1 and (round(f(ym1[0]), 2) != round(f(ym1[1]), 2) or round(f(ym1[0]), 2) != round(f(ym1[2]), 2)):
            raise HTTPException(status_code=400, detail="เอกสารนี้ถูกนำไปตัดยอดแล้ว ไม่สามารถยกเลิกได้")
        db.execute(
            text("""
                DELETE FROM iszdta."BIKYM1"
                WHERE COALESCE("YARYM1",0)=:y AND TRIM(COALESCE("CMPYM1",''))=:c
                  AND TRIM(COALESCE("BRNYM1",''))=:b AND TRIM(COALESCE("VNOYM1",''))='99909'
                  AND TRIM(COALESCE("DCDYM1",''))='602' AND TRIM(COALESCE("DNOYM1",''))=:dno
            """),
            {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dno": ym1_dno},
        )

    idt = i(r[1])
    prd = (idt // 100) % 100 if idt > 0 else 1
    gl_params = {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "prd": prd, "dcd": doc_code, "dno": receipt_no}
    db.execute(
        text("""
            DELETE FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND TRIM(COALESCE("BRNGT1",''))=:b AND COALESCE("PRDGT1",0)=:prd
              AND TRIM(COALESCE("DCDGT1",''))=:dcd AND COALESCE("DNOGT1",0)=:dno
        """),
        gl_params,
    )
    db.execute(
        text("""
            DELETE FROM iszdta."GSKGMM"
            WHERE COALESCE("YARGMM",0)=:y AND TRIM(COALESCE("CMPGMM",''))=:c
              AND TRIM(COALESCE("BRNGMM",''))=:b AND COALESCE("PRDGMM",0)=:prd
              AND TRIM(COALESCE("DCDGMM",''))=:dcd AND COALESCE("DNOGMM",0)=:dno
        """),
        gl_params,
    )
    db.execute(
        text("""
            UPDATE iszdta."BIKRTY"
            SET "STSRTY" = 'I'
            WHERE COALESCE("YARRTY",0)=:y AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
        """),
        {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dcd": doc_code, "dno": receipt_no},
    )
    db.commit()
    return {"ok": True, "status": "I"}
