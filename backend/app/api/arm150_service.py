"""
ARM150 / ARM151 — Credit Note & Debit Note Service (ใบลดหนี้ / ใบเพิ่มหนี้ตามใบกำกับภาษี)
Blueprint: IBM AS/400 ISZLIB/DAYSRC (ARM150, ARM150C, ARM150S, ARM150P, ARM151, ARM151P, ARM151PB)
Database: PostgreSQL schema `iszdta` ONLY (READ-ONLY blueprint from AS/400; zero `public` schema usage).
"""
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session


ARM150_DOC_CODES: Dict[str, str] = {
    "151": "ใบลดหนี้ - ปรับปรุงราคาสินค้า",
    "153": "ใบลดหนี้ - รับคืนสินค้าเข้าคลัง",
    "154": "ใบลดหนี้ - ยกเลิกใบกำกับภาษี/ใบส่งของ",
    "131": "ใบเพิ่มหนี้ - ปรับปรุงราคาสินค้า",
    "133": "ใบเพิ่มหนี้ - ปรับเพิ่มรายการสินค้า",
    "134": "ใบเพิ่มหนี้ - อ้างอิงยกเลิกใบส่งของ",
}
ARM150_VALID_DCDS = tuple(ARM150_DOC_CODES.keys())


class Arm150ItemInput(BaseModel):
    seq: Optional[int] = None
    status: str = "A"
    product_code: str = ""
    description: str = ""
    color_code: str = ""
    qty_major: float = 0.0
    qty_minor: float = 0.0
    unit_price_major: float = 0.0
    unit_price_minor: float = 0.0
    discount_pct: float = 0.0
    amount: Optional[float] = None
    ref_invoice_no: str = ""
    ref_invoice_date: str = ""
    ref_invoice_amount: float = 0.0
    line_branch: str = ""
    line_department: str = ""
    lot_no: int = 0


class Arm150SettlementInput(BaseModel):
    invoice_year: int = 0
    invoice_doc_code: str = "112"
    invoice_no: str
    invoice_seq: int = 1
    invoice_date: str = ""
    due_date: str = ""
    department_code: str = ""
    invoice_amount: float = 0.0
    open_balance: float = 0.0
    allocated_amount: float = 0.0
    narration: str = ""


class Arm150SaveRequest(BaseModel):
    accfa: str = "N"
    company_code: str = "99"
    branch_code: str = "00"
    gl_period: str = ""
    doc_date: str
    doc_group: str = "15"
    doc_action: str = "1"
    doc_code: Optional[str] = None
    old_doc_code: Optional[str] = None
    year: Optional[int] = None
    user_id: Optional[str] = None
    customer_type: str = "2"
    customer_code: str
    refer_customer_code: str = ""
    salesman_code: str = ""
    department_code: str = "00"
    warehouse_code: str = "CEN"
    chassis_no: str = ""
    vat_flag: str = "Y"
    vat_rate: float = 7.0
    vat_calc_type: str = "E"
    vat_override: Optional[float] = None
    reason_1: str = ""
    reason_2: str = ""
    reason_3: str = ""
    original_invoice_total: float = 0.0
    items: List[Arm150ItemInput] = Field(default_factory=list)
    settlements: List[Arm150SettlementInput] = Field(default_factory=list)


class Arm150CancelRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: Optional[str] = None
    year: Optional[int] = None
    reason: str = ""


def _r2(val: Any) -> float:
    d = Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return float(d)


def _r3(val: Any) -> float:
    d = Decimal(str(val or 0)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    return float(d)


def _fmt_dmy(num_date: Any) -> str:
    if not num_date:
        return ""
    try:
        iv = int(num_date)
    except (ValueError, TypeError):
        return str(num_date).strip()
    if iv <= 0:
        return ""
    s = str(iv).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(iv)


def _parse_dmy_to_ymd(d_str: Any, label: str = "วันที่เอกสาร", required: bool = True) -> Tuple[int, Optional[datetime.date]]:
    if d_str is None or str(d_str).strip() == "":
        if required:
            raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}")
        return 0, None
    if isinstance(d_str, (int, float, Decimal)) and int(d_str) > 0:
        s6 = str(int(d_str)).zfill(6)[-6:]
        yy, mm, dd = int(s6[0:2]), int(s6[2:4]), int(s6[4:6])
        try:
            dt = datetime.date(2000 + yy, mm, dd)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง")
        return int(s6), dt
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    if s.isdigit() and len(s) == 6:
        dd, mm, yyyy = int(s[0:2]), int(s[2:4]), 2000 + int(s[4:6])
    else:
        parts = s.split("/")
        if len(parts) != 3 or not all(p.isdigit() for p in parts):
            raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง กรุณาระบุเป็น วว/ดด/ปป")
        if len(parts[0]) == 4:
            yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        else:
            dd, mm = int(parts[0]), int(parts[1])
            yr = int(parts[2])
            yyyy = (2000 + yr) if len(parts[2]) == 2 else ((yr - 543) if yr >= 2400 else yr)
    try:
        dt = datetime.date(yyyy, mm, dd)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง")
    return int(f"{str(dt.year)[-2:]}{dt.month:02d}{dt.day:02d}"), dt


def _get_lock_date_ymd(db: Session) -> Tuple[int, str]:
    va1 = db.execute(
        text("""
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1'
              AND TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '112'
            LIMIT 1
        """)
    ).scalar()
    if va1 and int(va1) > 0:
        dmy_s = str(int(va1)).zfill(6)
        lock_ymd = int(f"{dmy_s[4:6]}{dmy_s[2:4]}{dmy_s[0:2]}")
        return lock_ymd, f"{dmy_s[0:2]}/{dmy_s[2:4]}/{dmy_s[4:6]}"
    return 0, ""


def _validate_period_and_lock_date(db: Session, gl_period: str, idt_ymd: int) -> Tuple[int, int]:
    s_ymd = str(idt_ymd).zfill(6)
    idt_yy, idt_mm = int(s_ymd[0:2]), int(s_ymd[2:4])
    if gl_period and str(gl_period).strip():
        raw = str(gl_period).strip().replace("-", "/")
        if "/" in raw:
            parts = raw.split("/")
            if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
                raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
            mm, yy = int(parts[0]), int(parts[1][-2:])
        elif raw.isdigit() and len(raw) == 4:
            mm, yy = int(raw[0:2]), int(raw[2:4])
        else:
            raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
        if mm < 1 or mm > 12 or yy < 1:
            raise HTTPException(status_code=400, detail="งวดบัญชีต้องมีเดือนอยู่ระหว่าง 01 ถึง 12")
        if mm != idt_mm or yy != idt_yy:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสารต้องอยู่ในงวดบัญชี {mm:02d}/{yy:02d} ที่ระบุไว้",
            )
    lock_ymd, lock_disp = _get_lock_date_ymd(db)
    if lock_ymd > 0 and idt_ymd < lock_ymd:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสารอยู่ในงวดที่ปิดการบันทึกข้อมูลแล้ว (ต้องตั้งแต่วันที่ {lock_disp} เป็นต้นไป)",
        )
    return idt_mm, idt_yy


def _split_acc7(acc_raw: Optional[str], default_acc: str = "810100 ") -> Tuple[str, str, str, str]:
    raw = (acc_raw or "").strip() or default_acc
    padded = raw.ljust(7)[:7]
    return padded[0:1], padded[1:2], padded[2:4], padded[4:7]


def _resolve_account_name(db: Session, cmp: str, agp: str, asg: str, atp: str, arn: str) -> str:
    nm = db.execute(
        text("""
            SELECT TRIM("TNMAC1") FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp AND "AGPAC1" = :agp AND "ASGAC1" = :asg
              AND "ATPAC1" = :atp AND TRIM("ARNAC1") = :arn
            LIMIT 1
        """),
        {"cmp": cmp, "agp": agp, "asg": asg, "atp": atp, "arn": arn.strip()},
    ).scalar()
    return nm or ""


def _resolve_ar_accounts(db: Session, cmp: str, cno: str) -> Dict[str, Tuple[str, str, str, str, str]]:
    row = db.execute(
        text("""
            SELECT "ACCCM2", "AADCM2" FROM iszdta."GSKCM2"
            WHERE TRIM("CMPCM2") = :cmp AND TRIM("FCNCM2") <= :cno AND :cno <= TRIM("TCNCM2")
            ORDER BY "LVLCM2" ASC LIMIT 1
        """),
        {"cmp": cmp, "cno": cno},
    ).mappings().first()
    if not row:
        row = db.execute(
            text('SELECT "ACCCM2", "AADCM2" FROM iszdta."GSKCM2" WHERE TRIM("CMPCM2") = :cmp ORDER BY "LVLCM2" ASC LIMIT 1'),
            {"cmp": cmp},
        ).mappings().first()
    acc_ar = _split_acc7(row["ACCCM2"] if row else None, "050100 ")
    acc_adv = _split_acc7((row["AADCM2"] if row and (row["AADCM2"] or "").strip() else (row["ACCCM2"] if row else None)), "050100 ")
    return {
        "ar": (*acc_ar, _resolve_account_name(db, cmp, *acc_ar) or "ลูกหนี้การค้า"),
        "adv": (*acc_adv, _resolve_account_name(db, cmp, *acc_adv) or "เงินรับล่วงหน้า/ลูกหนี้ตั้งพัก"),
    }


def _resolve_revenue_or_return_account(db: Session, cmp: str, cno: str, prd: str, is_return: bool) -> Tuple[str, str, str, str, str]:
    row = db.execute(
        text("""
            SELECT "ACCPM5", "ACNPM5" FROM iszdta."GSKPM5"
            WHERE TRIM("CMPPM5") = :cmp
              AND TRIM("FVNPM5") <= :cno AND :cno <= TRIM("TVNPM5")
              AND TRIM("FTNPM5") <= :prd AND :prd <= TRIM("TTNPM5")
            ORDER BY "LVLPM5" ASC LIMIT 1
        """),
        {"cmp": cmp, "cno": cno, "prd": prd},
    ).mappings().first()
    if not row:
        row = db.execute(
            text('SELECT "ACCPM5", "ACNPM5" FROM iszdta."GSKPM5" WHERE TRIM("CMPPM5") = :cmp ORDER BY "LVLPM5" ASC LIMIT 1'),
            {"cmp": cmp},
        ).mappings().first()
    chosen = None
    if row:
        # AS/400 ARM150 SCHACT: UPDGT1 (15 CN) ใช้ WACC3=ACCPM5; UPDGT2 (13 DN) ใช้ WACC4=ACNPM5 (fallback ACCPM5)
        chosen = row["ACCPM5"] if is_return else ((row["ACNPM5"] or "").strip() or row["ACCPM5"])
    agp, asg, atp, arn = _split_acc7(chosen, "810100 ")
    fallback = "รับคืนและส่วนลดจ่าย" if is_return else "รายได้จากการขายสินค้า"
    return agp, asg, atp, arn, (_resolve_account_name(db, cmp, agp, asg, atp, arn) or fallback)


def _check_user_branch_permission(
    db: Session, company_code: str, branch_code: str, user_id: Optional[str] = None
) -> None:
    """AS/400 ARM150 R000 (MSG# 0017, 0270, 0283): ตรวจรหัสบริษัท สาขา และสิทธิ์สาขาใน BIKSBN"""
    cmp = (company_code or "").strip()[:2]
    brn = (branch_code or "").strip()[:2]
    if not cmp or not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM(COALESCE("FMTCDE",\'1\'))=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c AND COALESCE(TRIM("STSCDE"),\'A\')!=\'I\' LIMIT 1'),
        {"c": cmp},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp} ในระบบ")
    if not brn or not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM(COALESCE("FMTCDE",\'1\'))=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bn AND COALESCE(TRIM("STSCDE"),\'A\')!=\'I\' LIMIT 1'),
        {"bn": f"{cmp}{brn}"},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn} ของบริษัท {cmp} ในระบบ")
    if user_id and user_id.strip():
        rows = db.execute(
            text('SELECT TRIM(COALESCE("USRSBN", \'\')) AS usr, TRIM(COALESCE("BRNSBN", \'\')) AS brn FROM iszdta."BIKSBN" WHERE TRIM(COALESCE("USRSBN", \'\')) != \'\'')
        ).mappings().all()
        if rows:
            u = user_id.strip().upper()
            if not any(r["usr"].upper() == u for r in rows):
                raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {user_id.strip()} ไม่มีสิทธิ์เข้าถึงสาขา {brn}")
            allowed = [r["brn"] for r in rows if r["usr"].upper() == u and r["brn"]]
            if allowed and brn not in allowed:
                raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {user_id.strip()} ไม่มีสิทธิ์ใช้งานสาขา {brn}")


def _resolve_vat_account(db: Session, cmp: str) -> Tuple[str, str, str, str, str]:
    va1 = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'AV\' AND TRIM("CNOCDE") = \'7\' LIMIT 1')
    ).scalar()
    acc_str = str(int(va1)).zfill(6) if va1 and int(va1) > 0 else "542000"
    agp, asg, atp, arn = _split_acc7(acc_str, "542000 ")
    return agp, asg, atp, arn, (_resolve_account_name(db, cmp, agp, asg, atp, arn) or "ภาษีขาย")


def _resolve_party_profile(db: Session, cmp: str, ctype: str, cno_raw: str, strict: bool = True, label: str = "รหัสลูกหนี้") -> Dict[str, Any]:
    cno = (cno_raw or "").strip()[:7]
    if not cno:
        if strict:
            raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}")
        return {"code": "", "customer_type": ctype or "2", "name": "", "addr1": "", "addr2": "", "tax_id": "", "branch_label": "สำนักงานใหญ่", "credit_days": 0, "cps": "", "spr": "", "geo": {}}

    eff_type = "1" if str(ctype).strip() == "1" else "2"
    if eff_type == "1":
        digits = "".join(filter(str.isdigit, cno))
        epn_candidates = []
        if len(cno) == 7 and cno.startswith("1") and cno[1:].isdigit():
            epn_candidates.append(int(cno[1:]))
        if digits:
            epn_candidates.append(int(digits[-6:]))
        for epn_val in epn_candidates:
            emp = db.execute(
                text("""
                    SELECT m."EPNMAS", TRIM(COALESCE(p."TNMCDE", '')) AS prefix_th,
                           TRIM(COALESCE(m."FNMMAS", '')) AS fnm, TRIM(COALESCE(m."LNMMAS", '')) AS lnm,
                           TRIM(COALESCE(m."RA1MAS", m."AD1MAS", '')) AS adr1,
                           TRIM(COALESCE(m."RA2MAS", m."AD2MAS", '')) AS adr2,
                           TRIM(COALESCE(m."RZPMAS", m."ZIPMAS", '')) AS zip_code
                    FROM iszdta."BIKMAS" m
                    LEFT JOIN iszdta."BIKCDE" p ON TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
                    WHERE m."EPNMAS" = :epn AND COALESCE(TRIM(m."STSMAS"), 'A') != 'I'
                    ORDER BY CASE WHEN TRIM(m."CMPMAS") = :cmp THEN 0 ELSE 1 END LIMIT 1
                """),
                {"epn": epn_val, "cmp": cmp},
            ).mappings().first()
            if emp:
                std_code = f"1{int(emp['EPNMAS']):06d}" if cno.startswith("1") and len(cno) == 7 else str(int(emp["EPNMAS"])).zfill(6)
                return {
                    "code": std_code, "customer_type": "1",
                    "name": f"{emp['prefix_th']}{emp['fnm']} {emp['lnm']}".strip(),
                    "addr1": emp["adr1"], "addr2": f"{emp['adr2']} {emp['zip_code']}".strip(),
                    "tax_id": "", "branch_label": "พนักงาน", "credit_days": 0,
                    "cps": "", "spr": "", "geo": {},
                }
            pm = db.execute(
                text("""
                    SELECT "MASEPN", TRIM(COALESCE("MASFNM", '')) AS fnm, TRIM(COALESCE("MASLNM", '')) AS lnm,
                           TRIM(COALESCE("MASAD1", '')) AS adr1, TRIM(COALESCE("MASAD2", '')) AS adr2
                    FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn AND COALESCE(TRIM("MASSTS"), 'A') != 'I' LIMIT 1
                """),
                {"epn": epn_val},
            ).mappings().first()
            if pm:
                return {
                    "code": str(int(pm["MASEPN"])).zfill(6), "customer_type": "1",
                    "name": f"{pm['fnm']} {pm['lnm']}".strip(),
                    "addr1": pm["adr1"], "addr2": pm["adr2"],
                    "tax_id": "", "branch_label": "พนักงาน", "credit_days": 0,
                    "cps": "", "spr": "", "geo": {},
                }

    cm = db.execute(
        text("""
            SELECT TRIM(c."CNOCM1") AS code, TRIM(COALESCE(c."TNMCM1", '')) AS tnm,
                   TRIM(COALESCE(c."ENMCM1", '')) AS enm,
                   TRIM(COALESCE(c."TA1CM1", '')) AS ta1, TRIM(COALESCE(c."TA2CM1", '')) AS ta2,
                   TRIM(COALESCE(c."REGCM1", '')) AS reg, TRIM(COALESCE(c."ARECM1", '')) AS are,
                   TRIM(COALESCE(c."SUBCM1", '')) AS sub, TRIM(COALESCE(c."AMPCM1", '')) AS amp,
                   TRIM(COALESCE(c."CTPCM1", '')) AS ctp, TRIM(COALESCE(c."CPSCM1", '')) AS cps,
                   TRIM(COALESCE(c."SPRCM1", '')) AS spr,
                   COALESCE(am3."CRTAM3", 30) AS crt,
                   TRIM(COALESCE(am3."DTLAM3", '')) AS dtl,
                   COALESCE(am3."CRLAM3", 0) AS crl,
                   COALESCE(am3."BFIAM3", 0) AS bfi
            FROM iszdta."BIKCM1" c
            LEFT JOIN iszdta."BIKAM3" am3 ON TRIM(am3."CNOAM3") = TRIM(c."CNOCM1") AND TRIM(am3."ACCAM3") = '0000'
            WHERE TRIM(c."CNOCM1") = :cno AND COALESCE(TRIM(c."STSCM1"), 'A') != 'I'
            LIMIT 1
        """),
        {"cno": cno},
    ).mappings().first()
    if cm:
        tax_id = f"{cm['dtl']}{int(cm['crl']):09d}" if cm["dtl"] and int(cm["crl"] or 0) > 0 else cm["dtl"]
        bfi_int = int(cm["bfi"] or 0)
        br_lbl = f"สาขาที่ {bfi_int:05d}" if bfi_int > 0 else "สำนักงานใหญ่"
        return {
            "code": cm["code"], "customer_type": "2",
            "name": cm["tnm"] or cm["enm"] or cm["code"],
            "addr1": cm["ta1"], "addr2": cm["ta2"],
            "tax_id": tax_id, "branch_label": br_lbl, "credit_days": int(cm["crt"] or 0),
            "cps": cm["cps"], "spr": cm["spr"],
            "geo": {"reg": cm["reg"], "are": cm["are"], "sub": cm["sub"], "amp": cm["amp"], "ctp": cm["ctp"], "dtl": cm["dtl"]},
        }

    if strict:
        raise HTTPException(status_code=400, detail=f"ไม่พบ{label} {cno} ในระบบ")
    return {"code": cno, "customer_type": eff_type, "name": cno, "addr1": "", "addr2": "", "tax_id": "", "branch_label": "สำนักงานใหญ่", "credit_days": 0, "cps": "", "spr": "", "geo": {}}


def _resolve_salesman(db: Session, cmp: str, sal_raw: str, strict: bool = False) -> Tuple[int, str]:
    from app.api.salesman_master import resolve_master_salesman
    epn, _, name = resolve_master_salesman(db, sal_raw, company_code=cmp, strict=strict)
    return epn, name


