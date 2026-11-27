"""
ARM140C / ARR140 Service Engine — เปิดใบส่งสินค้า/ใบกำกับภาษีไม่อ้างอิงใบคำสั่งซื้อลูกค้า
Blueprint: IBM AS/400 ISZLIB/CUSSRC ARM140C, ARM140S, ARM140 (109/109 Subroutines), ARR140, ARR140P
Database: PostgreSQL schema iszdta ONLY (READ-ONLY AS/400 Blueprint)
Document Codes: '112' (ใบส่งสินค้า/ใบกำกับภาษี), '111' (ใบส่งสินค้าขายเงินสด)
Non-SO Invariants: BIKST3.RNOST3 = 0, RCDST3 = '', SASST3 = 'B', FURST3 = '1', NO BIKOM2 rows
GL Voucher Code: '406', Output VAT Register Code: '112' (VTYP='1') / '702' (VTYP='2')
Fixed Asset Disposal: BIKAS2 ('603' -> 'S' + '604') & BIKAS1 SIMCAL Depreciation + UP2GT1 Gain/Loss
"""
import calendar
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session


class Arm140LineItemInput(BaseModel):
    seq_no: Optional[int] = None
    product_code: str
    color_code: Optional[str] = ""
    serial_no: Optional[str] = ""
    asset_serial: Optional[int] = 0
    is_asset: Optional[bool] = False
    shipped_qty: float = 1.0
    shipped_qty2: float = 0.0
    unit_price: float = 0.0
    unit_price2: float = 0.0
    discount_pct: float = 0.0
    warehouse: Optional[str] = ""
    status: Optional[str] = "A"
    line_desc1: Optional[str] = ""
    line_desc2: Optional[str] = ""
    line_desc3: Optional[str] = ""
    carton_from: Optional[int] = 0
    carton_to: Optional[int] = 0
    package_qty: Optional[int] = 0
    net_weight: Optional[float] = 0.0
    gross_weight: Optional[float] = 0.0
    pack_qty1: Optional[float] = 0.0
    pack_qty2: Optional[float] = 0.0


class Arm140SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    gl_period: Optional[str] = None
    doc_type: str = "112"
    invoice_date: str
    ship_date: Optional[str] = None
    customer_type: str = "2"
    customer_code: str
    ref_customer_type: Optional[str] = "2"
    ref_customer_code: Optional[str] = ""
    department_code: str = "62"
    payment_type: str = "S"
    credit_days: int = 30
    salesman_code: Optional[str] = ""
    chassis_no: Optional[str] = ""
    delivery_method: str = "L"
    route_code: Optional[str] = ""
    warehouse: Optional[str] = ""
    currency_code: str = "BHT"
    exchange_rate: float = 1.0
    vat_status: str = "Y"
    vat_type: str = "1"
    vat_override: Optional[float] = None
    vehicle_request_no: Optional[int] = 0
    remark1: Optional[str] = ""
    remark2: Optional[str] = ""
    remark3: Optional[str] = ""
    shipping_marks: List[str] = Field(default_factory=list)
    items: List[Arm140LineItemInput] = Field(default_factory=list)


class Arm140CancelRequest(BaseModel):
    reason: Optional[str] = ""


def _round2(val: float) -> float:
    return float(Decimal(str(val or 0.0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _fmt_ymd_to_dmy(num_date: Optional[Any]) -> str:
    if not num_date or int(num_date) == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(num_date)


def _parse_dmy_to_ymd_and_date(d_str: Optional[Any], label: str) -> Tuple[int, datetime.date]:
    if d_str is None or str(d_str).strip() == "":
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}ให้ถูกต้อง (วว/ดด/ปป)")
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


def _validate_period_and_cutoff(db: Session, gl_period: Optional[str], idt_ymd: int, doc_type: str) -> Tuple[int, int]:
    """AS/400 ARM140 RTN001 + RTN002 (MSG# 0064, 0188, 0304): Validate MM/YY and BIKCDE 'DA' lock date."""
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
    va1 = db.execute(
        text("""
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1'
              AND TRIM("CIDCDE") = 'DA'
              AND TRIM("CNOCDE") IN (:dcd, '112')
            ORDER BY CASE WHEN TRIM("CNOCDE") = :dcd THEN 0 ELSE 1 END
            LIMIT 1
        """),
        {"dcd": (doc_type or "112").strip()},
    ).scalar()
    if va1 and int(va1) > 0:
        dmy_s = str(int(va1)).zfill(6)
        lock_ymd = int(f"{dmy_s[4:6]}{dmy_s[2:4]}{dmy_s[0:2]}")
        if idt_ymd < lock_ymd:
            lock_disp = f"{dmy_s[0:2]}/{dmy_s[2:4]}/{dmy_s[4:6]}"
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสารอยู่ในงวดที่ปิดการบันทึกข้อมูลแล้ว (ต้องตั้งแต่วันที่ {lock_disp} เป็นต้นไป)",
            )
    return idt_mm, idt_yy


def _check_user_branch_permission(
    db: Session, company_code: str, branch_code: str, user_id: Optional[str] = None
) -> None:
    """AS/400 ARM140 RTN001 (MSG# 0017, 0270, 0283): Validate company, branch, and BIKSBN user permission."""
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
        active_sbn = db.execute(
            text('SELECT TRIM(COALESCE("USRSBN", \'\')) AS usr, TRIM(COALESCE("BRNSBN", \'\')) AS brn FROM iszdta."BIKSBN" WHERE TRIM(COALESCE("USRSBN", \'\')) != \'\'')
        ).mappings().fetchall()
        if active_sbn:
            allowed = [r["brn"] for r in active_sbn if r["usr"].upper() == user_id.strip().upper() and r["brn"]]
            if not any(r["usr"].upper() == user_id.strip().upper() for r in active_sbn):
                raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {user_id.strip()} ไม่มีสิทธิ์เข้าถึงสาขา {brn}")
            if allowed and brn not in allowed:
                raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {user_id.strip()} ไม่มีสิทธิ์ใช้งานสาขา {brn}")


def _split_acc7(acc_raw: Optional[str], default_acc: str = "810100 ") -> Tuple[str, str, str, str]:
    raw = (acc_raw or "").strip()
    if not raw:
        raw = default_acc
    padded = raw.ljust(7)[:7]
    return padded[0:1], padded[1:2], padded[2:4], padded[4:7]


def _resolve_account_name(db: Session, cmp: str, agp: str, asg: str, atp: str, arn: str) -> str:
    row = db.execute(
        text("""
            SELECT TRIM("TNMAC1")
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND "AGPAC1" = :agp AND "ASGAC1" = :asg
              AND "ATPAC1" = :atp AND TRIM("ARNAC1") = :arn
            LIMIT 1
        """),
        {"cmp": cmp, "agp": agp, "asg": asg, "atp": atp, "arn": arn.strip()},
    ).scalar()
    return row or ""


def _resolve_ar_account(db: Session, cmp: str, cno: str) -> Tuple[str, str, str, str, str]:
    row = db.execute(
        text("""
            SELECT "ACCCM2" FROM iszdta."GSKCM2"
            WHERE TRIM("CMPCM2") = :cmp
              AND TRIM("FCNCM2") <= :cno AND :cno <= TRIM("TCNCM2")
            ORDER BY "LVLCM2" ASC LIMIT 1
        """),
        {"cmp": cmp, "cno": cno},
    ).scalar()
    agp, asg, atp, arn = _split_acc7(row, "050100 ")
    return agp, asg, atp, arn, (_resolve_account_name(db, cmp, agp, asg, atp, arn) or "ลูกหนี้การค้า")


def _resolve_revenue_account(
    db: Session, cmp: str, cno: str, prd: str, vat_type: str = "1"
) -> Tuple[str, str, str, str, str]:
    sel_expr = 'COALESCE(NULLIF(TRIM("ACNPM5"), \'\'), "ACCPM5")' if str(vat_type).strip() == "2" else '"ACCPM5"'
    row = db.execute(
        text(f"""
            SELECT {sel_expr} FROM iszdta."GSKPM5"
            WHERE TRIM("CMPPM5") = :cmp
              AND TRIM("FVNPM5") <= :cno AND :cno <= TRIM("TVNPM5")
              AND TRIM("FTNPM5") <= :prd AND :prd <= TRIM("TTNPM5")
            ORDER BY "LVLPM5" ASC LIMIT 1
        """),
        {"cmp": cmp, "cno": cno, "prd": prd},
    ).scalar()
    if not row:
        row = db.execute(
            text(f'SELECT {sel_expr} FROM iszdta."GSKPM5" WHERE TRIM("CMPPM5") = :cmp ORDER BY "LVLPM5" ASC LIMIT 1'),
            {"cmp": cmp},
        ).scalar()
    agp, asg, atp, arn = _split_acc7(row, "810100 ")
    return agp, asg, atp, arn, (_resolve_account_name(db, cmp, agp, asg, atp, arn) or "รายได้จากการขายสินค้า")


def _resolve_vat_account(db: Session, cmp: str, vat_type: str) -> Tuple[str, str, str, str, str]:
    av_code = "8" if str(vat_type).strip() == "2" else "7"
    va1 = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'AV\' AND TRIM("CNOCDE") = :cno LIMIT 1'),
        {"cno": av_code},
    ).scalar()
    acc_str = str(int(va1)).zfill(6) if va1 and int(va1) > 0 else ("592000" if av_code == "8" else "542000")
    agp, asg, atp, arn = _split_acc7(acc_str, "542000 ")
    fallback_nm = "ภาษีขายที่ยังไม่ครบกำหนด" if av_code == "8" else "ภาษีมูลค่าเพิ่ม — ภาษีขาย"
    return agp, asg, atp, arn, (_resolve_account_name(db, cmp, agp, asg, atp, arn) or fallback_nm)


def _resolve_asset_proceeds_account(db: Session, cmp: str, brn: str, cno: str) -> Tuple[str, str, str, str, str]:
    """AS/400 ARM140 UP2GT1: Lookup 'BK' code 'SB'+brn[1] or 'SBH', fallback to AR Control."""
    bk_key = "SBH" if brn == "99" else f"SB{brn[-1:]}"
    va1 = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BK\' AND TRIM("CNOCDE") = :k LIMIT 1'),
        {"k": bk_key},
    ).scalar()
    if va1 and int(va1) > 0:
        acc_str = str(int(va1)).zfill(6)
        agp, asg, atp, arn = _split_acc7(acc_str, "050100 ")
        return agp, asg, atp, arn, (_resolve_account_name(db, cmp, agp, asg, atp, arn) or "เงินรับจากการจำหน่ายทรัพย์สิน")
    return _resolve_ar_account(db, cmp, cno)


def _resolve_buyer_profile(db: Session, cmp: str, ctype: str, cno_raw: str, strict: bool = True) -> Dict[str, Any]:
    """Resolve buyer or bill-to profile from BIKCM1 (type '2') or BIKMAS+BIKECI (type '1')."""
    cno = (cno_raw or "").strip()[:7]
    if not cno:
        if strict:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้ซื้อ")
        return {"code": "", "name": "", "eng_name": "", "addr1": "", "addr2": "", "tax_id": "", "branch_label": "สำนักงานใหญ่", "credit_days": 30, "geo": {}}

    eff_type = "1" if (str(ctype).strip() == "1" or (cno.startswith("1") and len(cno) == 7 and cno[1:].isdigit())) else "2"
    if eff_type == "1":
        epn_str = cno[1:] if (len(cno) == 7 and cno.startswith("1") and cno[1:].isdigit()) else "".join(filter(str.isdigit, cno))
        epn_val = int(epn_str) if epn_str else -1
        emp = db.execute(
            text("""
                SELECT m."EPNMAS", TRIM(COALESCE(p."TNMCDE", '')) AS prefix_th,
                       TRIM(COALESCE(m."FNMMAS", '')) AS fnm, TRIM(COALESCE(m."LNMMAS", '')) AS lnm,
                       TRIM(COALESCE(m."RA1MAS", m."AD1MAS", '')) AS adr1,
                       TRIM(COALESCE(m."RA2MAS", m."AD2MAS", '')) AS adr2,
                       TRIM(COALESCE(m."RZPMAS", m."ZIPMAS", '')) AS zip_code,
                       TRIM(COALESCE(e."CDNECI", '')) AS tax_id
                FROM iszdta."BIKMAS" m
                LEFT JOIN iszdta."BIKCDE" p ON TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
                LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND TRIM(COALESCE(e."CDCECI", '001')) = '001'
                WHERE m."EPNMAS" = :epn AND COALESCE(TRIM(m."STSMAS"), 'A') != 'I'
                ORDER BY CASE WHEN TRIM(m."CMPMAS") = :cmp THEN 0 ELSE 1 END
                LIMIT 1
            """),
            {"epn": epn_val, "cmp": cmp},
        ).mappings().first()
        if emp:
            std_code = f"1{int(emp['EPNMAS']):06d}"
            full_nm = f"{emp['prefix_th']}{emp['fnm']} {emp['lnm']}".strip()
            adr2_full = f"{emp['adr2']} {emp['zip_code']}".strip()
            return {
                "code": std_code, "customer_type": "1", "name": full_nm, "eng_name": "",
                "addr1": emp["adr1"], "addr2": adr2_full, "tax_id": emp["tax_id"],
                "branch_label": "บุคคลธรรมดา", "credit_days": 0, "geo": {},
            }

    cm = db.execute(
        text("""
            SELECT TRIM(c."CNOCM1") AS code, TRIM(COALESCE(c."TNMCM1", '')) AS tnm,
                   TRIM(COALESCE(c."ENMCM1", '')) AS enm,
                   TRIM(COALESCE(c."TA1CM1", '')) AS ta1, TRIM(COALESCE(c."TA2CM1", '')) AS ta2,
                   TRIM(COALESCE(c."REGCM1", '')) AS reg, TRIM(COALESCE(c."ARECM1", '')) AS are,
                   TRIM(COALESCE(c."SUBCM1", '')) AS sub, TRIM(COALESCE(c."AMPCM1", '')) AS amp,
                   TRIM(COALESCE(c."CTPCM1", '')) AS ctp,
                   COALESCE(am3."CRTAM3", 30) AS crt,
                   TRIM(COALESCE(am3."DTLAM3", '')) AS dtl,
                   COALESCE(am3."CRLAM3", 0) AS crl,
                   COALESCE(am3."BFIAM3", 0) AS bfi,
                   TRIM(COALESCE(am3."AMPAM3", '')) AS cq_code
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
            "code": cm["code"], "customer_type": "2", "name": cm["tnm"] or cm["enm"] or cm["code"],
            "eng_name": cm["enm"], "addr1": cm["ta1"], "addr2": cm["ta2"],
            "tax_id": tax_id, "branch_label": br_lbl, "credit_days": int(cm["crt"] or 30),
            "geo": {"reg": cm["reg"], "are": cm["are"], "sub": cm["sub"], "amp": cm["amp"], "ctp": cm["ctp"], "dtl": cm["dtl"]},
        }
    if strict:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสผู้ซื้อ {cno} ในทะเบียนลูกค้าหรือทะเบียนพนักงาน")
    return {"code": cno, "customer_type": eff_type, "name": cno, "eng_name": "", "addr1": "", "addr2": "", "tax_id": "", "branch_label": "สำนักงานใหญ่", "credit_days": 30, "geo": {}}


def _sync_bikam3_minam3(
    db: Session,
    cno: str,
    cmp: str,
    dep: str,
    geo: Dict[str, str],
    crt: int,
    delta_minam3: float,
    is_cash: bool = False,
) -> None:
    """AS/400 ARM140 ADDAM3 + CHKAM + CHKORD: Auto-create BIKAM3 (CNO, CMP+DEP) & adjust MINAM3/MCHAM3 + YSLAM3."""
    cno_clean = (cno or "").strip()[:7]
    acc_code = f"{(cmp or '99').strip()[:2]}{(dep or '62').strip()[:2]}"[:4]
    if not cno_clean or not acc_code:
        return
    exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc LIMIT 1'),
        {"cno": cno_clean, "acc": acc_code},
    ).scalar()
    safe_crt = max(0, min(999, int(crt or 0)))
    delta = _round2(delta_minam3)
    target_col = "MCHAM3" if is_cash else "MINAM3"
    if exists:
        db.execute(
            text(f"""
                UPDATE iszdta."BIKAM3"
                SET "STSAM3" = 'A',
                    "{target_col}" = ROUND(CAST(COALESCE("{target_col}", 0) + :delta AS NUMERIC), 2),
                    "YSLAM3" = GREATEST(0, ROUND(CAST(COALESCE("YSLAM3", 0) + :delta AS NUMERIC), 2))
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            """),
            {"delta": delta, "cno": cno_clean, "acc": acc_code},
        )
    else:
        base_am3 = db.execute(
            text('SELECT "CRTAM3", "CRLAM3" FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = \'0000\' LIMIT 1'),
            {"cno": cno_clean},
        ).mappings().first()
        base_crt = max(0, min(999, int(base_am3["CRTAM3"] or safe_crt))) if base_am3 else safe_crt
        base_crl = max(0, min(999999999, int(base_am3["CRLAM3"] or 0))) if base_am3 else 0
        pos_delta = max(0.0, delta)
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
                    0, :min_amt, 0, :mch_amt, 0, 0,
                    0, 0, 0, 0, 0, 0,
                    0, 0, 0, :ysl_amt, 0
                )
            """),
            {
                "cno": cno_clean, "acc": acc_code,
                "reg": (geo.get("reg") or "")[:1], "are": (geo.get("are") or "")[:1],
                "sub": (geo.get("sub") or "")[:1], "amp": (geo.get("amp") or "")[:2],
                "ctp": (geo.get("ctp") or "")[:2], "dtl": (geo.get("dtl") or "")[:4],
                "crt": base_crt, "crl": base_crl,
                "min_amt": 0.0 if is_cash else pos_delta,
                "mch_amt": pos_delta if is_cash else 0.0,
                "ysl_amt": pos_delta,
            },
        )


def _allocate_arm140_doc_no(db: Session, cmp: str, brn: str, dcd: str, gl_yy: int, gl_mm: int) -> int:
    """AS/400 ARM140 GENINV + UPDNB1: Allocate next 6-digit monthly number from BIKNB1 ONLY."""
    col_nb = f"N{gl_mm:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col_nb}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
            LIMIT 1
            FOR UPDATE
        """),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "yar": gl_yy},
    ).mappings().first()
    base_floor = gl_mm * 10000
    if row is not None:
        cur_val = int(row["cur_no"] or base_floor)
        if cur_val < base_floor:
            cur_val = base_floor
        next_no = cur_val + 1
        while True:
            dup = db.execute(
                text("""
                    SELECT 1 FROM iszdta."BIKST3"
                    WHERE TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn
                      AND TRIM("DCDST3") = :dcd AND "YARST3" = :yar AND "DNOST3" = :dno
                    LIMIT 1
                """),
                {"cmp": cmp, "brn": brn, "dcd": dcd, "yar": gl_yy, "dno": next_no},
            ).scalar()
            if not dup:
                break
            next_no += 1
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_nb}" = :next_no
                WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
            """),
            {"next_no": next_no, "cmp": cmp, "brn": brn, "dcd": dcd, "yar": gl_yy},
        )
        return next_no

    next_no = base_floor + 1
    cols_vals = {f"n{m:02d}": (next_no if m == gl_mm else m * 10000) for m in range(1, 13)}
    db.execute(
        text("""
            INSERT INTO iszdta."BIKNB1" (
                "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
            ) VALUES (
                'A', :cmp, :brn, :dcd, :yar,
                :n01, :n02, :n03, :n04, :n05, :n06,
                :n07, :n08, :n09, :n10, :n11, :n12
            )
        """),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "yar": gl_yy, **cols_vals},
    )
    return next_no


