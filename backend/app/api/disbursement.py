"""
Disbursement (AP Payments) API Router — System 3 (ระบบตั้งเบิกและจ่ายเงิน)
Blueprint: AS/400 Library ISZLIB/PURSRC
Programs:
  - APM260C: จัดทำใบอนุมัติการจ่ายเงิน (Online Issue Payment Approval Voucher As Request)
  - APM180C: เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่ (Online Approved Pre-Pay Amount As Request Send Head Office)
  - APM190C: จัดทำเอกสารใบอนุมัติจ่ายเงิน (Process Select Pre-Payment For Approval Voucher Documents)
  - APM195C: เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคาร (Process Select Pre-Payment For Bank Transfer)
  - APM270C: จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ (Online Process Payment Reserved P/V)
  - APM210C: จัดทำใบจ่ายเงินสด (Online Process Payment Cash R.V. As Request)
  - APM280C: จัดทำการโอนเงินระหว่างสมุด (Online Process Payment Transfer Between Books)
  - APP210C: ตัดเช็คที่ถึงกำหนดขึ้นเงิน (Online Process Clear Cheque)
  - APM240C: ทำการเปลี่ยนหรือแลกเช็ค (Process Debit Note Cheque Return)
Database: PostgreSQL schema iszdta (BIKRT1, BIKRT3, BIKRT9, BIKVM1, BIKCDE, BIKYM1, BIKYM2, GSKGT2, GSKAC1)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def _format_as400_dmy(num_date: Optional[Any]) -> str:
    """Format AS/400 numeric YYMMDD or YYYYMMDD to DD/MM/YY string"""
    if num_date is None:
        return ""
    try:
        val = int(num_date)
        if val == 0:
            return ""
        s = str(val).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[2:]}"
    except Exception:
        pass
    return str(num_date)


def _parse_dmy_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse user date string (DD/MM/YY or DD/MM/YYYY or DDMMYY) to AS/400 YYMMDD integer"""
    if not date_str or not date_str.strip():
        return None
    cleaned = date_str.strip().replace("-", "/").replace(".", "/")
    parts = cleaned.split("/")
    if len(parts) == 3:
        dd, mm, yy = parts[0].zfill(2), parts[1].zfill(2), parts[2].zfill(2)
        if len(yy) == 4:
            yy = yy[2:4]
        try:
            return int(f"{yy}{mm}{dd}")
        except Exception:
            return None
    elif len(cleaned) == 6 and cleaned.isdigit():
        dd, mm, yy = cleaned[0:2], cleaned[2:4], cleaned[4:6]
        return int(f"{yy}{mm}{dd}")
    return None


# ==============================================================================
# SCHEMAS & REQUEST MODELS
# ==============================================================================

class APM260InvoiceLine(BaseModel):
    seq_no: int = 1
    invoice_no: str
    invoice_date: Optional[str] = None
    department: str = "00"
    invoice_amount: float = 0.0
    wht_amount: float = 0.0
    vat_rate: float = 7.0
    vat_flag: str = "Y"
    narrative: Optional[str] = ""


class APM260GLEntry(BaseModel):
    seq_no: int = 1
    prefix_code: str = "0000"
    account_code: str
    account_name: Optional[str] = ""
    cheque_no: Optional[str] = ""
    debit_credit: str = "D"  # 'D' or 'C'
    amount: float = 0.0
    narrative: Optional[str] = ""


class APM260VoucherSaveRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "176"
    voucher_no: Optional[int] = None
    approval_date: str  # DD/MM/YY
    due_date: Optional[str] = None  # DD/MM/YY
    vendor_code: str
    payee_name: str
    tax_id: Optional[str] = ""
    payee_address1: Optional[str] = ""
    payee_address2: Optional[str] = ""
    withholding_tax_flag: str = "Y"
    tax_model: str = "B"  # A, B, C, D
    payin_type: str = "L"  # L, U
    bank_code: str = "SSR"
    approved_amount: float = 0.0
    wht_amount: float = 0.0
    narrative: Optional[str] = ""
    status: str = "A"
    invoices: Optional[List[APM260InvoiceLine]] = []
    gl_entries: Optional[List[APM260GLEntry]] = []


class APM180BatchSendRequest(BaseModel):
    voucher_nos: List[int]
    send_status: str = "Y"  # 'Y' for send, 'N' for unsend


class APM195ProcessTransferRequest(BaseModel):
    voucher_nos: List[int]
    transfer_date: str  # DD/MM/YY
    bank_account: Optional[str] = ""


class APM270PaymentCreateRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    voucher_no: int  # Referencing APM260 approval voucher
    payment_date: str  # DD/MM/YY
    cheque_no: Optional[str] = ""
    bank_code: str = "SSR"
    payment_amount: float = 0.0
    narrative: Optional[str] = ""


class APM210CashPaymentRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    payment_date: str
    payee_name: str
    department: str = "11"
    amount: float
    vat_amount: float = 0.0
    wht_amount: float = 0.0
    narrative: str


class APM280TransferRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    transfer_date: str
    from_bank: str
    to_bank: str
    amount: float
    cheque_no: Optional[str] = ""
    narrative: Optional[str] = ""


class APP210ClearChequesRequest(BaseModel):
    cheque_nos: List[str]
    clear_date: str
    clear_status: str = "Y"


class APM240ReplaceChequeRequest(BaseModel):
    original_cheque_no: str
    new_cheque_no: str
    reason: str
    replace_date: str


# ==============================================================================
# COMMON LOOKUPS
# ==============================================================================

@router.get("/lookups")
@router.get("/apm260c/lookups")
def get_disbursement_lookups(db: Session = Depends(get_db)):
    """Lookup data for banks, tax models, payin types, departments, and active vendors"""
    banks_sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BK' AND COALESCE("STSCDE", 'A') = 'A'
        ORDER BY "CNOCDE" ASC
    """)
    banks = [{"code": r.code, "name": r.name} for r in db.execute(banks_sql)]

    vendors_sql = text("""
        SELECT TRIM("VNOVM1") AS code, TRIM("TNMVM1") AS name, 
               TRIM("TA1VM1") AS address1, TRIM("TA2VM1") AS address2
        FROM iszdta."BIKVM1"
        WHERE COALESCE("STSVM1", 'A') = 'A'
        ORDER BY TRIM("VNOVM1") ASC
        LIMIT 500
    """)
    vendors = [
        {
            "code": r.code, 
            "name": r.name,
            "address1": r.address1 or "",
            "address2": r.address2 or "",
        } 
        for r in db.execute(vendors_sql)
    ]

    payin_types = [
        {"code": "L", "label": "โอนในเขต (Local)"},
        {"code": "U", "label": "โอนข้ามเขต (Upcountry)"}
    ]

    tax_models = [
        {"code": "A", "label": "A — สฉป.3"},
        {"code": "B", "label": "B — สฉป.53"},
        {"code": "C", "label": "C — สฉป.1"},
        {"code": "D", "label": "D — สฉป.2"}
    ]

    deps_sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DP'
        ORDER BY "CNOCDE" ASC
    """)
    departments = [{"code": r.code, "name": r.name} for r in db.execute(deps_sql)]
    if not departments:
        departments = [
            {"code": "00", "name": "สำนักงานใหญ่"},
            {"code": "11", "name": "ฝ่ายบริหาร / บัญชี"},
            {"code": "20", "name": "ฝ่ายขาย / โชว์รูม"},
            {"code": "21", "name": "ศูนย์บริการ / ซ่อมบำรุง"},
            {"code": "22", "name": "ฝ่ายอะไหล่"}
        ]

    return {
        "banks": banks,
        "vendors": vendors,
        "payin_types": payin_types,
        "tax_models": tax_models,
        "departments": departments,
    }