def _ensure_bikam3_and_adjust(
    db: Session,
    cno: str,
    cmp: str,
    dep: str,
    geo: Dict[str, str],
    crt: int,
    delta_mcn: float = 0.0,
    delta_mdn: float = 0.0,
    delta_acn: float = 0.0,
    delta_adn: float = 0.0,
) -> None:
    cno_clean = (cno or "").strip()[:7]
    if not cno_clean:
        return
    acc_codes = ["0000", f"{(cmp or '99').strip()[:2]}{(dep or '00').strip()[:2]}"[:4]]
    safe_crt = max(0, min(999, int(crt or 0)))
    base_am3 = db.execute(
        text('SELECT "CRTAM3", "CRLAM3" FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = \'0000\' LIMIT 1'),
        {"cno": cno_clean},
    ).mappings().first()
    base_crt = max(0, min(999, int(base_am3["CRTAM3"] or safe_crt))) if base_am3 else safe_crt
    base_crl = max(0, min(999999999, int(base_am3["CRLAM3"] or 0))) if base_am3 else 0
    for acc_code in dict.fromkeys(acc_codes):
        exists = db.execute(
            text('SELECT 1 FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc LIMIT 1'),
            {"cno": cno_clean, "acc": acc_code},
        ).scalar()
        if not exists:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKAM3" (
                        "STSAM3", "CNOAM3", "ACCAM3",
                        "REGAM3", "AREAM3", "SUBAM3", "AMPAM3", "CTPAM3", "DTLAM3",
                        "CRTAM3", "CRLAM3",
                        "BFIAM3", "MINAM3", "MRCAM3", "MCHAM3", "MDNAM3", "MCNAM3",
                        "MAJAM3", "MDSAM3", "MITAM3", "PDCAM3", "UNCAM3", "CQRAM3",
                        "ADNAM3", "ACNAM3", "ARCAM3", "YSLAM3", "YRCAM3"
                    ) VALUES (
                        'A', :cno, :acc,
                        :reg, :are, :sub, :amp, :ctp, :dtl,
                        :crt, :crl,
                        0, 0, 0, 0, 0, 0,
                        0, 0, 0, 0, 0, 0,
                        0, 0, 0, 0, 0
                    )
                """),
                {
                    "cno": cno_clean, "acc": acc_code,
                    "reg": (geo.get("reg") or "")[:1], "are": (geo.get("are") or "")[:1],
                    "sub": (geo.get("sub") or "")[:1], "amp": (geo.get("amp") or "")[:2],
                    "ctp": (geo.get("ctp") or "")[:2], "dtl": (geo.get("dtl") or "")[:7],
                    "crt": base_crt, "crl": base_crl,
                },
            )
        if any(abs(v) > 0.0001 for v in (delta_mcn, delta_mdn, delta_acn, delta_adn)):
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM3"
                    SET "MCNAM3" = ROUND(CAST(COALESCE("MCNAM3", 0) + :mcn AS NUMERIC), 2),
                        "MDNAM3" = ROUND(CAST(COALESCE("MDNAM3", 0) + :mdn AS NUMERIC), 2),
                        "ACNAM3" = ROUND(CAST(COALESCE("ACNAM3", 0) + :acn AS NUMERIC), 2),
                        "ADNAM3" = ROUND(CAST(COALESCE("ADNAM3", 0) + :adn AS NUMERIC), 2),
                        "YSLAM3" = GREATEST(0, ROUND(CAST(COALESCE("YSLAM3", 0) + :mdn - :mcn AS NUMERIC), 2))
                    WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
                """),
                {
                    "mcn": _r2(delta_mcn), "mdn": _r2(delta_mdn),
                    "acn": _r2(delta_acn), "adn": _r2(delta_adn),
                    "cno": cno_clean, "acc": acc_code,
                },
            )


def _doc_no_exists(db: Session, cmp: str, brn: str, yar: int, dno: int) -> bool:
    st3_hit = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKST3"
            WHERE TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn
              AND "YARST3" = :yar AND TRIM("DCDST3") IN ('131','133','134','151','153','154')
              AND "DNOST3" = :dno
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dno": dno},
    ).scalar()
    if st3_hit:
        return True
    gt1_hit = db.execute(
        text("""
            SELECT 1 FROM iszdta."GSKGT1"
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "YARGT1" = :yar AND TRIM("DCDGT1") = '417' AND "DNOGT1" = :dno
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dno": dno},
    ).scalar()
    return bool(gt1_hit)


def preview_arm150_next_doc_no(db: Session, company_code: str, branch_code: str, doc_date: str) -> Dict[str, Any]:
    """AS/400 ARM150 GENVOU: Preview next monthly voucher/doc number from BIKNB1 (DCDNB1 = '417')."""
    cmp = (company_code or "99").strip()[:2]
    brn = (branch_code or "00").strip()[:2]
    ymd, _ = _parse_dmy_to_ymd(doc_date, "วันที่เอกสาร", required=True)
    s6 = str(ymd).zfill(6)
    yar, mm = int(s6[0:2]), int(s6[2:4])
    col_nb = f"N{mm:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col_nb}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '417' AND "YARNB1" = :yar
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar},
    ).mappings().first()
    base_floor = mm * 10000
    cur_val = int(row["cur_no"] or base_floor) if row else base_floor
    if cur_val < base_floor:
        cur_val = base_floor
    next_no = cur_val + 1
    while _doc_no_exists(db, cmp, brn, yar, next_no):
        next_no += 1
    return {
        "company_code": cmp,
        "branch_code": brn,
        "year": yar,
        "month": mm,
        "gl_period": f"{mm:02d}/{yar:02d}",
        "next_doc_no": str(next_no),
    }


def _allocate_arm150_doc_no(db: Session, cmp: str, brn: str, yar: int, mm: int) -> int:
    """AS/400 ARM150 ADDVOU: Allocate & increment monthly counter in BIKNB1 (DCDNB1 = '417') ONLY."""
    col_nb = f"N{mm:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col_nb}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '417' AND "YARNB1" = :yar
            LIMIT 1
            FOR UPDATE
        """),
        {"cmp": cmp, "brn": brn, "yar": yar},
    ).mappings().first()
    base_floor = mm * 10000
    if row is None:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :cmp, :brn, '417', :yar,
                    10000, 20000, 30000, 40000, 50000, 60000,
                    70000, 80000, 90000, 100000, 110000, 120000
                )
            """),
            {"cmp": cmp, "brn": brn, "yar": yar},
        )
        cur_val = base_floor
    else:
        cur_val = int(row["cur_no"] or base_floor)
        if cur_val < base_floor:
            cur_val = base_floor
    next_no = cur_val + 1
    while _doc_no_exists(db, cmp, brn, yar, next_no):
        next_no += 1
    db.execute(
        text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col_nb}" = :next_no
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '417' AND "YARNB1" = :yar
        """),
        {"next_no": next_no, "cmp": cmp, "brn": brn, "yar": yar},
    )
    return next_no


def get_arm150_options(db: Session, company_code: str = "99", branch_code: str = "00") -> Dict[str, Any]:
    cmp = (company_code or "99").strip()[:2]
    companies = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM' AND TRIM("CNOCDE") <> ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY "CNOCDE"
        """)
    ).mappings().all()
    branches = db.execute(
        text("""
            SELECT SUBSTRING(TRIM("CNOCDE"), 3, 2) AS code, TRIM("TNMCDE") AS name,
                   SUBSTRING(TRIM("CNOCDE"), 1, 2) AS company_code
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN' AND LENGTH(TRIM("CNOCDE")) >= 4
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY "CNOCDE"
        """)
    ).mappings().all()
    departments = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DP' AND TRIM("CNOCDE") <> ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY "CNOCDE"
        """)
    ).mappings().all()
    warehouses = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'WH' AND TRIM("CNOCDE") <> ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY "CNOCDE"
        """)
    ).mappings().all()
    colors = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'IC' AND TRIM("CNOCDE") <> ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY "CNOCDE"
        """)
    ).mappings().all()
    from app.api.salesman_master import fetch_master_salesmen
    salesmen = fetch_master_salesmen(db, company_code=cmp, limit=600)
    vat_rate = db.execute(
        text('SELECT "VA2CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'VA\' AND TRIM("CNOCDE") = \'5\' LIMIT 1')
    ).scalar()
    _, lock_disp = _get_lock_date_ymd(db)
    return {
        "companies": [dict(r) for r in companies],
        "branches": [dict(r) for r in branches],
        "departments": [dict(r) for r in departments],
        "warehouses": [dict(r) for r in warehouses],
        "colors": [dict(r) for r in colors],
        "salesmen": [dict(r) for r in salesmen],
        "doc_types": [{"code": k, "name": v} for k, v in ARM150_DOC_CODES.items()],
        "default_vat_rate": float(vat_rate or 7.0),
        "lock_date_display": lock_disp,
    }


def lookup_arm150_parties(
    db: Session, company_code: str = "99", customer_type: str = "ALL", q: Optional[str] = None, limit: int = 300
) -> List[Dict[str, Any]]:
    from app.api.customer_master import fetch_master_customers

    cg = str(customer_type or "ALL").strip().upper()
    if cg not in ("1", "2", "ALL"):
        cg = "ALL"
    rows, _ = fetch_master_customers(
        db,
        search=q,
        customer_group=cg,
        company_code=company_code,
        limit=max(1, min(500, limit)),
        offset=0,
        include_credit=True,
    )
    return [
        {
            "code": r["customer_code"],
            "customer_type": r["customer_group"],
            "name": r["customer_name"],
            "addr1": r["address1"],
            "addr2": r["address2"],
            "tax_id": r["tax_id"],
            "branch_label": r["customer_group_label"],
            "credit_days": int(r["credit_days"] or 0),
            "department_code": r["department_code"],
        }
        for r in rows
    ]


def lookup_arm150_products(
    db: Session,
    company_code: str = "99",
    warehouse_code: str = "",
    q: Optional[str] = None,
    search_by: str = "all",
    limit: int = 100,
) -> List[Dict[str, Any]]:
    cmp = (company_code or "99").strip()[:2]
    whs = (warehouse_code or "").strip()[:3]
    kw = f"%{(q or '').strip()}%"
    sb = (search_by or "all").strip().lower()
    rows = db.execute(
        text("""
            SELECT TRIM(p."ITNPM1") AS product_code,
                   TRIM(COALESCE(p."TN1PM1", p."EN1PM1", '')) AS name,
                   TRIM(COALESCE(p."TN2PM1", '')) AS name_2,
                   TRIM(COALESCE(p."UT1PM1", '')) AS unit_major,
                   TRIM(COALESCE(p."UT2PM1", '')) AS unit_minor,
                   COALESCE(p."CVTPM1", 1) AS pack_size,
                   ROUND(COALESCE(p."UP1PM1", 0) / 1.07, 2) AS unit_price_major,
                   ROUND(COALESCE(p."UP2PM1", 0) / 1.07, 3) AS unit_price_minor,
                   COALESCE(p."UP1PM1", 0) AS unit_price_major_inc_vat,
                   COALESCE(p."UP2PM1", 0) AS unit_price_minor_inc_vat,
                   ROUND(COALESCE(p."UC1PM1", 0) / 1.07, 2) AS unit_cost_major,
                   ROUND(COALESCE(p."UC2PM1", 0) / 1.07, 3) AS unit_cost_minor,
                   TRIM(COALESCE(p."LOTPM1", 'N')) AS lot_flag,
                   TRIM(COALESCE(p."STKPM1", 'Y')) AS stock_flag,
                   TRIM(COALESCE(p."WHSPM1", '')) AS default_warehouse,
                   COALESCE(SUM(i."QT1IM1"), 0) AS on_hand_major,
                   COALESCE(SUM(i."QT2IM1"), 0) AS on_hand_minor,
                   MAX(TRIM(COALESCE(i."COLIM1", ''))) AS default_color
            FROM iszdta."BIKPM1" p
            LEFT JOIN iszdta."BIKIM1" i
              ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
             AND TRIM(i."CMPIM1") = :cmp
             AND (:whs = '' OR TRIM(i."WHSIM1") = :whs)
             AND COALESCE(TRIM(i."STSIM1"), 'A') != 'I'
            WHERE COALESCE(TRIM(p."STSPM1"), 'A') != 'I'
              AND (
                :has_q = 0
                OR (:sb = 'code' AND p."ITNPM1" ILIKE :kw)
                OR (:sb = 'name' AND (p."TN1PM1" ILIKE :kw OR p."EN1PM1" ILIKE :kw))
                OR (:sb NOT IN ('code', 'name') AND (p."ITNPM1" ILIKE :kw OR p."TN1PM1" ILIKE :kw OR p."EN1PM1" ILIKE :kw))
              )
            GROUP BY p."ITNPM1", p."TN1PM1", p."EN1PM1", p."TN2PM1", p."UT1PM1", p."UT2PM1",
                     p."CVTPM1", p."UP1PM1", p."UP2PM1", p."UC1PM1", p."UC2PM1",
                     p."LOTPM1", p."STKPM1", p."WHSPM1"
            ORDER BY p."ITNPM1"
            LIMIT :lim
        """),
        {"cmp": cmp, "whs": whs, "has_q": 1 if (q or "").strip() else 0, "sb": sb, "kw": kw, "lim": max(1, min(300, limit))},
    ).mappings().all()
    out = []
    for r in rows:
        d = dict(r)
        for k in ("pack_size", "on_hand_major", "on_hand_minor"):
            d[k] = int(d[k] or 0)
        for k in ("unit_price_major", "unit_price_minor", "unit_price_major_inc_vat", "unit_price_minor_inc_vat", "unit_cost_major", "unit_cost_minor"):
            d[k] = float(d[k] or 0)
        out.append(d)
    return out


def lookup_arm150_chassis(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    q: Optional[str] = None,
    search_by: str = "all",
    limit: int = 80,
) -> List[Dict[str, Any]]:
    cmp = (company_code or "99").strip()[:2]
    kw = f"%{(q or '').strip()}%"
    sb = (search_by or "all").strip().lower()
    rows = db.execute(
        text("""
            SELECT TRIM(s."SERSTY") AS chassis_no,
                   TRIM(COALESCE(s."SNOSTY", '')) AS engine_no,
                   TRIM(COALESCE(s."TATSTY", s."EATSTY", '')) AS model_name,
                   TRIM(COALESCE(NULLIF(TRIM(s."CNOSTY"), ''), om."CNOOM5", '')) AS customer_code,
                   TRIM(COALESCE(cm."TNMCM1", s."TCUSTY", '')) AS customer_name,
                   TRIM(COALESCE(om."PRDOM5", '')) AS product_code,
                   TRIM(COALESCE(om."COLOM5", '')) AS color_code,
                   TRIM(COALESCE(om."DNOOM5", '')) AS invoice_no,
                   COALESCE(om."NETOM5", 0) AS net_amount,
                   COALESCE(om."SMNOM5", 0) AS salesman_code,
                   TRIM(COALESCE(om."DEPOM5", '')) AS department_code,
                   TRIM(COALESCE(om."BRNOM5", '')) AS branch_code,
                   EXISTS (
                     SELECT 1 FROM iszdta."BIKAM1" a
                     WHERE TRIM(a."CMPAM1") = :cmp AND TRIM(a."SERAM1") = TRIM(s."SERSTY")
                       AND TRIM(a."DCDAM1") = '115' AND COALESCE(a."AMTAM1", 0) != COALESCE(a."BALAM1", 0)
                   ) AS has_settled_invoice
            FROM iszdta."BIKSTY" s
            LEFT JOIN LATERAL (
                SELECT m."CNOOM5", m."PRDOM5", m."COLOM5", m."DNOOM5",
                       m."NETOM5", m."SMNOM5", m."DEPOM5", m."BRNOM5"
                FROM iszdta."BIKOM5" m
                WHERE TRIM(m."SEROM5") = TRIM(s."SERSTY")
                  AND TRIM(m."CMPOM5") = :cmp
                  AND COALESCE(TRIM(m."STSOM5"), 'A') != 'I'
                ORDER BY m."DNOOM5" DESC NULLS LAST
                LIMIT 1
            ) om ON TRUE
            LEFT JOIN LATERAL (
                SELECT c."TNMCM1"
                FROM iszdta."BIKCM1" c
                WHERE TRIM(c."CNOCM1") = TRIM(COALESCE(NULLIF(TRIM(s."CNOSTY"), ''), om."CNOOM5", ''))
                LIMIT 1
            ) cm ON TRUE
            WHERE TRIM(COALESCE(s."SERSTY", '')) != ''
              AND COALESCE(TRIM(s."STSSTY"), 'A') != 'I'
              AND (
                :has_q = 0
                OR s."SERSTY" ILIKE :kw
                OR COALESCE(s."SNOSTY", '') ILIKE :kw
                OR COALESCE(s."TATSTY", '') ILIKE :kw
                OR COALESCE(s."EATSTY", '') ILIKE :kw
                OR COALESCE(s."CNOSTY", '') ILIKE :kw
                OR COALESCE(s."TCUSTY", '') ILIKE :kw
                OR COALESCE(cm."TNMCM1", '') ILIKE :kw
              )
            ORDER BY CASE WHEN :sb = 'name' THEN TRIM(COALESCE(s."TATSTY", s."EATSTY", s."SERSTY")) ELSE TRIM(s."SERSTY") END
            LIMIT :lim
        """),
        {"cmp": cmp, "has_q": 1 if (q or "").strip() else 0, "sb": sb, "kw": kw, "lim": max(1, min(200, limit))},
    ).mappings().all()
    seen: set = set()
    out: List[Dict[str, Any]] = []
    for r in rows:
        ser_key = (r["chassis_no"] or "").strip()
        if not ser_key or ser_key in seen:
            continue
        seen.add(ser_key)
        out.append(
            {
                **dict(r),
                "net_amount": float(r["net_amount"] or 0),
                "salesman_code": str(int(r["salesman_code"])).zfill(6) if int(r["salesman_code"] or 0) > 0 else "",
                "has_settled_invoice": bool(r["has_settled_invoice"]),
            }
        )
    return out