def preview_arm140_next_doc_no(
    db: Session, company_code: str = "99", branch_code: str = "00", doc_type: str = "112", invoice_date: Optional[str] = None
) -> Dict[str, Any]:
    """AS/400 ARM140 DSPINV: Preview next 6-digit monthly document number from BIKNB1 without mutating."""
    cmp = (company_code or "99").strip()[:2]
    brn = (branch_code or "00").strip()[:2]
    dcd = (doc_type or "112").strip()[:3]
    if invoice_date and invoice_date.strip():
        try:
            idt_ymd, _ = _parse_dmy_to_ymd_and_date(invoice_date, "วันที่เอกสาร")
        except HTTPException:
            idt_ymd = int(datetime.datetime.now().strftime("%y%m%d"))
    else:
        idt_ymd = int(datetime.datetime.now().strftime("%y%m%d"))
    s_ymd = str(idt_ymd).zfill(6)
    gl_yy, gl_mm = int(s_ymd[0:2]), int(s_ymd[2:4])
    col_nb = f"N{gl_mm:02d}NB1"
    cur_no = db.execute(
        text(f'SELECT "{col_nb}" FROM iszdta."BIKNB1" WHERE TRIM("CMPNB1")=:cmp AND TRIM("BRNNB1")=:brn AND TRIM("DCDNB1")=:dcd AND "YARNB1"=:yar LIMIT 1'),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "yar": gl_yy},
    ).scalar()
    base_floor = gl_mm * 10000
    next_no = max(base_floor, int(cur_no or base_floor)) + 1
    while db.execute(
        text('SELECT 1 FROM iszdta."BIKST3" WHERE TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND TRIM("DCDST3")=:dcd AND "YARST3"=:yar AND "DNOST3"=:dno LIMIT 1'),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "yar": gl_yy, "dno": next_no},
    ).scalar():
        next_no += 1
    return {
        "next_doc_no": str(next_no).zfill(6),
        "next_doc_no_numeric": next_no,
        "gl_period": f"{gl_mm:02d}/{gl_yy:02d}",
        "exists_in_biknb1": cur_no is not None,
    }


def _check_arm140_editable(
    db: Session, doc_no_numeric: int, doc_type: str = "112", company_code: Optional[str] = None,
    branch_code: Optional[str] = None, year_yy: Optional[int] = None,
    customer_code: Optional[str] = None, invoice_date: Optional[int] = None,
) -> Tuple[bool, str]:
    """AS/400 ARM140 CHKORD: Verify document has no AR receipt, VAT filing, or GL posting."""
    dno_pad = str(doc_no_numeric).zfill(6)
    dcd = (doc_type or "112").strip()
    cmp_v = (company_code or "").strip() or None
    brn_v = (branch_code or "").strip() or None
    cno_v = (customer_code or "").strip() or None
    idt_v = int(invoice_date) if invoice_date and int(invoice_date) > 0 else None
    am1 = db.execute(
        text("""
            SELECT "STSAM1", "AMTAM1", "BALAM1"
            FROM iszdta."BIKAM1"
            WHERE TRIM("DCDAM1") = :dcd
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPAM1") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNAM1") = CAST(:brn AS TEXT))
              AND (CAST(:yar AS INTEGER) IS NULL OR "YARAM1" = CAST(:yar AS INTEGER))
              AND (TRIM("DNOAM1") = :dno_s OR LPAD(TRIM("DNOAM1"), 6, '0') = :dno_pad OR "INVAM1" = :dno_num)
            LIMIT 1
        """),
        {"dcd": dcd, "cmp": cmp_v, "brn": brn_v, "yar": year_yy, "dno_s": str(doc_no_numeric), "dno_pad": dno_pad, "dno_num": doc_no_numeric},
    ).mappings().first()
    if am1:
        if (am1["STSAM1"] or "A").strip() in ("I", "C"):
            return False, f"เอกสารเลขที่ {dno_pad} ถูกยกเลิกไปแล้ว"
        if abs(float(am1["AMTAM1"] or 0.0) - float(am1["BALAM1"] or 0.0)) >= 0.01:
            return False, f"เอกสารเลขที่ {dno_pad} มีการรับชำระเงินหรือตัดยอดลูกหนี้ไปแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    settled_cnt = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKAM2"
            WHERE (TRIM("RDNAM2") = :dno_s OR LPAD(TRIM("RDNAM2"), 6, '0') = :dno_pad)
              AND (COALESCE(TRIM("RDCAM2"), '') = '' OR TRIM("RDCAM2") = :dcd)
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPAM2") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNAM2") = CAST(:brn AS TEXT))
              AND COALESCE(TRIM("STSAM2"), 'A') != 'I'
        """),
        {"dno_s": str(doc_no_numeric), "dno_pad": dno_pad, "dcd": dcd, "cmp": cmp_v, "brn": brn_v},
    ).scalar() or 0
    if settled_cnt > 0:
        return False, f"เอกสารเลขที่ {dno_pad} มีรายการตัดรับชำระในระบบลูกหนี้แล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    sv1_locked = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKSV1"
            WHERE TRIM("RNOSV1") = :rno
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPSV1") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNSV1") = CAST(:brn AS TEXT))
              AND (CAST(:yar AS INTEGER) IS NULL OR "YARSV1" = CAST(:yar AS INTEGER))
              AND (CAST(:cno AS TEXT) IS NULL OR TRIM("CNOSV1") = CAST(:cno AS TEXT))
              AND (TRIM("RCDSV1") = :dcd OR (TRIM("RCDSV1") = '112' AND TRIM(COALESCE("RDCSV1", '')) = '406'))
              AND COALESCE(TRIM("STSSV1"), 'A') != 'I'
              AND TRIM(COALESCE("VUPSV1", 'N')) = 'Y'
        """),
        {"rno": f"406/{dno_pad}", "cmp": cmp_v, "brn": brn_v, "yar": year_yy, "cno": cno_v, "dcd": dcd},
    ).scalar() or 0
    if sv1_locked > 0:
        return False, f"เอกสารเลขที่ {dno_pad} ยื่นภาษีขายประจำงวดไปแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    gl_locked = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."GSKGT1"
            WHERE TRIM("DCDGT1") = '406' AND "DNOGT1" = :dno_num
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPGT1") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNGT1") = CAST(:brn AS TEXT))
              AND (CAST(:yar AS INTEGER) IS NULL OR "YARGT1" = CAST(:yar AS INTEGER))
              AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGT1") = CAST(:cno AS TEXT))
              AND (CAST(:idt AS INTEGER) IS NULL OR "DDTGT1" = CAST(:idt AS INTEGER))
              AND (TRIM("RCDGT1") = :dcd OR TRIM("RCDGT1") = '112')
              AND COALESCE(TRIM("STSGT1"), 'A') != 'I'
              AND TRIM(COALESCE("LNKGT1", 'N')) = 'Y'
        """),
        {"dno_num": doc_no_numeric, "cmp": cmp_v, "brn": brn_v, "yar": year_yy, "cno": cno_v, "idt": idt_v, "dcd": dcd},
    ).scalar() or 0
    if gl_locked > 0:
        return False, f"เอกสารเลขที่ {dno_pad} โอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    st3_converted = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKST3"
            WHERE TRIM("DCDST3") = :dcd AND "DNOST3" = :dno_num
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPST3") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNST3") = CAST(:brn AS TEXT))
              AND (CAST(:yar AS INTEGER) IS NULL OR "YARST3" = CAST(:yar AS INTEGER))
              AND COALESCE(TRIM("STSST3"), 'A') != 'I'
              AND UPPER(COALESCE(TRIM("CNVST3"), '')) IN ('P', 'Y')
        """),
        {"dcd": dcd, "dno_num": doc_no_numeric, "cmp": cmp_v, "brn": brn_v, "yar": year_yy},
    ).scalar() or 0
    if st3_converted > 0:
        return False, f"เอกสารเลขที่ {dno_pad} โอนเข้าแฟ้มวิเคราะห์ขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้ (กรุณาล้างผลการประมวลผลวิเคราะห์ขายก่อน)"

    return True, ""


