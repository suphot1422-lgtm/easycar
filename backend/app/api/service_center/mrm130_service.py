"""
MRM130 (Doc 414: รับเงินมัดจำล่วงหน้า) & MRM260 (Doc 415: รับเงินอื่นๆ) + Print MRM131/MRM261.
Writes: BIKRTY (DCDRTY='176', RGCRTY='414'/'415', SEQRTY=1), BIKNB1, GSKGT1, GSKGMM,
and (for 414 only) BIKYM1 (VNOYM1='99909', DCDYM1='602', DNOYM1='<YY>/414-<6d>', SEQYM1=0).
Note: Live iszdta BIKRTY has STSRTY=NULL — treat NULL/''/'A' as Active.
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    allocate_biknb1, dmy6_to_ymd6, ebcdic_order_sql, f, fmt_doc, fmt_ymd6,
    get_company_report_header, i, now_hhmmss, parse_date_to_ymd6,
    parse_dmy_components, parse_mmyyyy, peek_next_biknb1, s,
    thai_baht_text, today_ymd6,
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


def _ym1_dno(year: int, receipt_no: int) -> str:
    return f"{year:02d}/414-{receipt_no:06d}"


def _check_bikym1_guard(
    db: Session, year: int, cmp_c: str, brn_c: str, receipt_no: int, action_label: str
) -> None:
    ym1 = db.execute(
        text("""
            SELECT COALESCE("AMTYM1",0), COALESCE("BALYM1",0), COALESCE("AVBYM1",0)
            FROM iszdta."BIKYM1"
            WHERE COALESCE("YARYM1",0)=:y
              AND TRIM(COALESCE("CMPYM1",''))=:c
              AND TRIM(COALESCE("BRNYM1",''))=:b
              AND TRIM(COALESCE("VNOYM1",''))='99909'
              AND TRIM(COALESCE("DCDYM1",''))='602'
              AND TRIM(COALESCE("DNOYM1",''))=:dno
              AND COALESCE("SEQYM1",0)=0
            LIMIT 1
        """),
        {"y": year, "c": cmp_c, "b": brn_c, "dno": _ym1_dno(year, receipt_no)},
    ).fetchone()
    if not ym1:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลยอดมัดจำตั้งต้นในบัญชีเจ้าหนี้ ไม่สามารถ{action_label}ได้",
        )
    amt_y, bal_y, avb_y = round(f(ym1[0]), 2), round(f(ym1[1]), 2), round(f(ym1[2]), 2)
    if amt_y != bal_y or amt_y != avb_y:
        raise HTTPException(
            status_code=400,
            detail=f"เอกสารนี้ถูกนำไปตัดยอดแล้ว ไม่สามารถ{action_label}ได้",
        )


def _fetch_customer_phone(db: Session, cno: str) -> str:
    cno_s = s(cno)
    if len(cno_s) == 7 and cno_s[0].isdigit() and cno_s[1:].isdigit():
        ety = cno_s[0]
        epn = int(cno_s[1:])
        row = db.execute(
            text("""
                SELECT TRIM(COALESCE("DTLMAS",'')), TRIM(COALESCE("RTLMAS",'')), TRIM(COALESCE("PHNMAS",''))
                FROM iszdta."BIKMAS"
                WHERE TRIM(COALESCE("ETYMAS",''))=:ety AND COALESCE("EPNMAS",0)=:epn
                LIMIT 1
            """),
            {"ety": ety, "epn": epn},
        ).fetchone()
        if row:
            return s(row[0]) or s(row[1]) or s(row[2])
    return ""


def _delete_gl_and_ym1(
    db: Session, *, doc_code: str, year: int, cmp_c: str, brn_c: str, prd: int, receipt_no: int
) -> None:
    if doc_code == "414":
        db.execute(
            text("""
                DELETE FROM iszdta."BIKYM1"
                WHERE COALESCE("YARYM1",0)=:y
                  AND TRIM(COALESCE("CMPYM1",''))=:c
                  AND TRIM(COALESCE("BRNYM1",''))=:b
                  AND TRIM(COALESCE("VNOYM1",''))='99909'
                  AND TRIM(COALESCE("DCDYM1",''))='602'
                  AND TRIM(COALESCE("DNOYM1",''))=:dno
                  AND COALESCE("SEQYM1",0)=0
            """),
            {"y": year, "c": cmp_c, "b": brn_c, "dno": _ym1_dno(year, receipt_no)},
        )
    gl_params = {"y": year, "c": cmp_c, "b": brn_c, "prd": prd, "dcd": doc_code, "dno": receipt_no}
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


def _write_gl_and_ym1(
    db: Session, *, doc_code: str, year: int, cmp_c: str, brn_c: str, mon: int,
    dno: int, ymd: int, due_ymd: int, pay_type: str, pay_method: str,
    bank_code: str, bank_acct: str, cr_acct: str, cno: str, amt: float,
    cheque_no: str, check_area: str, nar: str, dep_code: str, pfx: str, usr: str,
) -> None:
    udt, tim = today_ymd6(), now_hhmmss()
    gl_lines = [
        (1, bank_acct[0], bank_acct[1], bank_acct[2:4], bank_acct[4:6].ljust(3), "D"),
        (2, cr_acct[0], cr_acct[1], cr_acct[2:4], cr_acct[4:6].ljust(3), "C"),
    ]
    for seq, agp, asg, atp, arn, dcr in gl_lines:
        common_gl = {
            "yar": year, "cmp": cmp_c, "brn": brn_c, "prd": mon, "dcd": doc_code,
            "dno": dno, "seq": seq, "ddt": ymd, "nar": nar[:60], "rvc": cno[:7],
            "pfx": pfx, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
            "dcr": dcr, "amt": amt, "chq": cheque_no[:12], "usr": usr[:10], "udt": udt, "tim": tim,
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
        abb_dc = db.execute(
            text('SELECT TRIM(COALESCE("ABBCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'DC\' AND TRIM("CNOCDE")=:dcd LIMIT 1'),
            {"dcd": doc_code},
        ).fetchone()
        abb_str = s(abb_dc[0]) if abb_dc else doc_code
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
                "yar": year, "cmp": cmp_c, "brn": brn_c, "ym1_dno": _ym1_dno(year, dno),
                "dep": dep_code, "idt": ymd, "ddt": due_ymd, "abb": abb_str[:3],
                "amt": amt, "pin": check_area[:1], "bak": bank_code[:3],
                "chq": cheque_no[:8], "nty": pay_method,
            },
        )


def _validate_receipt_payload(
    db: Session,
    *,
    doc_code: str,
    payload: Dict[str, Any],
    fixed_cmp: Optional[str] = None,
    fixed_brn: Optional[str] = None,
) -> Dict[str, Any]:
    eff_cmp = fixed_cmp if fixed_cmp is not None else ("88" if doc_code == "415" else s(payload.get("company_code")))
    eff_brn = fixed_brn if fixed_brn is not None else s(payload.get("branch_code"))
    if not eff_cmp:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if not eff_brn:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขา")

    cm_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": eff_cmp},
    ).fetchone()
    if not cm_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {eff_cmp} ในระบบ")

    bn_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bc LIMIT 1'),
        {"bc": f"{eff_cmp}{eff_brn}"},
    ).fetchone()
    if not bn_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {eff_brn} ของบริษัท {eff_cmp} ในระบบ")

    comps = parse_dmy_components(payload.get("receipt_date"))
    ymd = parse_date_to_ymd6(payload.get("receipt_date"))
    if not comps or ymd is None:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่รับเงินให้ถูกต้อง (วว/ดด/ปป)")
    ce_yr4, mon, _dy = comps
    yar = ymd // 10000
    if not (1 <= mon <= 12):
        raise HTTPException(status_code=400, detail="เดือนของวันที่รับเงินไม่ถูกต้อง")

    period_raw = s(payload.get("period_mmyy"))
    if period_raw:
        prd_pair = parse_mmyyyy(period_raw)
        if not prd_pair or prd_pair != (ce_yr4, mon):
            raise HTTPException(status_code=400, detail="วันที่รับเงินต้องอยู่ในงวดบัญชี (เดือน/ปี) เดียวกัน")

    # Date lock check BIKCDE ('1','DA',doc_code): VA1CDE stores DDMMYY -> convert via dmy6_to_ymd6
    da_row = db.execute(
        text('SELECT COALESCE("VA1CDE",0) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'DA\' AND TRIM("CNOCDE")=:dcd LIMIT 1'),
        {"dcd": doc_code},
    ).fetchone()
    if da_row and i(da_row[0]) > 0:
        lock_ymd = dmy6_to_ymd6(da_row[0])
        if lock_ymd > 0 and ymd < lock_ymd:
            raise HTTPException(status_code=400, detail="วันที่รับเงินน้อยกว่าวันที่ปิดงวดบันทึกข้อมูลที่กำหนดไว้")

    pay_type = s(payload.get("pay_type")) or "1"
    if pay_type not in ("1", "2"):
        raise HTTPException(status_code=400, detail="กรุณาเลือกประเภทเงินรับให้ถูกต้อง")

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

    bank_code = s(payload.get("bank_code")).upper()
    cheque_no = s(payload.get("cheque_no"))
    check_area = s(payload.get("check_area")).upper()
    due_raw = s(payload.get("due_date"))
    due_ymd = parse_date_to_ymd6(due_raw) if due_raw else 0

    if pay_method in ("1", "4"):
        if cheque_no or due_raw or check_area:
            raise HTTPException(status_code=400, detail="ชำระด้วยเงินสดหรือบัตรเครดิต ต้องไม่ระบุเลขที่เช็ค วันครบกำหนด หรือเขตเช็ค")
        if pay_method == "1" and not bank_code:
            bank_code = CASH_BANK_DEFAULT.get(eff_brn, "")
        due_ymd = 0
        cheque_no = ""
        check_area = ""
    else:
        if not due_raw or due_ymd is None or due_ymd <= 0:
            raise HTTPException(status_code=400, detail="ชำระด้วยเงินโอนหรือเช็ค กรุณาระบุวันที่ครบกำหนดให้ถูกต้อง")
        if not cheque_no:
            raise HTTPException(status_code=400, detail="ชำระด้วยเงินโอนหรือเช็ค กรุณาระบุเลขที่เช็ค/เลขที่อ้างอิง")
        if len(cheque_no) > 8:
            raise HTTPException(status_code=400, detail="เลขที่เช็ค/เลขที่อ้างอิงต้องไม่เกิน 8 ตัวอักษร")
        if check_area not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาเลือกเขตเช็ค (ในเขต หรือ ต่างจังหวัด)")
        if not bank_code:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสธนาคาร")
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
    return {
        "cmp": eff_cmp, "brn": eff_brn, "ymd": ymd, "yar": yar, "mon": mon,
        "pay_type": pay_type, "cno": cno, "cname": cname, "addr1": addr1, "addr2": addr2,
        "tax_id": tax_id, "amt": amt, "pay_method": pay_method, "bank_code": bank_code,
        "cheque_no": cheque_no, "check_area": check_area, "due_ymd": due_ymd or 0,
        "bank_acct": bank_acct, "cr_acct": cr_acct, "nar": nar, "dep_code": dep_code,
        "pfx": pfx, "usr": s(payload.get("user_id")) or "ADMIN",
    }


def list_receipts(
    db: Session,
    *,
    doc_code: str,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = None,
    action_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 1000,
) -> Dict[str, Any]:
    eff_cmp = "88" if doc_code == "415" else s(company_code)
    where = [
        'TRIM(COALESCE(r."DCDRTY",\'\')) = \'176\'',
        'COALESCE(r."SEQRTY", 1) = 1',
        'TRIM(COALESCE(r."RGCRTY",\'\')) = :dcd',
    ]
    params: Dict[str, Any] = {"dcd": doc_code, "limit": limit}

    if eff_cmp and eff_cmp.upper() != "ALL":
        where.append('TRIM(COALESCE(r."CMPRTY",\'\')) = :cmp')
        params["cmp"] = eff_cmp
    if s(branch_code) and s(branch_code).upper() != "ALL":
        where.append('TRIM(COALESCE(r."BRNRTY",\'\')) = :brn')
        params["brn"] = s(branch_code)
    d1, d2 = parse_date_to_ymd6(date_from), parse_date_to_ymd6(date_to)
    if d1 is not None:
        where.append('COALESCE(r."IDTRTY", 0) >= :d1')
        params["d1"] = d1
    if d2 is not None:
        where.append('COALESCE(r."IDTRTY", 0) <= :d2')
        params["d2"] = d2
    if s(status) and s(status).upper() != "ALL":
        if s(status).upper() == "A":
            where.append("COALESCE(NULLIF(TRIM(r.\"STSRTY\"), ''), 'A') = 'A'")
        else:
            where.append('TRIM(COALESCE(r."STSRTY",\'\')) = :sts')
            params["sts"] = s(status).upper()

    ym1_join = ""
    ym1_cols = "0 AS ym1_exists, 0 AS ym1_amt, 0 AS ym1_bal, 0 AS ym1_avb"
    if doc_code == "414":
        ym1_join = """
            LEFT JOIN iszdta."BIKYM1" y
              ON COALESCE(y."YARYM1",0) = COALESCE(r."YARRTY",0)
             AND TRIM(COALESCE(y."CMPYM1",'')) = TRIM(COALESCE(r."CMPRTY",''))
             AND TRIM(COALESCE(y."BRNYM1",'')) = TRIM(COALESCE(r."BRNRTY",''))
             AND TRIM(COALESCE(y."VNOYM1",'')) = '99909'
             AND TRIM(COALESCE(y."DCDYM1",'')) = '602'
             AND TRIM(COALESCE(y."DNOYM1",'')) = LPAD(COALESCE(r."YARRTY",0)::bigint::text, 2, '0') || '/414-' || LPAD(COALESCE(r."DNORTY",0)::bigint::text, 6, '0')
             AND COALESCE(y."SEQYM1",0) = 0
        """
        ym1_cols = (
            "CASE WHEN y.\"DNOYM1\" IS NOT NULL THEN 1 ELSE 0 END AS ym1_exists, "
            "COALESCE(y.\"AMTYM1\", 0) AS ym1_amt, "
            "COALESCE(y.\"BALYM1\", 0) AS ym1_bal, "
            "COALESCE(y.\"AVBYM1\", 0) AS ym1_avb"
        )

    rows = db.execute(
        text(f"""
            SELECT COALESCE(NULLIF(TRIM(r."STSRTY"), ''), 'A') AS sts,
                   r."YARRTY", r."CMPRTY", r."BRNRTY", r."DNORTY", r."IDTRTY", r."TCFRTY",
                   r."CNORTY", r."TNMRTY", r."NTYRTY", r."BAKRTY", r."NOTRTY", r."DDTRTY",
                   r."AMTRTY", r."NARRTY", r."RGCRTY", {ym1_cols}
            FROM iszdta."BIKRTY" r
            {ym1_join}
            WHERE {' AND '.join(where)}
            ORDER BY r."YARRTY" DESC, r."IDTRTY" DESC, r."DNORTY" DESC
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    q_low = s(search).lower()
    act_flt = s(action_filter).upper() or "ALL"
    items: List[Dict[str, Any]] = []
    for r in rows:
        brn = s(r["BRNRTY"])
        dno = i(r["DNORTY"])
        tcf = s(r["TCFRTY"]) or "1"
        nty = s(r["NTYRTY"]) or "1"
        sts = s(r["sts"]) or "A"
        if sts != "A":
            editable = False
        elif doc_code == "415":
            editable = True
        else:
            amt_y, bal_y, avb_y = round(f(r["ym1_amt"]), 2), round(f(r["ym1_bal"]), 2), round(f(r["ym1_avb"]), 2)
            editable = (i(r["ym1_exists"]) == 1 and amt_y == bal_y and amt_y == avb_y)

        if act_flt == "EDITABLE" and not editable:
            continue
        if act_flt == "VIEW_ONLY" and editable:
            continue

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
            "status": sts,
            "is_editable": editable,
            "is_cancellable": editable,
        }
        if q_low and q_low not in " ".join([
            item["receipt_no"], item["print_no"], item["customer_code"],
            item["customer_name"], item["cheque_no"], item["narration"],
        ]).lower():
            continue
        items.append(item)

    active_total = round(sum(x["amount"] for x in items if x["status"] == "A"), 2)
    return {"total": len(items), "total_active_amount": active_total, "items": items}