def lookup_arm150_colors(
    db: Session,
    q: Optional[str] = None,
    search_by: str = "all",
    limit: int = 120,
) -> List[Dict[str, Any]]:
    """AS/400 ARM150 SCHCOL / SCHCNM: ค้นหาสีสินค้าจาก BIKCDE (CID='IC')."""
    kw = f"%{(q or '').strip()}%"
    sb = (search_by or "all").strip().lower()
    rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'IC' AND TRIM("CNOCDE") <> ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
              AND (
                :has_q = 0
                OR (:sb = 'code' AND "CNOCDE" ILIKE :kw)
                OR (:sb = 'name' AND "TNMCDE" ILIKE :kw)
                OR (:sb NOT IN ('code', 'name') AND ("CNOCDE" ILIKE :kw OR "TNMCDE" ILIKE :kw))
              )
            ORDER BY CASE WHEN :sb = 'name' THEN "TNMCDE" ELSE "CNOCDE" END
            LIMIT :lim
        """),
        {"has_q": 1 if (q or "").strip() else 0, "sb": sb, "kw": kw, "lim": max(1, min(300, limit))},
    ).mappings().all()
    return [dict(r) for r in rows]


def lookup_arm150_open_invoices(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    customer_code: Optional[str] = None,
    chassis_no: Optional[str] = None,
    editing_doc_no: Optional[str] = None,
    editing_doc_code: Optional[str] = None,
    q: Optional[str] = None,
    include_settled: bool = False,
    limit: int = 100,
) -> List[Dict[str, Any]]:
    cmp = (company_code or "99").strip()[:2]
    cno = (customer_code or "").strip()[:7]
    ser = (chassis_no or "").strip()[:20]
    kw = f"%{(q or '').strip()}%"

    prior_alloc_map: Dict[Tuple[str, str], float] = {}
    prior_type = "C"
    if editing_doc_no and str(editing_doc_no).strip().isdigit():
        ed_dno = int(str(editing_doc_no).strip())
        rt2_rows = db.execute(
            text("""
                SELECT TRIM("RDCRT2") AS rdc, TRIM("RDNRT2") AS rdn,
                       COALESCE("AMTRT2", 0) AS amt, TRIM(COALESCE("ATPRT2", 'C')) AS atp
                FROM iszdta."BIKRT2"
                WHERE TRIM("CMPRT2") = :cmp AND "DNORT2" = :dno
                  AND (:dcd = '' OR TRIM("DCDRT2") = :dcd)
                  AND COALESCE(TRIM("STSRT2"), 'A') != 'I'
            """),
            {"cmp": cmp, "dno": ed_dno, "dcd": (editing_doc_code or "").strip()},
        ).mappings().all()
        for rr in rt2_rows:
            prior_alloc_map[(rr["rdc"], rr["rdn"])] = prior_alloc_map.get((rr["rdc"], rr["rdn"]), 0.0) + float(rr["amt"] or 0)
            prior_type = rr["atp"] or "C"

    rows = db.execute(
        text("""
            SELECT a."YARAM1" AS invoice_year,
                   TRIM(a."CMPAM1") AS company_code,
                   TRIM(a."BRNAM1") AS branch_code,
                   TRIM(COALESCE(a."DEPAM1", '00')) AS department_code,
                   TRIM(a."CNOAM1") AS customer_code,
                   TRIM(COALESCE(cm."TNMCM1", '')) AS customer_name,
                   TRIM(a."DCDAM1") AS invoice_doc_code,
                   TRIM(a."DNOAM1") AS invoice_no,
                   COALESCE(a."SEQAM1", 1) AS invoice_seq,
                   COALESCE(a."IDTAM1", 0) AS idt_ymd,
                   COALESCE(a."DDTAM1", a."IDTAM1", 0) AS ddt_ymd,
                   COALESCE(a."AMTAM1", 0) AS invoice_amount,
                   COALESCE(a."BALAM1", 0) AS current_balance,
                   TRIM(COALESCE(a."SERAM1", '')) AS chassis_no
            FROM iszdta."BIKAM1" a
            LEFT JOIN iszdta."BIKCM1" cm ON TRIM(cm."CNOCM1") = TRIM(a."CNOAM1")
            WHERE TRIM(a."CMPAM1") = :cmp
              AND COALESCE(TRIM(a."STSAM1"), 'A') != 'I'
              AND TRIM(a."DCDAM1") IN ('112', '115', '125')
              AND (:cno = '' OR TRIM(a."CNOAM1") = :cno)
              AND (:ser = '' OR TRIM(a."SERAM1") = :ser)
              AND (:has_q = 0 OR a."DNOAM1" ILIKE :kw OR a."CNOAM1" ILIKE :kw OR cm."TNMCM1" ILIKE :kw OR a."SERAM1" ILIKE :kw)
            ORDER BY CASE WHEN TRIM(a."DCDAM1") IN ('112', '115') THEN 0 ELSE 1 END,
                     a."IDTAM1" DESC, a."DNOAM1" DESC
            LIMIT :lim
        """),
        {
            "cmp": cmp,
            "cno": cno,
            "ser": ser,
            "has_q": 1 if (q or "").strip() else 0,
            "kw": kw,
            "lim": max(1, min(300, limit)),
        },
    ).mappings().all()

    out: List[Dict[str, Any]] = []
    for r in rows:
        key = (r["invoice_doc_code"], r["invoice_no"])
        prior_amt = prior_alloc_map.get(key, 0.0)
        cur_bal = float(r["current_balance"] or 0.0)
        pre_alloc_bal = _r2(cur_bal + prior_amt) if prior_type == "C" else _r2(cur_bal - prior_amt)
        if not include_settled and abs(pre_alloc_bal) < 0.009 and prior_amt <= 0.0:
            continue
        out.append({
            "invoice_year": int(r["invoice_year"] or 0),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "department_code": r["department_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"] or r["customer_code"],
            "invoice_doc_code": r["invoice_doc_code"],
            "invoice_no": r["invoice_no"],
            "invoice_seq": int(r["invoice_seq"] or 1),
            "invoice_date": _fmt_dmy(r["idt_ymd"]),
            "due_date": _fmt_dmy(r["ddt_ymd"]),
            "invoice_amount": _r2(r["invoice_amount"]),
            "open_balance": pre_alloc_bal,
            "allocated_amount": _r2(prior_amt),
            "chassis_no": r["chassis_no"],
        })
    return out


def get_arm150_reference_invoice_items(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    invoice_doc_code: str = "112",
    invoice_no: str = "",
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip()[:2]
    dcd = (invoice_doc_code or "112").strip()[:3]
    raw_no = (invoice_no or "").strip()
    digits = "".join(filter(str.isdigit, raw_no.split("/")[0]))
    dno_int = int(digits) if digits else -1
    st3_rows = db.execute(
        text("""
            SELECT s."SEQST3" AS seq, s."IDTST3" AS idt_ymd, TRIM(COALESCE(s."BRNST3", '00')) AS brn,
                   TRIM(COALESCE(s."DEPST3", '00')) AS dep, TRIM(COALESCE(s."CNOST3", '')) AS cno,
                   TRIM(COALESCE(s."SHPST3", '')) AS shp, COALESCE(s."IQTST3", 0) AS sal_no,
                   TRIM(COALESCE(s."FWHST3", '001')) AS whs, TRIM(COALESCE(s."SERST3", '')) AS ser,
                   TRIM(COALESCE(s."VATST3", 'Y')) AS vat_flag, COALESCE(s."VPCST3", 7) AS vat_rate,
                   TRIM(COALESCE(s."VTEST3", 'E')) AS vte, COALESCE(s."VAMST3", 0) AS vat_amt,
                   TRIM(COALESCE(s."PRDST3", '')) AS prd, TRIM(COALESCE(s."COLST3", '')) AS col,
                   COALESCE(s."SQ1ST3", 0) AS sq1, COALESCE(s."SQ2ST3", 0) AS sq2,
                   COALESCE(s."UP1ST3", 0) AS up1, COALESCE(s."UP2ST3", 0) AS up2,
                   COALESCE(s."PDCST3", 0) AS pdc, COALESCE(s."LOTST3", 0) AS lot_no,
                   TRIM(COALESCE(s."S09ST3", '')) || TRIM(COALESCE(s."S10ST3", '')) AS note_txt,
                   COALESCE(it."AT1IT1", 0) + COALESCE(it."AT2IT1", 0) AS it_amt,
                   TRIM(COALESCE(p."TN1PM1", '')) AS prd_name,
                   TRIM(COALESCE(p."UT1PM1", '')) AS ut1, TRIM(COALESCE(p."UT2PM1", '')) AS ut2,
                   COALESCE(p."CVTPM1", 1) AS cvt
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKIT1" it
              ON TRIM(it."CMPIT1") = TRIM(s."CMPST3") AND TRIM(it."BRNIT1") = TRIM(s."BRNST3")
             AND TRIM(it."DCDIT1") = TRIM(s."DCDST3") AND it."DNOIT1" = s."DNOST3" AND it."SEQIT1" = s."SEQST3"
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(s."PRDST3")
            WHERE TRIM(s."CMPST3") = :cmp AND TRIM(s."DCDST3") = :dcd AND s."DNOST3" = :dno
              AND COALESCE(TRIM(s."STSST3"), 'A') != 'I'
            ORDER BY s."SEQST3"
        """),
        {"cmp": cmp, "dcd": dcd, "dno": dno_int},
    ).mappings().all()
    items = []
    before_vat_sum = 0.0
    vam_sum = 0.0
    inv_date = ""
    hdr: Dict[str, Any] = {}
    for r in st3_rows:
        inv_date = _fmt_dmy(r["idt_ymd"])
        gross = float(r["sq1"] or 0) * float(r["up1"] or 0) + float(r["sq2"] or 0) * float(r["up2"] or 0)
        disc_factor = 1.0 - (float(r["pdc"] or 0) / 100.0)
        line_amt = _r2(float(r["it_amt"]) if float(r["it_amt"] or 0) > 0 else gross * disc_factor)
        before_vat_sum = _r2(before_vat_sum + line_amt)
        vam_sum = _r2(vam_sum + float(r["vat_amt"] or 0))
        if not hdr:
            hdr = {
                "branch_code": r["brn"], "department_code": r["dep"], "customer_code": r["cno"],
                "refer_customer_code": r["shp"] or r["cno"],
                "salesman_code": str(int(r["sal_no"])).zfill(6) if int(r["sal_no"] or 0) > 0 else "",
                "warehouse_code": r["whs"], "chassis_no": r["ser"],
                "vat_flag": r["vat_flag"] if r["vat_flag"] in ("Y", "N") else "Y",
                "vat_rate": float(r["vat_rate"] or 7.0),
                "vat_calc_type": "I" if r["vte"] == "I" else "E",
            }
        items.append({
            "seq": int(r["seq"] or 1),
            "status": "A",
            "product_code": r["prd"],
            "description": (r["note_txt"] or r["prd_name"] or r["prd"])[:40],
            "color_code": r["col"],
            "unit_major": r["ut1"],
            "unit_minor": r["ut2"],
            "pack_size": int(r["cvt"] or 1),
            "qty_major": float(r["sq1"] or 0),
            "qty_minor": float(r["sq2"] or 0),
            "unit_price_major": float(r["up1"] or 0),
            "unit_price_minor": float(r["up2"] or 0),
            "discount_pct": float(r["pdc"] or 0),
            "amount": line_amt,
            "ref_invoice_no": raw_no or str(dno_int),
            "ref_invoice_date": inv_date,
            "ref_invoice_amount": line_amt,
            "line_branch": r["brn"],
            "line_department": r["dep"],
            "lot_no": int(r["lot_no"] or 0),
        })
    if hdr and hdr.get("vat_flag") == "Y" and float(hdr.get("vat_rate") or 0) > 0:
        is_inc = hdr.get("vat_calc_type") == "I"
        target_bv: Optional[float] = None
        if vam_sum > 0 and before_vat_sum > 0:
            am1_amt = float(
                db.execute(
                    text("""
                        SELECT COALESCE("AMTAM1", 0) FROM iszdta."BIKAM1"
                        WHERE TRIM("CMPAM1") = :cmp AND TRIM("DCDAM1") = :dcd
                          AND (TRIM("DNOAM1") = :raw OR REGEXP_REPLACE(TRIM("DNOAM1"), '^0+', '') = :dno_s)
                        LIMIT 1
                    """),
                    {"cmp": cmp, "dcd": dcd, "raw": raw_no, "dno_s": str(dno_int)},
                ).scalar()
                or 0
            )
            if am1_amt > 0 and abs(before_vat_sum - am1_amt) < 0.05:
                hdr["vat_calc_type"] = "I"
                is_inc = True
                target_bv = _r2(am1_amt - vam_sum)
        if is_inc and before_vat_sum > 0:
            if target_bv is None:
                target_bv = _r2(before_vat_sum / (1.0 + float(hdr["vat_rate"]) / 100.0))
            before_vat_sum = _strip_vat_from_arm150_items(items, float(hdr["vat_rate"]), target_before_vat=target_bv)
    return {
        "invoice_doc_code": dcd,
        "invoice_no": raw_no,
        "invoice_date": inv_date,
        "original_before_vat": before_vat_sum,
        "header": hdr,
        "items": items,
    }


def _check_arm150_lock_state(
    db: Session, cmp: str, brn: str, yar: int, dcd: str, dno: int, idt_ymd: int, sts: str
) -> Tuple[bool, str]:
    if (sts or "A").strip() == "I":
        return False, "เอกสารใบนี้ถูกยกเลิกแล้ว"
    lock_ymd, lock_disp = _get_lock_date_ymd(db)
    if lock_ymd > 0 and idt_ymd > 0 and idt_ymd < lock_ymd:
        return False, f"วันที่เอกสารอยู่ในงวดที่ปิดการบันทึกข้อมูลแล้ว (ก่อนวันที่ {lock_disp})"
    lnk_gt1 = db.execute(
        text("""
            SELECT 1 FROM iszdta."GSKGT1"
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "YARGT1" = :yar AND TRIM("DCDGT1") = '417' AND "DNOGT1" = :dno
              AND TRIM(COALESCE("LNKGT1", 'N')) = 'Y'
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dno": dno},
    ).scalar()
    if lnk_gt1:
        return False, "เอกสารใบนี้โอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    rno_sv1 = f"417/{dno:06d}"
    vup_sv1 = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND "YARSV1" = :yar AND TRIM("RNOSV1") = :rno
              AND TRIM(COALESCE("VUPSV1", 'N')) = 'Y'
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "rno": rno_sv1},
    ).scalar()
    if vup_sv1:
        return False, "เอกสารใบนี้ประมวลผลยื่นภาษีขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    am1 = db.execute(
        text("""
            SELECT COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
              AND "YARAM1" = :yar AND TRIM("DCDAM1") = :dcd
              AND TRIM("DNOAM1") IN (:dno_str, :dno_pad)
              AND COALESCE(TRIM("STSAM1"), 'A') != 'I'
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "dno_str": str(dno), "dno_pad": f"{dno:06d}"},
    ).mappings().first()
    if am1 and abs(float(am1["amt"] or 0) - float(am1["bal"] or 0)) > 0.009:
        return False, "ยอดตั้งพักของเอกสารใบนี้ถูกนำไปตัดรับชำระแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    st3_converted = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKST3"
            WHERE TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn
              AND "YARST3" = :yar AND TRIM("DCDST3") = :dcd AND "DNOST3" = :dno
              AND COALESCE(TRIM("STSST3"), 'A') != 'I'
              AND COALESCE(TRIM("CNVST3"), '') != ''
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "dno": dno},
    ).scalar()
    if st3_converted:
        return False, "เอกสารใบนี้โอนเข้าแฟ้มวิเคราะห์ขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้ (กรุณาล้างผลการประมวลผลวิเคราะห์ขายก่อน)"
    return True, ""


def _strip_vat_from_arm150_items(
    items: List[Dict[str, Any]],
    vat_rate: float,
    target_before_vat: Optional[float] = None,
    doc_sts: str = "A",
) -> float:
    div = 1.0 + (vat_rate / 100.0)
    if div <= 1.0:
        return _r2(sum(float(it.get("amount") or 0) for it in items if it.get("status") != "I" or doc_sts == "I"))
    active_indices: List[int] = []
    new_sum = 0.0
    for i, it in enumerate(items):
        it["unit_price_major"] = _r2(float(it.get("unit_price_major") or 0) / div)
        it["unit_price_minor"] = _r3(float(it.get("unit_price_minor") or 0) / div)
        it["amount"] = _r2(float(it.get("amount") or 0) / div)
        if float(it.get("ref_invoice_amount") or 0) > 0:
            it["ref_invoice_amount"] = _r2(float(it["ref_invoice_amount"]) / div)
        if it.get("status") != "I" or doc_sts == "I":
            active_indices.append(i)
            new_sum = _r2(new_sum + it["amount"])
    if target_before_vat is not None and active_indices:
        diff = _r2(target_before_vat - new_sum)
        if abs(diff) > 0 and abs(diff) <= 0.05:
            last = items[active_indices[-1]]
            last["amount"] = _r2(last["amount"] + diff)
            if float(last.get("qty_major") or 0) == 1.0 and float(last.get("qty_minor") or 0) == 0.0 and float(last.get("discount_pct") or 0) == 0.0:
                last["unit_price_major"] = last["amount"]
            new_sum = _r2(new_sum + diff)
    return new_sum


def _compute_vat_and_totals(
    raw_lines_sum: float,
    vat_flag: str,
    vat_rate: float,
    vat_calc_type: str,
    vat_override: Optional[float] = None,
) -> Tuple[float, float, float]:
    wa03 = _r2(raw_lines_sum)
    if (vat_flag or "Y").strip().upper() != "Y" or vat_rate <= 0:
        return wa03, 0.0, wa03
    if vat_override is not None and float(vat_override) >= 0:
        va = _r2(vat_override)
        return wa03, va, _r2(wa03 + va)
    d_base = Decimal(str(wa03))
    d_rate = Decimal(str(vat_rate))
    raw_vat = (d_base * d_rate) / Decimal("100")
    vat_dec = raw_vat.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    # กรณีเศษครึ่งสตางค์พอดี (เช่น 2,441,121.50 * 7% = 170,878.505) หากปัดลงทำให้ยอดสุทธิเป็นบาทถ้วนเป๊ะ (2,612,000.00) ให้ใช้ยอดนั้น
    if (raw_vat * Decimal("100")) % Decimal("1") == Decimal("0.5"):
        vat_down = (raw_vat - Decimal("0.005")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if (d_base + vat_down) % Decimal("1") == Decimal("0"):
            vat_dec = vat_down
    vat_amt = float(vat_dec)
    return wa03, vat_amt, _r2(wa03 + vat_amt)


def list_arm150_documents(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    department_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    doc_group: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = None,
    gl_period: Optional[str] = None,
    lock_filter: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 500,
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip()[:2]
    brn = "" if (branch_code or "").strip().upper() == "ALL" else (branch_code or "").strip()[:2]
    dep = (department_code or "").strip()[:2]
    dcd = (doc_code or "").strip()[:3]
    grp = (doc_group or "").strip()[:2]
    ymd_from = _parse_dmy_to_ymd(date_from, "วันที่เริ่มต้น", required=False)[0] if date_from else 0
    ymd_to = _parse_dmy_to_ymd(date_to, "วันที่สิ้นสุด", required=False)[0] if date_to else 0
    per_mm, per_yy = 0, 0
    if gl_period and str(gl_period).strip():
        raw_p = str(gl_period).strip().replace("-", "/")
        if "/" in raw_p and len(raw_p.split("/")) == 2 and all(x.isdigit() for x in raw_p.split("/")):
            per_mm, per_yy = int(raw_p.split("/")[0]), int(raw_p.split("/")[1][-2:])
        elif raw_p.isdigit() and len(raw_p) == 4:
            per_mm, per_yy = int(raw_p[0:2]), int(raw_p[2:4])
    kw = f"%{(q or '').strip()}%"

    rows = db.execute(
        text("""
            SELECT s."YARST3" AS yar,
                   TRIM(s."CMPST3") AS cmp,
                   TRIM(s."BRNST3") AS brn,
                   TRIM(s."DCDST3") AS dcd,
                   s."DNOST3" AS dno,
                   MAX(COALESCE(s."IDTST3", 0)) AS idt_ymd,
                   CASE WHEN BOOL_OR(COALESCE(TRIM(s."STSST3"), 'A') != 'I') THEN 'A' ELSE 'I' END AS sts,
                   MAX(TRIM(COALESCE(s."DEPST3", '00'))) AS dep,
                   MAX(TRIM(COALESCE(s."CNOST3", ''))) AS cno,
                   MAX(TRIM(COALESCE(s."SHPST3", ''))) AS shp,
                   MAX(TRIM(COALESCE(s."FWHST3", ''))) AS whs,
                   MAX(TRIM(COALESCE(s."SERST3", ''))) AS ser,
                   MAX(TRIM(COALESCE(s."VATST3", 'Y'))) AS vat_flag,
                   MAX(COALESCE(s."VPCST3", 7)) AS vat_rate,
                   MAX(TRIM(COALESCE(s."VTEST3", 'E'))) AS vte,
                   MAX(COALESCE(s."VAMST3", 0)) AS vam_hdr,
                   MAX(TRIM(COALESCE(s."CNVST3", ''))) AS cnv,
                   MAX(TRIM(COALESCE(s."S01ST3", ''))) AS ref_inv_1,
                   MAX(TRIM(COALESCE(s."S02ST3", ''))) AS ref_dte_1,
                   MAX(TRIM(COALESCE(s."S03ST3", '')) || TRIM(COALESCE(s."S04ST3", ''))) AS reason_1,
                   COUNT(*) AS line_count,
                   SUM(
                     CASE WHEN COALESCE(TRIM(s."STSST3"), 'A') != 'I' OR NOT EXISTS (
                       SELECT 1 FROM iszdta."BIKST3" s2
                       WHERE s2."YARST3" = s."YARST3" AND s2."CMPST3" = s."CMPST3"
                         AND s2."BRNST3" = s."BRNST3" AND s2."DCDST3" = s."DCDST3"
                         AND s2."DNOST3" = s."DNOST3" AND COALESCE(TRIM(s2."STSST3"), 'A') != 'I'
                     )
                     THEN COALESCE(it."AT1IT1", s."SQ1ST3" * s."UP1ST3") + COALESCE(it."AT2IT1", s."SQ2ST3" * s."UP2ST3")
                     ELSE 0 END
                   ) AS raw_sum,
                   MAX(ABS(COALESCE(sv."AT1SV1", 0))) AS sv_base,
                   MAX(ABS(COALESCE(sv."VAMSV1", 0))) AS sv_vat,
                   MAX(TRIM(COALESCE(cm."TNMCM1", ''))) AS cust_name
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKIT1" it
              ON TRIM(it."CMPIT1") = TRIM(s."CMPST3") AND TRIM(it."BRNIT1") = TRIM(s."BRNST3")
             AND TRIM(it."DCDIT1") = TRIM(s."DCDST3") AND it."DNOIT1" = s."DNOST3" AND it."SEQIT1" = s."SEQST3"
            LEFT JOIN iszdta."BIKSV1" sv
              ON TRIM(sv."CMPSV1") = TRIM(s."CMPST3") AND TRIM(sv."BRNSV1") = TRIM(s."BRNST3")
             AND sv."YARSV1" = s."YARST3" AND TRIM(sv."RNOSV1") = '417/' || LPAD(CAST(s."DNOST3" AS TEXT), 6, '0')
            LEFT JOIN iszdta."BIKCM1" cm ON TRIM(cm."CNOCM1") = TRIM(s."CNOST3")
            WHERE TRIM(s."CMPST3") = :cmp
              AND (:brn = '' OR TRIM(s."BRNST3") = :brn)
              AND (:dep = '' OR :dep = 'ALL' OR TRIM(s."DEPST3") = :dep)
              AND TRIM(s."DCDST3") IN ('131', '133', '134', '151', '153', '154')
              AND (:dcd = '' OR :dcd = 'ALL' OR TRIM(s."DCDST3") = :dcd)
              AND (:grp = '' OR :grp = 'ALL' OR LEFT(TRIM(s."DCDST3"), 2) = :grp)
              AND (:ymd_from = 0 OR COALESCE(s."IDTST3", 0) >= :ymd_from)
              AND (:ymd_to = 0 OR COALESCE(s."IDTST3", 0) <= :ymd_to)
              AND (
                :has_q = 0
                OR CAST(s."DNOST3" AS TEXT) ILIKE :kw
                OR s."CNOST3" ILIKE :kw
                OR cm."TNMCM1" ILIKE :kw
                OR s."S01ST3" ILIKE :kw
                OR s."SERST3" ILIKE :kw
                OR s."PRDST3" ILIKE :kw
              )
            GROUP BY s."YARST3", TRIM(s."CMPST3"), TRIM(s."BRNST3"), TRIM(s."DCDST3"), s."DNOST3"
            ORDER BY MAX(COALESCE(s."IDTST3", 0)) DESC, s."DNOST3" DESC
            LIMIT :lim
        """),
        {
            "cmp": cmp, "brn": brn, "dep": dep, "dcd": dcd, "grp": grp,
            "ymd_from": ymd_from, "ymd_to": ymd_to,
            "has_q": 1 if (q or "").strip() else 0, "kw": kw,
            "lim": max(1, min(1000, limit)),
        },
    ).mappings().all()

    records: List[Dict[str, Any]] = []
    cn_count = 0
    dn_count = 0
    net_sum = 0.0
    for r in rows:
        sts = r["sts"]
        if status_filter == "A" and sts != "A":
            continue
        if status_filter == "I" and sts != "I":
            continue
        vte = "I" if r["vte"] == "I" else "E"
        raw_sum = float(r["raw_sum"] or 0)
        sv_base = _r2(r["sv_base"] or 0)
        sv_vat = _r2(r["sv_vat"] or 0)
        sv_total = _r2(sv_base + sv_vat)
        vf = r["vat_flag"]
        vr = float(r["vat_rate"] or 0)
        if sv_base > 0 and ((abs(raw_sum - sv_base) < 0.05) or (vte == "I" and vf == "Y" and vr > 0 and sv_vat > 0 and abs(raw_sum - sv_total) < 0.05)):
            before_vat, vat_amt, total_amt = sv_base, sv_vat, sv_total
        else:
            before_vat, vat_amt, total_amt = _compute_vat_and_totals(raw_sum, vf, vr, "E")
        cust_nm = r["cust_name"]
        if not cust_nm and r["cno"]:
            prof = _resolve_party_profile(db, r["cmp"], "1" if r["cno"].startswith("1") and len(r["cno"]) == 7 else "2", r["cno"], strict=False)
            cust_nm = prof["name"]
        rt2_alloc = db.execute(
            text("""
                SELECT COALESCE(SUM("AMTRT2"), 0) AS alloc_sum,
                       STRING_AGG(DISTINCT TRIM("RDNRT2"), ', ') AS rdns
                FROM iszdta."BIKRT2"
                WHERE TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
                  AND "YARRT2" = :yar AND TRIM("DCDRT2") = :dcd AND "DNORT2" = :dno
                  AND COALESCE(TRIM("STSRT2"), 'A') != 'I'
            """),
            {"cmp": r["cmp"], "brn": r["brn"], "yar": int(r["yar"] or 0), "dcd": r["dcd"], "dno": int(r["dno"])},
        ).mappings().first()
        can_edit, lock_reason = _check_arm150_lock_state(
            db, r["cmp"], r["brn"], int(r["yar"] or 0), r["dcd"], int(r["dno"]), int(r["idt_ymd"] or 0), sts
        )
        if per_mm > 0 and per_yy > 0:
            s_y = str(int(r["idt_ymd"] or 0)).zfill(6)
            if int(s_y[0:2]) != per_yy or int(s_y[2:4]) != per_mm:
                continue
        if lock_filter == "EDITABLE" and not can_edit:
            continue
        if lock_filter == "LOCKED" and can_edit:
            continue
        is_cn = r["dcd"].startswith("15")
        if sts == "A":
            if is_cn:
                cn_count += 1
                net_sum = _r2(net_sum - total_amt)
            else:
                dn_count += 1
                net_sum = _r2(net_sum + total_amt)
        ref_inv = (rt2_alloc["rdns"] if rt2_alloc and rt2_alloc["rdns"] else "") or r["ref_inv_1"] or ""
        records.append({
            "year": int(r["yar"] or 0),
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "department_code": r["dep"],
            "doc_code": r["dcd"],
            "doc_group": r["dcd"][:2],
            "doc_action": r["dcd"][2:3],
            "doc_type_desc": ARM150_DOC_CODES.get(r["dcd"], r["dcd"]),
            "doc_no": str(int(r["dno"])),
            "doc_date": _fmt_dmy(r["idt_ymd"]),
            "idt_ymd": int(r["idt_ymd"] or 0),
            "status": sts,
            "customer_code": r["cno"],
            "customer_name": cust_nm or r["cno"],
            "refer_customer_code": r["shp"] or r["cno"],
            "warehouse_code": r["whs"],
            "chassis_no": r["ser"],
            "ref_invoice_no": ref_inv,
            "ref_invoice_date": r["ref_dte_1"],
            "reason_1": r["reason_1"],
            "line_count": int(r["line_count"] or 0),
            "before_vat": before_vat,
            "vat_amount": vat_amt,
            "total_amount": total_amt,
            "allocated_amount": _r2(rt2_alloc["alloc_sum"] if rt2_alloc else 0.0),
            "printed": r["cnv"] == "Y",
            "can_edit": can_edit,
            "can_cancel": can_edit,
            "lock_reason": lock_reason,
        })
    return {
        "records": records,
        "summary": {
            "total_count": len(records),
            "cn_count": cn_count,
            "dn_count": dn_count,
            "net_amount": net_sum,
        },
    }


def get_arm150_document_detail(
    db: Session,
    doc_no: str,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: Optional[str] = None,
    year: Optional[int] = None,
) -> Dict[str, Any]:
    digits = "".join(filter(str.isdigit, str(doc_no or "").strip()))
    if not digits:
        raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
    dno = int(digits)
    cmp = (company_code or "99").strip()[:2]
    brn = (branch_code or "00").strip()[:2]
    dcd_filter = (doc_code or "").strip()[:3]

    st3_rows = db.execute(
        text("""
            SELECT s.*,
                   COALESCE(it."AT1IT1", 0) AS at1_it,
                   COALESCE(it."AT2IT1", 0) AS at2_it,
                   TRIM(COALESCE(it."BRNIT1", s."BRNST3")) AS line_brn,
                   TRIM(COALESCE(it."DEPIT1", s."DEPST3")) AS line_dep,
                   COALESCE(it."RATIT1", s."RFAST3", 0) AS rat_it,
                   TRIM(COALESCE(p."TN1PM1", '')) AS prd_name,
                   TRIM(COALESCE(p."UT1PM1", '')) AS ut1,
                   TRIM(COALESCE(p."UT2PM1", '')) AS ut2,
                   COALESCE(p."CVTPM1", 1) AS cvt,
                   TRIM(COALESCE(ic."TNMCDE", '')) AS col_name
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKIT1" it
              ON TRIM(it."CMPIT1") = TRIM(s."CMPST3") AND TRIM(it."BRNIT1") = TRIM(s."BRNST3")
             AND TRIM(it."DCDIT1") = TRIM(s."DCDST3") AND it."DNOIT1" = s."DNOST3" AND it."SEQIT1" = s."SEQST3"
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(s."PRDST3")
            LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(s."COLST3")
            WHERE s."DNOST3" = :dno
              AND TRIM(s."CMPST3") = :cmp
              AND (:brn = '' OR TRIM(s."BRNST3") = :brn)
              AND TRIM(s."DCDST3") IN ('131', '133', '134', '151', '153', '154')
              AND (:dcd = '' OR TRIM(s."DCDST3") = :dcd)
              AND (:yar = 0 OR s."YARST3" = :yar)
            ORDER BY s."YARST3" DESC, s."SEQST3" ASC
        """),
        {"dno": dno, "cmp": cmp, "brn": brn, "dcd": dcd_filter, "yar": int(year or 0)},
    ).mappings().all()

    if not st3_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {dno} ในระบบ")

    first = st3_rows[0]
    yar_val = int(first["YARST3"] or 0)
    dcd_val = (first["DCDST3"] or "").strip()
    cmp_val = (first["CMPST3"] or cmp).strip()
    brn_val = (first["BRNST3"] or brn).strip()
    st3_rows = [
        r for r in st3_rows
        if int(r["YARST3"] or 0) == yar_val and (r["DCDST3"] or "").strip() == dcd_val
        and (r["CMPST3"] or "").strip() == cmp_val and (r["BRNST3"] or "").strip() == brn_val
    ]

    doc_sts = "A" if any((r["STSST3"] or "A").strip() != "I" for r in st3_rows) else "I"
    idt_ymd = int(first["IDTST3"] or 0)
    s_ymd = str(idt_ymd).zfill(6) if idt_ymd > 0 else "260101"
    gl_period = f"{s_ymd[2:4]}/{s_ymd[0:2]}"
    cno = (first["CNOST3"] or "").strip()
    ctp = "1" if (cno.startswith("1") and len(cno) == 7 and cno[1:].isdigit()) else "2"
    cust_prof = _resolve_party_profile(db, cmp_val, ctp, cno, strict=False)
    shp = (first["SHPST3"] or "").strip() or cno
    ref_prof = _resolve_party_profile(db, cmp_val, "2", shp, strict=False)
    sal_epn, sal_name = _resolve_salesman(db, cmp_val, str(int(first["IQTST3"] or 0)), strict=False)

    ser_no = (first["SERST3"] or "").strip()
    eng_no = ""
    model_nm = ""
    if ser_no:
        sty = db.execute(
            text('SELECT TRIM(COALESCE("SNOSTY", \'\')) AS eng, TRIM(COALESCE("TATSTY", "EATSTY", \'\')) AS mdl FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :s LIMIT 1'),
            {"s": ser_no},
        ).mappings().first()
        if sty:
            eng_no, model_nm = sty["eng"], sty["mdl"]

    items: List[Dict[str, Any]] = []
    raw_sum = 0.0
    orig_inv_sum = 0.0
    for r in st3_rows:
        l_sts = "I" if (r["STSST3"] or "A").strip() == "I" else "A"
        it_amt = float(r["at1_it"] or 0) + float(r["at2_it"] or 0)
        if it_amt <= 0:
            gross = float(r["SQ1ST3"] or 0) * float(r["UP1ST3"] or 0) + float(r["SQ2ST3"] or 0) * float(r["UP2ST3"] or 0)
            it_amt = gross * (1.0 - float(r["PDCST3"] or 0) / 100.0)
        line_amt = _r2(it_amt)
        if l_sts == "A" or doc_sts == "I":
            raw_sum = _r2(raw_sum + line_amt)
            orig_inv_sum = _r2(orig_inv_sum + float(r["rat_it"] or 0))
        note_desc = f"{(r['S09ST3'] or '').rstrip()}{(r['S10ST3'] or '').rstrip()}".strip()
        items.append({
            "seq": int(r["SEQST3"] or 1),
            "status": l_sts,
            "product_code": (r["PRDST3"] or "").strip(),
            "description": note_desc or r["prd_name"] or (r["PRDST3"] or "").strip(),
            "color_code": (r["COLST3"] or "").strip(),
            "color_name": r["col_name"],
            "unit_major": r["ut1"],
            "unit_minor": r["ut2"],
            "pack_size": int(r["cvt"] or 1),
            "qty_major": float(r["SQ1ST3"] or 0),
            "qty_minor": float(r["SQ2ST3"] or 0),
            "unit_price_major": float(r["UP1ST3"] or 0),
            "unit_price_minor": float(r["UP2ST3"] or 0),
            "discount_pct": float(r["PDCST3"] or 0),
            "amount": line_amt,
            "ref_invoice_no": (r["S01ST3"] or "").strip(),
            "ref_invoice_date": (r["S02ST3"] or "").strip(),
            "ref_invoice_amount": _r2(r["rat_it"]),
            "line_branch": r["line_brn"],
            "line_department": r["line_dep"],
            "lot_no": int(r["LOTST3"] or 0),
        })

    vat_flag = (first["VATST3"] or "Y").strip() or "Y"
    vat_rate = float(first["VPCST3"] or 0)
    vte = "I" if (first["VTEST3"] or "").strip() == "I" else "E"
    sv1_pre = db.execute(
        text("""
            SELECT COALESCE("AT1SV1", 0) AS base_amt, COALESCE("VAMSV1", 0) AS vat_amt
            FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND "YARSV1" = :yar AND TRIM("RNOSV1") = :rno
            LIMIT 1
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": yar_val, "rno": f"417/{dno:06d}"},
    ).mappings().first()
    sv_base = _r2(abs(float(sv1_pre["base_amt"] or 0))) if sv1_pre else 0.0
    sv_vat = _r2(abs(float(sv1_pre["vat_amt"] or 0))) if sv1_pre else 0.0
    vam_sum = _r2(sum(float(r["VAMST3"] or 0) for r in st3_rows if (r["STSST3"] or "A").strip() != "I" or doc_sts == "I"))
    is_legacy_inc = False
    target_bv: Optional[float] = None
    if vte == "I" and vat_flag == "Y" and vat_rate > 0:
        if sv_base > 0 and sv_vat > 0 and abs(raw_sum - _r2(sv_base + sv_vat)) < 0.05 and abs(raw_sum - sv_base) > 0.05:
            is_legacy_inc = True
            target_bv = sv_base
        elif sv_base == 0 and vam_sum > 0:
            exp_inc_vat = _r2(raw_sum - _r2(raw_sum / (1.0 + vat_rate / 100.0)))
            exp_pre_vat = _r2(raw_sum * vat_rate / 100.0)
            if abs(vam_sum - exp_inc_vat) < abs(vam_sum - exp_pre_vat) and abs(vam_sum - exp_inc_vat) < 0.05:
                is_legacy_inc = True
                target_bv = _r2(raw_sum - vam_sum)
    if is_legacy_inc:
        raw_sum = _strip_vat_from_arm150_items(items, vat_rate, target_before_vat=target_bv, doc_sts=doc_sts)
    if sv_base > 0 and abs(raw_sum - sv_base) < 0.05:
        before_vat, vat_amt, total_amt = sv_base, sv_vat, _r2(sv_base + sv_vat)
    else:
        before_vat, vat_amt, total_amt = _compute_vat_and_totals(raw_sum, vat_flag, vat_rate, vte)
    can_edit, lock_reason = _check_arm150_lock_state(db, cmp_val, brn_val, yar_val, dcd_val, dno, idt_ymd, doc_sts)
    return _enrich_arm150_detail_relations(
        db, cmp_val, brn_val, yar_val, dcd_val, dno, idt_ymd, gl_period, doc_sts,
        first, cust_prof, ref_prof, sal_epn, sal_name, ser_no, eng_no, model_nm,
        vat_flag, vat_rate, vte, before_vat, vat_amt, total_amt, orig_inv_sum,
        items, can_edit, lock_reason,
    )