# ==============================================================================
# 1. APM260C: จัดทำใบอนุมัติการจ่ายเงิน
# ==============================================================================

@router.get("/apm260c/vouchers")
@router.get("/apm260c")
def get_apm260c_vouchers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    company: Optional[str] = None,
    branch: Optional[str] = None,
    doc_type: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    vendor: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List all Payment Approval Vouchers from iszdta."BIKRT3" (DCDRT3 in ('176', '177'))"""
    conditions = ["r.\"DCDRT3\" IN ('176', '177')"]
    params: Dict[str, Any] = {}

    if company:
        conditions.append("TRIM(r.\"CMPRT3\") = :company")
        params["company"] = company.strip()
    if branch:
        conditions.append("TRIM(r.\"BRNRT3\") = :branch")
        params["branch"] = branch.strip()
    if doc_type and doc_type != "all":
        conditions.append("TRIM(r.\"DCDRT3\") = :doc_type")
        params["doc_type"] = doc_type.strip()
    if vendor:
        conditions.append("TRIM(r.\"VNORT3\") = :vendor")
        params["vendor"] = vendor.strip()

    if date_from:
        d_from_num = _parse_dmy_to_yymmdd(date_from)
        if d_from_num:
            conditions.append("r.\"IDTRT3\" >= :date_from")
            params["date_from"] = d_from_num
    if date_to:
        d_to_num = _parse_dmy_to_yymmdd(date_to)
        if d_to_num:
            conditions.append("r.\"IDTRT3\" <= :date_to")
            params["date_to"] = d_to_num

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR TRIM(r."VNORT3") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
            OR TRIM(b."TNMCDE") ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(r."AMTRT3", 0)), 0) AS total_approved_sum,
            COALESCE(SUM(COALESCE(r."VAMRT3", 0)), 0) AS total_wht_sum,
            COALESCE(SUM(COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0)), 0) AS total_net_sum
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_approved_sum = float(totals["total_approved_sum"] if totals else 0)
    total_wht_sum = float(totals["total_wht_sum"] if totals else 0)
    total_net_sum = float(totals["total_net_sum"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            TRIM(r."DCDRT3") AS doc_code,
            r."DNORT3" AS voucher_no,
            COALESCE(r."SEQRT3", 1) AS seq_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            COALESCE(TRIM(p."TNMRT9"), TRIM(r."NARRT3"), TRIM(v."TNMVM1"), '') AS payee_name,
            TRIM(p."TAXRT9") AS tax_id,
            TRIM(p."TA1RT9") AS payee_address1,
            TRIM(p."TA2RT9") AS payee_address2,
            COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3"), '') AS bank_name,
            COALESCE(TRIM(CAST(r."RGDRT3" AS TEXT)), TRIM(r."RRCRT3"), '') AS cheque_no,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            COALESCE(TRIM(r."VATRT3"), 'Y') AS vat_flag,
            COALESCE(TRIM(r."VTPRT3"), '') AS wht_type,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS transfer_status,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
        ORDER BY r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        v_no = int(r["voucher_no"]) if r["voucher_no"] is not None else 0
        p_type = r["payin_type"]
        p_label = "โอนในเขต (Local)" if p_type == "L" else ("โอนข้ามเขต (Upcountry)" if p_type == "U" else p_type)

        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"]),
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "doc_code": r["doc_code"] or "176",
            "voucher_no": v_no,
            "seq_no": int(r["seq_no"]),
            "approval_date": _format_as400_dmy(r["approval_date_num"]),
            "approval_date_num": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date_formatted": _format_as400_dmy(r["approval_date_num"]),
            "due_date": _format_as400_dmy(r["due_date_num"]),
            "due_date_num": int(r["due_date_num"]) if r["due_date_num"] else 0,
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["payee_name"] or r["vendor_name"] or "",
            "tax_id": r["tax_id"] or "",
            "payee_address1": r["payee_address1"] or "",
            "payee_address2": r["payee_address2"] or "",
            "payin_type": p_type,
            "payin_type_label": p_label,
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or r["bank_code"] or "",
            "cheque_no": r["cheque_no"] or "",
            "approved_amount": float(r["approved_amount"]),
            "total_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "total_tax": float(r["wht_amount"]),
            "net_amount": float(r["net_amount"]),
            "vat_flag": r["vat_flag"] or "Y",
            "wht_type": r["wht_type"] or "",
            "transfer_status": r["transfer_status"] or "N",
            "transfer_flag": r["transfer_status"] or "N",
            "narrative": r["narrative"] or "",
        })

    total_pages = (total_count + page_size - 1) // page_size if page_size > 0 else 1

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "total_amount_sum": total_approved_sum,
        "total_wht_sum": total_wht_sum,
        "total_net_sum": total_net_sum,
    }


@router.get("/apm260c/vouchers/{voucher_no}")
@router.get("/apm260c/{voucher_no}")
def get_apm260c_voucher_detail(voucher_no: int, db: Session = Depends(get_db)):
    """Get full voucher detail including header, invoices (171), and GL distribution"""
    header_sql = text("""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            TRIM(r."DCDRT3") AS doc_code,
            r."DNORT3" AS voucher_no,
            COALESCE(r."SEQRT3", 1) AS seq_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            COALESCE(TRIM(p."TNMRT9"), TRIM(r."NARRT3"), TRIM(v."TNMVM1"), '') AS payee_name,
            TRIM(p."TAXRT9") AS tax_id,
            TRIM(p."TA1RT9") AS payee_address1,
            TRIM(p."TA2RT9") AS payee_address2,
            COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3"), '') AS bank_name,
            COALESCE(TRIM(CAST(r."RGDRT3" AS TEXT)), TRIM(r."RRCRT3"), '') AS cheque_no,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            COALESCE(TRIM(r."VATRT3"), 'Y') AS vat_flag,
            COALESCE(TRIM(r."VTPRT3"), '') AS wht_type,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS transfer_status,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE r."DNORT3" = :v_no AND r."DCDRT3" IN ('176', '177')
        LIMIT 1
    """)
    h = db.execute(header_sql, {"v_no": voucher_no}).mappings().fetchone()
    if not h:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบอนุมัติการจ่ายเงินเลขที่ {voucher_no}")

    header = {
        "status": h["status"] or "A",
        "fiscal_year": int(h["fiscal_year"]),
        "company_code": h["company_code"] or "99",
        "branch_code": h["branch_code"] or "00",
        "doc_code": h["doc_code"] or "176",
        "voucher_no": int(h["voucher_no"]),
        "seq_no": int(h["seq_no"]),
        "approval_date": _format_as400_dmy(h["approval_date_num"]),
        "due_date": _format_as400_dmy(h["due_date_num"]),
        "vendor_code": h["vendor_code"] or "",
        "vendor_name": h["vendor_name"] or "",
        "payee_name": h["payee_name"] or h["vendor_name"] or "",
        "tax_id": h["tax_id"] or "",
        "payee_address1": h["payee_address1"] or "",
        "payee_address2": h["payee_address2"] or "",
        "payin_type": h["payin_type"] or "L",
        "bank_code": h["bank_code"] or "",
        "bank_name": h["bank_name"] or h["bank_code"] or "",
        "cheque_no": h["cheque_no"] or "",
        "approved_amount": float(h["approved_amount"]),
        "wht_amount": float(h["wht_amount"]),
        "net_amount": float(h["net_amount"]),
        "vat_flag": h["vat_flag"] or "Y",
        "wht_type": h["wht_type"] or "",
        "transfer_status": h["transfer_status"] or "N",
        "narrative": h["narrative"] or "",
    }

    inv_sql = text("""
        SELECT 
            COALESCE(r."SEQRT3", 1) AS seq_no,
            TRIM(r."RDNRT3") AS invoice_no,
            r."RDTRT3" AS invoice_date_num,
            TRIM(r."DEPRT3") AS department,
            COALESCE(r."AMTRT3", 0) AS invoice_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            COALESCE(TRIM(r."VATRT3"), 'Y') AS vat_flag,
            COALESCE(r."VPTRT3", 7) AS vat_rate,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        WHERE r."DNORT3" = :v_no AND r."DCDRT3" = '171'
        ORDER BY r."SEQRT3" ASC
    """)
    inv_rows = db.execute(inv_sql, {"v_no": voucher_no}).mappings().fetchall()
    invoices = []
    for r in inv_rows:
        invoices.append({
            "seq_no": int(r["seq_no"]),
            "invoice_no": r["invoice_no"] or "",
            "invoice_date": _format_as400_dmy(r["invoice_date_num"]),
            "department": r["department"] or "00",
            "invoice_amount": float(r["invoice_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "net_amount": float(r["net_amount"]),
            "vat_flag": r["vat_flag"] or "Y",
            "vat_rate": float(r["vat_rate"]),
            "narrative": r["narrative"] or "",
        })

    gl_sql = text("""
        SELECT 
            COALESCE(g."SEQGT2", 1) AS seq_no,
            TRIM(g."PFXGT2") AS prefix_code,
            CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
            TRIM(a."TNMAC1") AS account_name,
            TRIM(g."DCRGT2") AS debit_credit,
            COALESCE(g."AMTGT2", 0) AS amount,
            TRIM(g."NARGT2") AS narrative
        FROM iszdta."GSKGT2" g
        LEFT JOIN iszdta."GSKAC1" a ON 
            g."CMPGT2" = a."CMPAC1" AND
            g."AGPGT2" = a."AGPAC1" AND 
            g."ASGGT2" = a."ASGAC1" AND 
            g."ATPGT2" = a."ATPAC1" AND 
            g."ARNGT2" = a."ARNAC1"
        WHERE g."DNOGT2" = :v_no
        ORDER BY g."SEQGT2" ASC
    """)
    gl_rows = db.execute(gl_sql, {"v_no": voucher_no}).mappings().fetchall()
    gl_entries = []
    for r in gl_rows:
        gl_entries.append({
            "seq_no": int(r["seq_no"]),
            "prefix_code": r["prefix_code"] or "0000",
            "account_code": r["account_code"] or "",
            "account_name": r["account_name"] or "",
            "debit_credit": r["debit_credit"] or "D",
            "amount": float(r["amount"]),
            "narrative": r["narrative"] or "",
        })

    if not gl_entries:
        total_app = header["approved_amount"]
        wht = header["wht_amount"]
        net = header["net_amount"]
        seq = 1

        gl_entries.append({
            "seq_no": seq,
            "prefix_code": "0000",
            "account_code": "2-1-01-00",
            "account_name": f"เจ้าหนี้การค้า - {header['vendor_name'] or header['payee_name']}",
            "debit_credit": "D",
            "amount": total_app,
            "narrative": header["narrative"] or f"จ่ายชำระเจ้าหนี้ {header['vendor_code']}"
        })
        seq += 1

        gl_entries.append({
            "seq_no": seq,
            "prefix_code": "0000",
            "account_code": "1-1-02-10",
            "account_name": f"เงินฝากกระแสรายวัน/ออมทรัพย์ ({header['bank_name']})",
            "debit_credit": "C",
            "amount": net,
            "narrative": header["narrative"] or f"จ่ายชำระ {header['payee_name']}"
        })
        seq += 1

        if wht > 0:
            gl_entries.append({
                "seq_no": seq,
                "prefix_code": "0000",
                "account_code": "2-1-04-00",
                "account_name": "ภาษีเงินได้หัก ณ ที่จ่ายค้างจ่าย",
                "debit_credit": "C",
                "amount": wht,
                "narrative": f"ภาษีหัก ณ ที่จ่าย {header['payee_name']}"
            })

    return {
        "header": header,
        "invoices": invoices,
        "gl_entries": gl_entries,
    }


@router.post("/apm260c/vouchers")
@router.post("/apm260c")
def create_apm260c_voucher(req: APM260VoucherSaveRequest, db: Session = Depends(get_db)):
    """Create a new Payment Approval Voucher in BIKRT3 & BIKRT9"""
    v_no = req.voucher_no
    if not v_no or v_no == 0:
        max_sql = text("""
            SELECT COALESCE(MAX("DNORT3"), 10000) AS max_no 
            FROM iszdta."BIKRT3"
            WHERE "DCDRT3" IN ('176', '177')
        """)
        m_row = db.execute(max_sql).mappings().fetchone()
        v_no = int(m_row["max_no"]) + 1

    app_dt_num = _parse_dmy_to_yymmdd(req.approval_date) or 260101
    due_dt_num = _parse_dmy_to_yymmdd(req.due_date) if req.due_date else app_dt_num

    insert_header_sql = text("""
        INSERT INTO iszdta."BIKRT3" (
            "STSRT3", "YARRT3", "CMPRT3", "BRNRT3", "DCDRT3", "DNORT3", "SEQRT3",
            "IDTRT3", "DDTRT3", "VNORT3", "BAKRT3", "PINRT3", "AMTRT3", "VAMRT3",
            "VATRT3", "VTPRT3", "NARRT3", "TCFRT3", "RRCRT3", "RGDRT3"
        ) VALUES (
            :status, :year, :cmp, :brn, :doc_code, :v_no, 1,
            :app_dt, :due_dt, :vno, :bank, :pin, :amt, :wht,
            :vat, :wht_type, :narrative, 'N', '', ''
        )
    """)
    db.execute(insert_header_sql, {
        "status": req.status or "A",
        "year": req.fiscal_year,
        "cmp": req.company_code,
        "brn": req.branch_code,
        "doc_code": req.doc_code or "176",
        "v_no": v_no,
        "app_dt": app_dt_num,
        "due_dt": due_dt_num,
        "vno": req.vendor_code,
        "bank": req.bank_code,
        "pin": req.payin_type,
        "amt": req.approved_amount,
        "wht": req.wht_amount,
        "vat": req.withholding_tax_flag,
        "wht_type": req.tax_model,
        "narrative": req.narrative or "",
    })

    insert_payee_sql = text("""
        INSERT INTO iszdta."BIKRT9" (
            "YARRT9", "CMPRT9", "BRNRT9", "DCDRT9", "DNORT9", "SEQRT9",
            "TNMRT9", "TAXRT9", "TA1RT9", "TA2RT9"
        ) VALUES (
            :year, :cmp, :brn, :doc_code, :v_no, 1,
            :payee, :tax_id, :addr1, :addr2
        )
        ON CONFLICT DO NOTHING
    """)
    db.execute(insert_payee_sql, {
        "year": req.fiscal_year,
        "cmp": req.company_code,
        "brn": req.branch_code,
        "doc_code": req.doc_code or "176",
        "v_no": v_no,
        "payee": req.payee_name,
        "tax_id": req.tax_id or "",
        "addr1": req.payee_address1 or "",
        "addr2": req.payee_address2 or "",
    })

    if req.invoices:
        for idx, inv in enumerate(req.invoices, 1):
            inv_dt_num = _parse_dmy_to_yymmdd(inv.invoice_date) or app_dt_num
            insert_line_sql = text("""
                INSERT INTO iszdta."BIKRT3" (
                    "STSRT3", "YARRT3", "CMPRT3", "BRNRT3", "DCDRT3", "DNORT3", "SEQRT3",
                    "RDCRT3", "RDNRT3", "RDTRT3", "DEPRT3", "VNORT3", "AMTRT3", "VAMRT3",
                    "VATRT3", "VPTRT3", "NARRT3"
                ) VALUES (
                    :status, :year, :cmp, :brn, '171', :v_no, :seq,
                    '602', :inv_no, :inv_dt, :dep, :vno, :amt, :wht,
                    :vat, :vat_rate, :narrative
                )
            """)
            db.execute(insert_line_sql, {
                "status": req.status or "A",
                "year": req.fiscal_year,
                "cmp": req.company_code,
                "brn": req.branch_code,
                "v_no": v_no,
                "seq": idx,
                "inv_no": inv.invoice_no,
                "inv_dt": inv_dt_num,
                "dep": inv.department or "00",
                "vno": req.vendor_code,
                "amt": inv.invoice_amount,
                "wht": inv.wht_amount,
                "vat": inv.vat_flag or "Y",
                "vat_rate": inv.vat_rate,
                "narrative": inv.narrative or req.narrative or "",
            })

    db.commit()
    return {"status": "success", "voucher_no": v_no, "message": f"บันทึกใบอนุมัติการจ่ายเงินเลขที่ {v_no} สำเร็จ"}


@router.put("/apm260c/vouchers/{voucher_no}")
@router.put("/apm260c/{voucher_no}")
def update_apm260c_voucher(voucher_no: int, req: APM260VoucherSaveRequest, db: Session = Depends(get_db)):
    """Update existing Payment Approval Voucher"""
    app_dt_num = _parse_dmy_to_yymmdd(req.approval_date)
    due_dt_num = _parse_dmy_to_yymmdd(req.due_date) if req.due_date else app_dt_num

    upd_header_sql = text("""
        UPDATE iszdta."BIKRT3"
        SET "STSRT3" = :status,
            "IDTRT3" = COALESCE(:app_dt, "IDTRT3"),
            "DDTRT3" = COALESCE(:due_dt, "DDTRT3"),
            "VNORT3" = :vno,
            "BAKRT3" = :bank,
            "PINRT3" = :pin,
            "AMTRT3" = :amt,
            "VAMRT3" = :wht,
            "VATRT3" = :vat,
            "VTPRT3" = :wht_type,
            "NARRT3" = :narrative
        WHERE "DNORT3" = :v_no AND "DCDRT3" IN ('176', '177')
    """)
    db.execute(upd_header_sql, {
        "status": req.status or "A",
        "app_dt": app_dt_num,
        "due_dt": due_dt_num,
        "vno": req.vendor_code,
        "bank": req.bank_code,
        "pin": req.payin_type,
        "amt": req.approved_amount,
        "wht": req.wht_amount,
        "vat": req.withholding_tax_flag,
        "wht_type": req.tax_model,
        "narrative": req.narrative or "",
        "v_no": voucher_no,
    })

    upd_payee_sql = text("""
        UPDATE iszdta."BIKRT9"
        SET "TNMRT9" = :payee,
            "TAXRT9" = :tax_id,
            "TA1RT9" = :addr1,
            "TA2RT9" = :addr2
        WHERE "DNORT9" = :v_no
    """)
    res = db.execute(upd_payee_sql, {
        "payee": req.payee_name,
        "tax_id": req.tax_id or "",
        "addr1": req.payee_address1 or "",
        "addr2": req.payee_address2 or "",
        "v_no": voucher_no,
    })
    if res.rowcount == 0:
        insert_payee_sql = text("""
            INSERT INTO iszdta."BIKRT9" (
                "YARRT9", "CMPRT9", "BRNRT9", "DCDRT9", "DNORT9", "SEQRT9",
                "TNMRT9", "TAXRT9", "TA1RT9", "TA2RT9"
            ) VALUES (
                :year, :cmp, :brn, :doc_code, :v_no, 1,
                :payee, :tax_id, :addr1, :addr2
            )
        """)
        db.execute(insert_payee_sql, {
            "year": req.fiscal_year,
            "cmp": req.company_code,
            "brn": req.branch_code,
            "doc_code": req.doc_code or "176",
            "v_no": voucher_no,
            "payee": req.payee_name,
            "tax_id": req.tax_id or "",
            "addr1": req.payee_address1 or "",
            "addr2": req.payee_address2 or "",
        })

    if req.invoices is not None and len(req.invoices) > 0:
        del_lines_sql = text("""
            DELETE FROM iszdta."BIKRT3"
            WHERE "DNORT3" = :v_no AND "DCDRT3" = '171'
        """)
        db.execute(del_lines_sql, {"v_no": voucher_no})

        for idx, inv in enumerate(req.invoices, 1):
            inv_dt_num = _parse_dmy_to_yymmdd(inv.invoice_date) or app_dt_num
            insert_line_sql = text("""
                INSERT INTO iszdta."BIKRT3" (
                    "STSRT3", "YARRT3", "CMPRT3", "BRNRT3", "DCDRT3", "DNORT3", "SEQRT3",
                    "RDCRT3", "RDNRT3", "RDTRT3", "DEPRT3", "VNORT3", "AMTRT3", "VAMRT3",
                    "VATRT3", "VPTRT3", "NARRT3"
                ) VALUES (
                    :status, :year, :cmp, :brn, '171', :v_no, :seq,
                    '602', :inv_no, :inv_dt, :dep, :vno, :amt, :wht,
                    :vat, :vat_rate, :narrative
                )
            """)
            db.execute(insert_line_sql, {
                "status": req.status or "A",
                "year": req.fiscal_year,
                "cmp": req.company_code,
                "brn": req.branch_code,
                "v_no": voucher_no,
                "seq": idx,
                "inv_no": inv.invoice_no,
                "inv_dt": inv_dt_num,
                "dep": inv.department or "00",
                "vno": req.vendor_code,
                "amt": inv.invoice_amount,
                "wht": inv.wht_amount,
                "vat": inv.vat_flag or "Y",
                "vat_rate": inv.vat_rate,
                "narrative": inv.narrative or req.narrative or "",
            })

    db.commit()
    return {"status": "success", "voucher_no": voucher_no, "message": f"ปรับปรุงใบอนุมัติการจ่ายเงินเลขที่ {voucher_no} สำเร็จ"}


@router.delete("/apm260c/vouchers/{voucher_no}")
@router.delete("/apm260c/{voucher_no}")
def cancel_apm260c_voucher(voucher_no: int, db: Session = Depends(get_db)):
    """Cancel payment voucher by setting status to 'I' (Inactive/Cancelled)"""
    cancel_sql = text("""
        UPDATE iszdta."BIKRT3"
        SET "STSRT3" = 'I'
        WHERE "DNORT3" = :v_no
    """)
    res = db.execute(cancel_sql, {"v_no": voucher_no})
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบอนุมัติการจ่ายเงินเลขที่ {voucher_no}")
    db.commit()
    return {"status": "success", "message": f"ยกเลิกใบอนุมัติการจ่ายเงินเลขที่ {voucher_no} เรียบร้อยแล้ว"}


# ==============================================================================
# 2. APM180C: เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่
# ==============================================================================

@router.get("/apm180c/vouchers")
def get_apm180c_vouchers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    company: Optional[str] = None,
    branch: Optional[str] = None,
    search: Optional[str] = None,
    send_status: Optional[str] = None,  # 'Y', 'N', 'all'
    db: Session = Depends(get_db)
):
    """
    List vouchers in BIKRT3 (DCDRT3 = '176') for submission to Head Office.
    Flag: TCFRT3 ('Y' = Sent to HO, 'N' = Pending)
    """
    conditions = ["r.\"DCDRT3\" = '176'"]
    params: Dict[str, Any] = {}

    if company:
        conditions.append("TRIM(r.\"CMPRT3\") = :company")
        params["company"] = company.strip()
    if branch:
        conditions.append("TRIM(r.\"BRNRT3\") = :branch")
        params["branch"] = branch.strip()
    if send_status and send_status != "all":
        conditions.append("COALESCE(TRIM(r.\"TCFRT3\"), 'N') = :send_status")
        params["send_status"] = send_status.strip()

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR TRIM(r."VNORT3") ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(COALESCE(r."AMTRT3", 0)), 0) AS total_amt
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            COALESCE(TRIM(p."TNMRT9"), TRIM(r."NARRT3"), '') AS payee_name,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS send_status,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        WHERE {where_clause}
        ORDER BY r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "voucher_no": int(r["voucher_no"]),
            "approval_date": _format_as400_dmy(r["approval_date_num"]),
            "approval_date_num": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date_formatted": _format_as400_dmy(r["approval_date_num"]),
            "due_date": _format_as400_dmy(r["due_date_num"]),
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "payee_name": r["payee_name"] or "",
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_code"] or "",
            "approved_amount": float(r["approved_amount"]),
            "total_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "total_tax": float(r["wht_amount"]),
            "net_amount": float(r["approved_amount"]) - float(r["wht_amount"]),
            "send_status": r["send_status"],
            "transfer_flag": r["send_status"],
            "send_status_label": "ส่ง สนญ. แล้ว" if r["send_status"] == "Y" else "รอส่ง สนญ.",
            "narrative": r["narrative"] or "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
    }


@router.post("/apm180c/send")
def process_apm180c_send(req: APM180BatchSendRequest, db: Session = Depends(get_db)):
    """Update transfer status (TCFRT3) for selected vouchers"""
    if not req.voucher_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบอนุมัติการจ่ายเงินอย่างน้อย 1 รายการ")

    sql = text("""
        UPDATE iszdta."BIKRT3"
        SET "TCFRT3" = :status
        WHERE "DNORT3" = ANY(:v_nos) AND "DCDRT3" = '176'
    """)
    db.execute(sql, {"status": req.send_status, "v_nos": req.voucher_nos})
    db.commit()

    msg = f"บันทึกส่งใบอนุมัติการจ่ายเงิน {len(req.voucher_nos)} รายการ ไปยังสำนักงานใหญ่เรียบร้อยแล้ว" if req.send_status == 'Y' else f"ยกเลิกการส่ง สนญ. {len(req.voucher_nos)} รายการเรียบร้อยแล้ว"
    return {"status": "success", "message": msg, "count": len(req.voucher_nos)}


# ==============================================================================
# 3. APM190C: จัดทำเอกสารใบอนุมัติจ่ายเงิน
# ==============================================================================

@router.get("/apm190c/documents")
def get_apm190c_documents(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List approval voucher document sets (from BIKRT3 176 / BIKRT9)"""
    return get_apm260c_vouchers(page=page, page_size=page_size, search=search, doc_type="176", db=db)