def list_arm140_employees(db: Session, company_code: str = "99", q: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
    """AS/400 ARM140 SCHEMP: Lookup employees in BIKMAS (formatted as '1' + 6-digit EPNMAS)."""
    params: Dict[str, Any] = {"cmp": (company_code or "99").strip(), "lim": max(1, min(300, limit))}
    where = ['COALESCE(TRIM(m."STSMAS"), \'A\') != \'I\'']
    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        where.append("""(
            CAST(m."EPNMAS" AS TEXT) ILIKE :q
            OR ('1' || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0')) ILIKE :q
            OR TRIM(COALESCE(m."FNMMAS", '')) ILIKE :q
            OR TRIM(COALESCE(m."LNMMAS", '')) ILIKE :q
        )""")
    rows = db.execute(
        text(f"""
            SELECT m."EPNMAS" AS epn, TRIM(COALESCE(m."CMPMAS", '')) AS cmp,
                   TRIM(COALESCE(p."TNMCDE", '')) AS prefix_th,
                   TRIM(COALESCE(m."FNMMAS", '')) AS fnm, TRIM(COALESCE(m."LNMMAS", '')) AS lnm,
                   TRIM(COALESCE(m."RA1MAS", m."AD1MAS", '')) AS addr1,
                   TRIM(COALESCE(m."RA2MAS", m."AD2MAS", '')) AS addr2,
                   TRIM(COALESCE(e."CDNECI", '')) AS tax_id
            FROM iszdta."BIKMAS" m
            LEFT JOIN iszdta."BIKCDE" p ON TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
            LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND TRIM(COALESCE(e."CDCECI", '001')) = '001'
            WHERE {' AND '.join(where)}
            ORDER BY CASE WHEN TRIM(m."CMPMAS") = :cmp THEN 0 ELSE 1 END, m."EPNMAS" ASC
            LIMIT :lim
        """),
        params,
    ).mappings().fetchall()
    return [
        {
            "customer_code": f"1{int(r['epn']):06d}",
            "emp_no": int(r["epn"]),
            "name": f"{r['prefix_th']}{r['fnm']} {r['lnm']}".strip(),
            "address1": r["addr1"],
            "address2": r["addr2"],
            "tax_id": r["tax_id"],
            "company_code": r["cmp"],
        }
        for r in rows
    ]


def list_arm140_fixed_assets(
    db: Session, company_code: str = "99", branch_code: str = "00", q: Optional[str] = None, limit: int = 100
) -> List[Dict[str, Any]]:
    """AS/400 ARM140 SCHDPR (SFLDPR): Active undisposed fixed assets in BIKAS2 (RCDAS2='603', VUPAS2='N')."""
    params: Dict[str, Any] = {
        "cmp": (company_code or "99").strip(),
        "brn": (branch_code or "00").strip(),
        "lim": max(1, min(300, limit)),
    }
    where = [
        'TRIM(a."RCDAS2") = \'603\'',
        'COALESCE(TRIM(a."STSAS2"), \'A\') != \'I\'',
        'COALESCE(TRIM(a."VUPAS2"), \'N\') IN (\'N\', \'\')',
    ]
    if company_code and company_code.strip() != "ALL":
        where.append('TRIM(a."CMPAS2") = :cmp')
    if branch_code and branch_code.strip() != "ALL":
        where.append('TRIM(a."BRNAS2") = :brn')
    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        where.append("""(
            (TRIM(a."ASBAS2") || TRIM(a."ASTAS2")) ILIKE :q
            OR TRIM(COALESCE(a."BARAS2", '')) ILIKE :q
            OR TRIM(COALESCE(a."PD1AS2", '')) ILIKE :q
            OR TRIM(COALESCE(a."PD2AS2", '')) ILIKE :q
        )""")
    rows = db.execute(
        text(f"""
            SELECT TRIM(a."CMPAS2") AS cmp, TRIM(a."BRNAS2") AS brn, TRIM(a."DEPAS2") AS dep,
                   TRIM(a."RNOAS2") AS rno, a."RSQAS2" AS rsq,
                   TRIM(a."ASBAS2") AS asb, TRIM(a."ASTAS2") AS ast, COALESCE(a."SERAS2", 0) AS ser,
                   TRIM(COALESCE(a."BARAS2", '')) AS barcode,
                   a."STDAS2" AS std_ymd, a."ENDAS2" AS end_ymd,
                   COALESCE(a."CSTAS2", 0) AS cost_amt,
                   COALESCE(a."ADPAS2", 0) AS prior_depr,
                   COALESCE(a."SALAS2", 1) AS salvage_amt,
                   TRIM(COALESCE(a."PD1AS2", '')) AS desc1,
                   TRIM(COALESCE(a."PD2AS2", '')) AS desc2,
                   COALESCE(s1.sum_depr, 0) AS ledger_depr
            FROM iszdta."BIKAS2" a
            LEFT JOIN LATERAL (
                SELECT COALESCE(SUM("TATAS1"), 0) AS sum_depr
                FROM iszdta."BIKAS1" b
                WHERE TRIM(b."CMPAS1") = TRIM(a."CMPAS2") AND TRIM(b."BRNAS1") = TRIM(a."BRNAS2")
                  AND TRIM(b."ASBAS1") = TRIM(a."ASBAS2") AND TRIM(b."ASTAS1") = TRIM(a."ASTAS2")
                  AND b."SERAS1" = a."SERAS2" AND COALESCE(TRIM(b."STSAS1"), 'A') != 'I'
            ) s1 ON true
            WHERE {' AND '.join(where)}
            ORDER BY TRIM(a."ASBAS2"), TRIM(a."ASTAS2"), a."SERAS2" ASC
            LIMIT :lim
        """),
        params,
    ).mappings().fetchall()
    out = []
    for r in rows:
        cost = float(r["cost_amt"] or 0.0)
        accum = _round2(min(max(0.0, cost - float(r["salvage_amt"] or 1.0)), float(r["prior_depr"] or 0.0) + float(r["ledger_depr"] or 0.0)))
        code = f"{r['asb']}{r['ast']}"
        out.append({
            "asset_code": code,
            "asb_code": r["asb"],
            "ast_code": r["ast"],
            "asset_serial": int(r["ser"] or 0),
            "barcode": r["barcode"],
            "description1": r["desc1"],
            "description2": r["desc2"],
            "start_date_formatted": _fmt_ymd_to_dmy(r["std_ymd"]),
            "end_date_formatted": _fmt_ymd_to_dmy(r["end_ymd"]),
            "cost_amount": cost,
            "accum_depr": accum,
            "net_book_value": _round2(max(0.0, cost - accum)),
            "salvage_value": float(r["salvage_amt"] or 1.0),
            "department_code": r["dep"],
        })
    return out


def list_arm140_vehicle_requests(
    db: Session, company_code: str = "99", branch_code: str = "00", q: Optional[str] = None, limit: int = 80
) -> List[Dict[str, Any]]:
    """AS/400 ARM140 CSORD# / FSTSV1: Lookup Vehicle Purchase Requests in BIKOT5 (DCD='102')."""
    params: Dict[str, Any] = {
        "cmp": (company_code or "99").strip(),
        "brn": (branch_code or "00").strip(),
        "lim": max(1, min(200, limit)),
    }
    where = ['TRIM(o."DCDOT5") = \'102\'', 'COALESCE(TRIM(o."STSOT5"), \'A\') != \'I\'']
    if company_code and company_code.strip() != "ALL":
        where.append('TRIM(o."CMPOT5") = :cmp')
    if branch_code and branch_code.strip() != "ALL":
        where.append('TRIM(o."BRNOT5") = :brn')
    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        where.append('(CAST(o."ORDOT5" AS TEXT) ILIKE :q OR TRIM(COALESCE(o."SEROT5", \'\')) ILIKE :q OR TRIM(COALESCE(o."CNOOT5", \'\')) ILIKE :q)')
    rows = db.execute(
        text(f"""
            SELECT DISTINCT ON (o."ORDOT5")
                   o."YAROT5" AS yar, o."ORDOT5" AS ord_no, o."ODTOT5" AS odt,
                   TRIM(COALESCE(o."CNOOT5", '')) AS cno,
                   COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), TRIM(COALESCE(o."CNOOT5", ''))) AS cname,
                   TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
                   TRIM(COALESCE(o."STYOT5", '')) AS model_code,
                   TRIM(COALESCE(o."CN1OT5", '')) AS contract_no,
                   TRIM(COALESCE(o."NT1OT5", '')) AS note1,
                   TRIM(COALESCE(o."NT2OT5", '')) AS note2
            FROM iszdta."BIKOT5" o
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(o."CNOOT5")
            WHERE {' AND '.join(where)}
            ORDER BY o."ORDOT5" DESC, o."SEQOT5" ASC
            LIMIT :lim
        """),
        params,
    ).mappings().fetchall()
    return [
        {
            "request_no": int(r["ord_no"] or 0),
            "order_date_formatted": _fmt_ymd_to_dmy(r["odt"]),
            "customer_code": r["cno"],
            "customer_name": r["cname"],
            "chassis_no": r["chassis_no"],
            "model_code": r["model_code"],
            "contract_no": r["contract_no"],
            "note1": r["note1"],
            "note2": r["note2"],
        }
        for r in rows
    ]


def lookup_arm140_product_stock(
    db: Session, company_code: str = "99", warehouse: str = "SLS", q: Optional[str] = None, limit: int = 100
) -> List[Dict[str, Any]]:
    """AS/400 ARM140 SCHITN: Lookup products in BIKPM1 with live BIKIM1 stock for company + warehouse."""
    params: Dict[str, Any] = {
        "cmp": (company_code or "99").strip(),
        "whs": (warehouse or "SLS").strip(),
        "lim": max(1, min(2000, limit)),
    }
    where = ['COALESCE(TRIM(p."STSPM1"), \'A\') != \'I\'']
    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        where.append('(TRIM(p."ITNPM1") ILIKE :q OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :q OR TRIM(COALESCE(p."EN1PM1", \'\')) ILIKE :q)')
    rows = db.execute(
        text(f"""
            SELECT TRIM(p."ITNPM1") AS itn,
                   COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(p."ITNPM1")) AS name,
                   COALESCE(TRIM(p."UT1PM1"), 'ชิ้น') AS ut1,
                   COALESCE(TRIM(p."UT2PM1"), '') AS ut2,
                   COALESCE(p."CVTPM1", 0) AS cvt,
                   COALESCE(TRIM(p."STKPM1"), 'N') AS stk,
                   COALESCE(p."UP1PM1", 0) AS sp1,
                   COALESCE(p."UP2PM1", 0) AS sp2,
                   COALESCE(
                       (
                           SELECT TRIM(w."CNOCDE")
                           FROM iszdta."BIKCDE" w
                           WHERE TRIM(w."CIDCDE") = 'WH'
                             AND TRIM(COALESCE(w."STSCDE", 'A')) != 'I'
                             AND TRIM(w."CNOCDE") = TRIM(COALESCE(p."WHSPM1", ''))
                           LIMIT 1
                       ),
                       ''
                   ) AS def_whs,
                   COALESCE(im.qt1, 0) AS qt1,
                   COALESCE(im.qt2, 0) AS qt2
            FROM iszdta."BIKPM1" p
            LEFT JOIN LATERAL (
                SELECT COALESCE(SUM("QT1IM1"), 0) AS qt1, COALESCE(SUM("QT2IM1"), 0) AS qt2
                FROM iszdta."BIKIM1" i
                WHERE TRIM(i."CMPIM1") = :cmp AND TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
                  AND TRIM(i."WHSIM1") = :whs
            ) im ON true
            WHERE {' AND '.join(where)}
            ORDER BY CASE WHEN COALESCE(im.qt1, 0) > 0 THEN 0 ELSE 1 END, TRIM(p."ITNPM1") ASC
            LIMIT :lim
        """),
        params,
    ).mappings().fetchall()
    return [
        {
            "product_code": r["itn"],
            "product_name": r["name"],
            "unit1_name": r["ut1"],
            "unit2_name": r["ut2"],
            "conv_factor": int(r["cvt"] or 0),
            "stock_control": r["stk"],
            "unit_price": float(r["sp1"] or 0.0),
            "unit_price2": float(r["sp2"] or 0.0),
            "default_warehouse": r["def_whs"],
            "stock_qty1": float(r["qt1"] or 0.0),
            "stock_qty2": float(r["qt2"] or 0.0),
        }
        for r in rows
    ]


def _apply_fixed_asset_disposal(
    db: Session, cmp: str, brn: str, dep: str, doc_no_numeric: int, seq_no: int,
    sale_dt: datetime.date, idt_ymd: int, asset_code: str, asset_ser: int, usr_id: str,
) -> Dict[str, Any]:
    """AS/400 ARM140 UPDSF1 + SIMCAL + CALAS1: Dispose BIKAS2 ('603' -> 'S', write '604') & adjust BIKAS1."""
    code_clean = asset_code.strip()
    asb_part = code_clean[:2]
    ast_part = code_clean[2:]
    as2 = db.execute(
        text("""
            SELECT * FROM iszdta."BIKAS2"
            WHERE TRIM("CMPAS2") = :cmp AND TRIM("BRNAS2") = :brn
              AND TRIM("RCDAS2") = '603'
              AND TRIM("ASBAS2") = :asb AND TRIM("ASTAS2") = :ast
              AND (:ser <= 0 OR "SERAS2" = :ser)
              AND COALESCE(TRIM("STSAS2"), 'A') != 'I'
              AND COALESCE(TRIM("VUPAS2"), 'N') IN ('N', '')
            ORDER BY "SERAS2" ASC LIMIT 1 FOR UPDATE
        """),
        {"cmp": cmp, "brn": brn, "asb": asb_part, "ast": ast_part, "ser": int(asset_ser or 0)},
    ).mappings().first()
    if not as2:
        raise HTTPException(status_code=400, detail=f"ไม่พบทรัพย์สินรหัส {code_clean} ลำดับ {asset_ser} ที่พร้อมจำหน่ายในทะเบียนทรัพย์สิน")

    ser_actual = int(as2["SERAS2"] or 0)
    prev_day = sale_dt - datetime.timedelta(days=1)
    prev_ymd = int(f"{str(prev_day.year)[-2:]}{prev_day.month:02d}{prev_day.day:02d}")
    orig_end = int(as2["ENDAS2"] or idt_ymd)
    cost_amt = float(as2["CSTAS2"] or 0.0)
    sal_amt = float(as2["SALAS2"] or 1.0)
    prior_adp = float(as2["ADPAS2"] or 0.0)
    dno_pad = str(doc_no_numeric).zfill(6)
    now_dt = datetime.datetime.now()

    db.execute(
        text("""
            UPDATE iszdta."BIKAS2"
            SET "VUPAS2" = 'S', "ENDAS2" = :prev_ymd
            WHERE TRIM("CMPAS2") = :cmp AND TRIM("BRNAS2") = :brn AND TRIM("RCDAS2") = '603'
              AND TRIM("ASBAS2") = :asb AND TRIM("ASTAS2") = :ast AND "SERAS2" = :ser
              AND TRIM("RNOAS2") = :rno
        """),
        {
            "prev_ymd": prev_ymd, "cmp": cmp, "brn": brn,
            "asb": asb_part, "ast": ast_part, "ser": ser_actual,
            "rno": (as2["RNOAS2"] or "").strip(),
        },
    )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKAS2" (
                "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
                "VNOAS2", "TNMAS2", "RDCAS2", "RDNAS2", "RSEAS2", "RDTAS2",
                "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "ENDAS2", "FDTAS2",
                "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2",
                "PD1AS2", "PD2AS2", "USRAS2", "UPDAS2", "TIMAS2", "VUPAS2"
            ) VALUES (
                'A', :cmp, :brn, :dep, '604', :rno_new, :rsq, :idt,
                :vno, :tnm, '406', :dno, :rsq, :idt,
                :asb, :ast, :ser, :bar, :std, :idt, :orig_end,
                :yar, :typ, :cst, :adp, :adt, :sal,
                :pd1, :pd2, :usr, :udt, :tim, 'S'
            )
        """),
        {
            "cmp": cmp, "brn": brn, "dep": (as2["DEPAS2"] or dep).strip()[:2],
            "rno_new": dno_pad, "rsq": seq_no, "idt": idt_ymd,
            "vno": as2["VNOAS2"], "tnm": as2["TNMAS2"], "dno": doc_no_numeric,
            "asb": asb_part, "ast": ast_part, "ser": ser_actual, "bar": as2["BARAS2"],
            "std": as2["STDAS2"], "orig_end": orig_end,
            "yar": as2["YARAS2"], "typ": as2["TYPAS2"],
            "cst": cost_amt, "adp": prior_adp, "adt": as2["ADTAS2"], "sal": sal_amt,
            "pd1": as2["PD1AS2"], "pd2": as2["PD2AS2"],
            "usr": usr_id[:10], "udt": int(now_dt.strftime("%y%m%d")), "tim": int(now_dt.strftime("%H%M%S")),
        },
    )

    # SIMCAL / CALAS1: Adjust current & future year BIKAS1 monthly depreciation up to prev_day
    sale_yy = int(str(idt_ymd).zfill(6)[0:2])
    sale_mm = prev_day.month if int(str(prev_ymd).zfill(6)[0:2]) == sale_yy else 0
    as1_rows = db.execute(
        text("""
            SELECT * FROM iszdta."BIKAS1"
            WHERE TRIM("CMPAS1") = :cmp AND TRIM("BRNAS1") = :brn
              AND TRIM("ASBAS1") = :asb AND TRIM("ASTAS1") = :ast AND "SERAS1" = :ser
              AND COALESCE(TRIM("STSAS1"), 'A') != 'I'
            ORDER BY "YPSAS1" ASC FOR UPDATE
        """),
        {"cmp": cmp, "brn": brn, "asb": asb_part, "ast": ast_part, "ser": ser_actual},
    ).mappings().fetchall()

    total_ledger_depr = 0.0
    for r1 in as1_rows:
        yps = int(r1["YPSAS1"] or 0)
        if yps < sale_yy:
            total_ledger_depr += float(r1["TATAS1"] or 0.0)
        elif yps == sale_yy:
            m_vals: Dict[int, float] = {}
            days_in_m = calendar.monthrange(prev_day.year, prev_day.month)[1] if sale_mm > 0 else 30
            for m in range(1, 13):
                orig_m = float(r1[f"A{m:02d}AS1"] or 0.0)
                if m < sale_mm:
                    m_vals[m] = orig_m
                elif m == sale_mm and sale_mm > 0:
                    m_vals[m] = _round2(orig_m * (prev_day.day / float(days_in_m)))
                else:
                    m_vals[m] = 0.0
            new_tat = _round2(sum(m_vals.values()))
            total_ledger_depr += new_tat
            set_cols = ", ".join(f'"A{m:02d}AS1" = :m{m:02d}' for m in range(1, 13))
            db.execute(
                text(f"""
                    UPDATE iszdta."BIKAS1"
                    SET {set_cols}, "TATAS1" = :tat, "ENDAS1" = :idt
                    WHERE TRIM("CMPAS1") = :cmp AND TRIM("BRNAS1") = :brn
                      AND TRIM("ASBAS1") = :asb AND TRIM("ASTAS1") = :ast
                      AND "SERAS1" = :ser AND "YPSAS1" = :yps
                """),
                {
                    **{f"m{m:02d}": m_vals[m] for m in range(1, 13)},
                    "tat": new_tat, "idt": idt_ymd,
                    "cmp": cmp, "brn": brn, "asb": asb_part, "ast": ast_part, "ser": ser_actual, "yps": yps,
                },
            )
        else:
            zero_cols = ", ".join(f'"A{m:02d}AS1" = 0' for m in range(1, 13))
            db.execute(
                text(f"""
                    UPDATE iszdta."BIKAS1"
                    SET {zero_cols}, "TATAS1" = 0
                    WHERE TRIM("CMPAS1") = :cmp AND TRIM("BRNAS1") = :brn
                      AND TRIM("ASBAS1") = :asb AND TRIM("ASTAS1") = :ast
                      AND "SERAS1" = :ser AND "YPSAS1" = :yps
                """),
                {"cmp": cmp, "brn": brn, "asb": asb_part, "ast": ast_part, "ser": ser_actual, "yps": yps},
            )

    accum_depr = _round2(min(max(0.0, cost_amt - sal_amt), prior_adp + total_ledger_depr))
    return {
        "asset_code": code_clean,
        "asset_serial": ser_actual,
        "barcode": (as2["BARAS2"] or "").strip(),
        "desc1": (as2["PD1AS2"] or "").strip(),
        "desc2": (as2["PD2AS2"] or "").strip(),
        "cost_amount": cost_amt,
        "accum_depr": accum_depr,
    }


def _recompute_bikas1_original_schedule(
    db: Session, cmp: str, brn: str, asb: str, ast: str, ser: int, std_ymd: int, end_ymd: int, cst: float, sal: float
) -> None:
    """AS/400 ARM140 CHKORD + CALAS1: Restore BIKAS1 monthly depreciation schedule when disposal is reversed."""
    if not std_ymd or not end_ymd or cst <= sal:
        return
    try:
        _, std_dt = _parse_dmy_to_ymd_and_date(std_ymd, "วันเริ่มคิดค่าเสื่อม")
        _, end_dt = _parse_dmy_to_ymd_and_date(end_ymd, "วันสิ้นสุดค่าเสื่อม")
    except Exception:
        return
    total_days = max(1, (end_dt - std_dt).days + 1)
    depr_base = max(0.0, cst - sal)
    as1_rows = db.execute(
        text("""
            SELECT "YPSAS1" FROM iszdta."BIKAS1"
            WHERE TRIM("CMPAS1") = :cmp AND TRIM("BRNAS1") = :brn
              AND TRIM("ASBAS1") = :asb AND TRIM("ASTAS1") = :ast AND "SERAS1" = :ser
            ORDER BY "YPSAS1" ASC FOR UPDATE
        """),
        {"cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": ser},
    ).mappings().fetchall()
    for r1 in as1_rows:
        yps = int(r1["YPSAS1"] or 0)
        yr_full = 2000 + yps
        m_vals: Dict[int, float] = {}
        for m in range(1, 13):
            last_d = calendar.monthrange(yr_full, m)[1]
            m_start = max(datetime.date(yr_full, m, 1), std_dt)
            m_end = min(datetime.date(yr_full, m, last_d), end_dt)
            if m_end >= m_start:
                days_active = (m_end - m_start).days + 1
                m_vals[m] = _round2(depr_base * (days_active / float(total_days)))
            else:
                m_vals[m] = 0.0
        tat = _round2(sum(m_vals.values()))
        set_cols = ", ".join(f'"A{m:02d}AS1" = :m{m:02d}' for m in range(1, 13))
        db.execute(
            text(f"""
                UPDATE iszdta."BIKAS1"
                SET {set_cols}, "TATAS1" = :tat, "ENDAS1" = :end_ymd
                WHERE TRIM("CMPAS1") = :cmp AND TRIM("BRNAS1") = :brn
                  AND TRIM("ASBAS1") = :asb AND TRIM("ASTAS1") = :ast
                  AND "SERAS1" = :ser AND "YPSAS1" = :yps
            """),
            {
                **{f"m{m:02d}": m_vals[m] for m in range(1, 13)},
                "tat": tat, "end_ymd": end_ymd,
                "cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": ser, "yps": yps,
            },
        )


def _reverse_arm140_effects(
    db: Session, doc_no_numeric: int, doc_type: str = "112", delete_rows: bool = False,
    company_code: Optional[str] = None, branch_code: Optional[str] = None, year_yy: Optional[int] = None,
) -> None:
    """AS/400 ARM140 CHKORD / DELORD: Reverse stock, fixed-asset disposal, MINAM3, and cancel/delete rows."""
    dno_pad = str(doc_no_numeric).zfill(6)
    dcd = (doc_type or "112").strip()
    cmp_v = (company_code or "").strip() or None
    brn_v = (branch_code or "").strip() or None
    scope = {"dcd": dcd, "dno": doc_no_numeric, "cmp": cmp_v, "brn": brn_v, "yar": year_yy}

    st3_rows = db.execute(
        text("""
            SELECT "STSST3", "CMPST3", "BRNST3", "DEPST3", "CNOST3", "YARST3", "IDTST3", "CRTST3",
                   "SQ1ST3", "SQ2ST3", "UP1ST3", "UP2ST3", "PDCST3", "CYRST3", "SEQST3"
            FROM iszdta."BIKST3"
            WHERE TRIM("DCDST3") = :dcd AND "DNOST3" = :dno AND "SEQST3" > 0
              AND COALESCE("RNOST3", 0) = 0
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPST3") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNST3") = CAST(:brn AS TEXT))
              AND (CAST(:yar AS INTEGER) IS NULL OR "YARST3" = CAST(:yar AS INTEGER))
        """),
        scope,
    ).mappings().fetchall()

    tot_thb_rev = 0.0
    cno_val, cmp_val, dep_val = "", cmp_v or "99", "62"
    brn_val, yar_val, idt_val = brn_v, year_yy, None
    crt_rev = 30
    for r in st3_rows:
        if (r["STSST3"] or "A").strip() in ("I", "C"):
            continue
        cno_val = (r["CNOST3"] or "").strip()
        cmp_val = (r["CMPST3"] or cmp_val).strip()
        brn_val = brn_val or (r["BRNST3"] or "00").strip()
        dep_val = (r["DEPST3"] or "62").strip()
        yar_val = yar_val or int(r["YARST3"] or 0)
        idt_val = idt_val or (int(r["IDTST3"]) if r["IDTST3"] else None)
        crt_rev = int(r["CRTST3"] or 0)
        sq1 = float(r["SQ1ST3"] or 0.0)
        sq2 = float(r["SQ2ST3"] or 0.0)
        up1 = float(r["UP1ST3"] or 0.0)
        up2 = float(r["UP2ST3"] or 0.0)
        pdc = float(r["PDCST3"] or 0.0)
        cyr = float(r["CYRST3"] or 1.0) or 1.0
        tot_thb_rev = _round2(tot_thb_rev + _round2((sq1 * up1 + sq2 * up2) * (1.0 - pdc / 100.0)) * cyr)

    # Restore BIKIM1 stock from BIKIM2 rows (normalize CVTPM1 when > 1)
    im2_rows = db.execute(
        text("""
            SELECT m."CMPIM2", m."ITNIM2", m."COLIM2", m."SERIM2", m."FWHIM2",
                   m."QT1IM2", m."QT2IM2", m."CT1IM2", m."CT2IM2", m."STSIM2",
                   COALESCE(p."CVTPM1", 0) AS cvt
            FROM iszdta."BIKIM2" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(m."ITNIM2")
            WHERE TRIM(m."DCDIM2") = :dcd AND m."DNOIM2" = :dno
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM(m."CMPIM2") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM(m."BRNIM2") = CAST(:brn AS TEXT))
        """),
        {"dcd": dcd, "dno": doc_no_numeric, "cmp": cmp_val if cmp_v or brn_v else None, "brn": brn_val if cmp_v or brn_v else None},
    ).mappings().fetchall()
    for im2 in im2_rows:
        if (im2["STSIM2"] or "A").strip() in ("I", "C"):
            continue
        wcvt = int(im2["cvt"] or 0)
        ser_m = (im2["SERIM2"] or "").strip()
        col_m = (im2["COLIM2"] or "").strip()
        im1 = db.execute(
            text('SELECT "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1" FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:prd AND TRIM(COALESCE("COLIM1",\'\'))=:col AND TRIM(COALESCE("SERIM1",\'\'))=:ser AND TRIM("WHSIM1")=:whs LIMIT 1 FOR UPDATE'),
            {"cmp": (im2["CMPIM2"] or "99").strip(), "prd": (im2["ITNIM2"] or "").strip(), "col": col_m, "ser": ser_m, "whs": (im2["FWHIM2"] or "").strip()},
        ).mappings().first()
        if not im1 and ser_m:
            ser_m = ""
            im1 = db.execute(
                text('SELECT "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1" FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:prd AND TRIM(COALESCE("COLIM1",\'\'))=:col AND TRIM(COALESCE("SERIM1",\'\'))=\'\' AND TRIM("WHSIM1")=:whs LIMIT 1 FOR UPDATE'),
                {"cmp": (im2["CMPIM2"] or "99").strip(), "prd": (im2["ITNIM2"] or "").strip(), "col": col_m, "whs": (im2["FWHIM2"] or "").strip()},
            ).mappings().first()
        if not im1:
            continue
        nq1 = float(im1["QT1IM1"] or 0) + float(im2["QT1IM2"] or 0)
        nq2 = float(im1["QT2IM1"] or 0) + float(im2["QT2IM2"] or 0)
        if wcvt > 1:
            tot_u2 = int(round(nq1 * wcvt + nq2))
            nq1, nq2 = float(tot_u2 // wcvt), float(tot_u2 % wcvt)
        db.execute(
            text('UPDATE iszdta."BIKIM1" SET "QT1IM1"=:q1, "QT2IM1"=:q2, "CT1IM1"=:c1, "CT2IM1"=:c2 WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:prd AND TRIM(COALESCE("COLIM1",\'\'))=:col AND TRIM(COALESCE("SERIM1",\'\'))=:ser AND TRIM("WHSIM1")=:whs'),
            {
                "q1": nq1, "q2": nq2,
                "c1": _round2(float(im1["CT1IM1"] or 0) + float(im2["CT1IM2"] or 0)),
                "c2": _round2(float(im1["CT2IM1"] or 0) + float(im2["CT2IM2"] or 0)),
                "cmp": (im2["CMPIM2"] or "99").strip(), "prd": (im2["ITNIM2"] or "").strip(),
                "col": col_m, "ser": ser_m,
                "whs": (im2["FWHIM2"] or "").strip(),
            },
        )

    # Restore Fixed Assets in BIKAS2 ('604' -> restore '603' VUPAS2='N' & ENDAS2=FDTAS2) + BIKAS1
    as604_rows = db.execute(
        text("""
            SELECT * FROM iszdta."BIKAS2"
            WHERE TRIM("RCDAS2") = '604' AND TRIM("RDCAS2") = '406' AND "RDNAS2" = :dno
              AND COALESCE(TRIM("STSAS2"), 'A') != 'I'
        """),
        {"dno": doc_no_numeric},
    ).mappings().fetchall()
    for a4 in as604_rows:
        cmp_a = (a4["CMPAS2"] or "99").strip()
        brn_a = (a4["BRNAS2"] or "00").strip()
        asb_a = (a4["ASBAS2"] or "").strip()
        ast_a = (a4["ASTAS2"] or "").strip()
        ser_a = int(a4["SERAS2"] or 0)
        orig_end = int(a4["FDTAS2"] or a4["ENDAS2"] or 0)
        db.execute(
            text("""
                UPDATE iszdta."BIKAS2"
                SET "VUPAS2" = 'N', "ENDAS2" = CASE WHEN :orig_end > 0 THEN :orig_end ELSE "ENDAS2" END
                WHERE TRIM("CMPAS2") = :cmp AND TRIM("BRNAS2") = :brn AND TRIM("RCDAS2") = '603'
                  AND TRIM("ASBAS2") = :asb AND TRIM("ASTAS2") = :ast AND "SERAS2" = :ser
            """),
            {"orig_end": orig_end, "cmp": cmp_a, "brn": brn_a, "asb": asb_a, "ast": ast_a, "ser": ser_a},
        )
        _recompute_bikas1_original_schedule(
            db, cmp_a, brn_a, asb_a, ast_a, ser_a,
            int(a4["STDAS2"] or 0), orig_end, float(a4["CSTAS2"] or 0.0), float(a4["SALAS2"] or 1.0),
        )

    if cno_val and tot_thb_rev > 0:
        _sync_bikam3_minam3(db, cno_val, cmp_val, dep_val, {}, crt_rev, -tot_thb_rev, is_cash=(crt_rev == 0))

    sv1_rno = f"406/{dno_pad}"
    sc_full = {
        "dcd": dcd, "dno": doc_no_numeric, "s": str(doc_no_numeric), "p": dno_pad, "rno": sv1_rno,
        "cmp": cmp_val if cmp_v else None, "brn": brn_val if brn_v else None, "yar": yar_val,
        "cno": cno_val or None, "idt": idt_val,
    }
    cmp_st3 = 'AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPST3") = CAST(:cmp AS TEXT)) AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNST3") = CAST(:brn AS TEXT)) AND (CAST(:yar AS INTEGER) IS NULL OR "YARST3" = CAST(:yar AS INTEGER))'
    cmp_st4 = cmp_st3.replace("ST3", "ST4")
    cmp_im2 = 'AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPIM2") = CAST(:cmp AS TEXT)) AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNIM2") = CAST(:brn AS TEXT))'
    cmp_it1 = cmp_im2.replace("IM2", "IT1")
    cmp_am1 = cmp_st3.replace("ST3", "AM1")
    cmp_sv1 = (
        cmp_st3.replace("ST3", "SV1")
        + ' AND (CAST(:cno AS TEXT) IS NULL OR TRIM("CNOSV1") = CAST(:cno AS TEXT))'
        + ' AND (TRIM("RCDSV1") = :dcd OR (TRIM("RCDSV1") = \'112\' AND TRIM(COALESCE("RDCSV1", \'\')) = \'406\'))'
        + ' AND COALESCE(TRIM("STSSV1"), \'A\') != \'I\''
    )
    cmp_gt1 = (
        cmp_st3.replace("ST3", "GT1")
        + ' AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGT1") = CAST(:cno AS TEXT))'
        + ' AND (CAST(:idt AS INTEGER) IS NULL OR "DDTGT1" = CAST(:idt AS INTEGER))'
        + ' AND (TRIM("RCDGT1") = :dcd OR TRIM("RCDGT1") = \'112\')'
        + ' AND COALESCE(TRIM("STSGT1"), \'A\') != \'I\''
    )
    cmp_gmm = (
        cmp_st3.replace("ST3", "GMM")
        + ' AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGMM") = CAST(:cno AS TEXT))'
        + ' AND (CAST(:idt AS INTEGER) IS NULL OR "DDTGMM" = CAST(:idt AS INTEGER))'
        + ' AND (TRIM("RCDGMM") = :dcd OR TRIM("RCDGMM") = \'112\')'
        + ' AND COALESCE(TRIM("STSGMM"), \'A\') != \'I\''
    )
    if delete_rows:
        db.execute(text(f'DELETE FROM iszdta."BIKST3" WHERE TRIM("DCDST3") = :dcd AND "DNOST3" = :dno {cmp_st3}'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."BIKST4" WHERE TRIM("DCDST4") = :dcd AND "DNOST4" = :dno {cmp_st4}'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."BIKIM2" WHERE TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno {cmp_im2}'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."BIKIT1" WHERE TRIM("DCDIT1") = :dcd AND "DNOIT1" = :dno {cmp_it1}'), sc_full)
        db.execute(text('DELETE FROM iszdta."BIKAS2" WHERE TRIM("RCDAS2") = \'604\' AND TRIM("RDCAS2") = \'406\' AND "RDNAS2" = :dno AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPAS2") = CAST(:cmp AS TEXT)) AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNAS2") = CAST(:brn AS TEXT))'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."BIKAM1" WHERE TRIM("DCDAM1") = :dcd AND (TRIM("DNOAM1") = :s OR LPAD(TRIM("DNOAM1"), 6, \'0\') = :p) {cmp_am1}'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."BIKSV1" WHERE TRIM("RNOSV1") = :rno {cmp_sv1}'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."GSKGT1" WHERE TRIM("DCDGT1") = \'406\' AND "DNOGT1" = :dno {cmp_gt1}'), sc_full)
        db.execute(text(f'DELETE FROM iszdta."GSKGMM" WHERE TRIM("DCDGMM") = \'406\' AND "DNOGMM" = :dno {cmp_gmm}'), sc_full)
    else:
        db.execute(text(f'UPDATE iszdta."BIKST3" SET "STSST3" = \'I\' WHERE TRIM("DCDST3") = :dcd AND "DNOST3" = :dno {cmp_st3}'), sc_full)
        db.execute(text(f'UPDATE iszdta."BIKST4" SET "STSST4" = \'I\' WHERE TRIM("DCDST4") = :dcd AND "DNOST4" = :dno {cmp_st4}'), sc_full)
        db.execute(text(f'UPDATE iszdta."BIKIM2" SET "STSIM2" = \'I\' WHERE TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno {cmp_im2}'), sc_full)
        db.execute(text(f'UPDATE iszdta."BIKIT1" SET "STSIT1" = \'I\' WHERE TRIM("DCDIT1") = :dcd AND "DNOIT1" = :dno {cmp_it1}'), sc_full)
        db.execute(text('UPDATE iszdta."BIKAS2" SET "STSAS2" = \'I\' WHERE TRIM("RCDAS2") = \'604\' AND TRIM("RDCAS2") = \'406\' AND "RDNAS2" = :dno AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPAS2") = CAST(:cmp AS TEXT)) AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNAS2") = CAST(:brn AS TEXT))'), sc_full)
        db.execute(text(f'UPDATE iszdta."BIKAM1" SET "STSAM1" = \'I\', "BALAM1" = 0 WHERE TRIM("DCDAM1") = :dcd AND (TRIM("DNOAM1") = :s OR LPAD(TRIM("DNOAM1"), 6, \'0\') = :p) {cmp_am1}'), sc_full)
        db.execute(text(f'UPDATE iszdta."BIKSV1" SET "STSSV1" = \'I\' WHERE TRIM("RNOSV1") = :rno {cmp_sv1}'), sc_full)
        db.execute(text(f'UPDATE iszdta."GSKGT1" SET "STSGT1" = \'I\' WHERE TRIM("DCDGT1") = \'406\' AND "DNOGT1" = :dno {cmp_gt1}'), sc_full)
        db.execute(text(f'UPDATE iszdta."GSKGMM" SET "STSGMM" = \'I\' WHERE TRIM("DCDGMM") = \'406\' AND "DNOGMM" = :dno {cmp_gmm}'), sc_full)


def _write_arm140_records(
    db: Session, req: Arm140SaveRequest, doc_no_numeric: int, idt_ymd: int,
    sale_dt: datetime.date, gl_mm: int, gl_yy: int, usr_id: str = "OPUSER",
) -> Dict[str, Any]:
    """AS/400 ARM140 UPDSF1 + UPDSF2 + CHKAM + UP1GT1 + UP2GT1 + FSTSV1 + ADDAM3."""
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dep = (req.department_code or "62").strip()[:2]
    dcd = (req.doc_type or "112").strip()[:3]
    _check_user_branch_permission(db, cmp, brn, usr_id)
    if dcd not in ("112", "111"):
        raise HTTPException(status_code=400, detail="รหัสประเภทเอกสารต้องเป็น 112 (ใบส่งสินค้า/ใบกำกับภาษี) หรือ 111 (ขายเงินสด) เท่านั้น")
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าหรือทรัพย์สินอย่างน้อย 1 รายการ")
    if len(req.items) > 9:
        raise HTTPException(status_code=400, detail="บันทึกรายการได้ไม่เกิน 9 รายการต่อใบกำกับภาษี")

    dep_name = db.execute(
        text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DP\' AND TRIM("CNOCDE") = :dep LIMIT 1'),
        {"dep": dep},
    ).scalar()
    if not dep_name:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {dep} ในระบบ")

    buyer = _resolve_buyer_profile(db, cmp, req.customer_type, req.customer_code, strict=True)
    cno = buyer["code"]
    ref_cno_in = (req.ref_customer_code or "").strip()
    bill_to = _resolve_buyer_profile(db, cmp, req.ref_customer_type or req.customer_type, ref_cno_in, strict=True) if ref_cno_in else buyer
    shp_cno = bill_to["code"] or cno

    cyt = (req.currency_code or "BHT").strip().upper()[:3] or "BHT"
    if cyt == "THB":
        cyt = "BHT"
    cu_row = db.execute(
        text('SELECT "VA2CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CU\' AND TRIM("CNOCDE") = :cyt LIMIT 1'),
        {"cyt": cyt},
    ).mappings().first()
    if not cu_row and cyt != "BHT":
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสกุลเงิน {cyt} ในระบบ")
    cyr = round(float(req.exchange_rate or (cu_row["VA2CDE"] if cu_row and float(cu_row["VA2CDE"] or 0) > 0 else 1.0)), 4)
    if cyr <= 0:
        cyr = 1.0

    sdt_ymd, _ = _parse_dmy_to_ymd_and_date(req.ship_date or req.invoice_date, "วันที่จัดส่งสินค้า")
    pty = (req.payment_type or "S").strip().upper()[:1]
    if pty not in ("S", "C"):
        pty = "S"
    crt_days = 0 if pty == "S" else max(0, min(999, int(req.credit_days if req.credit_days is not None else buyer["credit_days"])))
    due_dt = sale_dt + datetime.timedelta(days=crt_days)
    due_ymd = int(f"{str(due_dt.year)[-2:]}{due_dt.month:02d}{due_dt.day:02d}")

    spr_code = (req.delivery_method or "L").strip().upper()[:1]
    if spr_code not in ("L", "S", "A"):
        raise HTTPException(status_code=400, detail="รหัสวิธีการจัดส่งต้องเป็น L (ทางบก), S (ทางเรือ) หรือ A (ทางอากาศ) เท่านั้น")
    sto_code = (req.route_code or "").strip()[:7]
    smn_code = (req.salesman_code or "").strip()[:7]
    hdr_whs = (req.warehouse or "").strip()[:3]
    if not hdr_whs:
        cand_whs = f"W{brn}"[:3]
        has_w_brn = db.execute(
            text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND TRIM("CNOCDE")=:w LIMIT 1'),
            {"w": cand_whs},
        ).scalar()
        hdr_whs = cand_whs if has_w_brn else "SLS"

    # Vehicle Purchase Request hook (CSORD# -> BIKOT5 '102', FSTSV1)
    csord_no = max(0, int(req.vehicle_request_no or 0))
    ot5_ser, ot5_sty, ot5_cn1, ot5_nt2 = "", "", "", ""
    if csord_no > 0:
        ot5 = db.execute(
            text("""
                SELECT TRIM(COALESCE("SEROT5", '')) AS ser, TRIM(COALESCE("STYOT5", '')) AS sty,
                       TRIM(COALESCE("CN1OT5", '')) AS cn1, TRIM(COALESCE("NT2OT5", '')) AS nt2
                FROM iszdta."BIKOT5"
                WHERE TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn
                  AND TRIM("DCDOT5") = '102' AND "ORDOT5" = :ord
                  AND COALESCE(TRIM("STSOT5"), 'A') != 'I'
                ORDER BY "YAROT5" DESC, "SEQOT5" ASC LIMIT 1
            """),
            {"cmp": cmp, "brn": brn, "ord": csord_no},
        ).mappings().first()
        if not ot5:
            raise HTTPException(status_code=400, detail=f"ไม่พบเลขที่ใบคำขอซื้อรถ {csord_no} ในระบบ")
        ot5_ser, ot5_sty, ot5_cn1, ot5_nt2 = ot5["ser"], ot5["sty"], ot5["cn1"], ot5["nt2"]

    hdr_ser = (req.chassis_no or ot5_ser or "").strip()[:20]
    if hdr_ser:
        has_sty = db.execute(
            text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser LIMIT 1'),
            {"ser": hdr_ser},
        ).scalar()
        if not has_sty:
            raise HTTPException(status_code=400, detail=f"ไม่พบเลขตัวถังรถยนต์ {hdr_ser} ในทะเบียนตัวถัง")
    vat_mode = (req.vat_status or "Y").strip().upper()[:1]
    if vat_mode not in ("Y", "I", "N"):
        vat_mode = "Y"
    has_vat = vat_mode in ("Y", "I")
    vat_flag = vat_mode
    vat_sv1 = "Y" if has_vat else "N"
    vat_type = "2" if (req.vat_type or "1").strip() == "2" else "1"
    va_rate_db = db.execute(
        text('SELECT "VA2CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'VA\' AND TRIM("CNOCDE") IN (\'5\', \'1\') AND "VA2CDE" > 0 ORDER BY "CNOCDE" DESC LIMIT 1')
    ).scalar()
    vat_rate = float(va_rate_db) if va_rate_db and float(va_rate_db) > 0 else 7.0
    vpc_int = int(round(vat_rate)) if has_vat else 0

    tot_fc = 0.0
    tot_thb = 0.0
    processed_lines: List[Dict[str, Any]] = []

    for idx, it in enumerate(req.items, start=1):
        prd = (it.product_code or "").strip()[:20]
        if not prd:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุรหัสสินค้าหรือรหัสทรัพย์สิน")
        sq1 = round(float(it.shipped_qty or 0.0), 2)
        sq2 = round(float(it.shipped_qty2 or 0.0), 2)
        if sq1 <= 0 and sq2 <= 0:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุจำนวนมากกว่า 0")
        up1 = _round2(float(it.unit_price or 0.0))
        up2 = round(float(it.unit_price2 or 0.0), 3)
        if up1 <= 0 and up2 <= 0:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุราคาต่อหน่วยมากกว่า 0")
        pdc = round(max(0.0, min(99.9, float(it.discount_pct or 0.0))), 1)

        pm_row = db.execute(
            text("""
                SELECT TRIM("ITNPM1") AS itn, COALESCE("CVTPM1", 0) AS cvt,
                       TRIM(COALESCE("STKPM1", 'N')) AS stk,
                       COALESCE("UC1PM1", 0) AS uc1, COALESCE("UC2PM1", 0) AS uc2,
                       TRIM(COALESCE("LOTPM1", '')) AS lot,
                       TRIM(COALESCE("WHSPM1", '')) AS def_whs,
                       TRIM(COALESCE("TN1PM1", '')) AS tnm
                FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :prd LIMIT 1
            """),
            {"prd": prd},
        ).mappings().first()

        is_asset_line = bool(it.is_asset) or (int(it.asset_serial or 0) > 0) or (not pm_row and prd.upper() != "KB-500")
        asset_meta: Optional[Dict[str, Any]] = None
        whs = (it.warehouse or hdr_whs or (pm_row["def_whs"] if pm_row else "") or "SLS").strip()[:3]
        col_val = (it.color_code or "").strip()[:4]
        ser_val = (it.serial_no or hdr_ser or "").strip()[:20]
        stk_flag = "N"
        uc1_val, uc2_val, lot_val = 0.0, 0.0, 0

        if is_asset_line:
            asset_meta = _apply_fixed_asset_disposal(
                db, cmp, brn, dep, doc_no_numeric, idx, sale_dt, idt_ymd, prd, int(it.asset_serial or 0), usr_id
            )
            ser_val = str(asset_meta["asset_serial"])
            rev_acc = _resolve_revenue_account(db, cmp, cno, prd, vat_type)
        else:
            if not pm_row and prd.upper() != "KB-500":
                raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ไม่พบรหัสสินค้า {prd} ในทะเบียนสินค้า")
            if col_val and not db.execute(
                text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'IC\' AND TRIM("CNOCDE")=:col LIMIT 1'),
                {"col": col_val},
            ).scalar():
                raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ไม่พบรหัสสี {col_val} ในระบบ")
            wcvt = int(pm_row["cvt"] or 0) if pm_row else 0
            eff_cvt = wcvt if wcvt > 1 else 1
            if wcvt > 1:
                req_u2 = int(round(sq1 * wcvt + sq2))
                sq1, sq2 = float(req_u2 // wcvt), float(req_u2 % wcvt)
                if up1 <= 0 and up2 > 0:
                    up1 = _round2(up2 * wcvt)
                elif up2 <= 0 and up1 > 0:
                    up2 = round(up1 / wcvt, 3)
            stk_flag = (pm_row["stk"] or "N") if pm_row else "N"
            uc1_val = float(pm_row["uc1"] or 0.0) if pm_row else 0.0
            uc2_val = float(pm_row["uc2"] or 0.0) if pm_row else 0.0
            lot_val = int(pm_row["lot"]) if (pm_row and str(pm_row["lot"] or "").isdigit()) else 0

            wh_ok = db.execute(
                text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM("CNOCDE") = :wh'),
                {"wh": whs},
            ).scalar() or 0
            if wh_ok == 0:
                fallback_wh = db.execute(text('SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' LIMIT 1')).scalar()
                if stk_flag == "Y":
                    raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ไม่พบรหัสคลังสินค้า {whs} ในระบบ")
                whs = (fallback_wh or whs)[:3]

            im1_row = db.execute(
                text("""
                    SELECT "COLIM1", "SERIM1", "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
                    FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                      AND TRIM(COALESCE("COLIM1", '')) = :col
                      AND TRIM(COALESCE("SERIM1", '')) = :ser
                      AND TRIM("WHSIM1") = :whs
                    LIMIT 1 FOR UPDATE
                """),
                {"cmp": cmp, "prd": prd, "col": col_val, "ser": ser_val, "whs": whs},
            ).mappings().first()
            if not im1_row and ser_val:
                im1_row = db.execute(
                    text("""
                        SELECT "COLIM1", "SERIM1", "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
                        FROM iszdta."BIKIM1"
                        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                          AND TRIM(COALESCE("COLIM1", '')) = :col
                          AND TRIM(COALESCE("SERIM1", '')) = ''
                          AND TRIM("WHSIM1") = :whs
                        LIMIT 1 FOR UPDATE
                    """),
                    {"cmp": cmp, "prd": prd, "col": col_val, "whs": whs},
                ).mappings().first()

            if stk_flag == "Y":
                if not im1_row:
                    raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ไม่พบยอดสต็อกของสินค้า {prd} ในคลัง {whs}")
                im_q1 = float(im1_row["QT1IM1"] or 0.0)
                im_q2 = float(im1_row["QT2IM1"] or 0.0)
                im_base = im_q1 * eff_cvt + im_q2 if wcvt > 1 else im_q1
                req_base = sq1 * eff_cvt + sq2 if wcvt > 1 else sq1
                if req_base > im_base:
                    raise HTTPException(
                        status_code=400,
                        detail=f"รายการที่ {idx}: สต็อกสินค้า {prd} ในคลัง {whs} ไม่เพียงพอ (คงเหลือ {im_q1:g} ต้องการตัด {sq1:g})",
                    )
                if ser_val:
                    so_res = db.execute(
                        text("""
                            SELECT "ORDOM1", TRIM(COALESCE("CNOOM1", '')) AS cno, COALESCE("BO1OM1", 0) AS bo1
                            FROM iszdta."BIKOM1"
                            WHERE TRIM("CMPOM1") = :cmp
                              AND TRIM(COALESCE("SEROM1", '')) = :ser
                              AND COALESCE(TRIM("STSOM1"), 'A') NOT IN ('I', 'C')
                              AND COALESCE(TRIM("PRCOM1"), 'U') != 'P'
                              AND (COALESCE("BO1OM1", 0) > 0 OR COALESCE("BO2OM1", 0) > 0)
                            ORDER BY "ORDOM1" DESC LIMIT 1
                        """),
                        {"cmp": cmp, "ser": ser_val},
                    ).mappings().first()
                    if so_res:
                        ord_str = str(int(so_res["ORDOM1"])).zfill(6)
                        cno_r = so_res["cno"]
                        raise HTTPException(
                            status_code=400,
                            detail=f"รายการที่ {idx}: เลขตัวถัง {ser_val} ถูกจองค้างส่งอยู่ในใบสั่งขายเลขที่ {ord_str} (ลูกหนี้ {cno_r}) ไม่สามารถตัดสต็อกแบบไม่อ้างใบสั่งขายได้",
                        )
                    if csord_no == 0:
                        ot5_res = db.execute(
                            text("""
                                SELECT "ORDOT5", TRIM(COALESCE("CNOOT5", '')) AS cno
                                FROM iszdta."BIKOT5"
                                WHERE TRIM("CMPOT5") = :cmp
                                  AND TRIM("DCDOT5") = '102'
                                  AND TRIM(COALESCE("SEROT5", '')) = :ser
                                  AND COALESCE(TRIM("STSOT5"), 'A') NOT IN ('I', 'C')
                                ORDER BY "ORDOT5" DESC LIMIT 1
                            """),
                            {"cmp": cmp, "ser": ser_val},
                        ).mappings().first()
                        if ot5_res:
                            ord5_str = str(int(ot5_res["ORDOT5"])).zfill(6)
                            raise HTTPException(
                                status_code=400,
                                detail=f"รายการที่ {idx}: เลขตัวถัง {ser_val} ถูกจองอยู่ในใบคำขอซื้อรถเลขที่ {ord5_str} ไม่สามารถตัดสต็อกแบบไม่อ้างอิงได้",
                            )
                else:
                    res_row = db.execute(
                        text("""
                            SELECT COALESCE(SUM("BO1OM1"), 0) AS bo1, COALESCE(SUM("BO2OM1"), 0) AS bo2
                            FROM iszdta."BIKOM1"
                            WHERE TRIM("CMPOM1") = :cmp
                              AND TRIM("PRDOM1") = :prd
                              AND TRIM(COALESCE("COLOM1", '')) = :col
                              AND TRIM(COALESCE("SEROM1", '')) = ''
                              AND TRIM("WHSOM1") = :whs
                              AND COALESCE(TRIM("STSOM1"), 'A') NOT IN ('I', 'C')
                              AND COALESCE(TRIM("PRCOM1"), 'U') != 'P'
                              AND (COALESCE("BO1OM1", 0) > 0 OR COALESCE("BO2OM1", 0) > 0)
                        """),
                        {"cmp": cmp, "prd": prd, "col": col_val, "whs": whs},
                    ).mappings().first()
                    res_q1 = float((res_row or {}).get("bo1") or 0.0)
                    res_q2 = float((res_row or {}).get("bo2") or 0.0)
                    res_base = res_q1 * eff_cvt + res_q2 if wcvt > 1 else res_q1
                    avail_base = max(0.0, im_base - res_base)
                    if req_base > avail_base:
                        avail_q1 = float(int(avail_base) // wcvt) if wcvt > 1 else round(avail_base, 2)
                        raise HTTPException(
                            status_code=400,
                            detail=f"รายการที่ {idx}: สต็อกสินค้า {prd} ในคลัง {whs} ไม่เพียงพอหลังหักยอดจองใบสั่งขาย (คงคลัง {im_q1:g}, จองค้างส่ง {res_q1:g}, พร้อมขาย {avail_q1:g}, ต้องการตัด {sq1:g})",
                        )
                im_c1 = float(im1_row["CT1IM1"] or 0.0)
                im_c2 = float(im1_row["CT2IM1"] or 0.0)
                if im_base > 0 and (im_c1 + im_c2) > 0:
                    uc2_calc = round((im_c1 + im_c2) / im_base, 3)
                    uc2_val = uc2_calc if wcvt > 1 else 0.0
                    uc1_val = _round2(uc2_calc * eff_cvt) if wcvt > 1 else _round2(im_c1 / im_q1)
                rem_base = im_base - req_base
                rq1 = float(int(rem_base) // wcvt) if wcvt > 1 else round(im_q1 - sq1, 2)
                rq2 = float(int(rem_base) % wcvt) if wcvt > 1 else round(im_q2 - sq2, 2)
                zero_all = 1 if (rem_base <= 0.0001 and rq2 <= 0.0001) else 0
                ct1_deduct = _round2(im_c1) if zero_all else _round2(sq1 * uc1_val)
                ct2_deduct = _round2(im_c2) if zero_all else _round2(sq2 * uc2_val)
                db.execute(
                    text("""
                        UPDATE iszdta."BIKIM1"
                        SET "QT1IM1" = :rq1,
                            "QT2IM1" = :rq2,
                            "CT1IM1" = CASE WHEN :zero_all = 1 THEN 0 ELSE GREATEST(0, COALESCE("CT1IM1", 0) - :ct1) END,
                            "CT2IM1" = CASE WHEN :zero_all = 1 THEN 0 ELSE GREATEST(0, COALESCE("CT2IM1", 0) - :ct2) END
                        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                          AND TRIM(COALESCE("COLIM1", '')) = :col
                          AND TRIM(COALESCE("SERIM1", '')) = :ser_m
                          AND TRIM("WHSIM1") = :whs
                    """),
                    {
                        "rq1": rq1, "rq2": rq2, "zero_all": zero_all,
                        "ct1": ct1_deduct, "ct2": ct2_deduct,
                        "cmp": cmp, "prd": prd,
                        "col": (im1_row["COLIM1"] or "").strip(),
                        "ser_m": (im1_row["SERIM1"] or "").strip(),
                        "whs": whs,
                    },
                )
            rev_acc = _resolve_revenue_account(db, cmp, cno, prd, vat_type)

        line_fc = _round2((sq1 * up1 + sq2 * up2) * (1.0 - pdc / 100.0))
        line_thb = _round2(line_fc * cyr)
        tot_fc = _round2(tot_fc + line_fc)
        tot_thb = _round2(tot_thb + line_thb)

        processed_lines.append({
            "seq": idx, "prd": prd, "col": col_val or None, "ser": ser_val or None,
            "whs": whs, "stk": stk_flag, "lot": lot_val,
            "sq1": sq1, "sq2": sq2, "up1": up1, "up2": up2,
            "uc1": uc1_val, "uc2": uc2_val, "pdc": pdc,
            "line_fc": line_fc, "line_thb": line_thb,
            "is_asset": is_asset_line, "asset_meta": asset_meta,
            "tnm": (asset_meta["desc1"] if asset_meta else (pm_row["tnm"] if pm_row else prd)),
            "line_desc1": (it.line_desc1 or "").strip()[:30],
            "line_desc2": (it.line_desc2 or "").strip()[:30],
            "line_desc3": (it.line_desc3 or "").strip()[:30],
            "rev_acc": rev_acc,
            "carton_from": int(it.carton_from or 0), "carton_to": int(it.carton_to or 0),
            "package_qty": int(it.package_qty or 0),
            "net_weight": float(it.net_weight or 0.0), "gross_weight": float(it.gross_weight or 0.0),
            "pack_qty1": float(it.pack_qty1 or 0.0), "pack_qty2": float(it.pack_qty2 or 0.0),
        })

    # Compute VAT & Net Total (CHKOM / SCRN08)
    if vat_mode == "I":
        net_thb = _round2(tot_thb)
        net_fc = _round2(tot_fc)
        if req.vat_override is not None and float(req.vat_override) >= 0:
            vat_thb = _round2(float(req.vat_override))
            vat_fc = _round2(vat_thb / cyr) if cyr > 0 else vat_thb
        else:
            vat_thb = _round2(net_thb * (vat_rate / (100.0 + vat_rate)))
            vat_fc = _round2(net_fc * (vat_rate / (100.0 + vat_rate)))
        base_thb = _round2(net_thb - vat_thb)
        base_fc = _round2(net_fc - vat_fc)
    elif vat_mode == "Y":
        base_thb = _round2(tot_thb)
        base_fc = _round2(tot_fc)
        if req.vat_override is not None and float(req.vat_override) >= 0:
            vat_thb = _round2(float(req.vat_override))
            vat_fc = _round2(vat_thb / cyr) if cyr > 0 else vat_thb
        else:
            vat_thb = _round2(base_thb * (vat_rate / 100.0))
            vat_fc = _round2(base_fc * (vat_rate / 100.0))
        net_thb = _round2(base_thb + vat_thb)
        net_fc = _round2(base_fc + vat_fc)
    else:
        base_thb = _round2(tot_thb)
        base_fc = _round2(tot_fc)
        vat_thb, vat_fc = 0.0, 0.0
        net_thb, net_fc = base_thb, base_fc
    dno_pad = str(doc_no_numeric).zfill(6)
    sv1_rno = f"406/{dno_pad}"

    marks = list(req.shipping_marks or [])
    while len(marks) < 10:
        marks.append("")
    r1_hdr = (req.remark1 or "").strip()[:30]
    r2_hdr = (req.remark2 or "").strip()[:30]
    r3_hdr = (req.remark3 or (f"งวด-{ot5_cn1}"[:30] if ot5_cn1 else "")).strip()[:30]
    s04_hdr = (marks[0] or ot5_nt2 or "").strip()[:30]

    geo = buyer["geo"]
    for ln in processed_lines:
        agp, asg, atp, arn, _ = ln["rev_acc"]
        has_pack = any(ln[k] > 0 for k in ("carton_from", "carton_to", "package_qty", "net_weight", "gross_weight"))
        s01_val = ln["line_desc1"] or r1_hdr or (ln["asset_meta"]["desc1"][:30] if ln["asset_meta"] else "")
        s02_val = ln["line_desc2"] or r2_hdr or (ln["asset_meta"]["desc2"][:30] if ln["asset_meta"] else "")
        s03_val = ln["line_desc3"] or r3_hdr

        db.execute(
            text("""
                INSERT INTO iszdta."BIKST3" (
                    "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", "SEQST3",
                    "IDTST3", "RCDST3", "RNOST3", "RSQST3", "RDTST3", "DEPST3", "CNOST3",
                    "REGST3", "AREST3", "SUBST3", "AMPST3", "CTPST3", "DTLST3",
                    "AGPST3", "ASGST3", "ATPST3", "ARNST3",
                    "INVST3", "IQTST3", "SPRST3", "SDTST3",
                    "STOST3", "SHPST3", "CRTST3", "CYTST3", "CYRST3",
                    "RFNST3", "RFDST3", "RFAST3", "VATST3", "VTEST3", "VPCST3", "VAMST3",
                    "S01ST3", "S02ST3", "S03ST3", "S04ST3", "S05ST3", "S06ST3",
                    "S07ST3", "S08ST3", "S09ST3", "S10ST3", "S11ST3",
                    "PRDST3", "COLST3", "SERST3", "SQ1ST3", "SQ2ST3", "BQ1ST3", "BQ2ST3",
                    "UP1ST3", "UP2ST3", "UC1ST3", "UC2ST3", "PDCST3",
                    "SASST3", "STKST3", "FURST3", "PRTST3", "MOVST3", "FWHST3",
                    "CNVST3", "CQTST3", "LOTST3"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
                    :idt, '', 0, 0, 0, :dep, :cno,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :agp, :asg, :atp, :arn,
                    :inv, 0, :spr, :sdt,
                    :sto, :shp, :crt, :cyt, :cyr,
                    :rfn, :idt, :rfa, :vat, :vte, :vpc, :vam,
                    :s01, :s02, :s03, :s04, :s05, :s06,
                    :s07, :s08, :s09, :s10, :s11,
                    :prd, :col, :ser, :sq1, :sq2, :bq1, :bq2,
                    :up1, :up2, :uc1, :uc2, :pdc,
                    'B', 'Y', '1', 'N', '21', :whs,
                    'N', :cqt, :lot
                )
            """),
            {
                "yar": gl_yy, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no_numeric, "seq": ln["seq"],
                "idt": idt_ymd, "dep": dep, "cno": cno,
                "reg": geo.get("reg") or None, "are": geo.get("are") or None,
                "sub": geo.get("sub") or None, "amp": geo.get("amp") or None,
                "ctp": geo.get("ctp") or None, "dtl": smn_code or None,
                "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "inv": dno_pad, "spr": spr_code, "sdt": sdt_ymd,
                "sto": sto_code or None, "shp": shp_cno, "crt": crt_days, "cyt": cyt, "cyr": cyr,
                "rfn": dno_pad, "rfa": min(9999999.99, ln["line_thb"]),
                "vat": vat_flag, "vte": vat_type, "vpc": vpc_int, "vam": min(9999999.99, vat_thb),
                "s01": s01_val or None, "s02": s02_val or None, "s03": s03_val or None,
                "s04": s04_hdr or None,
                "s05": (marks[1] or "").strip()[:30] or None, "s06": (marks[2] or "").strip()[:30] or None,
                "s07": (marks[3] or "").strip()[:30] or None, "s08": (marks[4] or "").strip()[:30] or None,
                "s09": (marks[5] or "").strip()[:30] or None, "s10": (marks[6] or "").strip()[:30] or None,
                "s11": (marks[7] or "").strip()[:30] or None,
                "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                "sq1": ln["sq1"], "sq2": ln["sq2"],
                "bq1": 0 if has_pack else ln["sq1"], "bq2": 0 if has_pack else ln["sq2"],
                "up1": ln["up1"], "up2": ln["up2"], "uc1": ln["uc1"], "uc2": ln["uc2"],
                "pdc": ln["pdc"], "whs": ln["whs"], "cqt": csord_no, "lot": ln["lot"],
            },
        )

        if has_pack:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKST4" (
                        "STSST4", "YARST4", "CMPST4", "BRNST4", "DCDST4", "DNOST4", "SEQST4",
                        "IDTST4", "RCDST4", "RNOST4", "RSQST4", "RDTST4",
                        "DEPST4", "CNOST4", "PRDST4", "COLST4", "SERST4",
                        "SQ1ST4", "SQ2ST4", "UP1ST4", "UP2ST4",
                        "CNFST4", "CNTST4", "PKGST4", "NWGST4", "GWGST4", "PQ1ST4", "PQ2ST4"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
                        :idt, :dcd, :dno, :seq, :idt,
                        :dep, :cno, :prd, :col, :ser,
                        :sq1, :sq2, :up1, :up2,
                        :cnf, :cnt, :pkg, :nwg, :gwg, :pq1, :pq2
                    )
                """),
                {
                    "yar": gl_yy, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no_numeric, "seq": ln["seq"],
                    "idt": idt_ymd, "dep": dep, "cno": cno,
                    "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                    "sq1": ln["sq1"], "sq2": ln["sq2"], "up1": ln["up1"], "up2": ln["up2"],
                    "cnf": max(0, min(9999999, ln["carton_from"])),
                    "cnt": max(0, min(9999999, ln["carton_to"])),
                    "pkg": max(0, min(999, ln["package_qty"])),
                    "nwg": round(min(999.99, max(0.0, ln["net_weight"])), 2),
                    "gwg": round(min(999.99, max(0.0, ln["gross_weight"])), 2),
                    "pq1": ln["pack_qty1"] if ln["pack_qty1"] > 0 else ln["sq1"],
                    "pq2": ln["pack_qty2"] if ln["pack_qty2"] > 0 else ln["sq2"],
                },
            )

        if ln["stk"] == "Y" and not ln["is_asset"]:
            ln_vat = _round2(ln["line_thb"] * (vat_rate / (100.0 + vat_rate))) if vat_mode == "I" else (_round2(ln["line_thb"] * (vat_rate / 100.0)) if vat_mode == "Y" else 0.0)
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIM2" (
                        "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                        "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                        "FWHIM2", "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2",
                        "AT1IM2", "UC1IM2", "UC2IM2", "UP1IM2", "UP2IM2", "ORDIM2", "CNOIM2"
                    ) VALUES (
                        'A', :cmp, :brn, :prd, :col, :ser,
                        :idt, '21', :dcd, :dno, :seq, :dep,
                        :whs, :sq1, :sq2, :ct1, :ct2,
                        :at1, :uc1, :uc2, :up1, :up2, 0, :cno
                    )
                """),
                {
                    "cmp": cmp, "brn": brn, "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                    "idt": idt_ymd, "dcd": dcd, "dno": doc_no_numeric, "seq": ln["seq"], "dep": dep,
                    "whs": ln["whs"], "sq1": ln["sq1"], "sq2": ln["sq2"],
                    "ct1": _round2(ln["sq1"] * ln["uc1"]), "ct2": _round2(ln["sq2"] * ln["uc2"]),
                    "at1": ln["line_thb"], "uc1": ln["uc1"], "uc2": ln["uc2"],
                    "up1": ln["up1"], "up2": ln["up2"], "cno": cno,
                },
            )
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIT1" (
                        "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1",
                        "RCDIT1", "RNOIT1", "RSQIT1", "IDTIT1", "DEPIT1",
                        "ITNIT1", "COLIT1", "SERIT1", "MOVIT1", "FWHIT1", "STKIT1",
                        "QT1IT1", "QT2IT1", "CYTIT1", "CYRIT1",
                        "CT1IT1", "CT2IT1", "AT1IT1", "AT2IT1", "UC1IT1", "UC2IT1",
                        "UP1IT1", "UP2IT1", "ORDIT1", "CNOIT1", "VATIT1", "VAMIT1", "VPCIT1"
                    ) VALUES (
                        'A', :cmp, :brn, :dcd, :dno, :seq,
                        '', 0, 0, :idt, :dep,
                        :prd, :col, :ser, '21', :whs, 'Y',
                        :sq1, :sq2, :cyt, :cyr,
                        :ct1, :ct2, :at1, :at2, :uc1, :uc2,
                        :up1, :up2, 0, :cno, :vat, :vam, :vpc
                    )
                """),
                {
                    "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no_numeric, "seq": ln["seq"],
                    "idt": idt_ymd, "dep": dep, "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                    "whs": ln["whs"], "sq1": ln["sq1"], "sq2": ln["sq2"], "cyt": cyt, "cyr": cyr,
                    "ct1": _round2(ln["sq1"] * ln["uc1"]), "ct2": _round2(ln["sq2"] * ln["uc2"]),
                    "at1": ln["line_thb"],
                    "at2": _round2(ln["sq2"] * ln["up2"] * (1.0 - ln["pdc"] / 100.0) * cyr),
                    "uc1": ln["uc1"], "uc2": ln["uc2"],
                    "up1": ln["up1"], "up2": ln["up2"], "cno": cno,
                    "vat": vat_flag, "vam": min(9999999.99, ln_vat), "vpc": vpc_int,
                },
            )

    # Upsert AR Open Item BIKAM1 (CHKAM: ORDAM1 = 0, INVAM1 = doc_no_numeric, SHPAM1 = shp_cno)
    first_ser = processed_lines[0]["ser"] or hdr_ser or None
    prc_am1 = "P" if net_thb == 0 else "U"
    db.execute(
        text("""
            INSERT INTO iszdta."BIKAM1" (
                "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "BRNAM1", "DEPAM1",
                "DCDAM1", "DNOAM1", "SEQAM1", "IDTAM1", "DDTAM1", "SDTAM1", "CPDAM1",
                "ATPAM1", "PRTAM1", "PRCAM1", "CYTAM1", "CYRAM1", "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1",
                "REGAM1", "AREAM1", "SUBAM1", "AMPAM1", "CTPAM1", "DTLAM1",
                "SHPAM1", "CRTAM1", "FLGAM1", "ORDAM1", "INVAM1", "ITPAM1", "SERAM1"
            ) VALUES (
                'A', :yar, :cno, :cmp, :brn, :dep,
                :dcd, :dno, 0, :idt, :ddt, :sdt, :idt,
                'D', 'Y', :prc, :cyt, :cyr, :acy, :acy, :amt, :amt,
                :reg, :are, :sub, :amp, :ctp, :dtl,
                :shp, :crt, 'Y', 0, :inv, :itp, :ser
            )
        """),
        {
            "yar": gl_yy, "cno": cno, "cmp": cmp, "brn": brn, "dep": dep,
            "dcd": dcd, "dno": dno_pad, "idt": idt_ymd, "ddt": due_ymd, "sdt": sdt_ymd,
            "prc": prc_am1, "cyt": cyt, "cyr": cyr, "acy": net_fc, "amt": net_thb,
            "reg": geo.get("reg") or None, "are": geo.get("are") or None,
            "sub": geo.get("sub") or None, "amp": geo.get("amp") or None,
            "ctp": geo.get("ctp") or None, "dtl": smn_code or None,
            "shp": shp_cno, "crt": crt_days, "inv": doc_no_numeric, "itp": vat_type, "ser": first_ser,
        },
    )
    _sync_bikam3_minam3(db, cno, cmp, dep, geo, crt_days, base_thb, is_cash=(pty == "S" or crt_days == 0))

    # Sales Tax Register BIKSV1 (CHKAM: RCDSV1 = dcd ('111'/'112'), RDCSV1 = '406', RSESV1 = 3 if VAT else 1)
    rcd_sv1 = dcd
    rse_sv1 = 3 if has_vat else 1
    rev0_agp, rev0_asg, rev0_atp, rev0_arn, rev0_nm = processed_lines[0]["rev_acc"]
    bt_geo = bill_to["geo"]
    db.execute(
        text("""
            INSERT INTO iszdta."BIKSV1" (
                "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1", "SBNSV1",
                "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "SERSV1", "CNOSV1", "SHPSV1",
                "REGSV1", "ARESV1", "SUBSV1", "AMPSV1", "CTPSV1",
                "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1",
                "SDTSV1", "CRTSV1", "TTPSV1", "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
                "PRDSV1", "CYTSV1", "CYRSV1", "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                "VATSV1", "VTESV1", "VPCSV1", "VAMSV1", "VUPSV1", "PRTSV1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dep, :sbn,
                :rcd, :rno, 1, :idt, :ser, :cno, :shpto,
                :reg, :are, :sub, :amp, :ctp,
                :agp, :asg, :atp, :arn, :tnm,
                :sdt, :crt, 'C', '406', :rdn, :rse, :idt, :ddt,
                :prd, :cyt, :cyr, :ac1, 0, :at1, 0,
                :vat, :vte, :vpc, :vam, 'N', 'N'
            )
        """),
        {
            "yar": gl_yy, "cmp": cmp, "brn": brn, "dep": dep, "sbn": brn,
            "rcd": rcd_sv1, "rno": sv1_rno, "idt": idt_ymd, "ser": first_ser, "cno": cno, "shpto": sto_code or None,
            "reg": bt_geo.get("reg") or None, "are": bt_geo.get("are") or None,
            "sub": bt_geo.get("sub") or None, "amp": bt_geo.get("amp") or None,
            "ctp": bt_geo.get("ctp") or None,
            "agp": rev0_agp, "asg": rev0_asg, "atp": rev0_atp, "arn": rev0_arn,
            "tnm": (rev0_nm or bill_to["name"] or shp_cno)[:40],
            "sdt": sdt_ymd, "crt": crt_days, "rdn": doc_no_numeric, "rse": rse_sv1, "ddt": due_ymd,
            "prd": processed_lines[0]["prd"][:20], "cyt": cyt, "cyr": cyr, "ac1": base_fc, "at1": base_thb,
            "vat": vat_sv1, "vte": "5" if has_vat else None,
            "vpc": vpc_int, "vam": min(9999999.99, vat_thb),
        },
    )

    # Double-Entry GL Journal GSKGT1 & GSKGMM (DCD = '406': UP1GT1 normal + UP2GT1 asset disposal)
    now_dt = datetime.datetime.now()
    udt_6, tim_6 = int(now_dt.strftime("%y%m%d")), int(now_dt.strftime("%H%M%S"))
    pfx_gl = f"{brn}{dep}"[:6]
    nar_parts = [p for p in (r1_hdr, r2_hdr, r3_hdr, ot5_sty, ot5_ser) if p]
    nar_60 = (" ".join(nar_parts) or processed_lines[0]["tnm"] or f"ขายสินค้าตามใบกำกับ {dno_pad}")[:60]

    has_any_asset = any(ln["is_asset"] for ln in processed_lines)
    gl_entries: List[Tuple[str, str, str, str, str, float, str, str]] = []

    if has_any_asset:
        dr_agp, dr_asg, dr_atp, dr_arn, _ = _resolve_asset_proceeds_account(db, cmp, brn, cno)
    else:
        dr_agp, dr_asg, dr_atp, dr_arn, _ = _resolve_ar_account(db, cmp, cno)
    gl_entries.append((dr_agp, dr_asg, dr_atp, dr_arn, "D", net_thb, "N", "N"))

    rev_buckets: Dict[Tuple[str, str, str, str], float] = {}
    non_asset_lines = [ln for ln in processed_lines if not (ln["is_asset"] and ln["asset_meta"])]
    non_asset_gross = _round2(sum(ln["line_thb"] for ln in non_asset_lines))
    non_asset_base = _round2(base_thb - sum(ln["line_thb"] for ln in processed_lines if ln["is_asset"] and ln["asset_meta"])) if vat_mode == "I" else non_asset_gross
    alloc_rev = 0.0
    non_asset_seen = 0
    for ln in processed_lines:
        if ln["is_asset"] and ln["asset_meta"]:
            am = ln["asset_meta"]
            cst_a = _round2(am["cost_amount"])
            dep_a = _round2(am["accum_depr"])
            proc_a = _round2(ln["line_thb"])
            diff_a = _round2(proc_a + dep_a - cst_a)
            if dep_a > 0:
                a_agp, a_asg, a_atp, a_arn = _split_acc7("240800 ", "240800 ")
                gl_entries.append((a_agp, a_asg, a_atp, a_arn, "D", dep_a, "N", "N"))
            if diff_a < 0:
                l_agp, l_asg, l_atp, l_arn = _split_acc7("960700 ", "960700 ")
                gl_entries.append((l_agp, l_asg, l_atp, l_arn, "D", abs(diff_a), "N", "N"))
            elif diff_a > 0:
                g_agp, g_asg, g_atp, g_arn = _split_acc7("860700 ", "860700 ")
                gl_entries.append((g_agp, g_asg, g_atp, g_arn, "C", diff_a, "N", "N"))
            if cst_a > 0:
                c_agp, c_asg, c_atp, c_arn = _split_acc7("240000 ", "240000 ")
                gl_entries.append((c_agp, c_asg, c_atp, c_arn, "C", cst_a, "N", "N"))
        else:
            non_asset_seen += 1
            key4 = ln["rev_acc"][:4]
            if vat_mode == "I" and non_asset_gross > 0:
                if non_asset_seen == len(non_asset_lines):
                    ln_rev = _round2(max(0.0, non_asset_base - alloc_rev))
                else:
                    ln_rev = _round2(ln["line_thb"] * (non_asset_base / non_asset_gross))
                    alloc_rev = _round2(alloc_rev + ln_rev)
            else:
                ln_rev = ln["line_thb"]
            rev_buckets[key4] = _round2(rev_buckets.get(key4, 0.0) + ln_rev)

    for (ragp, rasg, ratp, rarn), ramt in rev_buckets.items():
        if ramt > 0:
            gl_entries.append((ragp, rasg, ratp, rarn, "C", ramt, "N", "N"))

    if has_vat and vat_thb > 0:
        vagp, vasg, vatp, varn, _ = _resolve_vat_account(db, cmp, vat_type)
        gl_entries.append((vagp, vasg, vatp, varn, "C", vat_thb, "Y", "2"))

    for g_seq, (gagp, gasg, gatp, garn, gdcr, gamt, gvat, glnk) in enumerate(gl_entries, start=1):
        gp = {
            "yar": gl_yy, "cmp": cmp, "brn": brn, "prd": gl_mm,
            "dno": doc_no_numeric, "seq": g_seq, "ddt": idt_ymd,
            "nar": nar_60, "rvc": cno, "chq": shp_cno, "rcd": dcd, "rno": dno_pad,
            "rsq": g_seq, "rdt": idt_ymd, "pfx": pfx_gl,
            "agp": gagp, "asg": gasg, "atp": gatp, "arn": garn,
            "dcr": gdcr, "amt": _round2(gamt), "vat": gvat, "lnk": glnk,
            "usr": usr_id[:10], "udt": udt_6, "tim": tim_6,
        }
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
                    "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "CHQGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
                    "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
                    "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd, '406', :dno, :seq,
                    0, :ddt, :nar, :rvc, :chq, :rcd, :rno, :rsq, :rdt,
                    :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                    :vat, :lnk, :usr, :udt, :tim
                )
            """),
            gp,
        )
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
                    "BATGMM", "DDTGMM", "NARGMM", "RVCGMM", "CHQGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
                    "PFXGMM", "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM",
                    "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd, '406', :dno, :seq,
                    0, :ddt, :nar, :rvc, :chq, :rcd, :rno, :rsq, :rdt,
                    :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                    :vat, :lnk, :usr, :udt, :tim
                )
            """),
            gp,
        )

    return {
        "doc_no": dno_pad,
        "doc_no_numeric": doc_no_numeric,
        "doc_type": dcd,
        "subtotal": base_thb,
        "vat_amount": vat_thb,
        "total_amount": net_thb,
    }