def _enrich_arm150_detail_relations(
    db: Session,
    cmp_val: str,
    brn_val: str,
    yar_val: int,
    dcd_val: str,
    dno: int,
    idt_ymd: int,
    gl_period: str,
    doc_sts: str,
    first: Any,
    cust_prof: Dict[str, Any],
    ref_prof: Dict[str, Any],
    sal_epn: int,
    sal_name: str,
    ser_no: str,
    eng_no: str,
    model_nm: str,
    vat_flag: str,
    vat_rate: float,
    vte: str,
    before_vat: float,
    vat_amt: float,
    total_amt: float,
    orig_inv_sum: float,
    items: List[Dict[str, Any]],
    can_edit: bool,
    lock_reason: str,
) -> Dict[str, Any]:
    dep_val = (first["DEPST3"] or "00").strip()
    whs_val = (first["FWHST3"] or "001").strip()
    cmp_nm = db.execute(text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'), {"c": cmp_val}).scalar() or ""
    brn_nm = db.execute(text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:b LIMIT 1'), {"b": f"{cmp_val}{brn_val}"}).scalar() or ""
    dep_nm = db.execute(text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'DP\' AND TRIM("CNOCDE")=:d LIMIT 1'), {"d": dep_val}).scalar() or ""
    whs_nm = db.execute(text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND TRIM("CNOCDE")=:w LIMIT 1'), {"w": whs_val}).scalar() or ""

    rt2_rows = db.execute(
        text("""
            SELECT r."SEQRT2" AS seq, TRIM(COALESCE(r."STSRT2", 'A')) AS sts,
                   TRIM(COALESCE(r."RDCRT2", '112')) AS rdc,
                   TRIM(COALESCE(r."RDNRT2", '')) AS rdn,
                   COALESCE(r."RDTRT2", 0) AS rdt_ymd,
                   COALESCE(r."DDTRT2", 0) AS ddt_ymd,
                   TRIM(COALESCE(r."DEPRT2", '00')) AS dep,
                   TRIM(COALESCE(r."ATPRT2", 'C')) AS atp,
                   COALESCE(r."AMTRT2", 0) AS alloc_amt,
                   TRIM(COALESCE(r."NARRT2", '')) AS nar,
                   COALESCE(a."AMTAM1", 0) AS inv_amt,
                   COALESCE(a."BALAM1", 0) AS cur_bal,
                   COALESCE(a."YARAM1", r."YARRT2") AS inv_yar
            FROM iszdta."BIKRT2" r
            LEFT JOIN iszdta."BIKAM1" a
              ON TRIM(a."CMPAM1") = TRIM(r."CMPRT2")
             AND TRIM(a."BRNAM1") = TRIM(r."BRNRT2")
             AND TRIM(a."CNOAM1") = TRIM(r."CNORT2")
             AND TRIM(a."DCDAM1") = TRIM(r."RDCRT2")
             AND TRIM(a."DNOAM1") = TRIM(r."RDNRT2")
            WHERE TRIM(r."CMPRT2") = :cmp AND TRIM(r."BRNRT2") = :brn
              AND r."YARRT2" = :yar AND TRIM(r."DCDRT2") = :dcd AND r."DNORT2" = :dno
            ORDER BY r."SEQRT2" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": yar_val, "dcd": dcd_val, "dno": dno},
    ).mappings().all()

    settlements: List[Dict[str, Any]] = []
    alloc_sum = 0.0
    am1_fallback_sum = 0.0
    for rr in rt2_rows:
        amt = _r2(rr["alloc_amt"])
        if rr["sts"] != "I" or doc_sts == "I":
            alloc_sum = _r2(alloc_sum + amt)
        cur_bal = _r2(rr["cur_bal"])
        pre_bal = _r2(cur_bal + amt) if rr["atp"] == "C" and rr["sts"] != "I" else (_r2(cur_bal - amt) if rr["sts"] != "I" else cur_bal)
        settlements.append({
            "seq": int(rr["seq"] or 1),
            "status": rr["sts"],
            "invoice_year": int(rr["inv_yar"] or yar_val),
            "invoice_doc_code": rr["rdc"],
            "invoice_no": rr["rdn"],
            "invoice_seq": 1,
            "invoice_date": _fmt_dmy(rr["rdt_ymd"]),
            "due_date": _fmt_dmy(rr["ddt_ymd"]),
            "department_code": rr["dep"],
            "invoice_amount": _r2(rr["inv_amt"]),
            "open_balance": pre_bal,
            "after_balance": cur_bal,
            "allocated_amount": amt,
            "narration": rr["nar"],
        })
        if orig_inv_sum <= 0 and float(rr["inv_amt"] or 0) > 0:
            am1_fallback_sum = _r2(am1_fallback_sum + float(rr["inv_amt"] or 0))
    if orig_inv_sum <= 0 and am1_fallback_sum > 0:
        if vat_flag == "Y" and vat_rate > 0:
            orig_inv_sum = _r2(am1_fallback_sum / (1.0 + vat_rate / 100.0))
        else:
            orig_inv_sum = _r2(am1_fallback_sum)

    sv1 = db.execute(
        text("""
            SELECT TRIM(COALESCE("STSSV1", 'A')) AS sts, TRIM(COALESCE("RNOSV1", '')) AS rno,
                   COALESCE("RDVSV1", 0) AS rdv_ymd, COALESCE("AT1SV1", 0) AS base_amt,
                   COALESCE("VAMSV1", 0) AS vat_amt, COALESCE("VPCSV1", 0) AS vpc,
                   TRIM(COALESCE("AGPSV1", '')) || TRIM(COALESCE("ASGSV1", '')) || TRIM(COALESCE("ATPSV1", '')) || TRIM(COALESCE("ARNSV1", '')) AS acc_code,
                   TRIM(COALESCE("TNMSV1", '')) AS acc_name
            FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND "YARSV1" = :yar AND TRIM("RNOSV1") = :rno
            LIMIT 1
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": yar_val, "rno": f"417/{dno:06d}"},
    ).mappings().first()

    gt1_rows = db.execute(
        text("""
            SELECT g."SEQGT1" AS seq, TRIM(COALESCE(g."STSGT1", 'A')) AS sts,
                   TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr, COALESCE(g."AMTGT1", 0) AS amt,
                   TRIM(COALESCE(g."PFXGT1", '')) AS pfx,
                   g."AGPGT1" || g."ASGGT1" || g."ATPGT1" || TRIM(g."ARNGT1") AS acc_code,
                   TRIM(COALESCE(ac."TNMAC1", g."NARGT1", '')) AS acc_name,
                   TRIM(COALESCE(g."NARGT1", '')) AS narration,
                   TRIM(COALESCE(g."LNKGT1", 'N')) AS linked
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" ac
              ON TRIM(ac."CMPAC1") = TRIM(g."CMPGT1")
             AND ac."AGPAC1" = g."AGPGT1" AND ac."ASGAC1" = g."ASGGT1"
             AND ac."ATPAC1" = g."ATPGT1" AND TRIM(ac."ARNAC1") = TRIM(g."ARNGT1")
            WHERE TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
              AND g."YARGT1" = :yar AND TRIM(g."DCDGT1") = '417' AND g."DNOGT1" = :dno
            ORDER BY g."SEQGT1" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": yar_val, "dno": dno},
    ).mappings().all()

    _, doc_dt_obj = _parse_dmy_to_ymd(_fmt_dmy(idt_ymd), required=False)
    due_dmy = ""
    if doc_dt_obj:
        due_dt = doc_dt_obj + datetime.timedelta(days=int(cust_prof.get("credit_days") or 0))
        due_dmy = f"{due_dt.day:02d}/{due_dt.month:02d}/{str(due_dt.year)[-2:]}"

    r1 = f"{(first['S03ST3'] or '').rstrip()}{(first['S04ST3'] or '').rstrip()}".strip()
    r2 = f"{(first['S05ST3'] or '').rstrip()}{(first['S06ST3'] or '').rstrip()}".strip()
    r3 = f"{(first['S07ST3'] or '').rstrip()}{(first['S08ST3'] or '').rstrip()}".strip()

    return {
        "year": yar_val,
        "accfa": (first["FURST3"] or "N").strip() if (first["FURST3"] or "").strip() in ("Y", "N", "3") else "N",
        "company_code": cmp_val,
        "company_name": cmp_nm,
        "branch_code": brn_val,
        "branch_name": brn_nm,
        "gl_period": gl_period,
        "doc_date": _fmt_dmy(idt_ymd),
        "due_date": due_dmy,
        "doc_no": str(dno),
        "doc_group": dcd_val[:2],
        "doc_action": dcd_val[2:3],
        "doc_code": dcd_val,
        "doc_type_desc": ARM150_DOC_CODES.get(dcd_val, dcd_val),
        "status": doc_sts,
        "customer_type": cust_prof["customer_type"],
        "customer_code": cust_prof["code"],
        "customer_name": cust_prof["name"],
        "customer_addr1": cust_prof["addr1"],
        "customer_addr2": cust_prof["addr2"],
        "customer_tax_id": cust_prof["tax_id"],
        "customer_branch_label": cust_prof["branch_label"],
        "credit_days": cust_prof["credit_days"],
        "refer_customer_code": ref_prof["code"],
        "refer_customer_name": ref_prof["name"],
        "refer_customer_addr1": ref_prof["addr1"],
        "refer_customer_addr2": ref_prof["addr2"],
        "refer_customer_tax_id": ref_prof["tax_id"],
        "refer_customer_branch_label": ref_prof["branch_label"],
        "salesman_code": str(sal_epn).zfill(6) if sal_epn > 0 else "",
        "salesman_name": sal_name,
        "department_code": dep_val,
        "department_name": dep_nm,
        "warehouse_code": whs_val,
        "warehouse_name": whs_nm,
        "chassis_no": ser_no,
        "engine_no": eng_no,
        "model_name": model_nm,
        "vat_flag": vat_flag,
        "vat_rate": vat_rate,
        "vat_calc_type": vte,
        "reason_1": r1,
        "reason_2": r2,
        "reason_3": r3,
        "original_invoice_total": _r2(orig_inv_sum),
        "correct_value": _r2(orig_inv_sum - before_vat) if dcd_val.startswith("15") and orig_inv_sum > 0 else (_r2(orig_inv_sum + before_vat) if orig_inv_sum > 0 else 0.0),
        "before_vat": before_vat,
        "vat_amount": vat_amt,
        "total_amount": total_amt,
        "allocated_amount": alloc_sum,
        "unallocated_amount": _r2(max(0.0, total_amt - alloc_sum)),
        "printed": (first.get("PRTST3") or "").strip() == "Y",
        "can_edit": can_edit,
        "can_cancel": can_edit,
        "lock_reason": lock_reason,
        "items": items,
        "settlements": settlements,
        "vat_entry": dict(sv1) if sv1 else None,
        "gl_entries": [{**dict(g), "amt": _r2(g["amt"])} for g in gt1_rows],
    }


def _normalize_2unit_qty(q1: int, q2: int, cvt: int) -> Tuple[int, int]:
    if cvt and cvt > 1:
        total_minor = q1 * cvt + q2
        if total_minor >= 0:
            return total_minor // cvt, total_minor % cvt
        abs_m = abs(total_minor)
        return -(abs_m // cvt), -(abs_m % cvt)
    return q1, q2


def _resolve_arm150_unit_cost(
    db: Session,
    cmp: str,
    prd: str,
    col: str,
    ser: str,
    ref_inv: str,
    fallback_uc1: float,
    fallback_uc2: float,
    cvt: int,
) -> Tuple[float, float]:
    """Resolve pre-VAT inventory unit cost for ARM150 stock return/issue (153/154/133).
    Priority:
      1) BIKIM2 actual pre-VAT stock cost (matching ref_inv / sales issue MOV=21 / purchase receipt MOV=11)
      2) BIKST3 original invoice unit cost (UC1ST3/UC2ST3)
      3) BIKPT1 purchase cost — stripping VAT when VATPT1 = 'I' (VAT-inclusive)
      4) BIKIM1 warehouse average cost or BIKPM1 fallback (stripping VAT for vehicle groups 1-7)
    """
    ref_digits = "".join(filter(str.isdigit, (ref_inv or "").split("/")[0]))
    ref_dno = int(ref_digits) if ref_digits else -1

    if ser:
        im2 = db.execute(
            text("""
                SELECT COALESCE("QT1IM2", 0) AS qt1, COALESCE("QT2IM2", 0) AS qt2,
                       COALESCE("CT1IM2", 0) AS ct1, COALESCE("CT2IM2", 0) AS ct2,
                       COALESCE("UC1IM2", 0) AS uc1, COALESCE("UC2IM2", 0) AS uc2
                FROM iszdta."BIKIM2"
                WHERE TRIM("CMPIM2") = :cmp AND TRIM("SERIM2") = :ser
                  AND COALESCE(TRIM("STSIM2"), 'A') != 'I'
                  AND COALESCE("CT1IM2", 0) > 0
                  AND TRIM(COALESCE("DCDIM2", '')) IN ('112', '115', '611', '614', '602')
                ORDER BY
                  CASE WHEN :ref_dno > 0 AND "DNOIM2" = :ref_dno THEN 0
                       WHEN TRIM(COALESCE("MOVIM2", '')) = '21' OR TRIM(COALESCE("DCDIM2", '')) IN ('112', '115') THEN 1
                       WHEN TRIM(COALESCE("MOVIM2", '')) = '11' OR TRIM(COALESCE("DCDIM2", '')) IN ('611', '614') THEN 2
                       ELSE 3 END,
                  "IDTIM2" DESC, "DNOIM2" DESC
                LIMIT 1
            """),
            {"cmp": cmp, "ser": ser, "ref_dno": ref_dno},
        ).mappings().first()
        if im2:
            qt1 = float(im2["qt1"] or 0)
            qt2 = float(im2["qt2"] or 0)
            ct1 = float(im2["ct1"] or 0)
            ct2 = float(im2["ct2"] or 0)
            if qt1 > 0 and ct1 > 0:
                u1 = _r2(ct1 / qt1)
                u2 = _r3(ct2 / qt2) if (qt2 > 0 and ct2 > 0) else (_r3(u1 / cvt) if cvt > 1 else fallback_uc2)
                return u1, u2

        st3 = db.execute(
            text("""
                SELECT COALESCE("UC1ST3", 0) AS uc1, COALESCE("UC2ST3", 0) AS uc2
                FROM iszdta."BIKST3"
                WHERE TRIM("CMPST3") = :cmp AND TRIM("SERST3") = :ser
                  AND COALESCE(TRIM("STSST3"), 'A') != 'I'
                  AND TRIM(COALESCE("DCDST3", '')) IN ('112', '115')
                  AND COALESCE("UC1ST3", 0) > 0
                ORDER BY CASE WHEN :ref_dno > 0 AND "DNOST3" = :ref_dno THEN 0 ELSE 1 END,
                         "IDTST3" DESC, "DNOST3" DESC
                LIMIT 1
            """),
            {"cmp": cmp, "ser": ser, "ref_dno": ref_dno},
        ).mappings().first()
        if st3 and float(st3["uc1"] or 0) > 0:
            u1 = _r2(st3["uc1"])
            u2 = _r3(st3["uc2"] or 0) if float(st3["uc2"] or 0) > 0 else (_r3(u1 / cvt) if cvt > 1 else fallback_uc2)
            return u1, u2

        pt1 = db.execute(
            text("""
                SELECT COALESCE("AT1PT1", 0) AS at1, COALESCE("AT2PT1", 0) AS at2,
                       COALESCE("QR1PT1", 1) AS qr1, COALESCE("QR2PT1", 0) AS qr2,
                       COALESCE("VAMPT1", 0) AS vam, COALESCE("VPCPT1", 7) AS vpc,
                       TRIM(COALESCE("VATPT1", 'Y')) AS vat_flag
                FROM iszdta."BIKPT1"
                WHERE TRIM("CMPPT1") = :cmp AND TRIM("SERPT1") = :ser
                  AND COALESCE(TRIM("STSPT1"), 'A') != 'I'
                  AND (COALESCE("AT1PT1", 0) > 0 OR COALESCE("AT2PT1", 0) > 0)
                ORDER BY CASE WHEN TRIM(COALESCE("DCDPT1", '')) IN ('611', '614') THEN 0 ELSE 1 END,
                         "DODPT1" DESC, "DNOPT1" DESC
                LIMIT 1
            """),
            {"cmp": cmp, "ser": ser},
        ).mappings().first()
        if pt1:
            at1_v = float(pt1["at1"] or 0)
            at2_v = float(pt1["at2"] or 0)
            qr1_v = float(pt1["qr1"] or 0) or 1.0
            qr2_v = float(pt1["qr2"] or 0)
            vam_v = float(pt1["vam"] or 0)
            vpc_v = float(pt1["vpc"] or 7.0)
            v_flg = (pt1["vat_flag"] or "Y").strip().upper()
            if v_flg == "I" and at1_v > 0:
                net_at1 = (at1_v - vam_v) if (vam_v > 0 and at1_v > vam_v) else (at1_v / (1.0 + vpc_v / 100.0))
                u1 = _r2(net_at1 / qr1_v)
            elif at1_v > 0:
                u1 = _r2(at1_v / qr1_v)
            else:
                u1 = fallback_uc1
            u2 = _r3(at2_v / qr2_v) if (qr2_v > 0 and at2_v > 0) else (_r3(u1 / cvt) if cvt > 1 else fallback_uc2)
            return u1, u2

    # Non-serialized item fallback: prefer actual BIKIM1 average cost (pre-VAT)
    im1_avg = db.execute(
        text("""
            SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("CT1IM1", 0) AS ct1,
                   COALESCE("AQ1IM1", 0) AS aq1, COALESCE("AC1IM1", 0) AS ac1
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
              AND (:col = '' OR TRIM(COALESCE("COLIM1", '')) = :col)
              AND COALESCE("CT1IM1", 0) > 0 AND COALESCE("QT1IM1", 0) > 0
            ORDER BY "QT1IM1" DESC LIMIT 1
        """),
        {"cmp": cmp, "prd": prd, "col": col},
    ).mappings().first()
    if im1_avg and float(im1_avg["qt1"] or 0) > 0 and float(im1_avg["ct1"] or 0) > 0:
        u1 = _r2(float(im1_avg["ct1"]) / float(im1_avg["qt1"]))
        u2 = _r3(u1 / cvt) if cvt > 1 else fallback_uc2
        return u1, u2

    return fallback_uc1, fallback_uc2


def _apply_stock_movement(
    db: Session,
    cmp: str,
    brn: str,
    dep: str,
    whs: str,
    dcd: str,
    dno: int,
    seq: int,
    idt_ymd: int,
    cno: str,
    shp: str,
    geo: Dict[str, str],
    crt: int,
    prd: str,
    col: str,
    ser: str,
    q1: int,
    q2: int,
    up1: float,
    up2: float,
    uc1: float,
    uc2: float,
    at1: float,
    at2: float,
    ct1: float,
    ct2: float,
    cvt: int,
    stk_flag: str,
    lot_flag: str,
    lot_no: int,
    ref_inv: str,
) -> int:
    doc_action = dcd[2:3]
    if doc_action == "1" or (stk_flag or "Y").strip().upper() == "N" or (q1 == 0 and q2 == 0):
        return lot_no
    is_cn = dcd.startswith("15")
    sign = 1 if is_cn else -1
    mov_code = {"131": "32", "133": "24", "151": "31", "153": "14", "154": "14"}.get(dcd, "14" if is_cn else "24")
    abb = ""

    im1 = db.execute(
        text("""
            SELECT "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1", "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1"
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
              AND TRIM("ITNIM1") = :prd AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
            LIMIT 1
            FOR UPDATE
        """),
        {"cmp": cmp, "whs": whs, "prd": prd, "col": col, "ser": ser},
    ).mappings().first()

    eff_cvt = max(1, int(cvt or 1))
    req_minor = q1 * eff_cvt + q2
    if im1 is None:
        if sign < 0:
            raise HTTPException(
                status_code=400,
                detail=f"สินค้า {prd} ในคลัง {whs} มียอดคงเหลือไม่เพียงพอสำหรับการตัดจ่ายเพิ่มหนี้",
            )
        nq1, nq2 = _normalize_2unit_qty(q1, q2, eff_cvt)
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM1" (
                    "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1",
                    "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1",
                    "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                    "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1", "CDTIM1"
                ) VALUES (
                    'A', :prd, :col, :ser, :cmp, :whs,
                    :q1, :q2, :ct1, :ct2,
                    0, 0, 0, 0,
                    :q1, :q2, :ct1, :ct2, :idt
                )
            """),
            {"prd": prd, "col": col, "ser": ser, "cmp": cmp, "whs": whs, "q1": nq1, "q2": nq2, "ct1": _r2(ct1), "ct2": _r2(ct2), "idt": idt_ymd},
        )
    else:
        avail_minor = int(im1["QT1IM1"] or 0) * eff_cvt + int(im1["QT2IM1"] or 0)
        if sign < 0 and avail_minor < req_minor:
            raise HTTPException(
                status_code=400,
                detail=f"สินค้า {prd} ในคลัง {whs} มียอดคงเหลือไม่เพียงพอ (คงเหลือ {int(im1['QT1IM1'] or 0)}/{int(im1['QT2IM1'] or 0)})",
            )
        new_minor = avail_minor + sign * req_minor
        nq1, nq2 = _normalize_2unit_qty(0, new_minor, eff_cvt) if eff_cvt > 1 else (int(im1["QT1IM1"] or 0) + sign * q1, int(im1["QT2IM1"] or 0) + sign * q2)
        aq_minor = int(im1["AQ1IM1"] or 0) * eff_cvt + int(im1["AQ2IM1"] or 0) + sign * req_minor
        naq1, naq2 = _normalize_2unit_qty(0, max(0, aq_minor), eff_cvt) if eff_cvt > 1 else (max(0, int(im1["AQ1IM1"] or 0) + sign * q1), max(0, int(im1["AQ2IM1"] or 0) + sign * q2))
        old_ct_sum = float(im1["CT1IM1"] or 0) + float(im1["CT2IM1"] or 0)
        new_ct_sum = max(0.0, _r2(old_ct_sum + sign * (ct1 + ct2)))
        if new_minor > 0 and eff_cvt > 1:
            unit_minor_cost = new_ct_sum / new_minor
            nct2 = _r2(nq2 * unit_minor_cost)
            nct1 = _r2(max(0.0, new_ct_sum - nct2))
        else:
            nct1 = max(0.0, _r2(float(im1["CT1IM1"] or 0) + sign * ct1))
            nct2 = max(0.0, _r2(float(im1["CT2IM1"] or 0) + sign * ct2))
        db.execute(
            text("""
                UPDATE iszdta."BIKIM1"
                SET "STSIM1" = 'A',
                    "QT1IM1" = :nq1, "QT2IM1" = :nq2,
                    "CT1IM1" = :nct1, "CT2IM1" = :nct2,
                    "AQ1IM1" = :naq1, "AQ2IM1" = :naq2,
                    "AC1IM1" = :nct1, "AC2IM1" = :nct2,
                    "CDTIM1" = :idt
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                  AND TRIM("ITNIM1") = :prd AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
            """),
            {"nq1": nq1, "nq2": nq2, "nct1": nct1, "nct2": nct2, "naq1": naq1, "naq2": naq2, "idt": idt_ymd, "cmp": cmp, "whs": whs, "prd": prd, "col": col, "ser": ser},
        )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKIM2" (
                "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2",
                "CT1IM2", "CT2IM2", "AT1IM2", "AT2IM2",
                "UC1IM2", "UC2IM2", "UP1IM2", "UP2IM2",
                "CNOIM2", "CREIM2", "CARIM2", "CSBIM2", "CAMIM2", "CTPIM2", "CDIIM2",
                "CSPIM2", "CCTIM2", "ABBIM2", "FURIM2"
            ) VALUES (
                'A', :cmp, :brn, :prd, :col, :ser,
                :idt, :mov, :dcd, :dno, :seq, :dep,
                :des, :fwh, :twh, :q1, :q2,
                :ct1, :ct2, :at1, :at2,
                :uc1, :uc2, :up1, :up2,
                :cno, :reg, :are, :sub, :amp, :ctp, :dtl,
                :shp, :crt, :abb, 'N'
            )
        """),
        {
            "cmp": cmp, "brn": brn, "prd": prd, "col": col, "ser": ser,
            "idt": idt_ymd, "mov": mov_code, "dcd": dcd, "dno": dno, "seq": seq, "dep": dep,
            "des": (ref_inv or "")[:30],
            "fwh": "" if is_cn else whs, "twh": whs if is_cn else "",
            "q1": q1, "q2": q2, "ct1": _r2(ct1), "ct2": _r2(ct2), "at1": _r2(at1), "at2": _r2(at2),
            "uc1": _r2(uc1), "uc2": _r3(uc2), "up1": _r2(up1), "up2": _r3(up2),
            "cno": cno, "reg": (geo.get("reg") or "")[:1], "are": (geo.get("are") or "")[:1],
            "sub": (geo.get("sub") or "")[:1], "amp": (geo.get("amp") or "")[:2],
            "ctp": (geo.get("ctp") or "")[:2], "dtl": (geo.get("dtl") or "")[:7],
            "shp": shp, "crt": max(0, min(999, int(crt or 0))), "abb": abb,
        },
    )
    eff_lot = int(lot_no or 0)
    if (lot_flag or "N").strip().upper() == "Y":
        if eff_lot <= 0:
            max_lot = db.execute(
                text('SELECT COALESCE(MAX("LOTIM3"), 0) FROM iszdta."BIKIM3" WHERE TRIM("CMPIM3")=:cmp AND TRIM("WHSIM3")=:whs AND TRIM("ITNIM3")=:prd'),
                {"cmp": cmp, "whs": whs, "prd": prd},
            ).scalar()
            eff_lot = int(max_lot or 0) + (1 if is_cn else 0) or 1
        im3 = db.execute(
            text('SELECT "QT1IM3", "QT2IM3" FROM iszdta."BIKIM3" WHERE TRIM("CMPIM3")=:cmp AND TRIM("WHSIM3")=:whs AND TRIM("ITNIM3")=:prd AND "LOTIM3"=:lot LIMIT 1'),
            {"cmp": cmp, "whs": whs, "prd": prd, "lot": eff_lot},
        ).mappings().first()
        if im3 is None:
            db.execute(
                text('INSERT INTO iszdta."BIKIM3" ("STSIM3","ITNIM3","COLIM3","SERIM3","CMPIM3","WHSIM3","LOTIM3","QT1IM3","QT2IM3","CT1IM3","CT2IM3","CDTIM3") VALUES (\'A\',:prd,:col,:ser,:cmp,:whs,:lot,:q1,:q2,:ct1,:ct2,:idt)'),
                {"prd": prd, "col": col, "ser": ser, "cmp": cmp, "whs": whs, "lot": eff_lot, "q1": max(0, sign * q1), "q2": max(0, sign * q2), "ct1": _r2(ct1), "ct2": _r2(ct2), "idt": idt_ymd},
            )
        else:
            lq1 = max(0, int(im3["QT1IM3"] or 0) + sign * q1)
            lq2 = max(0, int(im3["QT2IM3"] or 0) + sign * q2)
            lsts = "I" if (lq1 == 0 and lq2 == 0 and not is_cn) else "A"
            db.execute(
                text('UPDATE iszdta."BIKIM3" SET "STSIM3"=:sts, "QT1IM3"=:q1, "QT2IM3"=:q2, "CDTIM3"=:idt WHERE TRIM("CMPIM3")=:cmp AND TRIM("WHSIM3")=:whs AND TRIM("ITNIM3")=:prd AND "LOTIM3"=:lot'),
                {"sts": lsts, "q1": lq1, "q2": lq2, "idt": idt_ymd, "cmp": cmp, "whs": whs, "prd": prd, "lot": eff_lot},
            )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM4" (
                    "STSIM4", "CMPIM4", "BRNIM4", "ITNIM4", "COLIM4", "SERIM4",
                    "IDTIM4", "MOVIM4", "DCDIM4", "DNOIM4", "SEQIM4", "DEPIM4",
                    "DESIM4", "FWHIM4", "TWHIM4", "QT1IM4", "QT2IM4",
                    "CT1IM4", "CT2IM4", "AT1IM4", "AT2IM4",
                    "UC1IM4", "UC2IM4", "UP1IM4", "UP2IM4",
                    "CNOIM4", "CSPIM4", "CTMIM4", "ABBIM4", "FURIM4", "RLTIM4"
                ) VALUES (
                    'A', :cmp, :brn, :prd, :col, :ser,
                    :idt, :mov, :dcd, :dno, :seq, :dep,
                    :des, :fwh, :twh, :q1, :q2,
                    :ct1, :ct2, :at1, :at2,
                    :uc1, :uc2, :up1, :up2,
                    :cno, :shp, :crt, :abb, 'N', :lot
                )
            """),
            {
                "cmp": cmp, "brn": brn, "prd": prd, "col": col, "ser": ser,
                "idt": idt_ymd, "mov": mov_code, "dcd": dcd, "dno": dno, "seq": seq, "dep": dep,
                "des": (ref_inv or "")[:30], "fwh": "" if is_cn else whs, "twh": whs if is_cn else "",
                "q1": q1, "q2": q2, "ct1": _r2(ct1), "ct2": _r2(ct2), "at1": _r2(at1), "at2": _r2(at2),
                "uc1": _r2(uc1), "uc2": _r3(uc2), "up1": _r2(up1), "up2": _r3(up2),
                "cno": cno, "shp": shp, "crt": max(0, min(999, int(crt or 0))), "abb": abb, "lot": eff_lot,
            },
        )
    return eff_lot