def get_receipt_detail(
    db: Session, *, doc_code: str, year: int, company_code: str, branch_code: str, receipt_no: int
) -> Dict[str, Any]:
    r = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSRTY"), ''), 'A') AS sts,
                   "YARRTY","CMPRTY","BRNRTY","DNORTY","IDTRTY","TCFRTY","CNORTY",
                   "TNMRTY","TA1RTY","TA2RTY","TAXRTY","NTYRTY","PINRTY","BAKRTY",
                   "NOTRTY","DDTRTY","AMTRTY","NARRTY","DEPRTY","RGCRTY"
            FROM iszdta."BIKRTY"
            WHERE COALESCE("YARRTY",0)=:y
              AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b
              AND TRIM(COALESCE("DCDRTY",''))='176'
              AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
              AND COALESCE("SEQRTY",1)=1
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
                   TRIM(COALESCE(NULLIF(TRIM(a."TNMAC1"),''), a."ENMAC1", '')) AS acc_name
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

    sts = s(r["sts"]) or "A"
    editable = (sts == "A")
    if doc_code == "414" and editable:
        ym1 = db.execute(
            text("""
                SELECT COALESCE("AMTYM1",0), COALESCE("BALYM1",0), COALESCE("AVBYM1",0)
                FROM iszdta."BIKYM1"
                WHERE COALESCE("YARYM1",0)=:y AND TRIM(COALESCE("CMPYM1",''))=:c
                  AND TRIM(COALESCE("BRNYM1",''))=:b AND TRIM(COALESCE("VNOYM1",''))='99909'
                  AND TRIM(COALESCE("DCDYM1",''))='602' AND TRIM(COALESCE("DNOYM1",''))=:dno
                  AND COALESCE("SEQYM1",0)=0
                LIMIT 1
            """),
            {"y": year, "c": company_code.strip(), "b": branch_code.strip(), "dno": _ym1_dno(year, receipt_no)},
        ).fetchone()
        if not ym1 or round(f(ym1[0]), 2) != round(f(ym1[1]), 2) or round(f(ym1[0]), 2) != round(f(ym1[2]), 2):
            editable = False

    brn = s(r["BRNRTY"])
    hdr = get_company_report_header(db, company_code.strip(), brn)
    bk_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:bk LIMIT 1'),
        {"bk": s(r["BAKRTY"])},
    ).fetchone()

    cno_s = s(r["CNORTY"])
    phone = _fetch_customer_phone(db, cno_s)
    amt = round(f(r["AMTRTY"]), 2)
    tcf = s(r["TCFRTY"]) or "1"
    nty = s(r["NTYRTY"]) or "1"
    return {
        "year": year,
        "company_code": s(r["CMPRTY"]),
        "company_name": hdr["company_name_th"],
        "company_address": hdr["address"],
        "company_tax_id": hdr["tax_id"],
        "branch_code": brn,
        "branch_name": hdr["branch_name_th"],
        "branch_abbr": hdr["branch_name_en"],
        "receipt_no": fmt_doc(r["DNORTY"]),
        "receipt_no_int": i(r["DNORTY"]),
        "print_no": f"{BRANCH_PREFIX.get(brn, '')}{fmt_doc(r['DNORTY'])}",
        "receipt_date": fmt_ymd6(idt),
        "pay_type": tcf,
        "pay_type_label": _type_desc(doc_code, tcf),
        "customer_code": cno_s,
        "customer_name": s(r["TNMRTY"]),
        "address_1": s(r["TA1RTY"]),
        "address_2": s(r["TA2RTY"]),
        "tax_id": s(r["TAXRTY"]),
        "phone": phone,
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
        "status": sts,
        "is_editable": editable,
        "is_cancellable": editable,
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


def preview_next_receipt_no(
    db: Session, *, doc_code: str, company_code: str, branch_code: str, receipt_date: str
) -> Dict[str, Any]:
    eff_cmp = "88" if doc_code == "415" else s(company_code) or "99"
    eff_brn = s(branch_code) or "00"
    ymd = parse_date_to_ymd6(receipt_date) or today_ymd6()
    yar = ymd // 10000
    mon = (ymd // 100) % 100
    nxt = peek_next_biknb1(db, yar, eff_cmp, eff_brn, doc_code, mon)
    return {"next_receipt_no": fmt_doc(nxt), "year": yar, "month": mon}


def create_receipt(db: Session, *, doc_code: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    v = _validate_receipt_payload(db, doc_code=doc_code, payload=payload)
    dno = allocate_biknb1(db, v["yar"], v["cmp"], v["brn"], doc_code, v["mon"])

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
            "yar": v["yar"], "cmp": v["cmp"], "brn": v["brn"], "cno": v["cno"][:7],
            "tnm": v["cname"][:50], "ta1": v["addr1"][:50], "ta2": v["addr2"][:50], "tax": v["tax_id"][:13],
            "dep": v["dep_code"], "idt": v["ymd"], "dno": dno, "amt": v["amt"], "ddt": v["due_ymd"],
            "pin": v["check_area"][:1], "bak": v["bank_code"][:3], "chq": v["cheque_no"][:8],
            "nty": v["pay_method"], "rgc": doc_code, "tcf": v["pay_type"], "nar": v["nar"][:60],
        },
    )

    _write_gl_and_ym1(
        db, doc_code=doc_code, year=v["yar"], cmp_c=v["cmp"], brn_c=v["brn"], mon=v["mon"],
        dno=dno, ymd=v["ymd"], due_ymd=v["due_ymd"], pay_type=v["pay_type"], pay_method=v["pay_method"],
        bank_code=v["bank_code"], bank_acct=v["bank_acct"], cr_acct=v["cr_acct"], cno=v["cno"],
        amt=v["amt"], cheque_no=v["cheque_no"], check_area=v["check_area"], nar=v["nar"],
        dep_code=v["dep_code"], pfx=v["pfx"], usr=v["usr"],
    )
    db.commit()
    return get_receipt_detail(db, doc_code=doc_code, year=v["yar"], company_code=v["cmp"], branch_code=v["brn"], receipt_no=dno)


def update_receipt(
    db: Session,
    *,
    doc_code: str,
    year: int,
    company_code: str,
    branch_code: str,
    receipt_no: int,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    cmp_c, brn_c = company_code.strip(), branch_code.strip()
    existing = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSRTY"), ''), 'A') AS sts, "IDTRTY"
            FROM iszdta."BIKRTY"
            WHERE COALESCE("YARRTY",0)=:y
              AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b
              AND TRIM(COALESCE("DCDRTY",''))='176'
              AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
              AND COALESCE("SEQRTY",1)=1
            LIMIT 1
        """),
        {"y": year, "c": cmp_c, "b": brn_c, "dcd": doc_code, "dno": receipt_no},
    ).fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินที่ต้องการแก้ไข")
    if s(existing[0]) == "I":
        raise HTTPException(status_code=400, detail="ใบรับเงินนี้ถูกยกเลิกไปแล้ว ไม่สามารถแก้ไขได้")

    if doc_code == "414":
        _check_bikym1_guard(db, year, cmp_c, brn_c, receipt_no, "แก้ไข")

    v = _validate_receipt_payload(db, doc_code=doc_code, payload=payload, fixed_cmp=cmp_c, fixed_brn=brn_c)
    old_idt = i(existing[1])
    old_prd = (old_idt // 100) % 100 if old_idt > 0 else 1

    # Delete old GL & BIKYM1 BEFORE updating header and rewriting (same DNORTY — NO allocate_biknb1)
    _delete_gl_and_ym1(db, doc_code=doc_code, year=year, cmp_c=cmp_c, brn_c=brn_c, prd=old_prd, receipt_no=receipt_no)

    db.execute(
        text("""
            UPDATE iszdta."BIKRTY"
            SET "STSRTY"='A', "CNORTY"=:cno, "TNMRTY"=:tnm, "TA1RTY"=:ta1, "TA2RTY"=:ta2,
                "TAXRTY"=:tax, "DEPRTY"=:dep, "IDTRTY"=:idt, "CATRTY"=:amt, "AMTRTY"=:amt,
                "DDTRTY"=:ddt, "PINRTY"=:pin, "BAKRTY"=:bak, "NOTRTY"=:chq, "NTYRTY"=:nty,
                "TCFRTY"=:tcf, "NARRTY"=:nar
            WHERE COALESCE("YARRTY",0)=:y
              AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b
              AND TRIM(COALESCE("DCDRTY",''))='176'
              AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
              AND COALESCE("SEQRTY",1)=1
        """),
        {
            "cno": v["cno"][:7], "tnm": v["cname"][:50], "ta1": v["addr1"][:50], "ta2": v["addr2"][:50],
            "tax": v["tax_id"][:13], "dep": v["dep_code"], "idt": v["ymd"], "amt": v["amt"],
            "ddt": v["due_ymd"], "pin": v["check_area"][:1], "bak": v["bank_code"][:3],
            "chq": v["cheque_no"][:8], "nty": v["pay_method"], "tcf": v["pay_type"],
            "nar": v["nar"][:60], "y": year, "c": cmp_c, "b": brn_c, "dcd": doc_code, "dno": receipt_no,
        },
    )

    _write_gl_and_ym1(
        db, doc_code=doc_code, year=year, cmp_c=cmp_c, brn_c=brn_c, mon=v["mon"],
        dno=receipt_no, ymd=v["ymd"], due_ymd=v["due_ymd"], pay_type=v["pay_type"], pay_method=v["pay_method"],
        bank_code=v["bank_code"], bank_acct=v["bank_acct"], cr_acct=v["cr_acct"], cno=v["cno"],
        amt=v["amt"], cheque_no=v["cheque_no"], check_area=v["check_area"], nar=v["nar"],
        dep_code=v["dep_code"], pfx=v["pfx"], usr=v["usr"],
    )
    db.commit()
    return get_receipt_detail(db, doc_code=doc_code, year=year, company_code=cmp_c, branch_code=brn_c, receipt_no=receipt_no)


def cancel_receipt(
    db: Session, *, doc_code: str, year: int, company_code: str, branch_code: str, receipt_no: int
) -> Dict[str, Any]:
    cmp_c, brn_c = company_code.strip(), branch_code.strip()
    r = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSRTY"), ''), 'A') AS sts, "IDTRTY"
            FROM iszdta."BIKRTY"
            WHERE COALESCE("YARRTY",0)=:y
              AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b
              AND TRIM(COALESCE("DCDRTY",''))='176'
              AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
              AND COALESCE("SEQRTY",1)=1
            LIMIT 1
        """),
        {"y": year, "c": cmp_c, "b": brn_c, "dcd": doc_code, "dno": receipt_no},
    ).fetchone()
    if not r:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินที่ต้องการยกเลิก")
    if s(r[0]) == "I":
        raise HTTPException(status_code=400, detail="ใบรับเงินนี้ถูกยกเลิกไปแล้ว")

    if doc_code == "414":
        _check_bikym1_guard(db, year, cmp_c, brn_c, receipt_no, "ยกเลิก")

    idt = i(r[1])
    prd = (idt // 100) % 100 if idt > 0 else 1
    _delete_gl_and_ym1(db, doc_code=doc_code, year=year, cmp_c=cmp_c, brn_c=brn_c, prd=prd, receipt_no=receipt_no)
    db.execute(
        text("""
            UPDATE iszdta."BIKRTY"
            SET "STSRTY" = 'I'
            WHERE COALESCE("YARRTY",0)=:y
              AND TRIM(COALESCE("CMPRTY",''))=:c
              AND TRIM(COALESCE("BRNRTY",''))=:b
              AND TRIM(COALESCE("DCDRTY",''))='176'
              AND TRIM(COALESCE("RGCRTY",''))=:dcd
              AND COALESCE("DNORTY",0)=:dno
              AND COALESCE("SEQRTY",1)=1
        """),
        {"y": year, "c": cmp_c, "b": brn_c, "dcd": doc_code, "dno": receipt_no},
    )
    db.commit()
    return {"ok": True, "status": "I"}


def search_mrm130_customers(
    db: Session,
    *,
    ctyp: str = "2",
    q: Optional[str] = None,
    customer_type: str = "ALL",
    limit: int = 100,
    exact: Optional[str] = None,
) -> Dict[str, Any]:
    """MRM130 customer search: ctyp='1' (BIKMAS retail) or ctyp='2' (BIKCM1 AR)."""
    mode = s(ctyp) or "2"
    params: Dict[str, Any] = {"limit": limit}

    if mode == "1":
        where = ["COALESCE(NULLIF(TRIM(m.\"STSMAS\"), ''), 'A') = 'A'"]
        if s(exact):
            ex = s(exact)
            if len(ex) == 7 and ex.isdigit():
                where.append('TRIM(COALESCE(m."ETYMAS",\'\')) = :ex_ety AND COALESCE(m."EPNMAS",0) = :ex_epn')
                params["ex_ety"] = ex[0]
                params["ex_epn"] = int(ex[1:])
            else:
                where.append('(TRIM(COALESCE(m."ETYMAS",\'\')) || LPAD(COALESCE(m."EPNMAS",0)::bigint::text, 6, \'0\')) = :ex')
                params["ex"] = ex
        elif s(q):
            where.append("""(
                (TRIM(COALESCE(m."ETYMAS",'')) || LPAD(COALESCE(m."EPNMAS",0)::bigint::text, 6, '0')) LIKE :q
                OR UPPER(TRIM(COALESCE(m."FNMMAS",''))) LIKE :q
                OR UPPER(TRIM(COALESCE(m."LNMMAS",''))) LIKE :q
                OR UPPER(TRIM(COALESCE(e."CDNECI",''))) LIKE :q
            )""")
            params["q"] = f"%{s(q).upper()}%"

        rows = db.execute(
            text(f"""
                SELECT TRIM(COALESCE(m."ETYMAS",'')) || LPAD(COALESCE(m."EPNMAS",0)::bigint::text, 6, '0') AS code,
                       TRIM(COALESCE(p."TNMCDE",'')) AS prefix,
                       TRIM(COALESCE(m."FNMMAS",'')) AS fname,
                       TRIM(COALESCE(m."LNMMAS",'')) AS lname,
                       TRIM(COALESCE(NULLIF(TRIM(m."AD1MAS"),''), m."RA1MAS", '')) AS addr1,
                       TRIM(COALESCE(NULLIF(TRIM(m."AD2MAS"),''), m."RA2MAS", '')) AS addr2,
                       TRIM(COALESCE(NULLIF(TRIM(m."DTLMAS"),''), NULLIF(TRIM(m."RTLMAS"),''), m."PHNMAS", '')) AS phone,
                       TRIM(COALESCE(e."CDNECI",'')) AS tax_id
                FROM iszdta."BIKMAS" m
                LEFT JOIN iszdta."BIKCDE" p
                  ON TRIM(p."FMTCDE")='1' AND TRIM(p."CIDCDE")='PE'
                 AND TRIM(p."CNOCDE")=TRIM(COALESCE(m."PREMAS",''))
                LEFT JOIN iszdta."BIKECI" e
                  ON TRIM(COALESCE(e."ETYECI",''))=TRIM(COALESCE(m."ETYMAS",''))
                 AND COALESCE(e."EPNECI",0)=COALESCE(m."EPNMAS",0)
                 AND TRIM(COALESCE(e."CDCECI",''))='001'
                WHERE {' AND '.join(where)}
                ORDER BY TRIM(COALESCE(m."ETYMAS",'')) ASC, COALESCE(m."EPNMAS",0) ASC
                LIMIT :limit
            """),
            params,
        ).mappings().all()

        items = []
        for r in rows:
            full_name = f"{s(r['prefix'])}{s(r['fname'])} {s(r['lname'])}".strip()
            items.append({
                "code": s(r["code"]),
                "name": full_name,
                "addr1": s(r["addr1"]),
                "addr2": s(r["addr2"]),
                "tax_id": s(r["tax_id"]),
                "phone": s(r["phone"]),
                "customer_type": "1",
                "ctyp": "1",
            })
        return {"ctyp": "1", "items": items}

    where = ["COALESCE(NULLIF(TRIM(c.\"STSCM1\"), ''), 'A') = 'A'"]
    ctype = s(customer_type).upper()
    if ctype in ("1", "2"):
        where.append('LEFT(TRIM(c."CNOCM1"), 1) = :ctype')
        params["ctype"] = ctype
    if s(exact):
        where.append('UPPER(TRIM(c."CNOCM1")) = :exact')
        params["exact"] = s(exact).upper()
    elif s(q):
        where.append("""(
            UPPER(TRIM(c."CNOCM1")) LIKE :q
            OR UPPER(TRIM(COALESCE(c."TNMCM1",''))) LIKE :q
            OR UPPER(TRIM(COALESCE(c."ENMCM1",''))) LIKE :q
        )""")
        params["q"] = f"%{s(q).upper()}%"

    order_sql = ebcdic_order_sql('c."CNOCM1"')
    rows = db.execute(
        text(f"""
            SELECT TRIM(c."CNOCM1") AS code,
                   TRIM(COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), c."ENMCM1", '')) AS name,
                   TRIM(COALESCE(c."TA1CM1",'')) AS addr1,
                   TRIM(COALESCE(c."TA2CM1",'')) AS addr2,
                   CASE
                     WHEN TRIM(COALESCE(a."DTLAM3",'')) <> '' OR COALESCE(a."CRLAM3",0) > 0
                     THEN TRIM(COALESCE(a."DTLAM3",'')) || LPAD(COALESCE(a."CRLAM3",0)::bigint::text, 9, '0')
                     ELSE ''
                   END AS tax_id,
                   LEFT(TRIM(c."CNOCM1"), 1) AS customer_type
            FROM iszdta."BIKCM1" c
            LEFT JOIN iszdta."BIKAM3" a
              ON TRIM(COALESCE(a."CNOAM3",'')) = TRIM(c."CNOCM1")
             AND TRIM(COALESCE(a."ACCAM3",'')) = '0000'
            WHERE {' AND '.join(where)}
            ORDER BY {order_sql}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items = [
        {
            "code": s(r["code"]),
            "name": s(r["name"]),
            "addr1": s(r["addr1"]),
            "addr2": s(r["addr2"]),
            "tax_id": s(r["tax_id"]),
            "phone": "",
            "customer_type": s(r["customer_type"]),
            "ctyp": "2",
        }
        for r in rows
    ]
    return {"ctyp": "2", "items": items}