def create_arm140_invoice(db: Session, req: Arm140SaveRequest, user_id: str = "OPUSER") -> Dict[str, Any]:
    """Create a new non-SO Delivery / Tax Invoice (ARM140)."""
    try:
        cmp = (req.company_code or "99").strip()[:2]
        brn = (req.branch_code or "00").strip()[:2]
        dcd = (req.doc_type or "112").strip()[:3]
        _check_user_branch_permission(db, cmp, brn, user_id)
        idt_ymd, sale_dt = _parse_dmy_to_ymd_and_date(req.invoice_date, "วันที่ใบกำกับภาษี")
        gl_mm, gl_yy = _validate_period_and_cutoff(db, req.gl_period, idt_ymd, dcd)
        doc_no_num = _allocate_arm140_doc_no(db, cmp, brn, dcd, gl_yy, gl_mm)
        res = _write_arm140_records(db, req, doc_no_num, idt_ymd, sale_dt, gl_mm, gl_yy, user_id)
        db.commit()
        return {"status": "success", "message": f"บันทึกเอกสารเลขที่ {res['doc_no']} เรียบร้อยแล้ว", **res}
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        first_line = str(getattr(exc, "orig", exc)).splitlines()[0][:240]
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกเอกสารได้ เนื่องจากข้อผิดพลาดของฐานข้อมูล: {first_line}")