def _write_arm150_records(
    db: Session,
    req: Arm150SaveRequest,
    cmp: str,
    brn: str,
    yar: int,
    mm: int,
    dcd: str,
    dno: int,
    idt_ymd: int,
    doc_dt: datetime.date,
    keep_printed: str = " ",
) -> Dict[str, Any]:
    cust_prof = _resolve_party_profile(db, cmp, req.customer_type, req.customer_code, strict=True, label="รหัสลูกหนี้")
    cno = cust_prof["code"]
    shp_raw = (req.refer_customer_code or "").strip() or cno
    ref_prof = _resolve_party_profile(db, cmp, "2" if shp_raw != cno else cust_prof["customer_type"], shp_raw, strict=(shp_raw != cno), label="รหัสลูกค้าอ้างอิง")
    shp = ref_prof["code"] or cno
    sal_epn, _ = _resolve_salesman(db, cmp, req.salesman_code, strict=bool((req.salesman_code or "").strip()))

    dep = (req.department_code or "00").strip()[:2] or "00"
    dep_ok = db.execute(text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'DP\' AND TRIM("CNOCDE")=:d LIMIT 1'), {"d": dep}).scalar()
    if not dep_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {dep} ในระบบ")

    whs = (req.warehouse_code or "001").strip()[:3]
    if whs:
        whs_ok = db.execute(text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND TRIM("CNOCDE")=:w LIMIT 1'), {"w": whs}).scalar()
        if not whs_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังสินค้า {whs} ในระบบ")

    ser = (req.chassis_no or "").strip()[:20]
    if ser:
        sty_ok = db.execute(text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY")=:s LIMIT 1'), {"s": ser}).scalar()
        if not sty_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบเลขตัวถัง {ser} ในทะเบียนรถ")
        settled_115 = db.execute(
            text("""
                SELECT TRIM("DNOAM1") FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("SERAM1") = :ser
                  AND TRIM("DCDAM1") = '115' AND COALESCE(TRIM("STSAM1"), 'A') != 'I'
                  AND ABS(COALESCE("AMTAM1", 0) - COALESCE("BALAM1", 0)) > 0.009
                LIMIT 1
            """),
            {"cmp": cmp, "ser": ser},
        ).scalar()
        if settled_115:
            raise HTTPException(
                status_code=400,
                detail=f"เลขตัวถัง {ser} มีใบกำกับขายรถเลขที่ {settled_115} ที่รับชำระเงินแล้ว ไม่สามารถออกเอกสารอ้างอิงได้",
            )

    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    is_cn = dcd.startswith("15")
    mov_code = {"131": "32", "133": "24", "151": "31", "153": "14", "154": "14"}.get(dcd, "14" if is_cn else "24")
    abb_code = ""
    accfa = (req.accfa or "N").strip().upper()
    if accfa not in ("Y", "N", "3"):
        accfa = "N"
    vat_flag = "Y" if (req.vat_flag or "Y").strip().upper() == "Y" else "N"
    vat_rate = float(req.vat_rate if vat_flag == "Y" else 0.0)
    vte = "I" if (req.vat_calc_type or "E").strip().upper() == "I" else "E"

    r1 = (req.reason_1 or "")[:60].ljust(60)
    r2 = (req.reason_2 or "")[:60].ljust(60)
    r3 = (req.reason_3 or "")[:60].ljust(60)

    prepared_lines: List[Dict[str, Any]] = []
    active_raw_sum = 0.0
    first_active_prd = ""
    for idx, item in enumerate(req.items, start=1):
        l_sts = "I" if (item.status or "A").strip().upper() == "I" else "A"
        prd = (item.product_code or "").strip()[:20]
        if not prd:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {idx}: กรุณาระบุรหัสสินค้า")
        pm = db.execute(
            text("""
                SELECT TRIM("ITNPM1") AS prd, TRIM(COALESCE("TN1PM1", "EN1PM1", '')) AS nm,
                       COALESCE("CVTPM1", 1) AS cvt,
                       COALESCE("UC1PM1", 0) AS uc1, COALESCE("UC2PM1", 0) AS uc2,
                       TRIM(COALESCE("STKPM1", 'Y')) AS stk, TRIM(COALESCE("LOTPM1", 'N')) AS lot
                FROM iszdta."BIKPM1"
                WHERE TRIM("ITNPM1") = :prd AND COALESCE(TRIM("STSPM1"), 'A') != 'I'
                LIMIT 1
            """),
            {"prd": prd},
        ).mappings().first()
        if not pm:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {idx}: ไม่พบรหัสสินค้า {prd} ในทะเบียนสินค้า")
        col = (item.color_code or "").strip()[:4]
        if col:
            col_ok = db.execute(text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'IC\' AND TRIM("CNOCDE")=:c LIMIT 1'), {"c": col}).scalar()
            if not col_ok:
                raise HTTPException(status_code=400, detail=f"บรรทัดที่ {idx}: ไม่พบรหัสสี {col} ในระบบ")

        cvt = max(1, int(pm["cvt"] or 1))
        q1_in = int(round(float(item.qty_major or 0)))
        q2_in = int(round(float(item.qty_minor or 0)))
        q1, q2 = _normalize_2unit_qty(q1_in, q2_in, cvt) if cvt > 1 else (q1_in, q2_in)
        up1 = _r2(item.unit_price_major or 0)
        up2 = _r3(item.unit_price_minor or 0)
        if up1 == 0 and up2 > 0 and cvt > 1:
            up1 = _r2(up2 * cvt)
        elif up2 == 0 and up1 > 0 and cvt > 1:
            up2 = _r3(up1 / cvt)
        pdc = max(0.0, min(99.9, float(item.discount_pct or 0)))
        disc_mul = 1.0 - (pdc / 100.0)
        calc_at1 = _r2(q1 * up1 * disc_mul)
        calc_at2 = _r2(q2 * up2 * disc_mul)
        if item.amount is not None and float(item.amount) > 0 and (q1 == 0 and q2 == 0 or abs((calc_at1 + calc_at2) - float(item.amount)) > 0.02):
            at1 = _r2(item.amount)
            at2 = 0.0
        else:
            at1, at2 = calc_at1, calc_at2
        line_amt = _r2(at1 + at2)
        if l_sts == "A" and line_amt <= 0:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {idx}: จำนวนเงินของรายการต้องมากกว่า 0.00")
        if l_sts == "A":
            active_raw_sum = _r2(active_raw_sum + line_amt)
            if not first_active_prd:
                first_active_prd = prd
        uc1 = _r2(pm["uc1"] or 0)
        uc2 = _r3(pm["uc2"] or 0)
        ref_inv = (item.ref_invoice_no or "").strip()[:30]
        ref_dte = (item.ref_invoice_date or "").strip()[:30]
        ref_ymd = _parse_dmy_to_ymd(ref_dte, "วันที่ใบกำกับเดิม", required=False)[0] if ref_dte else 0
        uc1, uc2 = _resolve_arm150_unit_cost(db, cmp, prd, col, ser, ref_inv, uc1, uc2, cvt)
        ct1 = _r2(q1 * uc1)
        ct2 = _r2(q2 * uc2)
        desc40 = ((item.description or "").strip() or pm["nm"] or prd)[:40].ljust(40)
        prepared_lines.append({
            "seq": idx, "sts": l_sts, "prd": prd, "col": col, "cvt": cvt,
            "q1": q1, "q2": q2, "up1": up1, "up2": up2, "pdc": pdc,
            "at1": at1, "at2": at2, "uc1": uc1, "uc2": uc2, "ct1": ct1, "ct2": ct2,
            "stk": pm["stk"], "lot_flag": pm["lot"], "lot_no": int(item.lot_no or 0),
            "s09": desc40[:30], "s10": desc40[30:40].ljust(30),
            "ref_inv": ref_inv, "ref_dte": ref_dte, "ref_ymd": ref_ymd,
            "ref_amt": _r2(item.ref_invoice_amount or 0),
            "l_brn": (item.line_branch or brn).strip()[:2] or brn,
            "l_dep": (item.line_department or dep).strip()[:2] or dep,
        })

    if active_raw_sum <= 0:
        raise HTTPException(status_code=400, detail="ต้องมีรายการสินค้าสถานะปกติที่มียอดเงินมากกว่า 0.00 อย่างน้อย 1 รายการ")

    before_vat, vat_amt, total_amt = _compute_vat_and_totals(active_raw_sum, vat_flag, vat_rate, vte, req.vat_override)
    rev_group_map: Dict[Tuple[str, str, str, str, str], float] = {}
    first_rev_acc: Optional[Tuple[str, str, str, str, str]] = None
    for ln in prepared_lines:
        l_bv, l_vat, _ = _compute_vat_and_totals(ln["at1"] + ln["at2"], vat_flag, vat_rate, vte)
        ln["line_vat"] = l_vat
        acc = _resolve_revenue_or_return_account(db, cmp, cno, ln["prd"], is_cn)
        ln["rev_acc"] = acc[:4]
        if ln["sts"] == "A":
            if first_rev_acc is None:
                first_rev_acc = acc
            rev_group_map[acc] = _r2(rev_group_map.get(acc, 0.0) + l_bv)
    if first_rev_acc is None:
        first_rev_acc = _resolve_revenue_or_return_account(db, cmp, cno, first_active_prd, is_cn)
        rev_group_map[first_rev_acc] = before_vat
    rev_groups = [(k[0], k[1], k[2], k[3], k[4], amt) for k, amt in rev_group_map.items()]
    if rev_groups:
        diff_bv = _r2(before_vat - sum(g[5] for g in rev_groups))
        if abs(diff_bv) > 0:
            last = rev_groups[-1]
            rev_groups[-1] = (last[0], last[1], last[2], last[3], last[4], _r2(last[5] + diff_bv))
    rev_agp, rev_asg, rev_atp, rev_arn, rev_nm = first_rev_acc

    for ln in prepared_lines:
        eff_lot = ln["lot_no"]
        if ln["sts"] == "A":
            eff_lot = _apply_stock_movement(
                db, cmp, brn, dep, whs, dcd, dno, ln["seq"], idt_ymd,
                cno, shp, cust_prof["geo"], cust_prof["credit_days"],
                ln["prd"], ln["col"], ser, ln["q1"], ln["q2"],
                ln["up1"], ln["up2"], ln["uc1"], ln["uc2"],
                ln["at1"], ln["at2"], ln["ct1"], ln["ct2"],
                ln["cvt"], ln["stk"], ln["lot_flag"], ln["lot_no"], ln["ref_inv"],
            )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKST3" (
                    "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", "SEQST3", "IDTST3",
                    "DEPST3", "CNOST3", "REGST3", "AREST3", "SUBST3", "AMPST3", "CTPST3", "DTLST3",
                    "AGPST3", "ASGST3", "ATPST3", "ARNST3",
                    "IQTST3", "SHPST3", "CRTST3", "CYTST3", "CYRST3",
                    "RFNST3", "RFDST3", "RFAST3",
                    "VATST3", "VTEST3", "VPCST3", "VAMST3",
                    "S01ST3", "S02ST3", "S03ST3", "S04ST3", "S05ST3", "S06ST3", "S07ST3", "S08ST3", "S09ST3", "S10ST3",
                    "PRDST3", "COLST3", "SERST3",
                    "SQ1ST3", "SQ2ST3", "UP1ST3", "UP2ST3", "UC1ST3", "UC2ST3", "PDCST3",
                    "STKST3", "FURST3", "PRTST3", "MOVST3", "FWHST3", "CNVST3", "LOTST3", "ABBST3"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :dcd, :dno, :seq, :idt,
                    :dep, :cno, :reg, :are, :sub, :amp, :ctp, :dtl,
                    :agp, :asg, :atp, :arn,
                    :sal, :shp, :crt, 'BHT', 1,
                    :rfn, :rfd, :rfa,
                    :vat, :vte, :vpc, :vam,
                    :s01, :s02, :s03, :s04, :s05, :s06, :s07, :s08, :s09, :s10,
                    :prd, :col, :ser,
                    :sq1, :sq2, :up1, :up2, :uc1, :uc2, :pdc,
                    :stk, :fur, 'Y', :mov, :whs, :cnv, :lot, :abb
                )
            """),
            {
                "sts": ln["sts"], "yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno, "seq": ln["seq"], "idt": idt_ymd,
                "dep": dep, "cno": cno,
                "reg": (cust_prof["geo"].get("reg") or "")[:1], "are": (cust_prof["geo"].get("are") or "")[:1],
                "sub": (cust_prof["geo"].get("sub") or "")[:1], "amp": (cust_prof["geo"].get("amp") or "")[:2],
                "ctp": (cust_prof["geo"].get("ctp") or "")[:2], "dtl": (cust_prof["geo"].get("dtl") or "")[:7],
                "agp": ln["rev_acc"][0], "asg": ln["rev_acc"][1], "atp": ln["rev_acc"][2], "arn": ln["rev_acc"][3],
                "sal": sal_epn, "shp": shp, "crt": max(0, min(999, int(cust_prof["credit_days"] or 0))),
                "rfn": ln["ref_inv"][:15], "rfd": ln["ref_ymd"], "rfa": min(9999999.99, _r2(ln["ref_amt"] or req.original_invoice_total or 0)),
                "vat": vat_flag, "vte": vte, "vpc": int(round(vat_rate)), "vam": min(9999999.99, ln["line_vat"]),
                "s01": ln["ref_inv"][:30], "s02": ln["ref_dte"][:30],
                "s03": r1[:30], "s04": r1[30:60], "s05": r2[:30], "s06": r2[30:60], "s07": r3[:30], "s08": r3[30:60],
                "s09": ln["s09"], "s10": ln["s10"],
                "prd": ln["prd"], "col": ln["col"], "ser": ser,
                "sq1": ln["q1"], "sq2": ln["q2"], "up1": ln["up1"], "up2": ln["up2"],
                "uc1": ln["uc1"], "uc2": ln["uc2"], "pdc": ln["pdc"],
                "stk": ln["stk"][:1], "fur": accfa[:1], "mov": mov_code, "whs": whs,
                "cnv": keep_printed[:1], "lot": eff_lot, "abb": abb_code,
            },
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIT1" (
                    "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1", "IDTIT1",
                    "RDCIT1", "RDNIT1", "RDDIT1", "RATIT1", "DEPIT1",
                    "ITNIT1", "COLIT1", "SERIT1", "MOVIT1", "DESIT1",
                    "FWHIT1", "TWHIT1", "STKIT1", "QT1IT1", "QT2IT1",
                    "CYTIT1", "CYRIT1", "CT1IT1", "CT2IT1", "AT1IT1", "AT2IT1",
                    "UC1IT1", "UC2IT1", "UP1IT1", "UP2IT1",
                    "CNOIT1", "CSPIT1", "CCRIT1", "VATIT1", "VAMIT1", "VPCIT1",
                    "ABBIT1", "FURIT1", "LOTIT1"
                ) VALUES (
                    :sts, :cmp, :lbrn, :dcd, :dno, :seq, :idt,
                    '112', :rdn, :rdd, :rat, :ldep,
                    :prd, :col, :ser, :mov, :des,
                    :fwh, :twh, :stk, :q1, :q2,
                    'BHT', 1, :ct1, :ct2, :at1, :at2,
                    :uc1, :uc2, :up1, :up2,
                    :cno, :shp, :crt, :vat, :vam, :vpc,
                    :abb, :fur, :lot
                )
            """),
            {
                "sts": ln["sts"], "cmp": cmp, "lbrn": ln["l_brn"], "dcd": dcd, "dno": dno, "seq": ln["seq"], "idt": idt_ymd,
                "rdn": ln["ref_inv"][:15], "rdd": ln["ref_ymd"], "rat": _r2(ln["ref_amt"] or req.original_invoice_total or 0), "ldep": ln["l_dep"],
                "prd": ln["prd"], "col": ln["col"], "ser": ser, "mov": mov_code, "des": ln["ref_inv"][:30],
                "fwh": "" if is_cn else whs, "twh": whs if is_cn else "", "stk": ln["stk"][:1],
                "q1": ln["q1"], "q2": ln["q2"], "ct1": ln["ct1"], "ct2": ln["ct2"], "at1": ln["at1"], "at2": ln["at2"],
                "uc1": ln["uc1"], "uc2": ln["uc2"], "up1": ln["up1"], "up2": ln["up2"],
                "cno": cno, "shp": shp, "crt": max(0, min(999, int(cust_prof["credit_days"] or 0))),
                "vat": vat_flag, "vam": min(9999999.99, ln["line_vat"]), "vpc": int(round(vat_rate)),
                "abb": abb_code, "fur": accfa[:1], "lot": eff_lot,
            },
        )

    return _write_arm150_ar_vat_gl(
        db, req, cmp, brn, dep, yar, mm, dcd, dno, idt_ymd, doc_dt,
        cno, cust_prof, first_active_prd, ser, vat_flag, vat_rate, vte,
        before_vat, vat_amt, total_amt, (rev_agp, rev_asg, rev_atp, rev_arn, rev_nm), rev_groups,
    )


