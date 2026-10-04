"""
Receipts & Cheques Management (System 9) API Router
Blueprint: IBM AS/400 Library ISZLIB/CUSSRC & ARSRC
Programs: ARM200C, ARM210C, ARM220C, ARM230C, ARM240C, ARR210C, ARR230C
Database: PostgreSQL schema iszdta (BIKRTX, BIKRT1, BIKRT2, BIKRT4, BIKAM1, BIKAM2, BIKCM1, BIKCDE)
"""
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY AS/400 2-digit year standard"""
    if num_date is None or num_date == "" or num_date == 0:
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
            return f"{dd}/{mm}/{yyyy[-2:]}"
        return str(val)
    except Exception:
        return str(num_date)


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYMMDD into integer YYMMDD"""
    if not date_str:
        return None
    s = date_str.strip()
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:].zfill(2)
            return int(f"{yy}{mm}{dd}")
    elif len(s) == 6 and s.isdigit():
        return int(s)
    elif len(s) == 8 and s.isdigit():
        return int(s[2:])
    return None


# ─── Pydantic Request Models ──────────────────────────────────────────────────
class BillingNoteItem(BaseModel):
    invoice_no: str
    doc_code: Optional[str] = "125"
    amount: float


class BillingNoteCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    billing_date: Optional[str] = None
    due_date: Optional[str] = None
    department: Optional[str] = "01"
    items: List[BillingNoteItem]
    notes: Optional[str] = None


class ReceiptPaymentItem(BaseModel):
    invoice_no: str
    doc_code: Optional[str] = "125"
    amount_paid: float
    discount: Optional[float] = 0.0


class ReceiptPaymentRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    payment_date: Optional[str] = None
    payment_type: str = "L"  # L = Cash (เงินสด), C = Cheque (เช็ค), T = Transfer (โอนเงิน)
    bank_code: Optional[str] = None
    cheque_no: Optional[str] = None
    cheque_date: Optional[str] = None
    pay_in_type: Optional[str] = "L"  # L = Local, U = Upcountry
    department: Optional[str] = "01"
    invoices: List[ReceiptPaymentItem]
    notes: Optional[str] = None


class ChequeDepositRequest(BaseModel):
    cheque_no: str
    clear_date: Optional[str] = None
    bank_code: Optional[str] = None
    pay_in_type: Optional[str] = "L"
    notes: Optional[str] = None


class ChequeExchangeRequest(BaseModel):
    old_cheque_no: str
    exchange_type: str = "new_cheque"  # "new_cheque" or "cash"
    new_cheque_no: Optional[str] = None
    new_cheque_date: Optional[str] = None
    new_bank_code: Optional[str] = None
    amount: Optional[float] = None
    reason: Optional[str] = None


class AdvanceApplyRequest(BaseModel):
    advance_no: str
    customer_code: str
    invoice_no: str
    amount_to_apply: float