def update_arm140_invoice(db: Session, doc_no_str: str, req: Arm140SaveRequest, user_id: str = "OPUSER") -> Dict[str, Any]:
    """Update an existing non-SO Delivery / Tax Invoice (ARM140)."""
    try:
        digits = "".join(filter(str.isdigit, str(doc_no_str)))
        if not digits:
            raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
        dno_num = int(digits)
        cmp_v = (req.company_code or "99").strip()[:2]
        brn_v = (req.branch_code or "00").strip()[:2]
        req_dcd = (req.doc_type or "").strip()[:3]
        dcd_flt = req_dcd if req_dcd in ("111", "112") else None
        st3_cur = db.execute(
            text("""
                SELECT "DCDST3", "IDTST3", "STSST3", "RNOST3", "YARST3",
                       TRIM("CMPST3") AS cmp, TRIM("BRNST3") AS brn, TRIM(COALESCE("CNOST3", '')) AS cno
                FROM iszdta."BIKST3"
                WHERE TRIM("DCDST3") IN ('112', '111') AND "DNOST3" = :dno
                  AND COALESCE("RNOST3", 0) = 0
                  AND (CAST(:dcd AS TEXT) IS NULL OR TRIM("DCDST3") = CAST(:dcd AS TEXT))
                  AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPST3") = CAST(:cmp AS TEXT))
                  AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNST3") = CAST(:brn AS TEXT))
                ORDER BY CASE WHEN COALESCE(TRIM("STSST3"), 'A') != 'I' THEN 0 ELSE 1 END,
                         "YARST3" DESC, "SEQST3" ASC
                LIMIT 1 FOR UPDATE
            """),
            {"dno": dno_num, "dcd": dcd_flt, "cmp": cmp_v or None, "brn": brn_v or None},
        ).mappings().first()
        if not st3_cur:
            raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารไม่อ้างอิงใบสั่งซื้อเลขที่ {str(dno_num).zfill(6)}")
        cur_dcd = (st3_cur["DCDST3"] or "112").strip()
        cur_cmp, cur_brn, cur_yar = st3_cur["cmp"], st3_cur["brn"], int(st3_cur["YARST3"] or 0)
        cur_cno, cur_idt = st3_cur["cno"], int(st3_cur["IDTST3"] or 0)
        ok, reason = _check_arm140_editable(db, dno_num, cur_dcd, cur_cmp, cur_brn, cur_yar, cur_cno, cur_idt)
        if not ok:
            raise HTTPException(status_code=400, detail=reason)

        idt_ymd, sale_dt = _parse_dmy_to_ymd_and_date(req.invoice_date, "วันที่ใบกำกับภาษี")
        gl_mm, gl_yy = _validate_period_and_cutoff(db, req.gl_period, idt_ymd, cur_dcd)
        cur_s = str(int(st3_cur["IDTST3"] or idt_ymd)).zfill(6)
        if int(cur_s[2:4]) != gl_mm or int(cur_s[0:2]) != gl_yy:
            raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนวันที่ข้ามงวดเดือนของเลขที่เอกสารเดิมได้")

        req.doc_type = cur_dcd
        _reverse_arm140_effects(db, dno_num, cur_dcd, delete_rows=True, company_code=cur_cmp, branch_code=cur_brn, year_yy=cur_yar)
        res = _write_arm140_records(db, req, dno_num, idt_ymd, sale_dt, gl_mm, gl_yy, user_id)
        db.commit()
        return {"status": "success", "message": f"แก้ไขเอกสารเลขที่ {res['doc_no']} เรียบร้อยแล้ว", **res}
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        first_line = str(getattr(exc, "orig", exc)).splitlines()[0][:240]
        raise HTTPException(status_code=500, detail=f"ไม่สามารถแก้ไขเอกสารได้ เนื่องจากข้อผิดพลาดของฐานข้อมูล: {first_line}")