def _write_arm150_ar_vat_gl(
    db: Session,
    req: Arm150SaveRequest,
    cmp: str,
    brn: str,
    dep: str,
    yar: int,
    mm: int,
    dcd: str,
    dno: int,
    idt_ymd: int,
    doc_dt: datetime.date,
    cno: str,
    cust_prof: Dict[str, Any],
    first_prd: str,
    ser: str,
    vat_flag: str,
    vat_rate: float,
    vte: str,
    before_vat: float,
    vat_amt: float,
    total_amt: float,
    rev_acc: Tuple[str, str, str, str, str],
    rev_groups: List[Tuple[str, str, str, str, str, float]],
) -> Dict[str, Any]:
    is_cn = dcd.startswith("15")
    atp_flag = "C" if is_cn else "D"
    abb_code = "RET" if dcd == "153" else "ADJ"
    due_dt = doc_dt + datetime.timedelta(days=int(cust_prof.get("credit_days") or 0))
    ddt_ymd = int(f"{str(due_dt.year)[-2:]}{due_dt.month:02d}{due_dt.day:02d}")

    alloc_sum = 0.0
    rt2_seq = 0
    for st in (req.settlements or []):
        amt = _r2(st.allocated_amount or 0)
        if amt <= 0:
            continue
        inv_no = (st.invoice_no or "").strip()[:30]
        inv_dcd = (st.invoice_doc_code or "112").strip()[:3] or "112"
        if not inv_no:
            continue
        am1 = db.execute(
            text("""
                SELECT "YARAM1", "IDTAM1", "DDTAM1", TRIM(COALESCE("DEPAM1", :dep)) AS dep,
                       COALESCE("AMTAM1", 0) AS inv_amt, COALESCE("BALAM1", 0) AS bal
                FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("CNOAM1") = :cno
                  AND TRIM("DCDAM1") = :rdc AND TRIM("DNOAM1") = :rdn
                  AND COALESCE(TRIM("STSAM1"), 'A') != 'I'
                ORDER BY "YARAM1" DESC LIMIT 1
                FOR UPDATE
            """),
            {"dep": dep, "cmp": cmp, "cno": cno, "rdc": inv_dcd, "rdn": inv_no},
        ).mappings().first()
        if not am1:
            raise HTTPException(status_code=400, detail=f"ไม่พบใบกำกับตั้งหนี้เลขที่ {inv_no} ของลูกหนี้รายนี้ในระบบ")
        cur_bal = _r2(am1["bal"])
        if is_cn and amt - cur_bal > 0.009:
            raise HTTPException(
                status_code=400,
                detail=f"ยอดตัดลดหนี้ของใบกำกับ {inv_no} ({amt:,.2f}) เกินกว่ายอดหนี้คงเหลือ ({cur_bal:,.2f})",
            )
        alloc_sum = _r2(alloc_sum + amt)
        if alloc_sum - total_amt > 0.009:
            raise HTTPException(
                status_code=400,
                detail=f"ยอดจัดสรรตัดใบกำกับรวม ({alloc_sum:,.2f}) เกินกว่ายอดสุทธิของเอกสาร ({total_amt:,.2f})",
            )
        new_bal = _r2(cur_bal - amt) if is_cn else _r2(cur_bal + amt)
        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "BALAM1" = :nbal, "BCYAM1" = :nbal
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("CNOAM1") = :cno
                  AND TRIM("DCDAM1") = :rdc AND TRIM("DNOAM1") = :rdn
                  AND "YARAM1" = :iyar
            """),
            {"nbal": new_bal, "cmp": cmp, "cno": cno, "rdc": inv_dcd, "rdn": inv_no, "iyar": int(am1["YARAM1"])},
        )
        rt2_seq += 1
        rdt_ymd = int(am1["IDTAM1"] or idt_ymd)
        rddt_ymd = int(am1["DDTAM1"] or ddt_ymd)
        nar60 = ((st.narration or req.reason_1 or ARM150_DOC_CODES.get(dcd, dcd)) or "")[:60]
        db.execute(
            text("""
                INSERT INTO iszdta."BIKRT2" (
                    "STSRT2", "YARRT2", "CMPRT2", "BRNRT2", "CNORT2",
                    "RDCRT2", "RDNRT2", "RSQRT2", "RDTRT2", "DEPRT2",
                    "IDTRT2", "DCDRT2", "DNORT2", "SEQRT2",
                    "CYTRT2", "CYRRT2", "ATPRT2", "CATRT2", "AMTRT2",
                    "REGRT2", "ARERT2", "SUBRT2", "AMPRT2", "CTPRT2",
                    "DDTRT2", "NARRT2"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :cno,
                    :rdc, :rdn, 1, :rdt, :dep,
                    :idt, :dcd, :dno, :seq,
                    'BHT', 1, :atp, :amt, :amt,
                    :reg, :are, :sub, :amp, :ctp,
                    :ddt, :nar
                )
            """),
            {
                "yar": yar, "cmp": cmp, "brn": brn, "cno": cno,
                "rdc": inv_dcd, "rdn": inv_no, "rdt": rdt_ymd, "dep": am1["dep"] or dep,
                "idt": idt_ymd, "dcd": dcd, "dno": dno, "seq": rt2_seq,
                "atp": atp_flag, "amt": amt,
                "reg": (cust_prof["geo"].get("reg") or "")[:1], "are": (cust_prof["geo"].get("are") or "")[:1],
                "sub": (cust_prof["geo"].get("sub") or "")[:1], "amp": (cust_prof["geo"].get("amp") or "")[:2],
                "ctp": (cust_prof["geo"].get("ctp") or "")[:2],
                "ddt": rddt_ymd, "nar": nar60,
            },
        )
        next_rsq_am2 = int(
            db.execute(
                text("""
                    SELECT COALESCE(MAX("RSQAM2"), 0) + 1
                    FROM iszdta."BIKAM2"
                    WHERE TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
                      AND "YARAM2" = :yar AND TRIM("RDCAM2") = :rdc AND TRIM("RDNAM2") = :rdn
                """),
                {"cmp": cmp, "brn": brn, "yar": yar, "rdc": inv_dcd, "rdn": inv_no},
            ).scalar() or 1
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM2" (
                    "STSAM2", "YARAM2", "CNOAM2", "CMPAM2",
                    "RDTAM2", "RDCAM2", "RDNAM2", "RSQAM2",
                    "BRNAM2", "DEPAM2", "PRTAM2", "IDTAM2",
                    "DCDAM2", "DNOAM2", "SEQAM2", "ATPAM2",
                    "ACYAM2", "AMTAM2",
                    "REGAM2", "AREAM2", "SUBAM2", "AMPAM2", "CTPAM2", "DTLAM2",
                    "ABBAM2", "DDTAM2", "SERAM2"
                ) VALUES (
                    'A', :yar, :cno, :cmp,
                    :rdt, :rdc, :rdn, :rsq,
                    :brn, :dep, 'Y', :idt,
                    :dcd, :dno, :seq, :atp,
                    :amt, :amt,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :abb, :ddt, :ser
                )
            """),
            {
                "yar": yar, "cno": cno, "cmp": cmp,
                "rdt": rdt_ymd, "rdc": inv_dcd, "rdn": inv_no, "rsq": next_rsq_am2,
                "brn": brn, "dep": am1["dep"] or dep, "idt": idt_ymd,
                "dcd": dcd, "dno": dno, "seq": rt2_seq, "atp": atp_flag,
                "amt": amt,
                "reg": (cust_prof["geo"].get("reg") or "")[:1], "are": (cust_prof["geo"].get("are") or "")[:1],
                "sub": (cust_prof["geo"].get("sub") or "")[:1], "amp": (cust_prof["geo"].get("amp") or "")[:2],
                "ctp": (cust_prof["geo"].get("ctp") or "")[:2], "dtl": (cust_prof["geo"].get("dtl") or "")[:7],
                "abb": abb_code, "ddt": rddt_ymd, "ser": ser,
            },
        )

    unalloc = _r2(max(0.0, total_amt - alloc_sum))
    if unalloc > 0.009:
        signed_amt = -unalloc if is_cn else unalloc
        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM1" (
                    "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1",
                    "DCDAM1", "DNOAM1", "SEQAM1", "BRNAM1", "DEPAM1",
                    "PRTAM1", "PRCAM1", "ATPAM1", "CYTAM1", "CYRAM1",
                    "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1",
                    "REGAM1", "AREAM1", "SUBAM1", "AMPAM1", "CTPAM1", "DTLAM1",
                    "CRTAM1", "DDTAM1", "ABBAM1", "SERAM1"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :idt,
                    :dcd, :dno_s, 1, :brn, :dep,
                    'Y', 'N', :atp, 'BHT', 1,
                    :samt, :samt, :samt, :samt,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :crt, :ddt, :abb, :ser
                )
            """),
            {
                "yar": yar, "cno": cno, "cmp": cmp, "idt": idt_ymd,
                "dcd": dcd, "dno_s": f"{dno:06d}", "brn": brn, "dep": dep,
                "atp": atp_flag, "samt": signed_amt,
                "reg": (cust_prof["geo"].get("reg") or "")[:1], "are": (cust_prof["geo"].get("are") or "")[:1],
                "sub": (cust_prof["geo"].get("sub") or "")[:1], "amp": (cust_prof["geo"].get("amp") or "")[:2],
                "ctp": (cust_prof["geo"].get("ctp") or "")[:2], "dtl": (cust_prof["geo"].get("dtl") or "")[:7],
                "crt": max(0, min(999, int(cust_prof["credit_days"] or 0))),
                "ddt": ddt_ymd, "abb": abb_code, "ser": ser,
            },
        )

    _ensure_bikam3_and_adjust(
        db, cno, cmp, dep, cust_prof["geo"], cust_prof["credit_days"],
        delta_mcn=(alloc_sum if is_cn else 0.0),
        delta_mdn=(alloc_sum if not is_cn else 0.0),
        delta_acn=(unalloc if is_cn else 0.0),
        delta_adn=(unalloc if not is_cn else 0.0),
    )

    _write_arm150_sv1_and_gl(
        db, cmp, brn, dep, yar, mm, dcd, dno, idt_ymd, ddt_ymd,
        cno, cust_prof, first_prd, ser, vat_flag, vat_rate,
        before_vat, vat_amt, total_amt, alloc_sum, unalloc, rev_acc, rev_groups, req.reason_1,
    )
    return {"doc_no": str(dno), "doc_code": dcd, "year": yar, "total_amount": total_amt}


def _write_arm150_sv1_and_gl(
    db: Session,
    cmp: str,
    brn: str,
    dep: str,
    yar: int,
    mm: int,
    dcd: str,
    dno: int,
    idt_ymd: int,
    ddt_ymd: int,
    cno: str,
    cust_prof: Dict[str, Any],
    first_prd: str,
    ser: str,
    vat_flag: str,
    vat_rate: float,
    before_vat: float,
    vat_amt: float,
    total_amt: float,
    alloc_sum: float,
    unalloc: float,
    rev_acc: Tuple[str, str, str, str, str],
    rev_groups: List[Tuple[str, str, str, str, str, float]],
    reason_1: str,
) -> None:
    is_cn = dcd.startswith("15")
    rev_agp, rev_asg, rev_atp, rev_arn, rev_nm = rev_acc
    sv_base = -before_vat if is_cn else before_vat
    sv_vat = -vat_amt if is_cn else vat_amt

    db.execute(
        text("""
            INSERT INTO iszdta."BIKSV1" (
                "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1",
                "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "SERSV1",
                "CNOSV1", "REGSV1", "ARESV1", "CTPSV1",
                "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1",
                "ORTSV1", "CPSSV1", "CRTSV1", "TTPSV1",
                "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1", "SBNSV1",
                "PRDSV1", "CYTSV1", "CYRSV1",
                "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                "VATSV1", "VTESV1", "VPCSV1", "VAMSV1",
                "VUPSV1", "PRTSV1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dep,
                :dcd, :rno, 1, :idt, :ser,
                :cno, :reg, :are, :ctp,
                :agp, :asg, :atp, :arn, :tnm,
                :spr, :cps, :crt, 'C',
                '417', :dno, :rse, :idt, :ddt, :brn,
                :prd, 'BHT', 1,
                :base, 0, :base, 0,
                :vat, '1', :vpc, :vam,
                'N', 'N'
            )
        """),
        {
            "yar": yar, "cmp": cmp, "brn": brn, "dep": dep,
            "dcd": dcd, "rno": f"417/{dno:06d}", "idt": idt_ymd, "ser": ser,
            "cno": cno,
            "reg": (cust_prof["geo"].get("reg") or "")[:1],
            "are": (cust_prof["geo"].get("are") or "")[:1],
            "ctp": (cust_prof["geo"].get("ctp") or "")[:2],
            "agp": rev_agp, "asg": rev_asg, "atp": rev_atp, "arn": rev_arn,
            "tnm": (cust_prof["name"] or cno)[:40],
            "spr": (cust_prof.get("spr") or "")[:1],
            "cps": (cust_prof.get("cps") or "")[:4],
            "crt": max(0, min(999, int(cust_prof["credit_days"] or 0))),
            "dno": dno, "rse": 3 if is_cn else 2, "ddt": ddt_ymd,
            "prd": first_prd[:20],
            "base": _r2(sv_base), "vat": vat_flag,
            "vpc": int(round(vat_rate)) if vat_flag == "Y" else 0,
            "vam": _r2(sv_vat),
        },
    )

    ar_accs = _resolve_ar_accounts(db, cmp, cno)
    ar_agp, ar_asg, ar_atp, ar_arn, ar_nm = ar_accs["ar"]
    adv_agp, adv_asg, adv_atp, adv_arn, adv_nm = ar_accs["adv"]
    vat_agp, vat_asg, vat_atp, vat_arn, vat_nm = _resolve_vat_account(db, cmp)

    now = datetime.datetime.now()
    udt_ymd = int(now.strftime("%y%m%d"))
    tim_hms = int(now.strftime("%H%M%S"))
    nar_base = ((reason_1 or "").strip() or f"{ARM150_DOC_CODES.get(dcd, dcd)} - {cust_prof['name'] or cno}")[:60]

    pfx = f"{brn}{dep}"[:4]
    gl_lines: List[Tuple[str, str, str, str, str, float, str]] = []
    if is_cn:
        for g_agp, g_asg, g_atp, g_arn, g_nm, g_amt in (rev_groups or [(rev_agp, rev_asg, rev_atp, rev_arn, rev_nm, before_vat)]):
            if g_amt > 0:
                gl_lines.append((g_agp, g_asg, g_atp, g_arn, "D", g_amt, f"{g_nm} ({nar_base})"[:60]))
        if vat_amt > 0:
            gl_lines.append((vat_agp, vat_asg, vat_atp, vat_arn, "D", vat_amt, f"{vat_nm} ({nar_base})"[:60]))
        if alloc_sum > 0 and unalloc > 0 and (ar_agp, ar_asg, ar_atp, ar_arn) != (adv_agp, adv_asg, adv_atp, adv_arn):
            gl_lines.append((ar_agp, ar_asg, ar_atp, ar_arn, "C", alloc_sum, f"{ar_nm} ({nar_base})"[:60]))
            gl_lines.append((adv_agp, adv_asg, adv_atp, adv_arn, "C", unalloc, f"{adv_nm} ({nar_base})"[:60]))
        elif alloc_sum > 0:
            gl_lines.append((ar_agp, ar_asg, ar_atp, ar_arn, "C", total_amt, f"{ar_nm} ({nar_base})"[:60]))
        else:
            gl_lines.append((adv_agp, adv_asg, adv_atp, adv_arn, "C", total_amt, f"{adv_nm} ({nar_base})"[:60]))
    else:
        gl_lines.append((ar_agp, ar_asg, ar_atp, ar_arn, "D", total_amt, f"{ar_nm} ({nar_base})"[:60]))
        for g_agp, g_asg, g_atp, g_arn, g_nm, g_amt in (rev_groups or [(rev_agp, rev_asg, rev_atp, rev_arn, rev_nm, before_vat)]):
            if g_amt > 0:
                gl_lines.append((g_agp, g_asg, g_atp, g_arn, "C", g_amt, f"{g_nm} ({nar_base})"[:60]))
        if vat_amt > 0:
            gl_lines.append((vat_agp, vat_asg, vat_atp, vat_arn, "C", vat_amt, f"{vat_nm} ({nar_base})"[:60]))

    for seq_idx, (agp, asg, atp, arn, dcr, amt, nar) in enumerate(gl_lines, start=1):
        params = {
            "yar": yar, "cmp": cmp, "brn": brn, "prd": mm,
            "dno": dno, "seq": seq_idx, "bat": total_amt, "ddt": idt_ymd,
            "nar": nar[:60], "rvc": cno, "rcd": dcd, "rno": f"{dno:06d}",
            "agp": agp, "asg": asg, "atp": atp, "arn": arn,
            "dcr": dcr, "amt": _r2(amt), "vat": vat_flag,
            "pfx": pfx, "udt": udt_ymd, "tim": tim_hms,
        }
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1",
                    "DCDGT1", "DNOGT1", "SEQGT1", "BATGT1", "DDTGT1",
                    "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
                    "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1",
                    "DCRGT1", "AMTGT1", "VATGT1", "LNKGT1", "PFXGT1",
                    "USRGT1", "UDTGT1", "TIMGT1"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd,
                    '417', :dno, :seq, :bat, :ddt,
                    :nar, :rvc, :rcd, :rno, 1, :ddt,
                    :agp, :asg, :atp, :arn,
                    :dcr, :amt, :vat, 'N', :pfx,
                    'WEBUSER', :udt, :tim
                )
            """),
            params,
        )
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM",
                    "DCDGMM", "DNOGMM", "SEQGMM", "BATGMM", "DDTGMM",
                    "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
                    "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM",
                    "DCRGMM", "AMTGMM", "VATGMM", "LNKGMM", "PFXGMM",
                    "USRGMM", "UDTGMM", "TIMGMM"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd,
                    '417', :dno, :seq, :bat, :ddt,
                    :nar, :rvc, :rcd, :rno, 1, :ddt,
                    :agp, :asg, :atp, :arn,
                    :dcr, :amt, :vat, 'N', :pfx,
                    'WEBUSER', :udt, :tim
                )
            """),
            params,
        )


def _reverse_arm150_effects(
    db: Session, cmp: str, brn: str, yar: int, dcd: str, dno: int, mark_cancelled: bool
) -> str:
    st3_rows = db.execute(
        text("""
            SELECT s."SEQST3" AS seq, TRIM(COALESCE(s."STSST3", 'A')) AS sts,
                   TRIM(COALESCE(s."DEPST3", '00')) AS dep, TRIM(COALESCE(s."CNOST3", '')) AS cno,
                   TRIM(COALESCE(s."FWHST3", '')) AS whs, TRIM(COALESCE(s."PRDST3", '')) AS prd,
                   TRIM(COALESCE(s."COLST3", '')) AS col, TRIM(COALESCE(s."SERST3", '')) AS ser,
                   COALESCE(s."SQ1ST3", 0) AS q1, COALESCE(s."SQ2ST3", 0) AS q2,
                   COALESCE(s."UC1ST3", 0) AS uc1, COALESCE(s."UC2ST3", 0) AS uc2,
                   TRIM(COALESCE(s."STKST3", 'Y')) AS stk, COALESCE(s."LOTST3", 0) AS lot_no,
                   TRIM(COALESCE(s."CNVST3", ' ')) AS cnv,
                   COALESCE(p."CVTPM1", 1) AS cvt, TRIM(COALESCE(p."LOTPM1", 'N')) AS lot_flag
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(s."PRDST3")
            WHERE TRIM(s."CMPST3") = :cmp AND TRIM(s."BRNST3") = :brn
              AND s."YARST3" = :yar AND TRIM(s."DCDST3") = :dcd AND s."DNOST3" = :dno
            ORDER BY s."SEQST3" ASC
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "dno": dno},
    ).mappings().all()
    if not st3_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {dno} ในระบบ")

    is_cn = dcd.startswith("15")
    doc_action = dcd[2:3]
    rev_sign = -1 if is_cn else 1
    cno = st3_rows[0]["cno"]
    dep = st3_rows[0]["dep"] or "00"
    keep_cnv = st3_rows[0]["cnv"] or " "

    if doc_action != "1":
        for r in st3_rows:
            if r["sts"] == "I" or r["stk"] == "N":
                continue
            q1, q2 = int(r["q1"] or 0), int(r["q2"] or 0)
            if q1 == 0 and q2 == 0:
                continue
            cvt = max(1, int(r["cvt"] or 1))
            im1 = db.execute(
                text("""
                    SELECT "QT1IM1", "QT2IM1", "AQ1IM1", "AQ2IM1"
                    FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1")=:cmp AND TRIM("WHSIM1")=:whs
                      AND TRIM("ITNIM1")=:prd AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:ser
                    LIMIT 1 FOR UPDATE
                """),
                {"cmp": cmp, "whs": r["whs"], "prd": r["prd"], "col": r["col"], "ser": r["ser"]},
            ).mappings().first()
            if im1:
                delta_m = rev_sign * (q1 * cvt + q2)
                cur_m = int(im1["QT1IM1"] or 0) * cvt + int(im1["QT2IM1"] or 0)
                nq1, nq2 = _normalize_2unit_qty(0, max(0, cur_m + delta_m), cvt) if cvt > 1 else (max(0, int(im1["QT1IM1"] or 0) + rev_sign * q1), max(0, int(im1["QT2IM1"] or 0) + rev_sign * q2))
                aq_m = int(im1["AQ1IM1"] or 0) * cvt + int(im1["AQ2IM1"] or 0)
                naq1, naq2 = _normalize_2unit_qty(0, max(0, aq_m + delta_m), cvt) if cvt > 1 else (max(0, int(im1["AQ1IM1"] or 0) + rev_sign * q1), max(0, int(im1["AQ2IM1"] or 0) + rev_sign * q2))
                dct1 = _r2(rev_sign * q1 * float(r["uc1"] or 0))
                dct2 = _r2(rev_sign * q2 * float(r["uc2"] or 0))
                db.execute(
                    text("""
                        UPDATE iszdta."BIKIM1"
                        SET "QT1IM1"=:nq1, "QT2IM1"=:nq2, "AQ1IM1"=:naq1, "AQ2IM1"=:naq2,
                            "CT1IM1"=GREATEST(0, ROUND(CAST(COALESCE("CT1IM1",0) + :dct1 AS NUMERIC), 2)),
                            "CT2IM1"=GREATEST(0, ROUND(CAST(COALESCE("CT2IM1",0) + :dct2 AS NUMERIC), 2)),
                            "AC1IM1"=GREATEST(0, ROUND(CAST(COALESCE("AC1IM1",0) + :dct1 AS NUMERIC), 2)),
                            "AC2IM1"=GREATEST(0, ROUND(CAST(COALESCE("AC2IM1",0) + :dct2 AS NUMERIC), 2))
                        WHERE TRIM("CMPIM1")=:cmp AND TRIM("WHSIM1")=:whs
                          AND TRIM("ITNIM1")=:prd AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:ser
                    """),
                    {"nq1": nq1, "nq2": nq2, "naq1": naq1, "naq2": naq2, "dct1": dct1, "dct2": dct2, "cmp": cmp, "whs": r["whs"], "prd": r["prd"], "col": r["col"], "ser": r["ser"]},
                )
            if r["lot_flag"] == "Y" and int(r["lot_no"] or 0) > 0:
                db.execute(
                    text("""
                        UPDATE iszdta."BIKIM3"
                        SET "QT1IM3"=GREATEST(0, COALESCE("QT1IM3",0) + :dq1),
                            "QT2IM3"=GREATEST(0, COALESCE("QT2IM3",0) + :dq2)
                        WHERE TRIM("CMPIM3")=:cmp AND TRIM("WHSIM3")=:whs AND TRIM("ITNIM3")=:prd AND "LOTIM3"=:lot
                    """),
                    {"dq1": rev_sign * q1, "dq2": rev_sign * q2, "cmp": cmp, "whs": r["whs"], "prd": r["prd"], "lot": int(r["lot_no"])},
                )

    rt2_rows = db.execute(
        text("""
            SELECT TRIM("CNORT2") AS cno, TRIM("RDCRT2") AS rdc, TRIM("RDNRT2") AS rdn,
                   TRIM(COALESCE("ATPRT2", 'C')) AS atp, COALESCE("AMTRT2", 0) AS amt
            FROM iszdta."BIKRT2"
            WHERE TRIM("CMPRT2")=:cmp AND TRIM("BRNRT2")=:brn
              AND "YARRT2"=:yar AND TRIM("DCDRT2")=:dcd AND "DNORT2"=:dno
              AND COALESCE(TRIM("STSRT2"), 'A') != 'I'
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "dno": dno},
    ).mappings().all()
    alloc_rev = 0.0
    for rr in rt2_rows:
        amt = _r2(rr["amt"])
        alloc_rev = _r2(alloc_rev + amt)
        delta_bal = amt if rr["atp"] == "C" else -amt
        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "BALAM1" = ROUND(CAST(COALESCE("BALAM1", 0) + :dbal AS NUMERIC), 2),
                    "BCYAM1" = ROUND(CAST(COALESCE("BCYAM1", 0) + :dbal AS NUMERIC), 2)
                WHERE TRIM("CMPAM1")=:cmp AND TRIM("CNOAM1")=:cno
                  AND TRIM("DCDAM1")=:rdc AND TRIM("DNOAM1")=:rdn
                  AND COALESCE(TRIM("STSAM1"), 'A') != 'I'
            """),
            {"dbal": delta_bal, "cmp": cmp, "cno": rr["cno"], "rdc": rr["rdc"], "rdn": rr["rdn"]},
        )

    unalloc_row = db.execute(
        text("""
            SELECT COALESCE(ABS("AMTAM1"), 0) AS uamt
            FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn
              AND "YARAM1"=:yar AND TRIM("DCDAM1")=:dcd
              AND TRIM("DNOAM1") IN (:dno_s, :dno_p)
              AND COALESCE(TRIM("STSAM1"), 'A') != 'I'
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "dno_s": str(dno), "dno_p": f"{dno:06d}"},
    ).mappings().first()
    unalloc_rev = _r2(unalloc_row["uamt"]) if unalloc_row else 0.0

    _ensure_bikam3_and_adjust(
        db, cno, cmp, dep, {}, 0,
        delta_mcn=(-alloc_rev if is_cn else 0.0),
        delta_mdn=(-alloc_rev if not is_cn else 0.0),
        delta_acn=(-unalloc_rev if is_cn else 0.0),
        delta_adn=(-unalloc_rev if not is_cn else 0.0),
    )

    p = {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "dno": dno, "dno_s": str(dno), "dno_p": f"{dno:06d}", "rno": f"417/{dno:06d}"}
    if mark_cancelled:
        db.execute(text('UPDATE iszdta."BIKST3" SET "STSST3"=\'I\' WHERE TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND "YARST3"=:yar AND TRIM("DCDST3")=:dcd AND "DNOST3"=:dno'), p)
        db.execute(text('UPDATE iszdta."BIKIT1" SET "STSIT1"=\'I\' WHERE TRIM("CMPIT1")=:cmp AND TRIM("DCDIT1")=:dcd AND "DNOIT1"=:dno'), p)
        db.execute(text('UPDATE iszdta."BIKIM2" SET "STSIM2"=\'I\' WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd AND "DNOIM2"=:dno'), p)
        db.execute(text('UPDATE iszdta."BIKIM4" SET "STSIM4"=\'I\' WHERE TRIM("CMPIM4")=:cmp AND TRIM("BRNIM4")=:brn AND TRIM("DCDIM4")=:dcd AND "DNOIM4"=:dno'), p)
        db.execute(text('UPDATE iszdta."BIKRT2" SET "STSRT2"=\'I\' WHERE TRIM("CMPRT2")=:cmp AND TRIM("BRNRT2")=:brn AND "YARRT2"=:yar AND TRIM("DCDRT2")=:dcd AND "DNORT2"=:dno'), p)
        db.execute(text('UPDATE iszdta."BIKAM2" SET "STSAM2"=\'I\' WHERE TRIM("CMPAM2")=:cmp AND TRIM("BRNAM2")=:brn AND "YARAM2"=:yar AND TRIM("DCDAM2")=:dcd AND "DNOAM2"=:dno'), p)
        db.execute(text('UPDATE iszdta."BIKAM1" SET "STSAM1"=\'I\', "BALAM1"=0, "BCYAM1"=0 WHERE TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND "YARAM1"=:yar AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1") IN (:dno_s, :dno_p)'), p)
        db.execute(text('UPDATE iszdta."BIKSV1" SET "STSSV1"=\'I\' WHERE TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND "YARSV1"=:yar AND TRIM("RNOSV1")=:rno'), p)
        db.execute(text('UPDATE iszdta."GSKGT1" SET "STSGT1"=\'I\' WHERE TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn AND "YARGT1"=:yar AND TRIM("DCDGT1")=\'417\' AND "DNOGT1"=:dno'), p)
        db.execute(text('UPDATE iszdta."GSKGMM" SET "STSGMM"=\'I\' WHERE TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn AND "YARGMM"=:yar AND TRIM("DCDGMM")=\'417\' AND "DNOGMM"=:dno'), p)
    else:
        db.execute(text('DELETE FROM iszdta."BIKST3" WHERE TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND "YARST3"=:yar AND TRIM("DCDST3")=:dcd AND "DNOST3"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."BIKIT1" WHERE TRIM("CMPIT1")=:cmp AND TRIM("DCDIT1")=:dcd AND "DNOIT1"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."BIKIM2" WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd AND "DNOIM2"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."BIKIM4" WHERE TRIM("CMPIM4")=:cmp AND TRIM("BRNIM4")=:brn AND TRIM("DCDIM4")=:dcd AND "DNOIM4"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."BIKRT2" WHERE TRIM("CMPRT2")=:cmp AND TRIM("BRNRT2")=:brn AND "YARRT2"=:yar AND TRIM("DCDRT2")=:dcd AND "DNORT2"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."BIKAM2" WHERE TRIM("CMPAM2")=:cmp AND TRIM("BRNAM2")=:brn AND "YARAM2"=:yar AND TRIM("DCDAM2")=:dcd AND "DNOAM2"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."BIKAM1" WHERE TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND "YARAM1"=:yar AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1") IN (:dno_s, :dno_p)'), p)
        db.execute(text('DELETE FROM iszdta."BIKSV1" WHERE TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND "YARSV1"=:yar AND TRIM("RNOSV1")=:rno'), p)
        db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn AND "YARGT1"=:yar AND TRIM("DCDGT1")=\'417\' AND "DNOGT1"=:dno'), p)
        db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn AND "YARGMM"=:yar AND TRIM("DCDGMM")=\'417\' AND "DNOGMM"=:dno'), p)
    return keep_cnv


def _resolve_dcd_from_req(req: Arm150SaveRequest) -> str:
    if req.doc_code and str(req.doc_code).strip() in ARM150_DOC_CODES:
        return str(req.doc_code).strip()
    grp = (req.doc_group or "15").strip()[:2]
    act = (req.doc_action or "1").strip()[:1]
    dcd = f"{grp}{act}"
    if dcd not in ARM150_DOC_CODES:
        raise HTTPException(status_code=400, detail="ประเภทเอกสารหรือรหัสกิจกรรมไม่ถูกต้อง")
    return dcd


def create_arm150_document(db: Session, req: Arm150SaveRequest) -> Dict[str, Any]:
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    _check_user_branch_permission(db, cmp, brn, req.user_id)
    dcd = _resolve_dcd_from_req(req)
    idt_ymd, doc_dt = _parse_dmy_to_ymd(req.doc_date, "วันที่เอกสาร", required=True)
    assert doc_dt is not None
    mm, yar = _validate_period_and_lock_date(db, req.gl_period, idt_ymd)
    dno = _allocate_arm150_doc_no(db, cmp, brn, yar, mm)
    _write_arm150_records(db, req, cmp, brn, yar, mm, dcd, dno, idt_ymd, doc_dt, keep_printed=" ")
    db.commit()
    detail = get_arm150_document_detail(db, str(dno), cmp, brn, dcd, yar)
    return {
        "success": True,
        "message": f"บันทึก{ARM150_DOC_CODES[dcd]} เลขที่ {dno} เรียบร้อยแล้ว",
        "document": detail,
    }


def update_arm150_document(db: Session, doc_no: str, req: Arm150SaveRequest) -> Dict[str, Any]:
    digits = "".join(filter(str.isdigit, str(doc_no or "").strip()))
    if not digits:
        raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
    dno = int(digits)
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    _check_user_branch_permission(db, cmp, brn, req.user_id)
    existing = get_arm150_document_detail(db, str(dno), cmp, brn, req.old_doc_code, req.year)
    if not existing["can_edit"]:
        raise HTTPException(status_code=400, detail=existing["lock_reason"] or "เอกสารใบนี้ไม่สามารถแก้ไขได้")

    idt_ymd, doc_dt = _parse_dmy_to_ymd(req.doc_date, "วันที่เอกสาร", required=True)
    assert doc_dt is not None
    mm, yar = _validate_period_and_lock_date(db, req.gl_period, idt_ymd)
    if yar != int(existing["year"]):
        raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนปีงวดบัญชีของเอกสารเดิมได้")

    new_dcd = _resolve_dcd_from_req(req)
    keep_cnv = _reverse_arm150_effects(
        db, existing["company_code"], existing["branch_code"], int(existing["year"]), existing["doc_code"], dno, mark_cancelled=False
    )
    _write_arm150_records(db, req, cmp, brn, yar, mm, new_dcd, dno, idt_ymd, doc_dt, keep_printed=keep_cnv)
    db.commit()
    detail = get_arm150_document_detail(db, str(dno), cmp, brn, new_dcd, yar)
    return {
        "success": True,
        "message": f"บันทึกแก้ไข{ARM150_DOC_CODES[new_dcd]} เลขที่ {dno} เรียบร้อยแล้ว",
        "document": detail,
    }


def cancel_arm150_document(
    db: Session,
    doc_no: str,
    req: Optional[Arm150CancelRequest] = None,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: Optional[str] = None,
    year: Optional[int] = None,
) -> Dict[str, Any]:
    digits = "".join(filter(str.isdigit, str(doc_no or "").strip()))
    if not digits:
        raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
    dno = int(digits)
    cmp = ((req.company_code if req else None) or company_code or "99").strip()[:2]
    brn = ((req.branch_code if req else None) or branch_code or "00").strip()[:2]
    dcd_hint = (req.doc_code if req and req.doc_code else doc_code)
    yar_hint = (req.year if req and req.year else year)

    existing = get_arm150_document_detail(db, str(dno), cmp, brn, dcd_hint, yar_hint)
    if not existing["can_cancel"]:
        raise HTTPException(status_code=400, detail=existing["lock_reason"] or "เอกสารใบนี้ไม่สามารถยกเลิกได้")

    _reverse_arm150_effects(
        db, existing["company_code"], existing["branch_code"], int(existing["year"]), existing["doc_code"], dno, mark_cancelled=True
    )
    db.commit()
    detail = get_arm150_document_detail(db, str(dno), existing["company_code"], existing["branch_code"], existing["doc_code"], int(existing["year"]))
    return {
        "success": True,
        "message": f"ยกเลิก{existing['doc_type_desc']} เลขที่ {dno} และคืนยอดสต็อก/ลูกหนี้เรียบร้อยแล้ว",
        "document": detail,
    }


def reprint_arm150_document(
    db: Session,
    doc_no: str,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: Optional[str] = None,
    year: Optional[int] = None,
    mark_printed: bool = True,
) -> Dict[str, Any]:
    existing = get_arm150_document_detail(db, doc_no, company_code, branch_code, doc_code, year)
    dno = int(existing["doc_no"])
    prt_val = "Y" if mark_printed else " "
    db.execute(
        text("""
            UPDATE iszdta."BIKST3"
            SET "PRTST3" = :prt
            WHERE TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn
              AND "YARST3" = :yar AND TRIM("DCDST3") = :dcd AND "DNOST3" = :dno
        """),
        {"prt": prt_val, "cmp": existing["company_code"], "brn": existing["branch_code"], "yar": int(existing["year"]), "dcd": existing["doc_code"], "dno": dno},
    )
    db.commit()
    return get_arm150_document_detail(db, str(dno), existing["company_code"], existing["branch_code"], existing["doc_code"], int(existing["year"]))


def preview_arm150_accounting(db: Session, req: Arm150SaveRequest) -> Dict[str, Any]:
    """คำนวณตัวอย่างการลงบัญชีและภาษีขาย (READ-ONLY) สำหรับแสดงในแท็บที่ 4 ก่อนบันทึก"""
    cmp = (req.company_code or "99").strip()[:2] or "99"
    brn = (req.branch_code or "00").strip()[:2] or "00"
    dep = (req.department_code or "00").strip()[:2] or "00"
    cno = (req.customer_code or "").strip()[:10]
    dcd = _resolve_dcd_from_req(req)
    is_cn = dcd.startswith("15")

    vat_flag = (req.vat_flag or "Y").strip().upper()[:1]
    if vat_flag not in ("Y", "N"):
        vat_flag = "Y"
    vte = (req.vat_calc_type or "E").strip().upper()[:1]
    if vte not in ("I", "E"):
        vte = "E"
    vat_rate = _r2(req.vat_rate if req.vat_rate is not None else 7.0) if vat_flag == "Y" else 0.0

    raw_sum = 0.0
    line_accs: List[Tuple[Tuple[str, str, str, str, str], float]] = []
    first_acc: Optional[Tuple[str, str, str, str, str]] = None

    for item in (req.items or []):
        if (item.status or "A").strip().upper() == "I":
            continue
        prd = (item.product_code or "").strip()[:20]
        pm = {"cvt": 1}
        if prd:
            pm_row = db.execute(
                text('SELECT COALESCE("CVTPM1", 1) AS cvt FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :prd'),
                {"prd": prd},
            ).mappings().first()
            if pm_row:
                pm["cvt"] = max(1, int(pm_row["cvt"] or 1))
        cvt = pm["cvt"]
        q1 = int(item.qty_major or 0)
        q2 = int(item.qty_minor or 0)
        up1 = _r2(item.unit_price_major or 0)
        up2 = _r3(item.unit_price_minor or 0)
        if up1 == 0 and up2 > 0 and cvt > 0:
            up1 = _r2(up2 * cvt)
        elif up2 == 0 and up1 > 0 and cvt > 0:
            up2 = _r3(up1 / cvt)
        pdc = max(0.0, min(99.9, float(item.discount_pct or 0)))
        disc_mul = 1.0 - (pdc / 100.0)
        calc_at1 = _r2(q1 * up1 * disc_mul)
        calc_at2 = _r2(q2 * up2 * disc_mul)
        if item.amount is not None and float(item.amount) > 0 and (q1 == 0 and q2 == 0 or abs((calc_at1 + calc_at2) - float(item.amount)) > 0.02):
            at1 = _r2(item.amount)
            at2 = 0.0
        else:
            at1, at2 = calc_at1, calc_at2
        line_raw = _r2(at1 + at2)
        if line_raw <= 0:
            continue
        raw_sum = _r2(raw_sum + line_raw)
        acc = _resolve_revenue_or_return_account(db, cmp, cno or "000000", prd, is_cn)
        if first_acc is None:
            first_acc = acc
        l_bv, _, _ = _compute_vat_and_totals(line_raw, vat_flag, vat_rate, vte)
        line_accs.append((acc, l_bv))

    before_vat, vat_amt, total_amt = _compute_vat_and_totals(raw_sum, vat_flag, vat_rate, vte, req.vat_override)
    if total_amt <= 0 or not cno:
        return {"before_vat": before_vat, "vat_amount": vat_amt, "total_amount": total_amt, "gl_entries": []}

    rev_group_map: Dict[Tuple[str, str, str, str, str], float] = {}
    for acc, l_bv in line_accs:
        rev_group_map[acc] = _r2(rev_group_map.get(acc, 0.0) + l_bv)
    rev_groups = [(k[0], k[1], k[2], k[3], k[4], amt) for k, amt in rev_group_map.items()]
    if rev_groups:
        diff_bv = _r2(before_vat - sum(g[5] for g in rev_groups))
        if abs(diff_bv) > 0:
            last = rev_groups[-1]
            rev_groups[-1] = (last[0], last[1], last[2], last[3], last[4], _r2(last[5] + diff_bv))

    ar_accs = _resolve_ar_accounts(db, cmp, cno)
    ar_agp, ar_asg, ar_atp, ar_arn, ar_nm = ar_accs["ar"]
    adv_agp, adv_asg, adv_atp, adv_arn, adv_nm = ar_accs["adv"]
    vat_agp, vat_asg, vat_atp, vat_arn, vat_nm = _resolve_vat_account(db, cmp)

    alloc_sum = _r2(sum(_r2(st.allocated_amount or 0) for st in (req.settlements or []) if _r2(st.allocated_amount or 0) > 0))
    alloc_sum = min(alloc_sum, total_amt)
    unalloc = _r2(max(0.0, total_amt - alloc_sum))
    nar_base = ((req.reason_1 or "").strip() or ARM150_DOC_CODES.get(dcd, dcd))[:60]
    pfx = f"{brn}{dep}"[:4]

    raw_gl: List[Tuple[str, str, str, str, str, float, str]] = []
    if is_cn:
        for g_agp, g_asg, g_atp, g_arn, g_nm, g_amt in rev_groups:
            if g_amt > 0:
                raw_gl.append((g_agp, g_asg, g_atp, g_arn, "D", g_amt, g_nm))
        if vat_amt > 0:
            raw_gl.append((vat_agp, vat_asg, vat_atp, vat_arn, "D", vat_amt, vat_nm))
        if alloc_sum > 0 and unalloc > 0 and (ar_agp, ar_asg, ar_atp, ar_arn) != (adv_agp, adv_asg, adv_atp, adv_arn):
            raw_gl.append((ar_agp, ar_asg, ar_atp, ar_arn, "C", alloc_sum, ar_nm))
            raw_gl.append((adv_agp, adv_asg, adv_atp, adv_arn, "C", unalloc, adv_nm))
        elif alloc_sum > 0:
            raw_gl.append((ar_agp, ar_asg, ar_atp, ar_arn, "C", total_amt, ar_nm))
        else:
            raw_gl.append((adv_agp, adv_asg, adv_atp, adv_arn, "C", total_amt, adv_nm))
    else:
        raw_gl.append((ar_agp, ar_asg, ar_atp, ar_arn, "D", total_amt, ar_nm))
        for g_agp, g_asg, g_atp, g_arn, g_nm, g_amt in rev_groups:
            if g_amt > 0:
                raw_gl.append((g_agp, g_asg, g_atp, g_arn, "C", g_amt, g_nm))
        if vat_amt > 0:
            raw_gl.append((vat_agp, vat_asg, vat_atp, vat_arn, "C", vat_amt, vat_nm))

    entries = []
    for seq_idx, (agp, asg, atp, arn, dcr, amt, acc_nm) in enumerate(raw_gl, start=1):
        entries.append({
            "seq": seq_idx,
            "sts": "A",
            "dcr": dcr,
            "amt": _r2(amt),
            "pfx": pfx,
            "acc_code": f"{agp}{asg}{atp}{arn.strip()}",
            "acc_name": acc_nm,
            "narration": f"{acc_nm} ({nar_base})"[:60],
            "linked": "N",
        })
    return {
        "before_vat": before_vat,
        "vat_amount": vat_amt,
        "total_amount": total_amt,
        "gl_entries": entries,
    }