# ==============================================================================
# 4. APM195C: เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคาร
# ==============================================================================

@router.get("/apm195c/transfers")
def get_apm195c_transfers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    bank: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List vouchers for bank transfer (PINRT3 in ('L', 'U'))"""
    conditions = ["r.\"DCDRT3\" = '176'", "r.\"PINRT3\" IN ('L', 'U')"]
    params: Dict[str, Any] = {}

    if bank:
        conditions.append("TRIM(r.\"BAKRT3\") = :bank")
        params["bank"] = bank.strip()
    if search:
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0)), 0) AS total_net
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_net = float(totals["total_net"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            COALESCE(TRIM(p."TNMRT9"), TRIM(r."NARRT3"), '') AS payee_name,
            TRIM(r."BAKRT3") AS bank_code,
            b."TNMCDE" AS bank_name,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            TRIM(r."PINRT3") AS payin_type,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS transfer_status
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
        ORDER BY r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "voucher_no": int(r["voucher_no"]),
            "approval_date": _format_as400_dmy(r["approval_date_num"]),
            "approval_date_num": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date_formatted": _format_as400_dmy(r["approval_date_num"]),
            "due_date": _format_as400_dmy(r["due_date_num"]),
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "payee_name": r["payee_name"] or "",
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or r["bank_code"] or "",
            "approved_amount": float(r["approved_amount"]),
            "total_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "total_tax": float(r["wht_amount"]),
            "net_amount": float(r["net_amount"]),
            "payin_type": r["payin_type"],
            "transfer_status": r["transfer_status"],
            "transfer_flag": r["transfer_status"],
            "transfer_status_label": "โอนแล้ว" if r["transfer_status"] == "Y" else "รอโอนธนาคาร",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_net_sum": total_net,
    }


@router.post("/apm195c/process")
def process_apm195c_transfer(req: APM195ProcessTransferRequest, db: Session = Depends(get_db)):
    """Mark selected vouchers as processed for bank transfer"""
    if not req.voucher_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการโอนเงินอย่างน้อย 1 รายการ")

    sql = text("""
        UPDATE iszdta."BIKRT3"
        SET "TCFRT3" = 'Y'
        WHERE "DNORT3" = ANY(:v_nos) AND "DCDRT3" = '176'
    """)
    db.execute(sql, {"v_nos": req.voucher_nos})
    db.commit()

    return {"status": "success", "message": f"ดำเนินการสั่งโอนเงินผ่านธนาคารสำหรับ {len(req.voucher_nos)} รายการ สำเร็จ"}


# ==============================================================================
# 5. APM270C: จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ
# ==============================================================================

@router.get("/apm270c/payments")
def get_apm270c_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List official payment vouchers from BIKRT1"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if search:
        conditions.append("""(
            CAST(r."DNORT1" AS TEXT) ILIKE :search
            OR TRIM(r."RDNRT1") ILIKE :search
            OR TRIM(r."VNORT1") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(COALESCE(r."AMTRT1", 0)), 0) AS total_amt
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT1", 'A') AS status,
            TRIM(r."CMPRT1") AS company_code,
            TRIM(r."BRNRT1") AS branch_code,
            r."DNORT1" AS payment_no,
            r."IDTRT1" AS payment_date_num,
            TRIM(r."RDNRT1") AS ref_invoice_no,
            TRIM(r."VNORT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(r."VNORT1")) AS vendor_name,
            COALESCE(r."AMTRT1", 0) AS amount
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        WHERE {where_clause}
        ORDER BY r."DNORT1" DESC NULLS LAST, r."IDTRT1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "payment_no": int(r["payment_no"]) if r["payment_no"] is not None else 0,
            "payment_date": _format_as400_dmy(r["payment_date_num"]),
            "payment_date_num": int(r["payment_date_num"]) if r["payment_date_num"] else 0,
            "payment_date_formatted": _format_as400_dmy(r["payment_date_num"]),
            "ref_invoice_no": r["ref_invoice_no"] or "",
            "ref_voucher_no": r["ref_invoice_no"] or "",
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["vendor_name"] or "",
            "amount": float(r["amount"]),
            "total_amount": float(r["amount"]),
            "total_tax": 0.0,
            "net_amount": float(r["amount"]),
            "bank_code": "",
            "bank_name": "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
    }