# ─── 1. ARM200C: ใบวางบิล (Billing Notes) ─────────────────────────────────────
@router.get("/billing-notes")
def list_billing_notes(
    search: Optional[str] = Query(None, description="Search note no, customer code, or name"),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    view_mode: str = Query("summary", description="View mode: summary (grouped by billing note) or detail (item lines)"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARM200C: ออกใบวางบิล อ้างถึงใบกำกับภาษี (Billing Notes)
    Source: BIKRTX joined with BIKCM1, BIKRT4, BIKSV1
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code:
        conditions.append('TRIM(x."CMPRTX") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code:
        conditions.append('TRIM(x."BRNRTX") = :brn')
        params["brn"] = branch_code.strip()

    if customer_code:
        conditions.append('TRIM(x."CNORTX") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if department:
        conditions.append('TRIM(x."DEPRTX") = :dept')
        params["dept"] = department.strip()

    if doc_code:
        conditions.append('TRIM(x."DCDRTX") = :dcd')
        params["dcd"] = doc_code.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('x."IDTRTX" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('x."IDTRTX" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(x."DNORTX"::text ILIKE :s OR x."CNORTX" ILIKE :s OR c."TNMCM1" ILIKE :s OR x."RDNRTX" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    cust_name_expr = """
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (SELECT NULLIF(TRIM("NARRT4"), '') FROM iszdta."BIKRT4" WHERE TRIM("CNORT4") = TRIM(x."CNORTX") AND "NARRT4" IS NOT NULL LIMIT 1),
            (SELECT NULLIF(TRIM("TNMSV1"), '') FROM iszdta."BIKSV1" WHERE TRIM("CNOSV1") = TRIM(x."CNORTX") AND "TNMSV1" IS NOT NULL LIMIT 1),
            CASE WHEN TRIM(x."CNORTX") ~ '^2' THEN 'นิติบุคคล (' || TRIM(x."CNORTX") || ')'
                 WHEN TRIM(x."CNORTX") ~ '^1' THEN 'บุคคลทั่วไป (' || TRIM(x."CNORTX") || ')'
                 ELSE 'ลูกค้าทั่วไป (' || TRIM(x."CNORTX") || ')' END
        )
    """

    if view_mode == "summary":
        # Grouped by billing note: 1 row per billing note
        sql_count = text(f"""
            SELECT 
                COUNT(DISTINCT (x."CMPRTX" || '-' || x."BRNRTX" || '-' || x."DNORTX"::text)) as total_count,
                COALESCE(SUM(x."AMTRTX"), 0) as total_amount
            FROM iszdta."BIKRTX" x
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(x."CNORTX") = TRIM(c."CNOCM1")
            WHERE {where_clause}
        """)
        totals = db.execute(sql_count, params).mappings().first()
        total_count = totals["total_count"] if totals else 0
        total_amount = float(totals["total_amount"]) if totals else 0.0

        sql_query = text(f"""
            SELECT 
                x."CMPRTX" as company_code,
                x."BRNRTX" as branch_code,
                x."DNORTX" as billing_no,
                x."DCDRTX" as doc_code,
                MAX(x."CNORTX") as customer_code,
                MAX({cust_name_expr}) as customer_name,
                MAX(x."IDTRTX") as billing_date_num,
                MAX(x."RDTRTX") as ref_date_num,
                MAX(x."DDTRTX") as due_date_num,
                COALESCE(SUM(x."AMTRTX"), 0) as total_amount,
                COUNT(x."SEQRTX") as items_count,
                STRING_AGG(DISTINCT TRIM(x."RDNRTX"), ', ') as ref_invoices,
                MAX(TRIM(COALESCE(x."DEPRTX", ''))) as department,
                MAX(TRIM(COALESCE(x."STSRTX", 'A'))) as status
            FROM iszdta."BIKRTX" x
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(x."CNORTX") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            GROUP BY x."CMPRTX", x."BRNRTX", x."DNORTX", x."DCDRTX"
            ORDER BY 
                x."DNORTX" DESC,
                x."BRNRTX" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql_query, params).mappings().fetchall()

        items = []
        for r in rows:
            billing_d = format_as400_date(r["billing_date_num"])
            due_d = format_as400_date(r["due_date_num"])
            if not due_d:
                due_d = "-"

            items.append({
                "company_code": (r["company_code"] or "").strip(),
                "branch_code": (r["branch_code"] or "").strip(),
                "billing_no": str(int(r["billing_no"])) if r["billing_no"] is not None else "",
                "doc_code": (r["doc_code"] or "").strip(),
                "customer_code": (r["customer_code"] or "").strip(),
                "customer_name": (r["customer_name"] or "").strip(),
                "billing_date": billing_d,
                "due_date": due_d,
                "amount": float(r["total_amount"]),
                "total_amount": float(r["total_amount"]),
                "items_count": int(r["items_count"] or 1),
                "ref_invoice_no": (r["ref_invoices"] or "").strip(),
                "ref_invoices": (r["ref_invoices"] or "").strip(),
                "department": r["department"],
                "status": r["status"] or "A",
            })

    else:
        # Detail mode: item lines
        sql_count = text(f"""
            SELECT COUNT(*) as total_count, COALESCE(SUM(x."AMTRTX"), 0) as total_amount
            FROM iszdta."BIKRTX" x
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(x."CNORTX") = TRIM(c."CNOCM1")
            WHERE {where_clause}
        """)
        totals = db.execute(sql_count, params).mappings().first()
        total_count = totals["total_count"] if totals else 0
        total_amount = float(totals["total_amount"]) if totals else 0.0

        sql_query = text(f"""
            SELECT 
                x."CMPRTX" as company_code,
                x."BRNRTX" as branch_code,
                x."DNORTX" as billing_no,
                x."DCDRTX" as doc_code,
                x."SEQRTX" as sequence,
                x."CNORTX" as customer_code,
                {cust_name_expr} as customer_name,
                x."RDCRTX" as ref_doc_code,
                x."RDNRTX" as ref_invoice_no,
                x."IDTRTX" as billing_date_num,
                x."RDTRTX" as ref_date_num,
                x."DDTRTX" as due_date_num,
                COALESCE(x."AMTRTX", 0) as amount,
                TRIM(COALESCE(x."DEPRTX", '')) as department,
                TRIM(COALESCE(x."STSRTX", 'A')) as status
            FROM iszdta."BIKRTX" x
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(x."CNORTX") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            ORDER BY 
                x."DNORTX" DESC,
                x."BRNRTX" ASC,
                x."SEQRTX" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql_query, params).mappings().fetchall()

        items = []
        for r in rows:
            billing_d = format_as400_date(r["billing_date_num"])
            due_d = format_as400_date(r["due_date_num"])
            if not due_d:
                due_d = "-"

            items.append({
                "company_code": (r["company_code"] or "").strip(),
                "branch_code": (r["branch_code"] or "").strip(),
                "billing_no": str(int(r["billing_no"])) if r["billing_no"] is not None else "",
                "doc_code": (r["doc_code"] or "").strip(),
                "sequence": int(r["sequence"] or 0),
                "customer_code": (r["customer_code"] or "").strip(),
                "customer_name": (r["customer_name"] or "").strip(),
                "ref_doc_code": (r["ref_doc_code"] or "").strip(),
                "ref_invoice_no": (r["ref_invoice_no"] or "").strip(),
                "billing_date": billing_d,
                "ref_date": format_as400_date(r["ref_date_num"]),
                "due_date": due_d,
                "amount": float(r["amount"]),
                "total_amount": float(r["amount"]),
                "department": r["department"],
                "status": r["status"] or "A",
            })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
        "view_mode": view_mode,
    }


@router.get("/billing-notes/{billing_no}")
def get_billing_note_detail(
    billing_no: str,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get detailed information for a single Billing Note including all line items.
    Used for Paper Card Voucher Modal (ARR410P) and Screen Views (SCRN01, SCRN02, SFL03, SCRN03).
    """
    clean_no = billing_no.strip()
    conditions = ['x."DNORTX"::text = :dno']
    params: Dict[str, Any] = {"dno": clean_no}

    if company_code:
        conditions.append('TRIM(x."CMPRTX") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        conditions.append('TRIM(x."BRNRTX") = :brn')
        params["brn"] = branch_code.strip()

    where_clause = " AND ".join(conditions)

    cust_name_expr = """
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (SELECT NULLIF(TRIM("NARRT4"), '') FROM iszdta."BIKRT4" WHERE TRIM("CNORT4") = TRIM(x."CNORTX") AND "NARRT4" IS NOT NULL LIMIT 1),
            (SELECT NULLIF(TRIM("TNMSV1"), '') FROM iszdta."BIKSV1" WHERE TRIM("CNOSV1") = TRIM(x."CNORTX") AND "TNMSV1" IS NOT NULL LIMIT 1),
            CASE WHEN TRIM(x."CNORTX") ~ '^2' THEN 'นิติบุคคล (' || TRIM(x."CNORTX") || ')'
                 WHEN TRIM(x."CNORTX") ~ '^1' THEN 'บุคคลทั่วไป (' || TRIM(x."CNORTX") || ')'
                 ELSE 'ลูกค้าทั่วไป (' || TRIM(x."CNORTX") || ')' END
        )
    """

    sql_lines = text(f"""
        SELECT 
            x."CMPRTX" as company_code,
            x."BRNRTX" as branch_code,
            x."DNORTX" as billing_no,
            x."DCDRTX" as doc_code,
            x."SEQRTX" as sequence,
            x."CNORTX" as customer_code,
            {cust_name_expr} as customer_name,
            TRIM(COALESCE(c."TA1CM1", '')) as customer_address1,
            TRIM(COALESCE(c."TA2CM1", '')) as customer_address2,
            x."RDCRTX" as ref_doc_code,
            x."RDNRTX" as ref_invoice_no,
            x."IDTRTX" as billing_date_num,
            x."RDTRTX" as ref_date_num,
            x."DDTRTX" as due_date_num,
            COALESCE(x."AMTRTX", 0) as amount,
            TRIM(COALESCE(x."DEPRTX", '')) as department,
            TRIM(COALESCE(x."STSRTX", 'A')) as status
        FROM iszdta."BIKRTX" x
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(x."CNORTX") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY x."SEQRTX" ASC
    """)
    rows = db.execute(sql_lines, params).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"Billing Note #{clean_no} not found")

    first = rows[0]
    total_amount = sum(float(r["amount"]) for r in rows)
    b_date = format_as400_date(first["billing_date_num"])
    d_date = format_as400_date(first["due_date_num"])
    if not d_date:
        d_date = "-"

    company_code_val = (first["company_code"] or "99").strip()
    company_name = "บ.ระยองอีซูซุเซลส์ จก." if company_code_val == "99" else f"บริษัท {company_code_val}"
    branch_code_val = (first["branch_code"] or "00").strip()
    branch_name = "สำนักงานใหญ่" if branch_code_val in ["00", ""] else f"สาขา {branch_code_val}"

    items = []
    for r in rows:
        r_due = format_as400_date(r["due_date_num"])
        if not r_due:
            r_due = "-"

        items.append({
            "sequence": int(r["sequence"] or 0),
            "ref_doc_code": (r["ref_doc_code"] or "").strip(),
            "ref_invoice_no": (r["ref_invoice_no"] or "").strip(),
            "ref_date": format_as400_date(r["ref_date_num"]),
            "due_date": r_due,
            "amount": float(r["amount"]),
            "department": r["department"],
            "status": r["status"] or "A",
            "customer_code": (r["customer_code"] or "").strip(),
            "customer_name": (r["customer_name"] or "").strip(),
        })

    return {
        "billing_no": str(int(first["billing_no"])),
        "doc_code": (first["doc_code"] or "").strip(),
        "company_code": company_code_val,
        "company_name": company_name,
        "branch_code": branch_code_val,
        "branch_name": branch_name,
        "customer_code": (first["customer_code"] or "").strip(),
        "customer_name": (first["customer_name"] or "").strip(),
        "customer_address1": (first["customer_address1"] or "").strip(),
        "customer_address2": (first["customer_address2"] or "").strip(),
        "billing_date": b_date,
        "due_date": d_date,
        "department": first["department"],
        "status": first["status"] or "A",
        "total_amount": total_amount,
        "items_count": len(items),
        "items": items,
    }


@router.get("/customers/lookup")
def lookup_customers_for_receipts(
    search: Optional[str] = Query(None, description="Search customer code or name"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Lookup customers from BIKCM1, BIKRT4, BIKSV1, and BIKAM1 for F4 Customer Prompt (SFLCNO)
    """
    cond = ""
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond = "WHERE (customer_code ILIKE :s OR customer_name ILIKE :s)"

    sql = text(f"""
        SELECT customer_code, customer_name, address, credit_days
        FROM (
            SELECT 
                TRIM("CNOCM1") AS customer_code,
                TRIM("TNMCM1") AS customer_name,
                TRIM(COALESCE("TA1CM1", '')) AS address,
                30 AS credit_days
            FROM iszdta."BIKCM1"
            WHERE "CNOCM1" IS NOT NULL AND TRIM("CNOCM1") != ''
            
            UNION
            
            SELECT DISTINCT ON (TRIM("CNORT4"))
                TRIM("CNORT4") AS customer_code,
                TRIM("NARRT4") AS customer_name,
                '' AS address,
                30 AS credit_days
            FROM iszdta."BIKRT4"
            WHERE "CNORT4" IS NOT NULL AND TRIM("CNORT4") != '' 
              AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
              AND TRIM("CNORT4") NOT IN (SELECT TRIM("CNOCM1") FROM iszdta."BIKCM1" WHERE "CNOCM1" IS NOT NULL)

            UNION

            SELECT DISTINCT ON (TRIM("CNOSV1"))
                TRIM("CNOSV1") AS customer_code,
                TRIM("TNMSV1") AS customer_name,
                '' AS address,
                30 AS credit_days
            FROM iszdta."BIKSV1"
            WHERE "CNOSV1" IS NOT NULL AND TRIM("CNOSV1") != '' 
              AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
              AND TRIM("CNOSV1") NOT IN (SELECT TRIM("CNOCM1") FROM iszdta."BIKCM1" WHERE "CNOCM1" IS NOT NULL)
        ) combined
        {cond}
        ORDER BY 
            (CASE WHEN customer_code ~ '^[0-9]' THEN 2 ELSE 1 END),
            customer_code ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return {
        "items": [
            {
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "address": r["address"],
                "credit_days": r["credit_days"],
            }
            for r in rows
        ],
        "count": len(rows),
    }


@router.post("/billing-notes")
def create_billing_note(
    req: BillingNoteCreateRequest,
    db: Session = Depends(get_db),
):
    """
    ARM200C Action: ออกใบวางบิลใหม่ (Create Billing Note)
    """
    # 1. Get next billing note number
    sql_max = text('SELECT COALESCE(MAX("DNORTX"), 10000) FROM iszdta."BIKRTX"')
    max_no = db.execute(sql_max).scalar()
    new_billing_no = int(max_no) + 1

    # Date formatting to AS/400 YYMMDD
    b_date = parse_date_to_as400(req.billing_date) or int(datetime.now().strftime("%y%m%d"))
    d_date = parse_date_to_as400(req.due_date) or b_date

    # 2. Insert items
    seq = 1
    total_amt = Decimal("0.00")
    for item in req.items:
        amt = Decimal(str(item.amount))
        total_amt += amt
        sql_insert = text("""
            INSERT INTO iszdta."BIKRTX" (
                "CMPRTX", "BRNRTX", "DNORTX", "DCDRTX", "SEQRTX",
                "CNORTX", "RDCRTX", "RDNRTX", "IDTRTX", "RDTRTX",
                "DDTRTX", "AMTRTX", "DEPRTX", "STSRTX", "YARRTX"
            ) VALUES (
                :cmp, :brn, :dno, :dcd, :seq,
                :cno, :rdc, :rdn, :idt, :rdt,
                :ddt, :amt, :dep, :sts, :yar
            )
        """)
        db.execute(sql_insert, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "dno": new_billing_no,
            "dcd": "125",
            "seq": seq,
            "cno": req.customer_code.strip()[:7],
            "rdc": item.doc_code or "125",
            "rdn": item.invoice_no[:30],
            "idt": b_date,
            "rdt": b_date,
            "ddt": d_date,
            "amt": amt,
            "dep": (req.department or "01")[:2],
            "sts": "A",
            "yar": int(str(b_date)[:2]),
        })
        seq += 1

    db.commit()
    return {
        "success": True,
        "billing_no": str(new_billing_no),
        "total_amount": float(total_amt),
        "items_count": len(req.items),
        "message": f"ออกใบวางบิลเลขที่ {new_billing_no} สำเร็จ",
    }


# ─── 2. Invoices List for Billing/Receipt (BIKAM1) ────────────────────────────
@router.get("/invoices")
def list_invoices_for_receipts(
    customer_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    unpaid_only: bool = Query(True),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List customer invoices from BIKAM1 with outstanding balance (BALAM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if unpaid_only:
        conditions.append('a."BALAM1" > 0')

    if customer_code:
        conditions.append('TRIM(a."CNOAM1") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(a."DNOAM1" ILIKE :s OR a."CNOAM1" ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            a."CMPAM1" as company_code,
            a."BRNAM1" as branch_code,
            TRIM(a."CNOAM1") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM1") || ')') as customer_name,
            TRIM(a."DCDAM1") as doc_code,
            TRIM(a."DNOAM1") as invoice_no,
            a."IDTAM1" as invoice_date_num,
            a."DDTAM1" as due_date_num,
            COALESCE(a."AMTAM1", 0) as total_amount,
            COALESCE(a."BALAM1", 0) as balance_amount,
            TRIM(COALESCE(a."STSAM1", 'A')) as status,
            TRIM(COALESCE(a."DEPAM1", '01')) as department
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(a."CNOAM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(a."CNOAM1") ASC,
            a."DNOAM1" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "company_code": (r["company_code"] or "").strip(),
            "branch_code": (r["branch_code"] or "").strip(),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "doc_code": r["doc_code"],
            "invoice_no": r["invoice_no"],
            "invoice_date": format_as400_date(r["invoice_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "total_amount": float(r["total_amount"]),
            "balance_amount": float(r["balance_amount"]),
            "status": r["status"],
            "department": r["department"],
        })

    return {"items": items, "count": len(items)}


# ─── 3. ARM210C: บันทึกและออกใบเสร็จรับเงิน (Official Receipts) ────────────────
@router.get("/banks/lookup")
def lookup_banks_for_receipts(
    search: Optional[str] = Query(None, description="Search bank code or name"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    Lookup bank codes from BIKCDE (CIDCDE='BK') for SFLBNK prompt
    """
    safe_limit = limit if isinstance(limit, int) else 50
    conditions = ["TRIM(\"CIDCDE\") = 'BK'"]
    params: Dict[str, Any] = {"limit": safe_limit}
    if search and isinstance(search, str) and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("(TRIM(\"CNOCDE\") ILIKE :s OR TRIM(\"TNMCDE\") ILIKE :s)")
    where_sql = " AND ".join(conditions)
    sql = text(f"""
        SELECT TRIM("CNOCDE") as bank_code, TRIM("TNMCDE") as bank_name
        FROM iszdta."BIKCDE"
        WHERE {where_sql}
        ORDER BY TRIM("CNOCDE") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return {"items": [{"bank_code": r["bank_code"], "bank_name": r["bank_name"]} for r in rows]}


@router.get("/departments/lookup")
def lookup_departments_for_receipts(
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    Lookup department codes from BIKCDE (CIDCDE='DP') for SFLDEP prompt
    """
    safe_limit = limit if isinstance(limit, int) else 50
    sql = text("""
        SELECT TRIM("CNOCDE") as department_code, TRIM("TNMCDE") as department_name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY TRIM("CNOCDE") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, {"limit": safe_limit}).mappings().fetchall()
    return {"items": [{"department_code": r["department_code"], "department_name": r["department_name"]} for r in rows]}


@router.get("/receipts")
def list_receipts(
    search: Optional[str] = Query(None, description="Search receipt no, invoice no, customer, or cheque"),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    payment_type: Optional[str] = Query(None, description="L=Cash, C=Cheque, T=Transfer"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    view_mode: str = Query("summary", description="View mode: summary (grouped by receipt note) or detail (item lines)"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARM210C / ARR230C: ออกใบเสร็จรับเงิน & ตรวจสอบใบรับเงิน
    Source: BIKAM2 joined with BIKCM1, BIKRT4, BIKSV1
    """
    conditions = ["1=1"]
    safe_limit = limit if isinstance(limit, int) else 500
    safe_offset = offset if isinstance(offset, int) else 0
    params: Dict[str, Any] = {"limit": safe_limit, "offset": safe_offset}

    if company_code and isinstance(company_code, str):
        conditions.append('TRIM(m."CMPAM2") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and isinstance(branch_code, str):
        conditions.append('TRIM(m."BRNAM2") = :brn')
        params["brn"] = branch_code.strip()

    if customer_code and isinstance(customer_code, str):
        conditions.append('TRIM(m."CNOAM2") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if department and isinstance(department, str):
        conditions.append('TRIM(m."DEPAM2") = :dept')
        params["dept"] = department.strip()

    if doc_code and isinstance(doc_code, str):
        conditions.append('TRIM(m."DCDAM2") = :dcd')
        params["dcd"] = doc_code.strip()

    if payment_type and isinstance(payment_type, str) and payment_type != "ALL":
        conditions.append('TRIM(m."PAYAM2") = :pay')
        params["pay"] = payment_type.strip().upper()

    if from_date and isinstance(from_date, str):
        f_date = parse_date_to_as400(from_date)
        if f_date:
            conditions.append('m."RDTAM2" >= :f_date')
            params["f_date"] = f_date

    if to_date and isinstance(to_date, str):
        t_date = parse_date_to_as400(to_date)
        if t_date:
            conditions.append('m."RDTAM2" <= :t_date')
            params["t_date"] = t_date

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOAM2"::text ILIKE :s OR m."RDNAM2" ILIKE :s OR m."CNOAM2" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."NTEAM2" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    cust_name_expr = """
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (SELECT NULLIF(TRIM("NARRT4"), '') FROM iszdta."BIKRT4" WHERE TRIM("CNORT4") = TRIM(m."CNOAM2") AND "NARRT4" IS NOT NULL LIMIT 1),
            (SELECT NULLIF(TRIM("TNMSV1"), '') FROM iszdta."BIKSV1" WHERE TRIM("CNOSV1") = TRIM(m."CNOAM2") AND "TNMSV1" IS NOT NULL LIMIT 1),
            CASE WHEN TRIM(m."CNOAM2") ~ '^2' THEN 'นิติบุคคล (' || TRIM(m."CNOAM2") || ')'
                 WHEN TRIM(m."CNOAM2") ~ '^1' THEN 'บุคคลทั่วไป (' || TRIM(m."CNOAM2") || ')'
                 ELSE 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM2") || ')' END
        )
    """

    pay_names = {"L": "เงินสด", "C": "เช็ค", "T": "โอนเงิน", "B": "ธนาคาร"}

    if view_mode == "summary":
        sql_count = text(f"""
            SELECT 
                COUNT(DISTINCT (m."CMPAM2" || '-' || m."BRNAM2" || '-' || m."DNOAM2"::text)) as total_count,
                COALESCE(SUM(m."AMTAM2"), 0) as total_amount
            FROM iszdta."BIKAM2" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM2") = TRIM(c."CNOCM1")
            WHERE {where_clause}
        """)
        totals = db.execute(sql_count, params).mappings().first()
        total_count = totals["total_count"] if totals else 0
        total_amount = float(totals["total_amount"]) if totals else 0.0

        sql_query = text(f"""
            SELECT 
                m."CMPAM2" as company_code,
                m."BRNAM2" as branch_code,
                m."DNOAM2" as receipt_no,
                MAX(TRIM(COALESCE(m."DCDAM2", '171'))) as receipt_doc_code,
                MAX(TRIM(m."CNOAM2")) as customer_code,
                MAX({cust_name_expr}) as customer_name,
                MAX(m."RDTAM2") as receipt_date_num,
                COALESCE(SUM(m."AMTAM2"), 0) as amount_paid,
                COUNT(m."RDNAM2") as items_count,
                STRING_AGG(DISTINCT TRIM(m."RDNAM2"), ', ') as ref_invoices,
                MAX(TRIM(COALESCE(m."PAYAM2", 'L'))) as payment_type,
                MAX(TRIM(COALESCE(m."BNKAM2", ''))) as bank_code,
                MAX(TRIM(COALESCE(m."NTEAM2", ''))) as cheque_no,
                MAX(m."CDTAM2") as cheque_date_num,
                MAX(TRIM(COALESCE(m."DEPAM2", '01'))) as department,
                MAX(TRIM(COALESCE(m."STSAM2", 'A'))) as status
            FROM iszdta."BIKAM2" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM2") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            GROUP BY m."CMPAM2", m."BRNAM2", m."DNOAM2"
            ORDER BY 
                m."DNOAM2" DESC,
                m."BRNAM2" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql_query, params).mappings().fetchall()

        items = []
        for r in rows:
            pt = r["payment_type"]
            items.append({
                "company_code": (r["company_code"] or "").strip(),
                "branch_code": (r["branch_code"] or "").strip(),
                "receipt_no": str(int(r["receipt_no"])) if r["receipt_no"] is not None else "",
                "receipt_doc_code": r["receipt_doc_code"],
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "receipt_date": format_as400_date(r["receipt_date_num"]),
                "amount_paid": float(r["amount_paid"]),
                "items_count": int(r["items_count"] or 0),
                "ref_invoices": r["ref_invoices"] or "",
                "payment_type": pt,
                "payment_type_name": pay_names.get(pt, pt),
                "bank_code": r["bank_code"],
                "cheque_no": r["cheque_no"],
                "cheque_date": format_as400_date(r["cheque_date_num"]),
                "department": r["department"],
                "status": r["status"],
            })

        return {
            "items": items,
            "total": total_count,
            "total_amount": total_amount,
            "limit": limit,
            "offset": offset,
        }

    else:
        # Detail view mode
        sql_count = text(f"""
            SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTAM2"), 0) as total_amount
            FROM iszdta."BIKAM2" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM2") = TRIM(c."CNOCM1")
            WHERE {where_clause}
        """)
        totals = db.execute(sql_count, params).mappings().first()
        total_count = totals["total_count"] if totals else 0
        total_amount = float(totals["total_amount"]) if totals else 0.0

        sql_query = text(f"""
            SELECT 
                m."CMPAM2" as company_code,
                m."BRNAM2" as branch_code,
                m."DNOAM2" as receipt_no,
                TRIM(COALESCE(m."DCDAM2", '171')) as receipt_doc_code,
                TRIM(m."RDNAM2") as invoice_no,
                TRIM(COALESCE(m."RDCAM2", '125')) as invoice_doc_code,
                TRIM(m."CNOAM2") as customer_code,
                {cust_name_expr} as customer_name,
                m."RDTAM2" as receipt_date_num,
                m."IDTAM2" as invoice_date_num,
                COALESCE(m."AMTAM2", 0) as amount_paid,
                TRIM(COALESCE(m."PAYAM2", 'L')) as payment_type,
                TRIM(COALESCE(m."BNKAM2", '')) as bank_code,
                TRIM(COALESCE(m."NTEAM2", '')) as cheque_no,
                m."CDTAM2" as cheque_date_num,
                TRIM(COALESCE(m."DEPAM2", '01')) as department,
                TRIM(COALESCE(m."STSAM2", 'A')) as status
            FROM iszdta."BIKAM2" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM2") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            ORDER BY 
                m."DNOAM2" DESC,
                m."SEQAM2" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql_query, params).mappings().fetchall()

        items = []
        for r in rows:
            pt = r["payment_type"]
            items.append({
                "company_code": (r["company_code"] or "").strip(),
                "branch_code": (r["branch_code"] or "").strip(),
                "receipt_no": str(int(r["receipt_no"])) if r["receipt_no"] is not None else "",
                "receipt_doc_code": r["receipt_doc_code"],
                "invoice_no": r["invoice_no"],
                "invoice_doc_code": r["invoice_doc_code"],
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "receipt_date": format_as400_date(r["receipt_date_num"]),
                "invoice_date": format_as400_date(r["invoice_date_num"]),
                "amount_paid": float(r["amount_paid"]),
                "payment_type": pt,
                "payment_type_name": pay_names.get(pt, pt),
                "bank_code": r["bank_code"],
                "cheque_no": r["cheque_no"],
                "cheque_date": format_as400_date(r["cheque_date_num"]),
                "department": r["department"],
                "status": r["status"],
            })

        return {
            "items": items,
            "total": total_count,
            "total_amount": total_amount,
            "limit": limit,
            "offset": offset,
        }


@router.get("/receipts/{receipt_no}")
def get_receipt_detail(
    receipt_no: str,
    db: Session = Depends(get_db),
):
    """
    Get full receipt breakdown by receipt number for ARM210C Print Preview / Voucher
    """
    cust_name_expr = """
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (SELECT NULLIF(TRIM("NARRT4"), '') FROM iszdta."BIKRT4" WHERE TRIM("CNORT4") = TRIM(m."CNOAM2") AND "NARRT4" IS NOT NULL LIMIT 1),
            (SELECT NULLIF(TRIM("TNMSV1"), '') FROM iszdta."BIKSV1" WHERE TRIM("CNOSV1") = TRIM(m."CNOAM2") AND "TNMSV1" IS NOT NULL LIMIT 1),
            CASE WHEN TRIM(m."CNOAM2") ~ '^2' THEN 'นิติบุคคล (' || TRIM(m."CNOAM2") || ')'
                 WHEN TRIM(m."CNOAM2") ~ '^1' THEN 'บุคคลทั่วไป (' || TRIM(m."CNOAM2") || ')'
                 ELSE 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM2") || ')' END
        )
    """

    sql = text(f"""
        SELECT 
            m."CMPAM2" as company_code,
            m."BRNAM2" as branch_code,
            m."DNOAM2" as receipt_no,
            TRIM(COALESCE(m."DCDAM2", '171')) as receipt_doc_code,
            TRIM(m."RDNAM2") as invoice_no,
            TRIM(COALESCE(m."RDCAM2", '125')) as invoice_doc_code,
            TRIM(m."CNOAM2") as customer_code,
            {cust_name_expr} as customer_name,
            COALESCE(TRIM(c."TA1CM1"), '') as customer_address1,
            COALESCE(TRIM(c."TA2CM1"), '') as customer_address2,
            m."RDTAM2" as receipt_date_num,
            m."IDTAM2" as invoice_date_num,
            COALESCE(m."AMTAM2", 0) as amount_paid,
            TRIM(COALESCE(m."PAYAM2", 'L')) as payment_type,
            TRIM(COALESCE(m."BNKAM2", '')) as bank_code,
            TRIM(COALESCE(m."NTEAM2", '')) as cheque_no,
            m."CDTAM2" as cheque_date_num,
            TRIM(COALESCE(m."DEPAM2", '01')) as department,
            a."AMTAM1" as invoice_total_amount,
            a."BALAM1" as invoice_balance_amount,
            a."IDTAM1" as inv_orig_date_num
        FROM iszdta."BIKAM2" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM2") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKAM1" a ON TRIM(m."RDNAM2") = TRIM(a."DNOAM1")
        WHERE m."DNOAM2"::text = :rno
        ORDER BY m."SEQAM2" ASC, m."RDNAM2" ASC
    """)
    rows = db.execute(sql, {"rno": receipt_no.strip()}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลใบเสร็จรับเงิน")

    first = rows[0]
    bk_code = first["bank_code"]
    bank_name = ""
    if bk_code:
        bk_row = db.execute(
            text('SELECT TRIM("TNMCDE") as name FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'BK\' AND TRIM("CNOCDE") = :b LIMIT 1'),
            {"b": bk_code}
        ).mappings().first()
        if bk_row:
            bank_name = bk_row["name"]

    dept_code = first["department"]
    dept_name = ""
    if dept_code:
        dp_row = db.execute(
            text('SELECT TRIM("TNMCDE") as name FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'DP\' AND TRIM("CNOCDE") = :d LIMIT 1'),
            {"d": dept_code}
        ).mappings().first()
        if dp_row:
            dept_name = dp_row["name"]

    pay_names = {"L": "เงินสด (Cash)", "C": "เช็ค (Cheque)", "T": "โอนเงิน (Transfer)", "B": "ธนาคาร (Bank)"}

    lines = []
    tot = Decimal("0.00")
    for r in rows:
        amt = Decimal(str(r["amount_paid"]))
        tot += amt
        inv_dt = format_as400_date(r["inv_orig_date_num"] or r["invoice_date_num"])
        lines.append({
            "invoice_no": r["invoice_no"],
            "invoice_doc_code": r["invoice_doc_code"],
            "invoice_date": inv_dt,
            "invoice_total": float(r["invoice_total_amount"]) if r["invoice_total_amount"] is not None else float(amt),
            "amount_paid": float(amt),
        })

    return {
        "company_code": (first["company_code"] or "").strip(),
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": (first["branch_code"] or "").strip(),
        "branch_name": "สำนักงานใหญ่",
        "receipt_no": str(first["receipt_no"]),
        "receipt_doc_code": first["receipt_doc_code"],
        "receipt_date": format_as400_date(first["receipt_date_num"]),
        "customer_code": first["customer_code"],
        "customer_name": first["customer_name"],
        "customer_address1": first["customer_address1"],
        "customer_address2": first["customer_address2"],
        "payment_type": first["payment_type"],
        "payment_type_name": pay_names.get(first["payment_type"], first["payment_type"]),
        "bank_code": first["bank_code"],
        "bank_name": bank_name,
        "cheque_no": first["cheque_no"],
        "cheque_date": format_as400_date(first["cheque_date_num"]),
        "department": first["department"],
        "department_name": dept_name,
        "total_amount": float(tot),
        "items_count": len(lines),
        "invoices": lines,
    }


@router.post("/payments")
def create_receipt_payment(
    req: ReceiptPaymentRequest,
    db: Session = Depends(get_db),
):
    """
    ARM210C: ออกใบเสร็จรับเงินตัดยอดลูกหนี้ (Receive Payment & Settle Invoices)
    Inserts into BIKAM2 and updates BIKAM1 balance
    """
    # 1. Get next receipt number
    sql_max = text('SELECT COALESCE(MAX("DNOAM2"), 10000) FROM iszdta."BIKAM2"')
    max_no = db.execute(sql_max).scalar()
    new_receipt_no = int(max_no) + 1

    # Date formatting to AS/400 YYMMDD
    r_date = parse_date_to_as400(req.payment_date) or int(datetime.now().strftime("%y%m%d"))
    c_date = parse_date_to_as400(req.cheque_date) if req.cheque_date else None

    total_settled = Decimal("0.00")
    seq = 0
    for inv in req.invoices:
        amt = Decimal(str(inv.amount_paid))
        total_settled += amt

        # Insert BIKAM2 record
        sql_insert_am2 = text("""
            INSERT INTO iszdta."BIKAM2" (
                "CMPAM2", "BRNAM2", "YARAM2", "CNOAM2", "RDCAM2",
                "RDNAM2", "DCDAM2", "DNOAM2", "SEQAM2", "AMTAM2",
                "RDTAM2", "PAYAM2", "BNKAM2", "NTEAM2", "CDTAM2",
                "DEPAM2", "STSAM2"
            ) VALUES (
                :cmp, :brn, :yar, :cno, :rdc,
                :rdn, :dcd, :dno, :seq, :amt,
                :rdt, :pay, :bnk, :nte, :cdt,
                :dep, :sts
            )
        """)
        db.execute(sql_insert_am2, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "yar": int(str(r_date)[:2]),
            "cno": req.customer_code.strip()[:7],
            "rdc": inv.doc_code or "125",
            "rdn": inv.invoice_no[:30],
            "dcd": "171",
            "dno": new_receipt_no,
            "seq": seq,
            "amt": amt,
            "rdt": r_date,
            "pay": req.payment_type[:1].upper(),
            "bnk": (req.bank_code or "")[:3],
            "nte": (req.cheque_no or "")[:20],
            "cdt": c_date,
            "dep": (req.department or "01")[:2],
            "sts": "A",
        })

        # Update BIKAM1 balance
        sql_update_am1 = text("""
            UPDATE iszdta."BIKAM1"
            SET "BALAM1" = GREATEST(0, "BALAM1" - :amt)
            WHERE TRIM("DNOAM1") = TRIM(:inv_no)
        """)
        db.execute(sql_update_am1, {"amt": amt, "inv_no": inv.invoice_no})
        seq += 1

    db.commit()
    return {
        "success": True,
        "receipt_no": str(new_receipt_no),
        "total_settled": float(total_settled),
        "invoices_count": len(req.invoices),
        "message": f"ออกใบเสร็จรับเงินเลขที่ {new_receipt_no} เรียบร้อยแล้ว",
    }


# ─── 4. ARM220C / ARM240C: ระบบเช็ค (Cheques Deposit & Exchange) ──────────────
@router.get("/cheques")
def list_cheques(
    search: Optional[str] = Query(None, description="Search cheque no, customer, bank"),
    status: Optional[str] = Query("all", description="all, pending, cleared, returned"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARM220C: นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด & ARM240C: เปลี่ยนหรือแลกเช็ค
    """
    safe_limit = limit if isinstance(limit, int) else 500
    safe_offset = offset if isinstance(offset, int) else 0
    conditions = ["m.\"NTEAM1\" IS NOT NULL AND TRIM(m.\"NTEAM1\") <> ''"]
    params: Dict[str, Any] = {"limit": safe_limit, "offset": safe_offset}

    if bank_code and isinstance(bank_code, str) and bank_code != "ALL":
        conditions.append('TRIM(m."BNKAM1") = :bnk')
        params["bnk"] = bank_code.strip()

    if branch_code and isinstance(branch_code, str) and branch_code != "ALL":
        conditions.append('TRIM(m."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()

    if status and isinstance(status, str) and status != "all":
        st = status.lower()
        if st == "pending":
            conditions.append('(m."CQSAM1" = \'E\' OR m."CQSAM1" = \'O\' OR m."CQSAM1" IS NULL OR m."CQSAM1" = \'\')')
        elif st == "cleared":
            conditions.append('(m."CQSAM1" = \'P\' OR m."CQSAM1" = \'D\')')
        elif st == "returned":
            conditions.append('(m."CQSAM1" = \'H\' OR m."CQSAM1" = \'R\')')

    if from_date and isinstance(from_date, str):
        f_date = parse_date_to_as400(from_date)
        if f_date:
            conditions.append('m."CDTAM1" >= :f_date')
            params["f_date"] = f_date

    if to_date and isinstance(to_date, str):
        t_date = parse_date_to_as400(to_date)
        if t_date:
            conditions.append('m."CDTAM1" <= :t_date')
            params["t_date"] = t_date

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(m."NTEAM1" ILIKE :s OR m."CNOAM1" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."BNKAM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    cust_name_expr = """
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (SELECT NULLIF(TRIM("NARRT4"), '') FROM iszdta."BIKRT4" WHERE TRIM("CNORT4") = TRIM(m."CNOAM1") AND "NARRT4" IS NOT NULL LIMIT 1),
            (SELECT NULLIF(TRIM("TNMSV1"), '') FROM iszdta."BIKSV1" WHERE TRIM("CNOSV1") = TRIM(m."CNOAM1") AND "TNMSV1" IS NOT NULL LIMIT 1),
            CASE WHEN TRIM(m."CNOAM1") ~ '^2' THEN 'นิติบุคคล (' || TRIM(m."CNOAM1") || ')'
                 WHEN TRIM(m."CNOAM1") ~ '^1' THEN 'บุคคลทั่วไป (' || TRIM(m."CNOAM1") || ')'
                 ELSE 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM1") || ')' END
        )
    """

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTAM1"), 0) as total_amount
        FROM iszdta."BIKAM1" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."CMPAM1" as company_code,
            m."BRNAM1" as branch_code,
            TRIM(m."NTEAM1") as cheque_no,
            m."CDTAM1" as cheque_date_num,
            TRIM(COALESCE(m."BNKAM1", '')) as bank_code,
            TRIM(COALESCE(bk."TNMCDE", '')) as bank_name,
            TRIM(m."CNOAM1") as customer_code,
            {cust_name_expr} as customer_name,
            COALESCE(m."AMTAM1", 0) as amount,
            TRIM(COALESCE(m."DNOAM1", '')) as receipt_no,
            m."IDTAM1" as receipt_date_num,
            TRIM(COALESCE(m."PAYAM1", 'L')) as pay_in_type,
            TRIM(COALESCE(m."CQSAM1", 'E')) as cheque_status,
            TRIM(COALESCE(m."STSAM1", 'A')) as status
        FROM iszdta."BIKAM1" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = TRIM(m."BNKAM1")
        WHERE {where_clause}
        ORDER BY 
            m."CDTAM1" DESC,
            m."DNOAM1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        cqs = r["cheque_status"]
        status_text = "รอครบกำหนดนำฝาก"
        if cqs in ("P", "D"):
            status_text = "นำฝากแล้ว"
        elif cqs in ("H", "R"):
            status_text = "แลก/คืนเช็ค"
        elif cqs == "O":
            status_text = "เช็คในมือ (On Hand)"

        items.append({
            "company_code": (r["company_code"] or "").strip(),
            "branch_code": (r["branch_code"] or "").strip(),
            "cheque_no": r["cheque_no"],
            "cheque_date": format_as400_date(r["cheque_date_num"]),
            "bank_code": r["bank_code"],
            "bank_name": r["bank_name"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "amount": float(r["amount"]),
            "receipt_no": r["receipt_no"],
            "receipt_date": format_as400_date(r["receipt_date_num"]),
            "pay_in_type": "ในเขต (Local)" if r["pay_in_type"] == "L" else "ต่างจังหวัด (Upcountry)",
            "status": status_text,
            "raw_status": cqs,
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": safe_limit,
        "offset": safe_offset,
    }


@router.post("/cheques/deposit")
def deposit_cheque(
    req: ChequeDepositRequest,
    db: Session = Depends(get_db),
):
    """
    ARM220C Action: นำฝากเช็คเข้าบัญชีธนาคาร (Deposit Cheque / Online Process Clear Cheque)
    AS/400 CUSSRC/ARM220: Updates BIKAM1 RAM159 CQSAM1='P', SDTAM1=clear_date, PRTAM1='N', PRCAM1='P'
    """
    c_date = parse_date_to_as400(req.clear_date) or int(datetime.now().strftime("%y%m%d"))
    sql = text("""
        UPDATE iszdta."BIKAM1"
        SET "CQSAM1" = 'P', "SDTAM1" = :cdt, "PRTAM1" = 'N', "PRCAM1" = 'P'
        WHERE TRIM("NTEAM1") = TRIM(:chk)
    """)
    res = db.execute(sql, {"cdt": c_date, "chk": req.cheque_no.strip()})
    db.commit()
    return {
        "success": True,
        "message": f"บันทึกนำฝากเช็คเลขที่ {req.cheque_no} เข้าบัญชีเรียบร้อยแล้ว",
        "rows_affected": res.rowcount,
    }


@router.post("/cheques/exchange")
def exchange_cheque(
    req: ChequeExchangeRequest,
    db: Session = Depends(get_db),
):
    """
    ARM240C Action: เปลี่ยนหรือแลกเช็ค (Cheque Exchange / Return)
    """
    sql_check = text('SELECT * FROM iszdta."BIKAM1" WHERE TRIM("NTEAM1") = TRIM(:chk) LIMIT 1')
    existing = db.execute(sql_check, {"chk": req.old_cheque_no.strip()}).mappings().first()

    if req.exchange_type == "new_cheque" and req.new_cheque_no:
        new_cdt = parse_date_to_as400(req.new_cheque_date) or int(datetime.now().strftime("%y%m%d"))
        sql_update = text("""
            UPDATE iszdta."BIKAM1"
            SET "NTEAM1" = :new_chk, "CDTAM1" = :new_cdt, "BNKAM1" = :new_bnk, "CQSAM1" = 'E'
            WHERE TRIM("NTEAM1") = TRIM(:old_chk)
        """)
        db.execute(sql_update, {
            "new_chk": req.new_cheque_no.strip(),
            "new_cdt": new_cdt,
            "new_bnk": (req.new_bank_code or "")[:3],
            "old_chk": req.old_cheque_no.strip(),
        })
        db.commit()
        msg = f"เปลี่ยนเช็คเลขที่ {req.old_cheque_no} เป็นเช็คใหม่เลขที่ {req.new_cheque_no} สำเร็จ"
    else:
        # Cash exchange or return
        sql_update = text("""
            UPDATE iszdta."BIKAM1"
            SET "CQSAM1" = 'H', "PAYAM1" = 'L'
            WHERE TRIM("NTEAM1") = TRIM(:old_chk)
        """)
        db.execute(sql_update, {"old_chk": req.old_cheque_no.strip()})
        db.commit()
        msg = f"แลกเปลี่ยนเช็คเลขที่ {req.old_cheque_no} เป็นเงินสดเรียบร้อยแล้ว"

    return {"success": True, "message": msg}


# ─── 5. ARM230C: เงินรับล่วงหน้าและเครดิตโน้ต (Advance Receipts & Deposits) ────
@router.get("/advances")
def list_advance_receipts(
    search: Optional[str] = Query(None, description="Search advance no, customer, notes"),
    customer_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARM230C: บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า
    Source: BIKRT4 joined with BIKCM1
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code:
        conditions.append('TRIM(r."CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()

    if customer_code:
        conditions.append('TRIM(r."CNORT4") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('r."RDTRT4" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('r."RDTRT4" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(r."RDNRT4"::text ILIKE :s OR r."CNORT4" ILIKE :s OR c."TNMCM1" ILIKE :s OR r."NOTRT4" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(r."AMTRT4"), 0) as total_amount
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql_query = text(f"""
        SELECT 
            r."CMPRT4" as company_code,
            r."BRNRT4" as branch_code,
            r."RDNRT4" as advance_no,
            TRIM(COALESCE(r."RDCRT4", '123')) as doc_code,
            TRIM(r."CNORT4") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(r."CNORT4") || ')') as customer_name,
            r."RDTRT4" as receipt_date_num,
            COALESCE(r."AMTRT4", 0) as amount,
            TRIM(COALESCE(r."PINRT4", 'L')) as pay_in_type,
            TRIM(COALESCE(r."BAKRT4", '')) as bank_code,
            TRIM(COALESCE(r."NOTRT4", '')) as notes,
            TRIM(COALESCE(r."DEPRT4", '01')) as department,
            TRIM(COALESCE(r."STSRT4", 'A')) as status
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(r."CNORT4") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(r."CNORT4") ASC,
            r."RDNRT4" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql_query, params).mappings().fetchall()

    pay_names = {"L": "เงินสด", "C": "เช็ค", "T": "โอนเงิน", "B": "ธนาคาร"}

    items = []
    for r in rows:
        pt = r["pay_in_type"]
        items.append({
            "company_code": (r["company_code"] or "").strip(),
            "branch_code": (r["branch_code"] or "").strip(),
            "advance_no": str(int(r["advance_no"])) if r["advance_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "receipt_date": format_as400_date(r["receipt_date_num"]),
            "amount": float(r["amount"]),
            "pay_in_type": pt,
            "pay_in_type_name": pay_names.get(pt, pt),
            "bank_code": r["bank_code"],
            "notes": r["notes"],
            "department": r["department"],
            "status": "ตัดยอดแล้ว" if r["status"] == "C" else "คงค้างนำไปหัก",
            "raw_status": r["status"],
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/advances/apply")
def apply_advance_receipt(
    req: AdvanceApplyRequest,
    db: Session = Depends(get_db),
):
    """
    ARM230C Action: นำเงินมัดจำ/รับล่วงหน้าไปตัดยอดลูกหนี้ใบกำกับภาษี (Apply Advance to Invoice)
    """
    amt = Decimal(str(req.amount_to_apply))

    # 1. Update BIKAM1 balance
    sql_upd_am1 = text("""
        UPDATE iszdta."BIKAM1"
        SET "BALAM1" = GREATEST(0, "BALAM1" - :amt)
        WHERE TRIM("DNOAM1") = TRIM(:inv_no)
    """)
    db.execute(sql_upd_am1, {"amt": amt, "inv_no": req.invoice_no})

    # 2. Update BIKRT4 status
    sql_upd_rt4 = text("""
        UPDATE iszdta."BIKRT4"
        SET "STSRT4" = 'C'
        WHERE "RDNRT4"::text = :adv_no
    """)
    db.execute(sql_upd_rt4, {"adv_no": req.advance_no.strip()})

    db.commit()
    return {
        "success": True,
        "message": f"นำเงินรับล่วงหน้าเลขที่ {req.advance_no} จำนวน {float(amt):,.2f} บาท ไปตัดยอดใบกำกับ {req.invoice_no} เรียบร้อยแล้ว",
    }


# ─── 6. ARR210C: รายงานตรวจสอบใบวางบิลประจำวัน (Daily Billing Notes Report) ────
@router.get("/reports/daily-billing")
def report_daily_billing_audit(
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    report_type: Optional[str] = Query("1", description="1=Thai, 2=English, 3=Both"),
    db: Session = Depends(get_db),
):
    """
    ARR210C: รายงานตรวจสอบใบวางบิลประจำวัน (Daily Billing Notes Audit Report)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company_code:
        conditions.append('TRIM(x."CMPRTX") = :cmp')
        params["cmp"] = company_code.strip()

    if customer_code:
        conditions.append('TRIM(x."CNORTX") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if department:
        conditions.append('TRIM(x."DEPRTX") = :dept')
        params["dept"] = department.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('x."IDTRTX" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('x."IDTRTX" <= :t_date')
        params["t_date"] = t_date

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            x."DNORTX" as billing_no,
            x."DCDRTX" as doc_code,
            x."CNORTX" as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(x."CNORTX") || ')') as customer_name_th,
            COALESCE(TRIM(c."ENMCM1"), 'General Customer (' || TRIM(x."CNORTX") || ')') as customer_name_en,
            x."RDNRTX" as ref_invoice_no,
            x."IDTRTX" as billing_date_num,
            x."DDTRTX" as due_date_num,
            COALESCE(x."AMTRTX", 0) as amount,
            TRIM(COALESCE(x."DEPRTX", '01')) as department
        FROM iszdta."BIKRTX" x
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(x."CNORTX") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(x."CNORTX") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(x."CNORTX") ASC,
            x."DNORTX" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    tot = Decimal("0.00")
    for r in rows:
        amt = Decimal(str(r["amount"]))
        tot += amt
        cust_name = r["customer_name_th"] if report_type == "1" else (r["customer_name_en"] if report_type == "2" else f"{r['customer_name_th']} / {r['customer_name_en']}")
        items.append({
            "billing_no": str(int(r["billing_no"])) if r["billing_no"] is not None else "",
            "doc_code": (r["doc_code"] or "").strip(),
            "customer_code": (r["customer_code"] or "").strip(),
            "customer_name": cust_name,
            "ref_invoice_no": (r["ref_invoice_no"] or "").strip(),
            "billing_date": format_as400_date(r["billing_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "amount": float(amt),
            "department": r["department"],
        })

    return {
        "title": "รายงานตรวจสอบใบวางบิลประจำวัน (ARR210C)",
        "items": items,
        "total_records": len(items),
        "total_amount": float(tot),
    }


# ─── 7. ARR230C: รายงานตรวจสอบใบรับเงินประจำวัน (Daily Receipts Audit Report) ──
@router.get("/reports/daily-receipts")
def report_daily_receipts_audit(
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    report_type: Optional[str] = Query("1", description="1=Thai, 2=English, 3=Both"),
    db: Session = Depends(get_db),
):
    """
    ARR230C: รายงานตรวจสอบใบรับเงินประจำวัน (Daily Receipts Audit Report)
    Summarizes receipts with payment breakdowns (Cash, Cheque, Transfer)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company_code:
        conditions.append('TRIM(m."CMPAM2") = :cmp')
        params["cmp"] = company_code.strip()

    if customer_code:
        conditions.append('TRIM(m."CNOAM2") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('m."RDTAM2" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('m."RDTAM2" <= :t_date')
        params["t_date"] = t_date

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."DNOAM2" as receipt_no,
            m."DCDAM2" as receipt_doc_code,
            m."CNOAM2" as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM2") || ')') as customer_name_th,
            COALESCE(TRIM(c."ENMCM1"), 'General Customer (' || TRIM(m."CNOAM2") || ')') as customer_name_en,
            m."RDNAM2" as invoice_no,
            m."RDTAM2" as receipt_date_num,
            COALESCE(m."AMTAM2", 0) as amount,
            TRIM(COALESCE(m."PAYAM2", 'L')) as payment_type,
            TRIM(COALESCE(m."BNKAM2", '')) as bank_code,
            TRIM(COALESCE(m."NTEAM2", '')) as cheque_no
        FROM iszdta."BIKAM2" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(m."CNOAM2") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."CNOAM2") ASC,
            m."DNOAM2" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    tot_cash = Decimal("0.00")
    tot_cheque = Decimal("0.00")
    tot_transfer = Decimal("0.00")
    tot_all = Decimal("0.00")

    pay_names = {"L": "เงินสด", "C": "เช็ค", "T": "โอนเงิน", "B": "ธนาคาร"}

    for r in rows:
        amt = Decimal(str(r["amount"]))
        tot_all += amt
        pt = r["payment_type"]

        if pt == "L":
            tot_cash += amt
        elif pt == "C":
            tot_cheque += amt
        elif pt == "T":
            tot_transfer += amt

        cust_name = r["customer_name_th"] if report_type == "1" else (r["customer_name_en"] if report_type == "2" else f"{r['customer_name_th']} / {r['customer_name_en']}")
        items.append({
            "receipt_no": str(r["receipt_no"] or ""),
            "receipt_doc_code": (r["receipt_doc_code"] or "").strip(),
            "customer_code": (r["customer_code"] or "").strip(),
            "customer_name": cust_name,
            "invoice_no": (r["invoice_no"] or "").strip(),
            "receipt_date": format_as400_date(r["receipt_date_num"]),
            "amount": float(amt),
            "payment_type": pt,
            "payment_type_name": pay_names.get(pt, pt),
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
        })

    return {
        "title": "รายงานตรวจสอบใบรับเงินประจำวัน (ARR230C)",
        "items": items,
        "total_records": len(items),
        "total_cash": float(tot_cash),
        "total_cheque": float(tot_cheque),
        "total_transfer": float(tot_transfer),
        "total_amount": float(tot_all),
    }