def cancel_arm140_invoice(
    db: Session, doc_no_str: str, doc_type: Optional[str] = None,
    company_code: Optional[str] = None, branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    """Cancel an existing non-SO Delivery / Tax Invoice (ARM140 CHKORD — F21)."""
    digits = "".join(filter(str.isdigit, str(doc_no_str)))
    if not digits:
        raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
    dno_num = int(digits)
    st3_cur = db.execute(
        text("""
            SELECT "DCDST3", "IDTST3", "STSST3", "RNOST3", "YARST3",
                   TRIM("CMPST3") AS cmp, TRIM("BRNST3") AS brn, TRIM(COALESCE("CNOST3", '')) AS cno
            FROM iszdta."BIKST3"
            WHERE (CAST(:dcd AS TEXT) IS NULL OR TRIM("DCDST3") = CAST(:dcd AS TEXT))
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPST3") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNST3") = CAST(:brn AS TEXT))
              AND TRIM("DCDST3") IN ('112', '111') AND "DNOST3" = :dno
              AND COALESCE("RNOST3", 0) = 0
            ORDER BY CASE WHEN COALESCE(TRIM("STSST3"), 'A') != 'I' THEN 0 ELSE 1 END,
                     "YARST3" DESC, "SEQST3" ASC
            LIMIT 1 FOR UPDATE
        """),
        {"dcd": (doc_type or "").strip() or None, "cmp": (company_code or "").strip() or None, "brn": (branch_code or "").strip() or None, "dno": dno_num},
    ).mappings().first()
    if not st3_cur:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {str(dno_num).zfill(6)}")
    cur_dcd = (st3_cur["DCDST3"] or "112").strip()
    cur_cmp, cur_brn, cur_yar = st3_cur["cmp"], st3_cur["brn"], int(st3_cur["YARST3"] or 0)
    cur_cno, cur_idt = st3_cur["cno"], int(st3_cur["IDTST3"] or 0)
    if (st3_cur["STSST3"] or "A").strip() in ("I", "C"):
        raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {str(dno_num).zfill(6)} ถูกยกเลิกไปแล้ว")

    _validate_period_and_cutoff(db, None, int(st3_cur["IDTST3"]), cur_dcd)
    ok, reason = _check_arm140_editable(db, dno_num, cur_dcd, cur_cmp, cur_brn, cur_yar, cur_cno, cur_idt)
    if not ok:
        raise HTTPException(status_code=400, detail=reason)

    _reverse_arm140_effects(db, dno_num, cur_dcd, delete_rows=False, company_code=cur_cmp, branch_code=cur_brn, year_yy=cur_yar)
    db.commit()
    dno_pad = str(dno_num).zfill(6)
    return {"status": "success", "doc_no": dno_pad, "message": f"ยกเลิกเอกสารเลขที่ {dno_pad} และคืนยอดสต็อก/ทรัพย์สินเรียบร้อยแล้ว"}


def reprint_arm140_invoice(
    db: Session, doc_no_str: str, user_id: str = "OPUSER",
    doc_type: Optional[str] = None, company_code: Optional[str] = None, branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    """AS/400 ARM140 WRUSPP / SUBRPT / RGNSPP + ARR140: Record print queue BIKSPP & mark PRTST3='Y'."""
    digits = "".join(filter(str.isdigit, str(doc_no_str)))
    if not digits:
        raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
    dno_num = int(digits)
    dno_pad = str(dno_num).zfill(6)
    st3 = db.execute(
        text("""
            SELECT TRIM("CMPST3") AS cmp, TRIM("BRNST3") AS brn, TRIM("DCDST3") AS dcd,
                   "YARST3" AS yar, TRIM(COALESCE("CNOST3", '')) AS cno
            FROM iszdta."BIKST3"
            WHERE (CAST(:dcd AS TEXT) IS NULL OR TRIM("DCDST3") = CAST(:dcd AS TEXT))
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM("CMPST3") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM("BRNST3") = CAST(:brn AS TEXT))
              AND TRIM("DCDST3") IN ('112', '111') AND "DNOST3" = :dno AND COALESCE("RNOST3", 0) = 0
            ORDER BY CASE WHEN COALESCE(TRIM("STSST3"), 'A') != 'I' THEN 0 ELSE 1 END, "YARST3" DESC
            LIMIT 1
        """),
        {"dcd": (doc_type or "").strip() or None, "cmp": (company_code or "").strip() or None, "brn": (branch_code or "").strip() or None, "dno": dno_num},
    ).mappings().first()
    if not st3:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {dno_pad}")

    now_dt = datetime.datetime.now()
    dte_6, tim_6 = int(now_dt.strftime("%y%m%d")), int(now_dt.strftime("%H%M%S"))
    db.execute(
        text('DELETE FROM iszdta."BIKSPP" WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn AND TRIM("DCDSPP") = :dcd AND "ORDSPP" = :ord'),
        {"cmp": st3["cmp"], "brn": st3["brn"], "dcd": st3["dcd"], "ord": dno_num},
    )
    db.execute(
        text('INSERT INTO iszdta."BIKSPP" ("CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP") VALUES (:cmp, :brn, :dcd, :ord, :dte, :tim, :usr, \'P\')'),
        {"cmp": st3["cmp"], "brn": st3["brn"], "dcd": st3["dcd"], "ord": dno_num, "dte": dte_6, "tim": tim_6, "usr": user_id[:10]},
    )
    db.execute(
        text('UPDATE iszdta."BIKST3" SET "PRTST3" = \'Y\' WHERE TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND "YARST3"=:yar AND TRIM("DCDST3")=:dcd AND "DNOST3"=:dno'),
        {"cmp": st3["cmp"], "brn": st3["brn"], "yar": st3["yar"], "dcd": st3["dcd"], "dno": dno_num},
    )
    db.execute(
        text("""
            UPDATE iszdta."BIKSV1" SET "PRTSV1" = 'Y'
            WHERE TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND "YARSV1"=:yar
              AND TRIM("RNOSV1")=:rno AND TRIM("CNOSV1")=:cno
              AND COALESCE(TRIM("STSSV1"), 'A') != 'I'
        """),
        {"cmp": st3["cmp"], "brn": st3["brn"], "yar": st3["yar"], "rno": f"406/{dno_pad}", "cno": st3["cno"]},
    )
    db.commit()
    return {"status": "success", "doc_no": dno_pad, "printed": True}


def list_arm140_invoices(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    department_code: Optional[str] = None,
    doc_type: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    payment_status: Optional[str] = None,
    status: Optional[str] = None,
    gl_period: Optional[str] = None,
    include_cancelled: bool = True,
    q: Optional[str] = None,
    limit: int = 500,
) -> Dict[str, Any]:
    """List non-SO Delivery / Tax Invoices (ARM140: BIKST3 DCD IN ('112','111'), RNOST3 = 0, not in BIKOM2)."""
    params: Dict[str, Any] = {"lim": max(1, min(1000, limit))}
    where = [
        'TRIM(s."DCDST3") IN (\'112\', \'111\')',
        'COALESCE(s."RNOST3", 0) = 0',
        's."SEQST3" > 0',
        'NOT EXISTS (SELECT 1 FROM iszdta."BIKOM2" o WHERE TRIM(o."DCDOM2") = TRIM(s."DCDST3") AND o."DNOOM2" = s."DNOST3" AND COALESCE(o."RNOOM2", 0) > 0)',
    ]
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        where.append('TRIM(s."CMPST3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        where.append('TRIM(s."BRNST3") = :brn')
        params["brn"] = branch_code.strip()
    if department_code and department_code.strip() and department_code.strip() != "ALL":
        where.append('TRIM(s."DEPST3") = :dep')
        params["dep"] = department_code.strip()
    if doc_type and doc_type.strip() and doc_type.strip() != "ALL":
        where.append('TRIM(s."DCDST3") = :dcd')
        params["dcd"] = doc_type.strip()
    if status and status.strip() in ("A", "I"):
        if status.strip() == "A":
            where.append('COALESCE(TRIM(s."STSST3"), \'A\') != \'I\'')
        else:
            where.append('COALESCE(TRIM(s."STSST3"), \'A\') = \'I\'')
    elif not include_cancelled:
        where.append('COALESCE(TRIM(s."STSST3"), \'A\') != \'I\'')
    if gl_period and gl_period.strip():
        raw_p = gl_period.strip().replace("-", "/")
        p_parts = raw_p.split("/") if "/" in raw_p else ([raw_p[:2], raw_p[2:4]] if len(raw_p) == 4 and raw_p.isdigit() else [])
        if len(p_parts) != 2 or not p_parts[0].isdigit() or not p_parts[1].isdigit():
            raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
        pmm, pyy = int(p_parts[0]), int(p_parts[1][-2:])
        if pmm < 1 or pmm > 12:
            raise HTTPException(status_code=400, detail="เดือนในงวดบัญชีต้องอยู่ระหว่าง 01 ถึง 12")
        where.append('s."IDTST3" BETWEEN :pf AND :pt')
        params["pf"] = int(f"{pyy:02d}{pmm:02d}01")
        params["pt"] = int(f"{pyy:02d}{pmm:02d}31")
    if date_from and date_from.strip():
        ymd_f, _ = _parse_dmy_to_ymd_and_date(date_from, "วันที่เริ่มต้น")
        where.append('s."IDTST3" >= :df')
        params["df"] = ymd_f
    if date_to and date_to.strip():
        ymd_t, _ = _parse_dmy_to_ymd_and_date(date_to, "วันที่สิ้นสุด")
        where.append('s."IDTST3" <= :dt')
        params["dt"] = ymd_t

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(s."DCDST3") AS doc_type,
                s."DNOST3" AS dno_num,
                MAX(s."YARST3") AS yar,
                MAX(TRIM(s."CMPST3")) AS cmp,
                MAX(TRIM(s."BRNST3")) AS brn,
                MAX(TRIM(s."DEPST3")) AS dep,
                MAX(s."IDTST3") AS idt,
                MAX(s."SDTST3") AS sdt,
                MAX(TRIM(COALESCE(s."STSST3", 'A'))) AS sts,
                MAX(TRIM(COALESCE(s."CNOST3", ''))) AS cno,
                MAX(TRIM(COALESCE(s."SHPST3", ''))) AS shp_cno,
                MAX(TRIM(COALESCE(s."VATST3", 'Y'))) AS vat_flag,
                MAX(TRIM(COALESCE(s."VTEST3", '1'))) AS vat_type,
                MAX(COALESCE(s."CRTST3", 0)) AS crt,
                MAX(COALESCE(s."CQTST3", 0)) AS csord,
                MAX(TRIM(COALESCE(s."PRTST3", 'N'))) AS prt,
                MAX(TRIM(COALESCE(s."S01ST3", ''))) AS s01,
                MAX(TRIM(COALESCE(s."S03ST3", ''))) AS s03,
                COUNT(*) AS line_cnt,
                SUM(ROUND(CAST((COALESCE(s."SQ1ST3",0)*COALESCE(s."UP1ST3",0) + COALESCE(s."SQ2ST3",0)*COALESCE(s."UP2ST3",0)) * (1.0 - COALESCE(s."PDCST3",0)/100.0) * COALESCE(NULLIF(s."CYRST3",0),1.0) AS NUMERIC), 2)) AS sub_thb,
                MAX(COALESCE(s."VAMST3", 0)) AS vam_hdr
            FROM iszdta."BIKST3" s
            WHERE {' AND '.join(where)}
            GROUP BY TRIM(s."CMPST3"), TRIM(s."BRNST3"), s."YARST3", TRIM(s."DCDST3"), s."DNOST3"
            ORDER BY MAX(s."IDTST3") DESC, s."DNOST3" DESC
            LIMIT :lim
        """),
        params,
    ).mappings().fetchall()

    records: List[Dict[str, Any]] = []
    for r in rows:
        dno_num = int(r["dno_num"] or 0)
        dno_pad = str(dno_num).zfill(6)
        dcd, r_cmp, r_brn, r_yar = r["doc_type"], r["cmp"], r["brn"], int(r["yar"] or 0)
        am1 = db.execute(
            text("""
                SELECT "AMTAM1", "BALAM1", "STSAM1", "DDTAM1"
                FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn AND "YARAM1" = :yar AND TRIM("DCDAM1") = :dcd
                  AND (TRIM("DNOAM1") = :s OR LPAD(TRIM("DNOAM1"), 6, '0') = :p OR "INVAM1" = :n)
                LIMIT 1
            """),
            {"cmp": r_cmp, "brn": r_brn, "yar": r_yar, "dcd": dcd, "s": str(dno_num), "p": dno_pad, "n": dno_num},
        ).mappings().first()
        sv1_vam = db.execute(
            text("""
                SELECT "VAMSV1" FROM iszdta."BIKSV1"
                WHERE TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND "YARSV1"=:yar
                  AND TRIM("RNOSV1")=:rno AND TRIM("CNOSV1")=:cno
                  AND ((:is_cancel = 1 AND COALESCE(TRIM("STSSV1"), 'A') = 'I')
                       OR (:is_cancel = 0 AND COALESCE(TRIM("STSSV1"), 'A') != 'I'))
                ORDER BY CASE WHEN TRIM("RCDSV1") = :dcd THEN 0 ELSE 1 END,
                         CASE WHEN TRIM(COALESCE("RDCSV1", '')) = '406' THEN 0 ELSE 1 END,
                         CASE WHEN "RDVSV1" = :idt THEN 0 ELSE 1 END
                LIMIT 1
            """),
            {
                "cmp": r_cmp, "brn": r_brn, "yar": r_yar, "rno": f"406/{dno_pad}",
                "cno": r["cno"], "dcd": dcd, "idt": int(r["idt"] or 0),
                "is_cancel": 1 if r["sts"] == "I" else 0,
            },
        ).scalar()

        raw_sub = _round2(float(r["sub_thb"] or 0.0))
        vf_row = (r["vat_flag"] or "Y").strip().upper()
        if vf_row == "I":
            vat_amt = _round2(float(sv1_vam if sv1_vam is not None else (r["vam_hdr"] or _round2(raw_sub * 7.0 / 107.0))))
            net = _round2(float(am1["AMTAM1"]) if am1 and am1["AMTAM1"] is not None else raw_sub)
            sub = _round2(net - vat_amt)
        elif vf_row == "Y":
            sub = raw_sub
            vat_amt = _round2(float(sv1_vam if sv1_vam is not None else (r["vam_hdr"] or 0.0)))
            net = _round2(float(am1["AMTAM1"]) if am1 and am1["AMTAM1"] is not None else (sub + vat_amt))
        else:
            sub = raw_sub
            vat_amt = 0.0
            net = _round2(float(am1["AMTAM1"]) if am1 and am1["AMTAM1"] is not None else sub)
        bal = _round2(float(am1["BALAM1"]) if am1 and am1["BALAM1"] is not None else (0.0 if r["sts"] == "I" else net))

        buyer_prof = _resolve_buyer_profile(db, r["cmp"], "1" if r["cno"].startswith("1") and len(r["cno"]) == 7 else "2", r["cno"], strict=False)
        is_paid = (r["sts"] != "I") and (net > 0) and (bal <= 0.01)
        is_partial = (r["sts"] != "I") and (bal > 0.01) and (abs(net - bal) >= 0.01)
        pay_state = "CANCELLED" if r["sts"] == "I" else ("PAID" if is_paid else ("PARTIAL" if is_partial else "UNPAID"))

        if payment_status and payment_status.strip() not in ("", "ALL"):
            if payment_status.strip() != pay_state:
                continue

        ok_edit, lock_reason = (False, "เอกสารถูกยกเลิกไปแล้ว") if r["sts"] == "I" else _check_arm140_editable(db, dno_num, dcd, r_cmp, r_brn, r_yar, r["cno"], int(r["idt"] or 0))
        rec = {
            "doc_no": dno_pad,
            "doc_no_numeric": dno_num,
            "doc_type": dcd,
            "company_code": r_cmp,
            "branch_code": r_brn,
            "department_code": r["dep"],
            "invoice_date": int(r["idt"] or 0),
            "invoice_date_formatted": _fmt_ymd_to_dmy(r["idt"]),
            "ship_date_formatted": _fmt_ymd_to_dmy(r["sdt"]),
            "due_date_formatted": _fmt_ymd_to_dmy(am1["DDTAM1"] if am1 else r["idt"]),
            "customer_code": r["cno"],
            "customer_name": buyer_prof["name"],
            "ref_customer_code": r["shp_cno"] or r["cno"],
            "status": r["sts"],
            "payment_status": pay_state,
            "can_edit": ok_edit,
            "can_cancel": ok_edit,
            "lock_reason": lock_reason,
            "subtotal": sub,
            "vat_amount": vat_amt,
            "total_amount": net,
            "balance_amount": bal,
            "credit_days": int(r["crt"] or 0),
            "vehicle_request_no": int(r["csord"] or 0),
            "printed": r["prt"] == "Y",
            "line_count": int(r["line_cnt"] or 0),
            "remark": f"{r['s01']} {r['s03']}".strip(),
        }
        if q and q.strip():
            needle = q.strip().lower()
            hay = f"{rec['doc_no']} {rec['customer_code']} {rec['customer_name']} {rec['remark']}".lower()
            if needle not in hay:
                continue
        records.append(rec)

    active_sum = _round2(sum(x["total_amount"] for x in records if x["status"] != "I"))
    return {"records": records, "total": len(records), "total_amount_sum": active_sum}


def get_arm140_invoice_detail(
    db: Session,
    doc_no_str: str,
    doc_type: Optional[str] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    """Full AS/400 ARM140 + ARR140 detail payload (SCRN01-SCRN11, BIKST3, BIKST4, BIKSV1, GSKGT1)."""
    digits = "".join(filter(str.isdigit, str(doc_no_str)))
    if not digits:
        raise HTTPException(status_code=400, detail="เลขที่เอกสารไม่ถูกต้อง")
    dno_num = int(digits)
    dno_pad = str(dno_num).zfill(6)
    cmp_flt = (company_code or "").strip() or None
    brn_flt = (branch_code or "").strip() or None

    st3_lines = db.execute(
        text("""
            SELECT s.*, COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), '')) AS pm_name,
                   COALESCE(TRIM(p."UT1PM1"), 'ชิ้น') AS ut1,
                   COALESCE(TRIM(p."UT2PM1"), '') AS ut2,
                   COALESCE(p."CVTPM1", 0) AS cvt,
                   COALESCE(TRIM(p."STKPM1"), 'N') AS pm_stk,
                   COALESCE(TRIM(sty."SNOSTY"), '') AS engine_no,
                   st4."CNFST4", st4."CNTST4", st4."PKGST4", st4."NWGST4", st4."GWGST4", st4."PQ1ST4", st4."PQ2ST4"
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(s."PRDST3")
            LEFT JOIN iszdta."BIKSTY" sty ON TRIM(COALESCE(s."SERST3", '')) != '' AND TRIM(sty."SERSTY") = TRIM(s."SERST3")
            LEFT JOIN iszdta."BIKST4" st4
                ON TRIM(st4."CMPST4") = TRIM(s."CMPST3") AND TRIM(st4."BRNST4") = TRIM(s."BRNST3")
               AND st4."YARST4" = s."YARST3" AND TRIM(st4."DCDST4") = TRIM(s."DCDST3")
               AND st4."DNOST4" = s."DNOST3" AND st4."SEQST4" = s."SEQST3"
            WHERE (CAST(:dcd AS TEXT) IS NULL OR TRIM(s."DCDST3") = CAST(:dcd AS TEXT))
              AND (CAST(:cmp AS TEXT) IS NULL OR TRIM(s."CMPST3") = CAST(:cmp AS TEXT))
              AND (CAST(:brn AS TEXT) IS NULL OR TRIM(s."BRNST3") = CAST(:brn AS TEXT))
              AND TRIM(s."DCDST3") IN ('112', '111')
              AND s."DNOST3" = :dno AND s."SEQST3" > 0
              AND COALESCE(s."RNOST3", 0) = 0
            ORDER BY s."YARST3" DESC, s."SEQST3" ASC
        """),
        {"dcd": (doc_type or "").strip() or None, "cmp": cmp_flt, "brn": brn_flt, "dno": dno_num},
    ).mappings().fetchall()
    if not st3_lines:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {dno_pad}")
    target_yar = int(st3_lines[0]["YARST3"] or 0)
    st3_lines = [r for r in st3_lines if int(r["YARST3"] or 0) == target_yar]

    h0 = st3_lines[0]
    yar = int(h0["YARST3"] or 0)
    dcd = (h0["DCDST3"] or "112").strip()
    cmp = (h0["CMPST3"] or "99").strip()
    brn = (h0["BRNST3"] or "00").strip()
    dep = (h0["DEPST3"] or "62").strip()
    cno = (h0["CNOST3"] or "").strip()
    shp = (h0["SHPST3"] or cno).strip() or cno
    idt = int(h0["IDTST3"] or 0)
    idt_s = str(idt).zfill(6) if idt > 0 else "260101"
    gl_period = f"{idt_s[2:4]}/{idt_s[0:2]}"
    cyr = float(h0["CYRST3"] or 1.0) or 1.0

    buyer = _resolve_buyer_profile(db, cmp, "1" if cno.startswith("1") and len(cno) == 7 else "2", cno, strict=False)
    bill_to = _resolve_buyer_profile(db, cmp, "1" if shp.startswith("1") and len(shp) == 7 else "2", shp, strict=False)

    am1 = db.execute(
        text("""
            SELECT * FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn AND "YARAM1" = :yar AND TRIM("DCDAM1") = :dcd
              AND (TRIM("DNOAM1") = :s OR LPAD(TRIM("DNOAM1"), 6, '0') = :p OR "INVAM1" = :n)
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "dcd": dcd, "s": str(dno_num), "p": dno_pad, "n": dno_num},
    ).mappings().first()
    st3_is_cancel = 1 if (h0["STSST3"] or "A").strip() in ("I", "C") else 0
    sv1 = db.execute(
        text("""
            SELECT * FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn AND "YARSV1" = :yar
              AND TRIM("RNOSV1") = :rno AND TRIM("CNOSV1") = :cno
              AND ((:is_cancel = 1 AND COALESCE(TRIM("STSSV1"), 'A') = 'I')
                   OR (:is_cancel = 0 AND COALESCE(TRIM("STSSV1"), 'A') != 'I'))
            ORDER BY CASE WHEN TRIM("RCDSV1") = :dcd THEN 0 ELSE 1 END,
                     CASE WHEN TRIM(COALESCE("RDCSV1", '')) = '406' THEN 0 ELSE 1 END,
                     CASE WHEN "RDVSV1" = :idt THEN 0 ELSE 1 END
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn, "yar": yar, "rno": f"406/{dno_pad}", "cno": cno, "dcd": dcd, "idt": idt, "is_cancel": st3_is_cancel},
    ).mappings().first()

    # Check disposed assets for this document in BIKAS2 ('604')
    as604_map = {
        int(a["RSQAS2"] or 0): a
        for a in db.execute(
            text("""
                SELECT a.*, COALESCE(s1.sum_depr, 0) AS ledger_depr
                FROM iszdta."BIKAS2" a
                LEFT JOIN LATERAL (
                    SELECT COALESCE(SUM("TATAS1"), 0) AS sum_depr
                    FROM iszdta."BIKAS1" b
                    WHERE TRIM(b."CMPAS1") = TRIM(a."CMPAS2") AND TRIM(b."BRNAS1") = TRIM(a."BRNAS2")
                      AND TRIM(b."ASBAS1") = TRIM(a."ASBAS2") AND TRIM(b."ASTAS1") = TRIM(a."ASTAS2")
                      AND b."SERAS1" = a."SERAS2" AND COALESCE(TRIM(b."STSAS1"), 'A') != 'I'
                ) s1 ON true
                WHERE TRIM(a."CMPAS2") = :cmp AND TRIM(a."BRNAS2") = :brn
                  AND TRIM(a."RCDAS2") = '604' AND TRIM(a."RDCAS2") = '406' AND a."RDNAS2" = :dno
                  AND FLOOR(COALESCE(a."RDTAS2", 0) / 10000)::INT = :yar
            """),
            {"cmp": cmp, "brn": brn, "dno": dno_num, "yar": yar},
        ).mappings().fetchall()
    }

    items: List[Dict[str, Any]] = []
    subtotal = 0.0
    for r in st3_lines:
        seq = int(r["SEQST3"] or 1)
        prd = (r["PRDST3"] or "").strip()
        sq1 = float(r["SQ1ST3"] or 0.0)
        sq2 = float(r["SQ2ST3"] or 0.0)
        up1 = float(r["UP1ST3"] or 0.0)
        up2 = float(r["UP2ST3"] or 0.0)
        pdc = float(r["PDCST3"] or 0.0)
        amt = _round2(_round2((sq1 * up1 + sq2 * up2) * (1.0 - pdc / 100.0)) * cyr)
        subtotal = _round2(subtotal + amt)
        a604 = as604_map.get(seq)
        a_cost = float(a604["CSTAS2"] or 0.0) if a604 else 0.0
        a_sal = float(a604["SALAS2"] or 1.0) if a604 else 1.0
        a_accum = _round2(min(max(0.0, a_cost - a_sal), float(a604["ADPAS2"] or 0.0) + float(a604["ledger_depr"] or 0.0))) if a604 else 0.0
        s01, s02, s03, s04 = (r["S01ST3"] or "").strip(), (r["S02ST3"] or "").strip(), (r["S03ST3"] or "").strip(), (r["S04ST3"] or "").strip()
        desc_main = f"{s01} {s02}".strip() or (a604["PD1AS2"].strip() if a604 and a604["PD1AS2"] else "") or r["pm_name"] or prd
        desc_sub = f"{s03} {s04}".strip()
        items.append({
            "seq_no": seq,
            "product_code": prd,
            "product_name": desc_main,
            "sub_description": desc_sub,
            "line_desc1": s01,
            "line_desc2": s02,
            "line_desc3": s03,
            "unit1_name": r["ut1"] or "ชิ้น",
            "unit2_name": r["ut2"] or "",
            "conv_factor": int(r["cvt"] or 0),
            "stock_control": r["pm_stk"] or "N",
            "color_code": (r["COLST3"] or "").strip(),
            "serial_no": (r["SERST3"] or "").strip(),
            "engine_no": (r["engine_no"] or "").strip(),
            "is_asset": a604 is not None,
            "asset_serial": int(a604["SERAS2"] or 0) if a604 else 0,
            "asset_barcode": (a604["BARAS2"] or "").strip() if a604 else "",
            "asset_cost": a_cost,
            "asset_accum_depr": a_accum,
            "shipped_qty": sq1,
            "shipped_qty2": sq2,
            "unit_price": up1,
            "unit_price2": up2,
            "discount_pct": pdc,
            "total_amount": amt,
            "warehouse": (r["FWHST3"] or "SLS").strip(),
            "carton_from": int(r["CNFST4"] or 0),
            "carton_to": int(r["CNTST4"] or 0),
            "package_qty": int(r["PKGST4"] or 0),
            "net_weight": float(r["NWGST4"] or 0.0),
            "gross_weight": float(r["GWGST4"] or 0.0),
            "pack_qty1": float(r["PQ1ST4"] or 0.0),
            "pack_qty2": float(r["PQ2ST4"] or 0.0),
        })

    vat_flag = (h0["VATST3"] or "Y").strip().upper()
    vat_type = (h0["VTEST3"] or "1").strip()
    if vat_flag == "I":
        net_total = subtotal
        vat_amt = _round2(float(sv1["VAMSV1"]) if sv1 and sv1["VAMSV1"] is not None else (float(h0["VAMST3"]) if h0["VAMST3"] else _round2(net_total * 7.0 / 107.0)))
        subtotal = _round2(net_total - vat_amt)
    elif vat_flag == "Y":
        vat_amt = _round2(float(sv1["VAMSV1"]) if sv1 and sv1["VAMSV1"] is not None else float(h0["VAMST3"] or 0.0))
        net_total = _round2(subtotal + vat_amt)
    else:
        vat_amt = 0.0
        net_total = subtotal

    ok_edit, lock_reason = _check_arm140_editable(db, dno_num, dcd, cmp, brn, yar, cno, idt)
    if (h0["STSST3"] or "A").strip() in ("I", "C"):
        ok_edit = False

    gl_sql = """
            SELECT g."SEQGT1" AS seq_no,
                   g."AGPGT1" || g."ASGGT1" || g."ATPGT1" || TRIM(g."ARNGT1") AS account_code,
                   COALESCE(TRIM(ac."TNMAC1"), '') AS account_name,
                   TRIM(g."PFXGT1") AS prefix_code, TRIM(g."DCRGT1") AS dcr,
                   COALESCE(g."AMTGT1", 0) AS amount, TRIM(COALESCE(g."NARGT1", '')) AS narration,
                   TRIM(COALESCE(g."STSGT1", 'A')) AS status
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" ac
                ON TRIM(ac."CMPAC1") = TRIM(g."CMPGT1")
               AND ac."AGPAC1" = g."AGPGT1" AND ac."ASGAC1" = g."ASGGT1"
               AND ac."ATPAC1" = g."ATPGT1" AND TRIM(ac."ARNAC1") = TRIM(g."ARNGT1")
            WHERE TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn AND g."YARGT1" = :yar
              AND TRIM(g."DCDGT1") = '406' AND g."DNOGT1" = :dno
              AND TRIM(COALESCE(g."RVCGT1", '')) = :cno
              AND g."DDTGT1" = :idt
              AND TRIM(COALESCE(g."RCDGT1", '')) = :rcd
              AND ((:is_cancel = 1 AND COALESCE(TRIM(g."STSGT1"), 'A') = 'I')
                   OR (:is_cancel = 0 AND COALESCE(TRIM(g."STSGT1"), 'A') != 'I'))
            ORDER BY g."SEQGT1" ASC
        """
    gl_params = {"cmp": cmp, "brn": brn, "yar": yar, "dno": dno_num, "cno": cno, "idt": idt, "rcd": dcd, "is_cancel": st3_is_cancel}
    gl_rows = db.execute(text(gl_sql), gl_params).mappings().fetchall()
    if not gl_rows and dcd == "111":
        gl_rows = db.execute(text(gl_sql), {**gl_params, "rcd": "112"}).mappings().fetchall()

    # ARR140 issuer branch label ('01' -> 'สาขา 00001', '02' -> 'สาขา 00002', '00' -> 'สำนักงานใหญ่')
    cmp_row = db.execute(
        text('SELECT TRIM("TNMCDE") AS tnm, TRIM(COALESCE("ENMCDE", \'\')) AS enm FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CM\' AND TRIM("CNOCDE") = :c LIMIT 1'),
        {"c": cmp},
    ).mappings().first()
    brn_row = db.execute(
        text('SELECT TRIM("TNMCDE") AS tnm FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BN\' AND TRIM("CNOCDE") = :bn LIMIT 1'),
        {"bn": f"{cmp}{brn}"},
    ).mappings().first()
    issuer_branch_code_lbl = "สำนักงานใหญ่" if brn in ("00", "99", "") else f"สาขา {int(brn):05d}"

    vehicle_info: Optional[Dict[str, Any]] = None
    cqt_no = int(h0["CQTST3"] or 0)
    if cqt_no > 0:
        ot5_row = db.execute(
            text("""
                SELECT o."ORDOT5" AS ord_no, TRIM(COALESCE(o."CNOOT5", '')) AS cno,
                       TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
                       TRIM(COALESCE(o."STYOT5", '')) AS model_code,
                       TRIM(COALESCE(o."CN1OT5", '')) AS contract_no,
                       COALESCE(NULLIF(TRIM(pm."TN1PM1"), ''), TRIM(COALESCE(pm."CHSPM1", '')), TRIM(COALESCE(o."STYOT5", ''))) AS model_name,
                       COALESCE(NULLIF(TRIM(bd."ENMCDE"), ''), TRIM(COALESCE(bd."TNMCDE", '')), '') AS brand,
                       TRIM(COALESCE(ic."TNMCDE", o."COLOT5", '')) AS color_name
                FROM iszdta."BIKOT5" o
                LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(o."PRDOT5")
                LEFT JOIN iszdta."BIKCDE" bd ON TRIM(bd."CIDCDE") = 'BD' AND TRIM(bd."CNOCDE") = TRIM(pm."BRDPM1")
                LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(o."COLOT5")
                WHERE TRIM(o."CMPOT5") = :cmp AND TRIM(o."BRNOT5") = :brn
                  AND TRIM(o."DCDOT5") = '102' AND o."ORDOT5" = :ord
                  AND o."YAROT5" IN (:yar, :yar_prev)
                ORDER BY o."YAROT5" DESC, o."SEQOT5" ASC LIMIT 1
            """),
            {"cmp": cmp, "brn": brn, "ord": cqt_no, "yar": yar, "yar_prev": max(0, yar - 1)},
        ).mappings().first()
        if ot5_row:
            ot5_cno = ot5_row["cno"]
            ot5_cus = _resolve_buyer_profile(db, cmp, "1" if ot5_cno.startswith("1") and len(ot5_cno) == 7 else "2", ot5_cno, strict=False)["name"] if ot5_cno else ""
            vehicle_info = {
                "request_no": int(ot5_row["ord_no"] or cqt_no),
                "brand": ot5_row["brand"],
                "model_code": ot5_row["model_code"],
                "model_name": ot5_row["model_name"],
                "chassis_no": ot5_row["chassis_no"],
                "color_name": ot5_row["color_name"],
                "customer_name": ot5_cus,
                "contract_no": ot5_row["contract_no"],
            }

    return {
        "header": {
            "doc_no": dno_pad,
            "doc_no_numeric": dno_num,
            "doc_type": dcd,
            "company_code": cmp,
            "company_name": (cmp_row["tnm"] if cmp_row else "บริษัท ระยองอีซูซุเซลส์ จำกัด"),
            "branch_code": brn,
            "branch_name": (brn_row["tnm"] if brn_row else issuer_branch_code_lbl),
            "issuer_branch_label": issuer_branch_code_lbl,
            "gl_period": gl_period,
            "department_code": dep,
            "invoice_date": idt,
            "invoice_date_formatted": _fmt_ymd_to_dmy(idt),
            "ship_date_formatted": _fmt_ymd_to_dmy(h0["SDTST3"] or idt),
            "due_date_formatted": _fmt_ymd_to_dmy(am1["DDTAM1"] if am1 else idt),
            "customer_type": buyer["customer_type"],
            "customer_code": cno,
            "customer_name": buyer["name"],
            "customer_address1": buyer["addr1"],
            "customer_address2": buyer["addr2"],
            "customer_tax_id": buyer["tax_id"],
            "customer_branch_label": buyer["branch_label"],
            "ref_customer_type": bill_to["customer_type"],
            "ref_customer_code": shp,
            "ref_customer_name": bill_to["name"],
            "ref_customer_address1": bill_to["addr1"],
            "ref_customer_address2": bill_to["addr2"],
            "ref_customer_tax_id": bill_to["tax_id"],
            "ref_customer_branch_label": bill_to["branch_label"],
            "payment_type": "S" if int(h0["CRTST3"] or 0) == 0 else "C",
            "credit_days": int(h0["CRTST3"] or 0),
            "salesman_code": (h0["DTLST3"] or "").strip(),
            "chassis_no": (h0["SERST3"] or "").strip(),
            "delivery_method": (h0["SPRST3"] or "L").strip(),
            "route_code": (h0["STOST3"] or "").strip(),
            "warehouse": (h0["FWHST3"] or "SLS").strip(),
            "currency_code": (h0["CYTST3"] or "BHT").strip(),
            "exchange_rate": cyr,
            "vat_status": vat_flag,
            "vat_type": vat_type,
            "vat_pct": float(h0["VPCST3"] or (7.0 if vat_flag == "Y" else 0.0)),
            "vehicle_request_no": int(h0["CQTST3"] or 0),
            "remark1": (h0["S01ST3"] or "").strip(),
            "remark2": (h0["S02ST3"] or "").strip(),
            "remark3": (h0["S03ST3"] or "").strip(),
            "shipping_marks": [(h0[f"S{k:02d}ST3"] or "").strip() for k in range(4, 12)] + ["", ""],
            "status": (h0["STSST3"] or "A").strip(),
            "printed": (h0["PRTST3"] or "N").strip() == "Y",
            "subtotal": subtotal,
            "vat_amount": vat_amt,
            "total_amount": net_total,
            "balance_amount": float(am1["BALAM1"] if am1 and am1["BALAM1"] is not None else net_total),
            "can_edit": ok_edit,
            "can_cancel": ok_edit,
            "lock_reason": lock_reason,
            "vehicle_info": vehicle_info,
        },
        "items": items,
        "subtotal": subtotal,
        "vat_amount": vat_amt,
        "net_total": net_total,
        "can_edit": ok_edit,
        "can_cancel": ok_edit,
        "vehicle_info": vehicle_info,
        "gl_entries": [{**dict(g), "amount": float(g["amount"] or 0.0)} for g in gl_rows],
        "tax_record": (
            {
                "tax_doc_code": (sv1["RCDSV1"] or "").strip(),
                "tax_doc_no": (sv1["RNOSV1"] or "").strip(),
                "tax_date_formatted": _fmt_ymd_to_dmy(sv1["RDVSV1"]),
                "base_amount": float(sv1["AT1SV1"] or 0.0),
                "vat_amount": float(sv1["VAMSV1"] or 0.0),
                "is_posted": (sv1["VUPSV1"] or "N").strip() == "Y",
            }
            if sv1 else None
        ),
    }