# ==============================================================================
# 6. APM210C: จัดทำใบจ่ายเงินสด
# ==============================================================================

@router.get("/apm210c/cash-payments")
def get_apm210c_cash_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List cash payments (from BIKRT1 where PTPRT1 = 'C' or general)"""
    return get_apm270c_payments(page=page, page_size=page_size, search=search, db=db)


# ==============================================================================
# 7. APM280C: จัดทำการโอนเงินระหว่างสมุด
# ==============================================================================

@router.get("/apm280c/transfers")
def get_apm280c_transfers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List inter-bank / book transfers"""
    return get_apm270c_payments(page=page, page_size=page_size, search=search, db=db)


# ==============================================================================
# 8. APP210C: ตัดเช็คที่ถึงกำหนดขึ้นเงิน (Bank Reconcile)
# ==============================================================================

@router.get("/app210c/cheques")
def get_app210c_cheques(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    clear_status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List cheques from BIKYM2 / BIKRT1 for bank clearance"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if search:
        conditions.append("""(
            TRIM(y."RDNYM2") ILIKE :search
            OR TRIM(y."VNOYM2") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(COALESCE(y."AMTYM2", 0)), 0) AS total_amt
        FROM iszdta."BIKYM2" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(y."VNOYM2") = TRIM(v."VNOVM1")
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(y."STSYM2", 'A') AS status,
            TRIM(y."CMPYM2") AS company_code,
            TRIM(y."BRNYM2") AS branch_code,
            y."RDTYM2" AS cheque_date_num,
            TRIM(y."RDNYM2") AS cheque_no,
            TRIM(y."VNOYM2") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(y."VNOYM2")) AS vendor_name,
            COALESCE(y."AMTYM2", 0) AS amount,
            COALESCE(TRIM(y."PRTYM2"), 'N') AS clear_status
        FROM iszdta."BIKYM2" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(y."VNOYM2") = TRIM(v."VNOVM1")
        WHERE {where_clause}
        ORDER BY y."RDTYM2" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "cheque_no": r["cheque_no"] or "",
            "cheque_date": _format_as400_dmy(r["cheque_date_num"]),
            "cheque_date_num": int(r["cheque_date_num"]) if r["cheque_date_num"] else 0,
            "cheque_date_formatted": _format_as400_dmy(r["cheque_date_num"]),
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["vendor_name"] or "",
            "amount": float(r["amount"]),
            "clear_status": r["clear_status"],
            "status_label": "ขึ้นเงินแล้ว" if r["clear_status"] == "Y" else "ยังไม่ขึ้นเงิน",
            "clear_status_label": "ขึ้นเงินแล้ว" if r["clear_status"] == "Y" else "ยังไม่ขึ้นเงิน",
            "bank_code": "",
            "bank_name": "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
    }


@router.post("/app210c/clear")
def process_app210c_clear(req: APP210ClearChequesRequest, db: Session = Depends(get_db)):
    """Mark cheques as cleared in bank reconciliation"""
    if not req.cheque_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเช็คอย่างน้อย 1 รายการ")

    sql = text("""
        UPDATE iszdta."BIKYM2"
        SET "PRTYM2" = :status
        WHERE TRIM("RDNYM2") = ANY(:cheques)
    """)
    db.execute(sql, {"status": req.clear_status, "cheques": req.cheque_nos})
    db.commit()

    return {"status": "success", "message": f"บันทึกตัดเช็คขึ้นเงินเรียบร้อยแล้ว {len(req.cheque_nos)} ใบ"}


# ==============================================================================
# 9. APM240C: ทำการเปลี่ยนหรือแลกเช็ค
# ==============================================================================

@router.get("/apm240c/returned-cheques")
def get_apm240c_returned_cheques(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List cheques for replacement / exchange"""
    return get_app210c_cheques(page=page, page_size=page_size, search=search, db=db)


@router.post("/apm240c/replace")
def process_apm240c_replace(req: APM240ReplaceChequeRequest, db: Session = Depends(get_db)):
    """Record cheque exchange / replacement"""
    if not req.original_cheque_no or not req.new_cheque_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็คเดิมและเลขที่เช็คใหม่")

    # Cancel old cheque and issue replacement
    sql = text("""
        UPDATE iszdta."BIKYM2"
        SET "RDNYM2" = :new_chq, "STSYM2" = 'A'
        WHERE TRIM("RDNYM2") = :old_chq
    """)
    res = db.execute(sql, {"new_chq": req.new_cheque_no.strip(), "old_chq": req.original_cheque_no.strip()})
    db.commit()

    return {"status": "success", "message": f"เปลี่ยนเช็คเลขที่ {req.original_cheque_no} เป็น {req.new_cheque_no} เรียบร้อยแล้ว"}


# ==============================================================================
# 10. APR220C: รายงาน ตรวจสอบใบขออนุมัติจ่ายประจำวัน (Daily Approval Voucher Audit)
# ==============================================================================

@router.get("/apr220c/report")
@router.get("/apr220c")
def get_apr220c_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: str = "voucher_no",
    page: int = Query(1, ge=1),
    page_size: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """Daily Payment Approval Voucher Audit Report (APR220C / BIKRT3 176)"""
    where_clauses = ["r.\"DCDRT3\" = '176'"]
    params: dict = {}

    if branch_code and branch_code != "ALL":
        where_clauses.append("TRIM(r.\"BRNRT3\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        where_clauses.append("TRIM(r.\"DEPRT3\") = :dept_code")
        params["dept_code"] = dept_code.strip()

    # Dates
    start_num = _parse_dmy_to_yymmdd(start_date) if start_date else None
    end_num = _parse_dmy_to_yymmdd(end_date) if end_date else None

    if start_num:
        where_clauses.append("r.\"IDTRT3\" >= :start_date")
        params["start_date"] = start_num
    if end_num:
        where_clauses.append("r.\"IDTRT3\" <= :end_date")
        params["end_date"] = end_num

    where_sql = " AND ".join(where_clauses)
    order_clause = "r.\"DNORT3\" DESC" if sort_by == "voucher_no" else "r.\"IDTRT3\" DESC, r.\"DNORT3\" DESC"

    sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS voucher_date,
            r."VNORT3" AS vendor_code,
            COALESCE(p."TNMRT9", v."TNMVM1", r."NARRT3") AS payee_name,
            r."DEPRT3" AS dept_code,
            r."PINRT3" AS payin_type,
            r."BAKRT3" AS bank_code,
            COALESCE(bk."TNMCDE", r."BAKRT3") AS bank_name,
            r."RGDRT3" AS cheque_no,
            r."AMTRT3" AS total_amount,
            COALESCE(r."VAMRT3", 0) AS total_tax,
            (r."AMTRT3" - COALESCE(r."VAMRT3", 0)) AS net_amount,
            r."TCFRT3" AS transfer_flag,
            r."NARRT3" AS remark
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON p."DNORT9" = r."DNORT3"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT3")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_sql}
        ORDER BY {order_clause}
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_gross = 0.0
    total_tax = 0.0
    total_net = 0.0

    search_lower = search.lower().strip() if search else None

    for r in rows:
        v_no = int(r["voucher_no"])
        payee = (r["payee_name"] or "").strip()
        vendor_c = (r["vendor_code"] or "").strip()
        bank_n = (r["bank_name"] or "").strip()
        chq = str(r["cheque_no"] or "").strip()
        if chq == "0":
            chq = ""

        # Search filter
        if search_lower:
            text_pool = f"{v_no} {payee} {vendor_c} {bank_n} {chq}".lower()
            if search_lower not in text_pool:
                continue

        g_amt = float(r["total_amount"] or 0)
        t_amt = float(r["total_tax"] or 0)
        n_amt = float(r["net_amount"] or 0)

        total_gross += g_amt
        total_tax += t_amt
        total_net += n_amt

        items.append({
            "status": r["status"],
            "voucher_no": v_no,
            "voucher_date": int(r["voucher_date"] or 0),
            "voucher_date_formatted": _format_as400_dmy(r["voucher_date"]),
            "vendor_code": vendor_c,
            "payee_name": payee,
            "dept_code": (r["dept_code"] or "").strip(),
            "payin_type": (r["payin_type"] or "").strip(),
            "bank_code": (r["bank_code"] or "").strip(),
            "bank_name": bank_n,
            "cheque_no": chq,
            "total_amount": g_amt,
            "total_tax": t_amt,
            "net_amount": n_amt,
            "transfer_flag": r["transfer_flag"],
            "remark": (r["remark"] or "").strip(),
        })

    total_records = len(items)
    start_idx = (page - 1) * page_size
    paged_items = items[start_idx : start_idx + page_size]

    return {
        "items": paged_items,
        "total": total_records,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_count": total_records,
            "total_gross": total_gross,
            "total_tax": total_tax,
            "total_net": total_net,
        }
    }


# ==============================================================================
# 11. APR200C: รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน (Daily Reference / Invoice Audit)
# ==============================================================================

@router.get("/apr200c/report")
@router.get("/apr200c")
def get_apr200c_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """Daily Reference Document / Invoices Audit Report (APR200C / BIKRT3 171)"""
    where_clauses = ["r.\"DCDRT3\" = '171'"]
    params: dict = {}

    if branch_code and branch_code != "ALL":
        where_clauses.append("TRIM(r.\"BRNRT3\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        where_clauses.append("TRIM(r.\"DEPRT3\") = :dept_code")
        params["dept_code"] = dept_code.strip()

    start_num = _parse_dmy_to_yymmdd(start_date) if start_date else None
    end_num = _parse_dmy_to_yymmdd(end_date) if end_date else None

    if start_num:
        where_clauses.append("r.\"IDTRT3\" >= :start_date")
        params["start_date"] = start_num
    if end_num:
        where_clauses.append("r.\"IDTRT3\" <= :end_date")
        params["end_date"] = end_num

    where_sql = " AND ".join(where_clauses)

    sql = text(f"""
        SELECT 
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS voucher_date,
            r."RDNRT3" AS ref_doc_no,
            r."RDTRT3" AS ref_doc_date,
            r."VNORT3" AS vendor_code,
            COALESCE(v."TNMVM1", r."NARRT3") AS vendor_name,
            r."DEPRT3" AS dept_code,
            r."DDTRT3" AS due_date,
            r."AMTRT3" AS gross_amount,
            COALESCE(r."VAMRT3", 0) AS tax_amount,
            (r."AMTRT3" - COALESCE(r."VAMRT3", 0)) AS net_amount,
            r."NARRT3" AS remark
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT3")
        WHERE {where_sql}
        ORDER BY r."DNORT3" DESC, r."RDNRT3" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_gross = 0.0
    total_tax = 0.0
    total_net = 0.0

    search_lower = search.lower().strip() if search else None

    for r in rows:
        v_no = int(r["voucher_no"])
        ref_no = (r["ref_doc_no"] or "").strip()
        v_name = (r["vendor_name"] or "").strip()
        v_code = (r["vendor_code"] or "").strip()

        if search_lower:
            text_pool = f"{v_no} {ref_no} {v_name} {v_code}".lower()
            if search_lower not in text_pool:
                continue

        g_amt = float(r["gross_amount"] or 0)
        t_amt = float(r["tax_amount"] or 0)
        n_amt = float(r["net_amount"] or 0)

        total_gross += g_amt
        total_tax += t_amt
        total_net += n_amt

        items.append({
            "voucher_no": v_no,
            "voucher_date": int(r["voucher_date"] or 0),
            "voucher_date_formatted": _format_as400_dmy(r["voucher_date"]),
            "ref_doc_no": ref_no,
            "ref_doc_date_formatted": _format_as400_dmy(r["ref_doc_date"]),
            "vendor_code": v_code,
            "vendor_name": v_name,
            "dept_code": (r["dept_code"] or "").strip(),
            "due_date_formatted": _format_as400_dmy(r["due_date"]),
            "gross_amount": g_amt,
            "tax_amount": t_amt,
            "net_amount": n_amt,
            "remark": (r["remark"] or "").strip(),
        })

    total_records = len(items)
    start_idx = (page - 1) * page_size
    paged_items = items[start_idx : start_idx + page_size]

    return {
        "items": paged_items,
        "total": total_records,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_count": total_records,
            "total_gross": total_gross,
            "total_tax": total_tax,
            "total_net": total_net,
        }
    }


# ==============================================================================
# 12. APR210C: รายงาน ตรวจสอบการจ่ายเงินประจำวัน (Daily Payment Transactions Audit)
# ==============================================================================

@router.get("/apr210c/report")
@router.get("/apr210c")
def get_apr210c_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    branch_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """Daily Payment Transactions Audit Report (APR210C / BIKRT1)"""
    where_clauses = ["1=1"]
    params: dict = {}

    if branch_code and branch_code != "ALL":
        where_clauses.append("TRIM(r.\"BRNRT1\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    start_num = _parse_dmy_to_yymmdd(start_date) if start_date else None
    end_num = _parse_dmy_to_yymmdd(end_date) if end_date else None

    if start_num:
        where_clauses.append("r.\"IDTRT1\" >= :start_date")
        params["start_date"] = start_num
    if end_num:
        where_clauses.append("r.\"IDTRT1\" <= :end_date")
        params["end_date"] = end_num

    where_sql = " AND ".join(where_clauses)

    sql = text(f"""
        SELECT 
            r."DNORT1" AS payment_no,
            r."IDTRT1" AS payment_date,
            r."VNORT1" AS vendor_code,
            COALESCE(v."TNMVM1", r."NARRT1") AS payee_name,
            r."DCDRT1" AS doc_code,
            r."DEPRT1" AS dept_code,
            r."BAKRT1" AS bank_code,
            COALESCE(bk."TNMCDE", r."BAKRT1") AS bank_name,
            r."RDNRT1" AS ref_doc_no,
            r."AMTRT1" AS amount,
            r."NARRT1" AS remark
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT1")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT1")
        WHERE {where_sql}
        ORDER BY r."DNORT1" DESC
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_amount = 0.0

    search_lower = search.lower().strip() if search else None

    for r in rows:
        p_no = int(r["payment_no"])
        payee = (r["payee_name"] or "").strip()
        v_code = (r["vendor_code"] or "").strip()
        bank_n = (r["bank_name"] or "").strip()
        ref_no = (r["ref_doc_no"] or "").strip()

        if search_lower:
            text_pool = f"{p_no} {payee} {v_code} {bank_n} {ref_no}".lower()
            if search_lower not in text_pool:
                continue

        amt = float(r["amount"] or 0)
        total_amount += amt

        items.append({
            "payment_no": p_no,
            "payment_date": int(r["payment_date"] or 0),
            "payment_date_formatted": _format_as400_dmy(r["payment_date"]),
            "vendor_code": v_code,
            "payee_name": payee,
            "doc_code": (r["doc_code"] or "").strip(),
            "dept_code": (r["dept_code"] or "").strip(),
            "bank_code": (r["bank_code"] or "").strip(),
            "bank_name": bank_n,
            "ref_doc_no": ref_no,
            "amount": amt,
            "remark": (r["remark"] or "").strip(),
        })

    total_records = len(items)
    start_idx = (page - 1) * page_size
    paged_items = items[start_idx : start_idx + page_size]

    return {
        "items": paged_items,
        "total": total_records,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_count": total_records,
            "total_amount": total_amount,
        }
    }

