"""
Service & FastAPI Router for Cheque Clearing & Bank Reconciliation (APP210 / APR210).
Implements full business logic:
  - Unified Cheque Subfile Listing & Summary Totals
  - Cheque Detail with Settled Invoices & G/L ('990') Distribution
  - Cheque Clearing (EDIT02 + EDIT03 + GENGT1 + GENVOU via BIKNB1 '990')
  - Change Uncleared Cheque Information (SCRN04 -> SCRN05 / EDIT04 + EDIT05)
  - Reverse / Cancel Clearing Status
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.disbursement.app210_helpers import (
    NON_CLEARING_BANK_CODES,
    UNIFIED_CHEQUES_CTE,
    allocate_biknb1_990,
    extract_year_month,
    format_yymmdd_to_dmy,
    get_app210_lookups,
    lookup_account_name,
    parse_dmy_to_yymmdd,
    resolve_gengt1_accounts,
    split_account_code,
    split_cheque_no_9,
)

CHEQUE_STATUS_LABELS: Dict[str, str] = {
    "E": "แลกเปลี่ยนเช็ค",
    "O": "เช็คในมือ",
    "P": "นำเข้าบัญชีแล้ว",
    "H": "ระงับเช็ค",
}

NOTE_TYPE_LABELS: Dict[str, str] = {
    "2": "ดร๊าฟ",
    "3": "เช็ค/ดร๊าฟ",
    "4": "อื่นๆ",
}

PAYIN_LABELS: Dict[str, str] = {
    "L": "ในเขต",
    "U": "ข้ามเขต",
}


class App210GlLine(BaseModel):
    seq_no: int = 1
    prefix_code: str = "0000"
    account_code: str = ""
    account_name: str = ""
    cheque_no: str = ""
    debit_amount: float = 0.0
    credit_amount: float = 0.0
    narrative: str = ""


class App210ChequeTarget(BaseModel):
    cheque_no: str
    payment_voucher_no: Optional[int] = None
    fiscal_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    bank_code: Optional[str] = None
    payin_type: Optional[str] = None


class App210ClearRequest(BaseModel):
    cheque_nos: List[str] = []
    items: List[App210ChequeTarget] = []
    clear_date: str = ""
    clear_status: str = "Y"
    company_code: str = "99"
    branch_code: str = "00"
    payin_type: Optional[str] = None
    bank_code: Optional[str] = None
    narrative: Optional[str] = None
    gl_entries: Optional[List[App210GlLine]] = None


class App210PreviewGlRequest(BaseModel):
    items: List[App210ChequeTarget] = []
    clear_date: str = ""
    company_code: str = "99"
    branch_code: str = "00"
    narrative: Optional[str] = None


class App210ChangeChequeRequest(BaseModel):
    fiscal_year: Optional[int] = None
    company_code: str = "99"
    branch_code: str = "00"
    payment_voucher_no: Optional[int] = None
    old_cheque_no: str
    old_bank_code: Optional[str] = None
    cheque_status: str = "E"
    new_cheque_date: str
    new_payin_type: str = "L"
    new_bank_code: str
    new_cheque_no: str


def list_app210_cheques(
    db: Session,
    page: int = 1,
    page_size: int = 10,
    limit: Optional[int] = None,
    search: Optional[str] = None,
    company: Optional[str] = None,
    branch: Optional[str] = None,
    vendor_code: Optional[str] = None,
    bank_code: Optional[str] = None,
    payin_type: Optional[str] = None,
    note_type: Optional[str] = None,
    clear_status: Optional[str] = None,
    cheque_status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Dict[str, Any]:
    """List cheques (1 row per cheque & payment voucher) with summary totals."""
    if limit and isinstance(limit, int):
        page_size = limit
    if not isinstance(page, int) or page < 1:
        page = 1
    if not isinstance(page_size, int) or page_size < 1:
        page_size = 10

    conds = ["1=1"]
    params: Dict[str, Any] = {}

    if company and company.strip().upper() != "ALL":
        conds.append("u.company_code = :cmp")
        params["cmp"] = company.strip()[:2]
    if branch and branch.strip().upper() != "ALL":
        conds.append("u.branch_code = :brn")
        params["brn"] = branch.strip()[:2]
    if vendor_code and vendor_code.strip().upper() != "ALL" and vendor_code.strip():
        conds.append("u.vendor_code = :vno")
        params["vno"] = vendor_code.strip()
    if bank_code and bank_code.strip().upper() != "ALL" and bank_code.strip():
        conds.append("u.bank_code = :bnk")
        params["bnk"] = bank_code.strip()
    if payin_type and payin_type.strip().upper() != "ALL" and payin_type.strip():
        conds.append("u.payin_type = :pin")
        params["pin"] = payin_type.strip().upper()[:1]
    if note_type and note_type.strip().upper() != "ALL" and note_type.strip():
        nt = note_type.strip()[:1]
        if nt == "3":
            conds.append("u.note_type IN ('2', '3')")
        else:
            conds.append("u.note_type = :ntp")
            params["ntp"] = nt
    if clear_status and clear_status.strip().upper() != "ALL":
        cs = clear_status.strip().upper()
        if cs in ("Y", "CLEARED"):
            conds.append("u.clear_status = 'Y'")
        elif cs in ("N", "UNCLEARED"):
            conds.append("u.clear_status = 'N'")
    if cheque_status and cheque_status.strip().upper() != "ALL" and cheque_status.strip():
        conds.append("u.cheque_status = :cqs")
        params["cqs"] = cheque_status.strip().upper()[:1]
    if date_from and date_from.strip():
        df_num = parse_dmy_to_yymmdd(date_from)
        if df_num:
            conds.append("u.cheque_date_num >= :df_num")
            params["df_num"] = df_num
    if date_to and date_to.strip():
        dt_num = parse_dmy_to_yymmdd(date_to)
        if dt_num:
            conds.append("u.cheque_date_num <= :dt_num")
            params["dt_num"] = dt_num
    if search and search.strip():
        conds.append("""(
            u.cheque_no ILIKE :q
            OR u.vendor_code ILIKE :q
            OR u.vendor_name ILIKE :q
            OR u.bank_code ILIKE :q
            OR u.bank_name ILIKE :q
            OR CAST(u.payment_voucher_no AS TEXT) ILIKE :q
            OR CAST(u.gl_voucher_no AS TEXT) ILIKE :q
        )""")
        params["q"] = f"%{search.strip()}%"

    where_sql = " AND ".join(conds)

    summary_sql = text(f"""
        {UNIFIED_CHEQUES_CTE}
        SELECT
            COUNT(*) AS total_count,
            COALESCE(SUM(u.amount), 0) AS total_amt,
            COALESCE(SUM(CASE WHEN u.clear_status = 'Y' THEN 1 ELSE 0 END), 0) AS cleared_count,
            COALESCE(SUM(CASE WHEN u.clear_status = 'N' THEN 1 ELSE 0 END), 0) AS uncleared_count,
            COALESCE(SUM(CASE WHEN u.clear_status = 'Y' THEN u.amount ELSE 0 END), 0) AS cleared_amt,
            COALESCE(SUM(CASE WHEN u.clear_status = 'N' THEN u.amount ELSE 0 END), 0) AS uncleared_amt
        FROM unified_cheques u
        WHERE {where_sql}
    """)
    sum_row = db.execute(summary_sql, params).mappings().fetchone()
    total_count = int(sum_row["total_count"] if sum_row else 0)
    total_amt = float(sum_row["total_amt"] if sum_row else 0.0)

    params["limit"] = page_size
    params["offset"] = (page - 1) * page_size
    data_sql = text(f"""
        {UNIFIED_CHEQUES_CTE}
        SELECT u.*
        FROM unified_cheques u
        WHERE {where_sql}
        ORDER BY u.cheque_date_num DESC, u.payment_voucher_no DESC, u.cheque_no DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items: List[Dict[str, Any]] = []
    for r in rows:
        c_status = str(r["clear_status"] or "N")
        cqs = str(r["cheque_status"] or ("P" if c_status == "Y" else "E"))
        ntp = str(r["note_type"] or "3")
        pin = str(r["payin_type"] or "L")
        p_vno = int(r["payment_voucher_no"] or 0)
        gl_vno = int(r["gl_voucher_no"] or 0)
        chq_dt_str = format_yymmdd_to_dmy(r["cheque_date_num"])
        pay_dt_str = format_yymmdd_to_dmy(r["payment_date_num"])
        clr_dt_str = format_yymmdd_to_dmy(r["clear_date_num"]) if c_status == "Y" else ""
        items.append({
            "row_key": f"{r['fiscal_year']}-{r['company_code']}-{r['branch_code']}-{p_vno}-{r['cheque_no']}",
            "status": str(r["status"] or "A"),
            "fiscal_year": int(r["fiscal_year"] or 26),
            "company_code": str(r["company_code"] or "99"),
            "branch_code": str(r["branch_code"] or "00"),
            "department": str(r["department"] or "00"),
            "cheque_no": str(r["cheque_no"] or ""),
            "cheque_date": chq_dt_str,
            "cheque_date_formatted": chq_dt_str,
            "cheque_date_num": int(r["cheque_date_num"] or 0),
            "vendor_code": str(r["vendor_code"] or ""),
            "payee_code": str(r["vendor_code"] or ""),
            "vendor_name": str(r["vendor_name"] or ""),
            "payee_name": str(r["vendor_name"] or ""),
            "amount": float(r["amount"] or 0.0),
            "clear_status": c_status,
            "status_label": "ขึ้นเงินแล้ว" if c_status == "Y" else "ยังไม่ขึ้นเงิน",
            "clear_status_label": "ขึ้นเงินแล้ว" if c_status == "Y" else "ยังไม่ขึ้นเงิน",
            "cheque_status": cqs,
            "cheque_status_label": CHEQUE_STATUS_LABELS.get(cqs, "แลกเปลี่ยนเช็ค"),
            "bank_code": str(r["bank_code"] or ""),
            "bank_name": str(r["bank_name"] or ""),
            "payin_type": pin,
            "payin_type_label": PAYIN_LABELS.get(pin, "ในเขต"),
            "note_type": ntp,
            "note_type_label": NOTE_TYPE_LABELS.get(ntp, "เช็ค/ดร๊าฟ"),
            "ref_voucher_no": p_vno if p_vno > 0 else None,
            "payment_voucher_no": p_vno if p_vno > 0 else None,
            "payment_date": pay_dt_str,
            "payment_date_formatted": pay_dt_str,
            "payment_date_num": int(r["payment_date_num"] or 0),
            "clear_date": clr_dt_str,
            "clear_date_num": int(r["clear_date_num"] or 0) if c_status == "Y" else 0,
            "gl_voucher_no": gl_vno if gl_vno > 0 else None,
            "invoice_count": int(r["invoice_count"] or 1),
            "narrative": str(r["narrative"] or ""),
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
        "cleared_count": int(sum_row["cleared_count"] if sum_row else 0),
        "uncleared_count": int(sum_row["uncleared_count"] if sum_row else 0),
        "cleared_amount_sum": float(sum_row["cleared_amt"] if sum_row else 0.0),
        "uncleared_amount_sum": float(sum_row["uncleared_amt"] if sum_row else 0.0),
    }


def _find_cheque_row(
    db: Session,
    cheque_no: str,
    payment_voucher_no: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
) -> Optional[Dict[str, Any]]:
    chq_clean = (cheque_no or "").strip()
    conds = ["(u.cheque_no = :chq OR (:chq_len = 8 AND LEFT(u.cheque_no, 8) = :chq))"]
    params: Dict[str, Any] = {"chq": chq_clean, "chq_len": len(chq_clean)}
    if payment_voucher_no and int(payment_voucher_no) > 0:
        conds.append("u.payment_voucher_no = :pno")
        params["pno"] = int(payment_voucher_no)
    if company_code and company_code.strip().upper() != "ALL":
        conds.append("u.company_code = :cmp")
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip().upper() != "ALL":
        conds.append("u.branch_code = :brn")
        params["brn"] = branch_code.strip()[:2]
    if fiscal_year and int(fiscal_year) > 0:
        conds.append("u.fiscal_year = :yar")
        params["yar"] = int(fiscal_year)

    row = db.execute(
        text(f"""
            {UNIFIED_CHEQUES_CTE}
            SELECT u.*
            FROM unified_cheques u
            WHERE {" AND ".join(conds)}
            ORDER BY CASE WHEN u.cheque_no = :chq THEN 0 ELSE 1 END,
                     u.clear_status ASC, u.fiscal_year DESC, u.payment_voucher_no DESC
            LIMIT 1
        """),
        params,
    ).mappings().fetchone()
    return dict(row) if row else None


def _build_cheque_gl_pair(
    db: Session,
    chq_row: Dict[str, Any],
    seq_start: int = 1,
    narrative_override: Optional[str] = None,
) -> List[Dict[str, Any]]:
    acc_info = resolve_gengt1_accounts(
        db=db,
        company_code=str(chq_row["company_code"]),
        branch_code=str(chq_row["branch_code"]),
        bank_code=str(chq_row["bank_code"]),
        payment_voucher_no=int(chq_row["payment_voucher_no"] or 0),
        cheque_no=str(chq_row["cheque_no"]),
        fiscal_year=int(chq_row.get("fiscal_year") or 0),
        department=str(chq_row.get("department") or "00"),
    )
    amt = round(float(chq_row["amount"] or 0.0), 2)
    chq_no = str(chq_row["cheque_no"] or "")
    vname = str(chq_row["vendor_name"] or chq_row["vendor_code"] or "")
    nar = (narrative_override or f"ตัดเช็คขึ้นเงิน #{chq_no} {vname}").strip()[:60]
    pfx = acc_info["prefix_code"]
    return [
        {
            "seq_no": seq_start,
            "prefix_code": pfx,
            "account_code": acc_info["debit_account_code"],
            "account_name": acc_info["debit_account_name"],
            "cheque_no": chq_no,
            "debit_amount": amt,
            "credit_amount": 0.0,
            "narrative": nar,
        },
        {
            "seq_no": seq_start + 1,
            "prefix_code": pfx,
            "account_code": acc_info["credit_account_code"],
            "account_name": acc_info["credit_account_name"],
            "cheque_no": chq_no,
            "debit_amount": 0.0,
            "credit_amount": amt,
            "narrative": nar,
        },
    ]


def get_app210_cheque_detail(
    db: Session,
    cheque_no: str,
    payment_voucher_no: Optional[int] = None,
    company: str = "99",
    branch: str = "00",
    clear_date: Optional[str] = None,
    fiscal_year: Optional[int] = None,
) -> Dict[str, Any]:
    """Load cheque header, settled vendor invoices, and saved or previewed '990' G/L lines."""
    chq_row = _find_cheque_row(db, cheque_no, payment_voucher_no, company, branch, fiscal_year=fiscal_year)
    if not chq_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเช็คเลขที่ {cheque_no}")

    cmp_c = str(chq_row["company_code"] or "99")
    brn_c = str(chq_row["branch_code"] or "00")
    chq_yar = int(chq_row.get("fiscal_year") or 26)
    p_vno = int(chq_row["payment_voucher_no"] or 0)
    nte_8, _ = split_cheque_no_9(str(chq_row["cheque_no"] or ""))
    c_status = str(chq_row["clear_status"] or "N")
    cqs = str(chq_row["cheque_status"] or ("P" if c_status == "Y" else "E"))
    gl_vno = int(chq_row["gl_voucher_no"] or 0)

    now = datetime.now()
    default_dt = (now.year % 100) * 10000 + now.month * 100 + now.day
    clr_dt_num = (
        int(chq_row["clear_date_num"] or 0)
        if c_status == "Y" and int(chq_row["clear_date_num"] or 0) > 0
        else (parse_dmy_to_yymmdd(clear_date) or default_dt)
    )
    next_gl_no = allocate_biknb1_990(db, cmp_c, brn_c, clr_dt_num, commit_increment=False)
    yy, mm = extract_year_month(clr_dt_num)

    invoices: List[Dict[str, Any]] = []
    if p_vno > 0:
        inv_rows = db.execute(
            text("""
                SELECT
                    CAST(COALESCE(y."SEQYM2", 1) AS INTEGER) AS seq_no,
                    TRIM(COALESCE(y."RDCYM2", '602')) AS doc_code,
                    TRIM(COALESCE(y."RDNYM2", '')) AS invoice_no,
                    CAST(COALESCE(y."RDTYM2", 0) AS INTEGER) AS invoice_date_num,
                    TRIM(COALESCE(y."DEPYM2", '00')) AS department,
                    TRIM(COALESCE(y."ATPYM2", 'C')) AS atp,
                    COALESCE(y."AMTYM2", 0) AS amount
                FROM iszdta."BIKYM2" y
                WHERE CAST(COALESCE(y."YARYM2", 26) AS INTEGER) = :yar
                  AND COALESCE(NULLIF(TRIM(y."CMPYM2"), ''), '99') = :cmp
                  AND COALESCE(NULLIF(TRIM(y."BRNYM2"), ''), '00') = :brn
                  AND CAST(COALESCE(y."DNOYM2", 0) AS INTEGER) = :pno
                  AND TRIM(COALESCE(y."DCDYM2", '171')) IN ('171', '170', '402', '175')
                  AND TRIM(COALESCE(y."NTPYM2", '3')) NOT IN ('1', '4')
                  AND TRIM(COALESCE(y."NTEYM2", '')) = :nte
                  AND COALESCE(TRIM(y."STSYM2"), 'A') != 'I'
                ORDER BY y."SEQYM2" ASC
            """),
            {"yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "nte": nte_8},
        ).mappings().fetchall()
        for r in inv_rows:
            signed_amt = -float(r["amount"] or 0) if str(r["atp"]) == "D" else float(r["amount"] or 0)
            invoices.append({
                "seq_no": int(r["seq_no"] or 1),
                "doc_code": str(r["doc_code"] or "602"),
                "invoice_no": str(r["invoice_no"] or f"{p_vno:06d}"),
                "invoice_date": format_yymmdd_to_dmy(r["invoice_date_num"]),
                "department": str(r["department"] or "00"),
                "amount": signed_amt,
                "narrative": str(chq_row["narrative"] or f"ชำระตามใบสำคัญจ่าย #{p_vno:06d}"),
            })

    if not invoices:
        invoices.append({
            "seq_no": 1,
            "doc_code": "175",
            "invoice_no": f"{p_vno:06d}" if p_vno > 0 else str(chq_row["cheque_no"]),
            "invoice_date": format_yymmdd_to_dmy(chq_row["payment_date_num"] or chq_row["cheque_date_num"]),
            "department": str(chq_row["department"] or "00"),
            "amount": float(chq_row["amount"] or 0.0),
            "narrative": str(chq_row["narrative"] or f"จ่ายชำระเช็คเลขที่ {chq_row['cheque_no']}"),
        })

    gl_entries: List[Dict[str, Any]] = []
    if c_status == "Y" and gl_vno > 0:
        clr_yar = (int(chq_row["clear_date_num"] or 0) // 10000) % 100
        gt_rows: Any = []
        for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
            gt_rows = db.execute(
                text(f"""
                    SELECT
                        CAST("SEQ{sfx}" AS INTEGER) AS seq_no,
                        TRIM(COALESCE("PFX{sfx}", '0000')) AS prefix_code,
                        TRIM("AGP{sfx}") || '-' || TRIM("ASG{sfx}") || '-' || LPAD(TRIM("ATP{sfx}"), 2, '0') || '-' || LPAD(TRIM(COALESCE("ARN{sfx}", '')), 2, '0') AS account_code,
                        TRIM(COALESCE("DCR{sfx}", 'D')) AS dcr,
                        COALESCE("AMT{sfx}", 0) AS amount,
                        TRIM(COALESCE("CHQ{sfx}", '')) AS cheque_no,
                        TRIM(COALESCE("NAR{sfx}", '')) AS narrative
                    FROM iszdta."{tbl}"
                    WHERE TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
                      AND (:yar = 0 OR CAST(COALESCE("YAR{sfx}", 0) AS INTEGER) = :yar)
                      AND TRIM("DCD{sfx}") = '990' AND "DNO{sfx}" = :gl_vno
                      AND COALESCE(TRIM("STS{sfx}"), 'A') != 'I'
                    ORDER BY "SEQ{sfx}" ASC
                """),
                {"cmp": cmp_c, "brn": brn_c, "yar": clr_yar, "gl_vno": gl_vno},
            ).mappings().fetchall()
            if gt_rows:
                break
        for g in gt_rows:
            acode = str(g["account_code"] or "")
            amt = float(g["amount"] or 0.0)
            is_dr = str(g["dcr"]).upper() == "D"
            gl_entries.append({
                "seq_no": int(g["seq_no"] or 1),
                "prefix_code": str(g["prefix_code"] or "0000"),
                "account_code": acode,
                "account_name": lookup_account_name(db, cmp_c, acode),
                "cheque_no": str(g["cheque_no"] or chq_row["cheque_no"]),
                "debit_amount": amt if is_dr else 0.0,
                "credit_amount": 0.0 if is_dr else amt,
                "narrative": str(g["narrative"] or ""),
            })

    if not gl_entries:
        gl_entries = _build_cheque_gl_pair(db, chq_row, seq_start=1)

    header = {
        "company_code": cmp_c,
        "branch_code": brn_c,
        "department": str(chq_row["department"] or "00"),
        "fiscal_year": int(chq_row["fiscal_year"] or yy),
        "period": f"{mm:02d}/{yy:02d}",
        "cheque_no": str(chq_row["cheque_no"] or ""),
        "cheque_date": format_yymmdd_to_dmy(chq_row["cheque_date_num"]),
        "cheque_date_num": int(chq_row["cheque_date_num"] or 0),
        "payin_type": str(chq_row["payin_type"] or "L"),
        "payin_type_label": PAYIN_LABELS.get(str(chq_row["payin_type"] or "L"), "ในเขต"),
        "bank_code": str(chq_row["bank_code"] or ""),
        "bank_name": str(chq_row["bank_name"] or ""),
        "note_type": str(chq_row["note_type"] or "3"),
        "note_type_label": NOTE_TYPE_LABELS.get(str(chq_row["note_type"] or "3"), "เช็ค/ดร๊าฟ"),
        "cheque_status": cqs,
        "cheque_status_label": CHEQUE_STATUS_LABELS.get(cqs, "แลกเปลี่ยนเช็ค"),
        "clear_status": c_status,
        "clear_status_label": "ขึ้นเงินแล้ว" if c_status == "Y" else "ยังไม่ขึ้นเงิน",
        "clear_date": format_yymmdd_to_dmy(chq_row["clear_date_num"]) if c_status == "Y" else format_yymmdd_to_dmy(clr_dt_num),
        "amount": float(chq_row["amount"] or 0.0),
        "vendor_code": str(chq_row["vendor_code"] or ""),
        "vendor_name": str(chq_row["vendor_name"] or ""),
        "payment_voucher_no": p_vno if p_vno > 0 else None,
        "payment_date": format_yymmdd_to_dmy(chq_row["payment_date_num"]),
        "gl_voucher_no": gl_vno if gl_vno > 0 else None,
        "next_gl_voucher_no": next_gl_no,
        "narrative": str(chq_row["narrative"] or f"ตัดเช็คขึ้นเงิน #{chq_row['cheque_no']} {chq_row['vendor_name']}"),
    }
    return {"header": header, "invoices": invoices, "gl_entries": gl_entries}


def preview_app210_gl(db: Session, req: App210PreviewGlRequest) -> Dict[str, Any]:
    """Generate preview '990' Dr/Cr G/L entries for one or multiple selected cheques."""
    now = datetime.now()
    default_dt = (now.year % 100) * 10000 + now.month * 100 + now.day
    clr_dt_num = parse_dmy_to_yymmdd(req.clear_date) or default_dt
    next_gl_no = allocate_biknb1_990(db, req.company_code, req.branch_code, clr_dt_num, commit_increment=False)

    all_gl: List[Dict[str, Any]] = []
    seq = 1
    for item in req.items:
        row = _find_cheque_row(
            db,
            cheque_no=item.cheque_no,
            payment_voucher_no=item.payment_voucher_no,
            company_code=item.company_code or req.company_code,
            branch_code=item.branch_code or req.branch_code,
            fiscal_year=item.fiscal_year,
        )
        if row:
            if item.bank_code:
                row["bank_code"] = item.bank_code.strip()[:3]
            pair = _build_cheque_gl_pair(db, row, seq_start=seq, narrative_override=req.narrative)
            all_gl.extend(pair)
            seq += len(pair)

    return {"next_gl_voucher_no": next_gl_no, "gl_entries": all_gl}


def _write_gl_990(
    db: Session,
    cmp_c: str,
    brn_c: str,
    clr_dt_num: int,
    gl_vno: int,
    vno_c: str,
    p_vno: int,
    pay_dt_num: int,
    gl_lines: List[Dict[str, Any]],
) -> None:
    yy, mm = extract_year_month(clr_dt_num)
    now = datetime.now()
    udt = (now.year % 100) * 10000 + now.month * 100 + now.day
    tim = int(now.strftime("%H%M%S"))

    tot_dr = round(sum(float(g.get("debit_amount") or 0.0) for g in gl_lines), 2)
    tot_cr = round(sum(float(g.get("credit_amount") or 0.0) for g in gl_lines), 2)
    if abs(tot_dr - tot_cr) > 0.01 or tot_dr <= 0:
        raise HTTPException(
            status_code=400,
            detail=f"ยอดเดบิต ({tot_dr:,.2f}) และเครดิต ({tot_cr:,.2f}) ของการลงบัญชีไม่สมดุลกัน",
        )

    db.execute(
        text('DELETE FROM iszdta."GSKGT1" WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn AND TRIM("DCDGT1") = \'990\' AND "DNOGT1" = :dno'),
        {"yar": yy, "cmp": cmp_c, "brn": brn_c, "dno": gl_vno},
    )
    db.execute(
        text('DELETE FROM iszdta."GSKGMM" WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn AND TRIM("DCDGMM") = \'990\' AND "DNOGMM" = :dno'),
        {"yar": yy, "cmp": cmp_c, "brn": brn_c, "dno": gl_vno},
    )

    rno_str = str(p_vno) if p_vno > 0 else ""
    for seq, g in enumerate(gl_lines, 1):
        dr_val = round(float(g.get("debit_amount") or 0.0), 2)
        cr_val = round(float(g.get("credit_amount") or 0.0), 2)
        dcr = "D" if dr_val > 0 else "C"
        amt = dr_val if dr_val > 0 else cr_val
        agp, asg, atp, arn = split_account_code(str(g.get("account_code") or ""))
        params = {
            "yar": yy, "cmp": cmp_c[:2], "brn": brn_c[:2], "prd": mm,
            "dno": gl_vno, "seq": seq, "ddt": clr_dt_num,
            "nar": str(g.get("narrative") or "")[:60],
            "rvc": vno_c[:7], "rno": rno_str[:15], "rdt": pay_dt_num or clr_dt_num,
            "pfx": str(g.get("prefix_code") or f"{brn_c}00")[:6],
            "agp": agp[:1], "asg": asg[:1], "atp": atp[:2], "arn": arn[:3],
            "dcr": dcr, "amt": amt, "chq": str(g.get("cheque_no") or "")[:12],
            "udt": udt, "tim": tim,
        }
        for sfx, tbl in [("GT1", "GSKGT1"), ("GMM", "GSKGMM")]:
            db.execute(
                text(f"""
                    INSERT INTO iszdta."{tbl}" (
                        "STS{sfx}", "YAR{sfx}", "CMP{sfx}", "BRN{sfx}", "PRD{sfx}",
                        "DCD{sfx}", "DNO{sfx}", "SEQ{sfx}", "DDT{sfx}", "NAR{sfx}",
                        "RVC{sfx}", "RCD{sfx}", "RNO{sfx}", "RSQ{sfx}", "RDT{sfx}",
                        "PFX{sfx}", "AGP{sfx}", "ASG{sfx}", "ATP{sfx}", "ARN{sfx}",
                        "DCR{sfx}", "AMT{sfx}", "CHQ{sfx}", "LNK{sfx}",
                        "USR{sfx}", "UDT{sfx}", "TIM{sfx}"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :prd,
                        '990', :dno, :seq, :ddt, :nar,
                        :rvc, '175', :rno, 1, :rdt,
                        :pfx, :agp, :asg, :atp, :arn,
                        :dcr, :amt, :chq, 'N',
                        'WEBUSER', :udt, :tim
                    )
                """),
                params,
            )


def _clear_single_cheque(
    db: Session,
    chq_row: Dict[str, Any],
    clr_dt_num: int,
    pin_override: Optional[str] = None,
    bank_override: Optional[str] = None,
    narrative_override: Optional[str] = None,
    custom_gl_lines: Optional[List[Dict[str, Any]]] = None,
) -> int:
    chq_no = str(chq_row["cheque_no"] or "").strip()
    if str(chq_row["clear_status"] or "N") == "Y":
        raise HTTPException(status_code=400, detail=f"เช็คเลขที่ {chq_no} ถูกตัดขึ้นเงินไปแล้ว ไม่สามารถตัดซ้ำได้")

    chq_dt_num = int(chq_row["cheque_date_num"] or 0)
    if chq_dt_num > 0 and clr_dt_num < chq_dt_num:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ตัดเช็คขึ้นเงิน ({format_yymmdd_to_dmy(clr_dt_num)}) ต้องไม่น้อยกว่าวันที่หน้าเช็ค ({format_yymmdd_to_dmy(chq_dt_num)}) ของเช็คเลขที่ {chq_no}",
        )

    cmp_c = str(chq_row["company_code"] or "99")[:2]
    brn_c = str(chq_row["branch_code"] or "00")[:2]
    dep_c = str(chq_row["department"] or "00")[:2]
    vno_c = str(chq_row["vendor_code"] or "")[:5]
    p_vno = int(chq_row["payment_voucher_no"] or 0)
    pay_dt_num = int(chq_row["payment_date_num"] or clr_dt_num)
    amt = round(float(chq_row["amount"] or 0.0), 2)
    pin = (pin_override or str(chq_row["payin_type"] or "L")).strip().upper()[:1]
    bk = (bank_override or str(chq_row["bank_code"] or "")).strip()[:3]
    ntp = str(chq_row["note_type"] or "3")[:1]
    yy, _ = extract_year_month(clr_dt_num)
    chq_yar = int(chq_row.get("fiscal_year") or yy)
    nte_part, sub_part = split_cheque_no_9(chq_no)

    if pin not in ("L", "U"):
        raise HTTPException(status_code=400, detail="ชนิดการนำฝากไม่ถูกต้อง กรุณาเลือก ในเขต หรือ ข้ามเขต")
    if bk in NON_CLEARING_BANK_CODES or not bk:
        raise HTTPException(status_code=400, detail="กรุณาเลือกบัญชีธนาคารตัดจ่ายที่ถูกต้อง")
    bk_exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BK\' AND TRIM("CNOCDE") = :bk LIMIT 1'),
        {"bk": bk},
    ).fetchone()
    if not bk_exists:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคาร {bk} ในระบบ")

    gl_vno = allocate_biknb1_990(db, cmp_c, brn_c, clr_dt_num, commit_increment=True)

    upd_ym1 = db.execute(
        text("""
            UPDATE iszdta."BIKYM1"
            SET "PRTYM1" = 'N', "PRCYM1" = 'P', "CQPYM1" = 'P', "CQSYM1" = 'P',
                "CDTYM1" = :clr_dt, "FLGYM1" = 'N', "PINYM1" = :pin, "BNKYM1" = :bk,
                "SUBYM1" = :sub, "BALYM1" = 0
            WHERE "YARYM1" = :yar
              AND TRIM("DCDYM1") = '175'
              AND COALESCE(NULLIF(TRIM("CMPYM1"), ''), '99') = :cmp
              AND COALESCE(NULLIF(TRIM("BRNYM1"), ''), '00') = :brn
              AND TRIM("NTEYM1") = :nte
              AND (:pno = 0 OR TRIM("DNOYM1") = :dno_str)
              AND COALESCE(TRIM("CQSYM1"), '') != 'P'
        """),
        {"clr_dt": clr_dt_num, "pin": pin, "bk": bk, "sub": sub_part, "yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "nte": nte_part, "pno": p_vno, "dno_str": str(p_vno)},
    )
    if upd_ym1.rowcount == 0:
        exists_ym1 = db.execute(
            text('SELECT 1 FROM iszdta."BIKYM1" WHERE "YARYM1" = :yar AND COALESCE(NULLIF(TRIM("CMPYM1"), \'\'), \'99\') = :cmp AND COALESCE(NULLIF(TRIM("BRNYM1"), \'\'), \'00\') = :brn AND TRIM("DCDYM1") = \'175\' AND TRIM("NTEYM1") = :nte AND TRIM("DNOYM1") = :dno_str LIMIT 1'),
            {"yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "nte": nte_part, "dno_str": str(p_vno)},
        ).fetchone()
        if not exists_ym1 and p_vno > 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKYM1" (
                        "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                        "DEPYM1", "PRTYM1", "PRCYM1", "CQPYM1", "CQSYM1", "ATPYM1", "CYTYM1", "CYRYM1",
                        "ACYYM1", "BCYYM1", "AVCYM1", "AMTYM1", "BALYM1", "AVBYM1",
                        "CQDYM1", "CDTYM1", "PINYM1", "BNKYM1", "NTEYM1", "SUBYM1", "NTPYM1", "FLGYM1"
                    ) VALUES (
                        'A', :yar, :vno, :cmp, :brn, :idt, '175', :dno_str, 1,
                        :dep, 'N', 'P', 'P', 'P', 'C', 'BHT', 1.0,
                        :amt, 0, 0, :amt, 0, 0,
                        :cqd, :clr_dt, :pin, :bk, :nte, :sub, :ntp, 'N'
                    )
                """),
                {
                    "yar": chq_yar, "vno": vno_c, "cmp": cmp_c, "brn": brn_c, "idt": pay_dt_num,
                    "dno_str": str(p_vno), "dep": dep_c, "amt": amt, "cqd": chq_dt_num or pay_dt_num,
                    "clr_dt": clr_dt_num, "pin": pin, "bk": bk, "nte": nte_part, "sub": sub_part, "ntp": ntp,
                },
            )

    db.execute(
        text("""
            UPDATE iszdta."BIKYM2"
            SET "PRTYM2" = 'Y', "CQDYM2" = :clr_dt, "PINYM2" = :pin, "BNKYM2" = :bk
            WHERE CAST(COALESCE("YARYM2", 26) AS INTEGER) = :yar
              AND COALESCE(NULLIF(TRIM("CMPYM2"), ''), '99') = :cmp
              AND COALESCE(NULLIF(TRIM("BRNYM2"), ''), '00') = :brn
              AND TRIM(COALESCE("DCDYM2", '171')) IN ('171', '170', '402', '175')
              AND COALESCE(TRIM("PRTYM2"), 'N') != 'Y'
              AND (
                  (:pno > 0 AND CAST(COALESCE("DNOYM2", 0) AS INTEGER) = :pno AND TRIM(COALESCE("NTEYM2", '')) = :nte)
                  OR (:pno = 0 AND TRIM(COALESCE("NTEYM2", '')) = :nte)
              )
        """),
        {"clr_dt": clr_dt_num, "pin": pin, "bk": bk, "yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "nte": nte_part},
    )

    acc1 = f"{cmp_c}{dep_c}".strip()
    acc2 = f"{dep_c}{cmp_c}".strip()
    db.execute(
        text("""
            UPDATE iszdta."BIKYM3"
            SET "UNCYM3" = GREATEST(0, COALESCE("UNCYM3", 0) - :amt),
                "MPYYM3" = COALESCE("MPYYM3", 0) + :amt
            WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") IN (:acc1, :acc2)
        """),
        {"amt": amt, "vno": vno_c, "acc1": acc1, "acc2": acc2},
    )

    vnd_row = db.execute(
        text('SELECT TRIM("REGVM1") reg, TRIM("AREVM1") are, TRIM("SUBVM1") sub, TRIM("AMPVM1") amp, TRIM(COALESCE("VTPVM1", \'\')) vtp, TRIM("CPSVM1") cps FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :vno LIMIT 1'),
        {"vno": vno_c},
    ).mappings().fetchone()

    ym2_ref = None
    if p_vno > 0:
        ym2_ref = db.execute(
            text("""
                SELECT TRIM(COALESCE("RDCYM2", '')) rdc, TRIM(COALESCE("RDNYM2", '')) rdn,
                       CAST(COALESCE("RSQYM2", 1) AS INTEGER) rsq, CAST(COALESCE("RDTYM2", 0) AS INTEGER) rdt
                FROM iszdta."BIKYM2"
                WHERE CAST(COALESCE("YARYM2", 26) AS INTEGER) = :yar
                  AND COALESCE(NULLIF(TRIM("CMPYM2"), ''), '99') = :cmp
                  AND COALESCE(NULLIF(TRIM("BRNYM2"), ''), '00') = :brn
                  AND CAST(COALESCE("DNOYM2", 0) AS INTEGER) = :pno
                  AND TRIM(COALESCE("DCDYM2", '171')) IN ('171', '170', '402')
                  AND TRIM(COALESCE("NTEYM2", '')) = :nte
                  AND COALESCE(TRIM("STSYM2"), 'A') != 'I'
                ORDER BY "SEQYM2" ASC LIMIT 1
            """),
            {"yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "nte": nte_part},
        ).mappings().fetchone()

    dno_rt1 = p_vno if p_vno > 0 else gl_vno
    db.execute(
        text('DELETE FROM iszdta."BIKRT1" WHERE "YARRT1" = :yar AND TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn AND TRIM("DCDRT1") = \'175\' AND "DNORT1" = :dno AND TRIM(COALESCE("NOTRT1", \'\')) = :nte'),
        {"yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "dno": dno_rt1, "nte": nte_part},
    )
    nar_clean = (narrative_override or str(chq_row.get("narrative") or "") or f"ตัดเช็คขึ้นเงิน #{chq_no} {chq_row.get('vendor_name', '')}").strip()[:60]
    db.execute(
        text("""
            INSERT INTO iszdta."BIKRT1" (
                "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "RDCRT1", "RDNRT1", "RSQRT1", "RDTRT1",
                "VNORT1", "DEPRT1", "PTPRT1", "IDTRT1", "DCDRT1", "DNORT1", "SEQRT1",
                "CYTRT1", "CYRRT1", "ATPRT1", "CATRT1", "AMTRT1",
                "REGRT1", "ARERT1", "SUBRT1", "AMPRT1", "VTPRT1", "CPSRT1",
                "DDTRT1", "PINRT1", "BAKRT1", "NOTRT1", "NTYRT1",
                "TGLRT1", "RGCRT1", "RGDRT1", "RGSRT1", "TCFRT1", "NARRT1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :rdc, :rdn, :rsq, :rdt,
                :vno, :dep, :ptp, :clr_dt, '175', :dno, 1,
                'BHT', 1.0, 'C', :amt, :amt,
                :reg, :are, :sub, :amp, :vtp, :cps,
                :chq_dt, :pin, :bk, :nte, :ntp,
                'Y', '990', :gl_vno, 1, 'Y', :nar
            )
        """),
        {
            "yar": chq_yar, "cmp": cmp_c, "brn": brn_c,
            "rdc": (str(ym2_ref["rdc"] or "") if ym2_ref and ym2_ref["rdc"] else ("402" if p_vno > 0 else ""))[:3],
            "rdn": (str(ym2_ref["rdn"] or "") if ym2_ref and ym2_ref["rdn"] else (str(p_vno)[:15] if p_vno > 0 else chq_no[:15]))[:15],
            "rsq": int(ym2_ref["rsq"] or 1) if ym2_ref else 1,
            "rdt": int(ym2_ref["rdt"] or pay_dt_num) if ym2_ref else pay_dt_num,
            "vno": vno_c, "dep": dep_c, "ptp": "P" if pin == "L" else "U",
            "clr_dt": clr_dt_num, "dno": dno_rt1, "amt": amt,
            "reg": (str(vnd_row["reg"] or "") if vnd_row else "")[:1],
            "are": (str(vnd_row["are"] or "") if vnd_row else "")[:1],
            "sub": (str(vnd_row["sub"] or "") if vnd_row else "")[:1],
            "amp": (str(vnd_row["amp"] or "") if vnd_row else "")[:2],
            "vtp": (str(vnd_row["vtp"] or "") if vnd_row else "")[:2],
            "cps": (str(vnd_row["cps"] or "") if vnd_row else "")[:3],
            "chq_dt": chq_dt_num or pay_dt_num, "pin": pin, "bk": bk, "nte": nte_part, "ntp": ntp,
            "gl_vno": gl_vno, "nar": nar_clean,
        },
    )

    chq_row_for_gl = dict(chq_row)
    chq_row_for_gl["bank_code"] = bk
    gl_lines = custom_gl_lines if custom_gl_lines else _build_cheque_gl_pair(db, chq_row_for_gl, seq_start=1, narrative_override=nar_clean)
    _write_gl_990(db, cmp_c, brn_c, clr_dt_num, gl_vno, vno_c, p_vno, pay_dt_num, gl_lines)
    return gl_vno


def _unclear_single_cheque(db: Session, chq_row: Dict[str, Any]) -> None:
    cmp_c = str(chq_row["company_code"] or "99")[:2]
    brn_c = str(chq_row["branch_code"] or "00")[:2]
    dep_c = str(chq_row["department"] or "00")[:2]
    vno_c = str(chq_row["vendor_code"] or "")[:5]
    p_vno = int(chq_row["payment_voucher_no"] or 0)
    gl_vno = int(chq_row["gl_voucher_no"] or 0)
    chq_no = str(chq_row["cheque_no"] or "").strip()
    nte_part, _ = split_cheque_no_9(chq_no)
    chq_yar = int(chq_row.get("fiscal_year") or 0)
    clr_yar = (int(chq_row.get("clear_date_num") or 0) // 10000) % 100
    chq_dt_num = int(chq_row["cheque_date_num"] or 0)
    amt = round(float(chq_row["amount"] or 0.0), 2)

    db.execute(
        text("""
            UPDATE iszdta."BIKYM1"
            SET "PRCYM1" = 'U', "CQSYM1" = 'E', "CDTYM1" = 0, "BALYM1" = "AMTYM1"
            WHERE (:yar = 0 OR CAST(COALESCE("YARYM1", 0) AS INTEGER) = :yar)
              AND TRIM("DCDYM1") = '175'
              AND COALESCE(NULLIF(TRIM("CMPYM1"), ''), '99') = :cmp
              AND COALESCE(NULLIF(TRIM("BRNYM1"), ''), '00') = :brn
              AND TRIM("NTEYM1") = :nte
              AND (:pno = 0 OR TRIM("DNOYM1") = :dno_str)
        """),
        {"yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "nte": nte_part, "pno": p_vno, "dno_str": str(p_vno)},
    )
    db.execute(
        text("""
            UPDATE iszdta."BIKYM2"
            SET "PRTYM2" = 'N', "CQDYM2" = :chq_dt
            WHERE (:yar = 0 OR CAST(COALESCE("YARYM2", 0) AS INTEGER) = :yar)
              AND COALESCE(NULLIF(TRIM("CMPYM2"), ''), '99') = :cmp
              AND COALESCE(NULLIF(TRIM("BRNYM2"), ''), '00') = :brn
              AND TRIM(COALESCE("DCDYM2", '171')) IN ('171', '170', '402', '175')
              AND (
                  (:pno > 0 AND CAST(COALESCE("DNOYM2", 0) AS INTEGER) = :pno AND TRIM(COALESCE("NTEYM2", '')) = :nte)
                  OR (:pno = 0 AND TRIM(COALESCE("NTEYM2", '')) = :nte)
              )
        """),
        {"yar": chq_yar, "chq_dt": chq_dt_num, "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "nte": nte_part},
    )
    acc1 = f"{cmp_c}{dep_c}".strip()
    acc2 = f"{dep_c}{cmp_c}".strip()
    db.execute(
        text("""
            UPDATE iszdta."BIKYM3"
            SET "UNCYM3" = COALESCE("UNCYM3", 0) + :amt,
                "MPYYM3" = GREATEST(0, COALESCE("MPYYM3", 0) - :amt)
            WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") IN (:acc1, :acc2)
        """),
        {"amt": amt, "vno": vno_c, "acc1": acc1, "acc2": acc2},
    )
    db.execute(
        text("""
            UPDATE iszdta."BIKRT1"
            SET "STSRT1" = 'I'
            WHERE (:yar = 0 OR CAST(COALESCE("YARRT1", 0) AS INTEGER) = :yar)
              AND TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
              AND TRIM("DCDRT1") = '175'
              AND TRIM(COALESCE("NOTRT1", '')) = :nte AND (:pno = 0 OR "DNORT1" = :pno)
        """),
        {"yar": chq_yar, "cmp": cmp_c, "brn": brn_c, "nte": nte_part, "pno": p_vno},
    )
    if gl_vno > 0:
        db.execute(
            text('UPDATE iszdta."GSKGT1" SET "STSGT1" = \'I\' WHERE (:yar = 0 OR CAST(COALESCE("YARGT1", 0) AS INTEGER) = :yar) AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn AND TRIM("DCDGT1") = \'990\' AND "DNOGT1" = :dno'),
            {"yar": clr_yar, "cmp": cmp_c, "brn": brn_c, "dno": gl_vno},
        )
        db.execute(
            text('UPDATE iszdta."GSKGMM" SET "STSGMM" = \'I\' WHERE (:yar = 0 OR CAST(COALESCE("YARGMM", 0) AS INTEGER) = :yar) AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn AND TRIM("DCDGMM") = \'990\' AND "DNOGMM" = :dno'),
            {"yar": clr_yar, "cmp": cmp_c, "brn": brn_c, "dno": gl_vno},
        )


def clear_app210_cheques(db: Session, req: App210ClearRequest) -> Dict[str, Any]:
    """Process clearing or unclearing for one or multiple cheques atomically."""
    targets: List[App210ChequeTarget] = list(req.items or [])
    if not targets and req.cheque_nos:
        targets = [
            App210ChequeTarget(
                cheque_no=c.strip(),
                company_code=req.company_code,
                branch_code=req.branch_code,
                bank_code=req.bank_code,
                payin_type=req.payin_type,
            )
            for c in req.cheque_nos
            if c and c.strip()
        ]

    if not targets:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการเช็คอย่างน้อย 1 ฉบับ")

    is_clearing = (req.clear_status or "Y").strip().upper() == "Y"
    clr_dt_num = 0
    if is_clearing:
        clr_dt_num = parse_dmy_to_yymmdd(req.clear_date) or 0
        if clr_dt_num <= 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุวันที่ตัดเช็คขึ้นเงินให้ถูกต้อง (วว/ดด/ปป)")

    custom_gl_dicts: Optional[List[Dict[str, Any]]] = None
    if is_clearing and len(targets) == 1 and req.gl_entries:
        custom_gl_dicts = [g.model_dump() for g in req.gl_entries]

    try:
        generated_vouchers: List[int] = []
        processed = 0
        for idx, t in enumerate(targets):
            chq_row = _find_cheque_row(
                db,
                cheque_no=t.cheque_no,
                payment_voucher_no=t.payment_voucher_no,
                company_code=t.company_code or req.company_code,
                branch_code=t.branch_code or req.branch_code,
                fiscal_year=t.fiscal_year,
            )
            if not chq_row:
                raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเช็คเลขที่ {t.cheque_no} ในระบบ")

            if is_clearing:
                gl_vno = _clear_single_cheque(
                    db=db,
                    chq_row=chq_row,
                    clr_dt_num=clr_dt_num,
                    pin_override=t.payin_type or req.payin_type,
                    bank_override=t.bank_code or req.bank_code,
                    narrative_override=req.narrative,
                    custom_gl_lines=custom_gl_dicts if idx == 0 else None,
                )
                generated_vouchers.append(gl_vno)
            else:
                _unclear_single_cheque(db, chq_row)
            processed += 1

        db.commit()
        if is_clearing:
            vno_text = ", ".join(f"{v:06d}" for v in generated_vouchers)
            return {
                "status": "success",
                "cleared_count": processed,
                "gl_voucher_nos": generated_vouchers,
                "message": f"บันทึกตัดเช็คขึ้นเงินเรียบร้อยแล้ว {processed} ฉบับ (เลขที่ใบสำคัญบัญชี {vno_text})",
            }
        return {
            "status": "success",
            "cleared_count": processed,
            "gl_voucher_nos": [],
            "message": f"ยกเลิกสถานะการขึ้นเงินเรียบร้อยแล้ว {processed} ฉบับ",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกข้อมูล: {str(exc)}")


def change_app210_cheque(db: Session, req: App210ChangeChequeRequest) -> Dict[str, Any]:
    """Update uncleared cheque details across BIKYM1, BIKYM2, BIKRT1, GSKGT1, GSKGMM (EDIT04 + EDIT05)."""
    old_chq = (req.old_cheque_no or "").strip()
    new_chq = (req.new_cheque_no or "").strip()
    if not old_chq or not new_chq:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็คเดิมและเลขที่เช็คใหม่")
    if len(new_chq) > 9:
        raise HTTPException(status_code=400, detail="เลขที่เช็คใหม่ต้องไม่เกิน 9 ตัวอักษร")

    cqs = (req.cheque_status or "E").strip().upper()[:1]
    if cqs not in ("E", "O", "H"):
        raise HTTPException(status_code=400, detail="สถานะเช็คไม่ถูกต้อง (หากต้องการนำเช็คเข้าบัญชี กรุณาใช้ปุ่มยืนยันตัดเช็คขึ้นเงิน)")

    new_pin = (req.new_payin_type or "L").strip().upper()[:1]
    if new_pin not in ("L", "U"):
        raise HTTPException(status_code=400, detail="ชนิดการนำฝากไม่ถูกต้อง กรุณาเลือก ในเขต หรือ ข้ามเขต")

    new_dt_num = parse_dmy_to_yymmdd(req.new_cheque_date) or 0
    if new_dt_num <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เช็คใหม่ให้ถูกต้อง (วว/ดด/ปป)")

    new_bk = (req.new_bank_code or "").strip()[:3]
    if not new_bk or new_bk in NON_CLEARING_BANK_CODES:
        raise HTTPException(status_code=400, detail="กรุณาเลือกบัญชีธนาคารตัดจ่ายที่ถูกต้อง")
    bk_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BK\' AND TRIM("CNOCDE") = :bk LIMIT 1'),
        {"bk": new_bk},
    ).fetchone()
    if not bk_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคาร {new_bk} ในระบบ")

    chq_row = _find_cheque_row(db, old_chq, req.payment_voucher_no, req.company_code, req.branch_code, fiscal_year=req.fiscal_year)
    if not chq_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบเช็คเลขที่ {old_chq} ในระบบ")
    if str(chq_row["clear_status"] or "N") == "Y":
        raise HTTPException(status_code=400, detail=f"เช็คเลขที่ {old_chq} ขึ้นเงินแล้ว ไม่สามารถแก้ไขข้อมูลเช็คได้")

    cmp_c = str(chq_row["company_code"] or "99")[:2]
    brn_c = str(chq_row["branch_code"] or "00")[:2]
    dep_c = str(chq_row.get("department") or "00")[:2]
    vno_c = str(chq_row.get("vendor_code") or "")[:5]
    chq_yar = int(chq_row.get("fiscal_year") or 26)
    p_vno = int(chq_row["payment_voucher_no"] or 0)
    pay_dt_num = int(chq_row.get("payment_date_num") or new_dt_num)
    amt = round(float(chq_row.get("amount") or 0.0), 2)
    ntp = str(chq_row.get("note_type") or "3")[:1]
    old_nte, _ = split_cheque_no_9(old_chq)
    new_nte, new_sub = split_cheque_no_9(new_chq)

    try:
        upd_ym1 = db.execute(
            text("""
                UPDATE iszdta."BIKYM1"
                SET "CQSYM1" = :cqs, "CQDYM1" = :dt, "PINYM1" = :pin, "BNKYM1" = :bk, "NTEYM1" = :new_nte, "SUBYM1" = :new_sub
                WHERE CAST(COALESCE("YARYM1", 26) AS INTEGER) = :yar AND TRIM("DCDYM1") = '175'
                  AND COALESCE(NULLIF(TRIM("CMPYM1"), ''), '99') = :cmp AND COALESCE(NULLIF(TRIM("BRNYM1"), ''), '00') = :brn
                  AND TRIM("NTEYM1") = :old_nte AND (:pno = 0 OR TRIM("DNOYM1") = :dno_str)
            """),
            {"yar": chq_yar, "cqs": cqs, "dt": new_dt_num, "pin": new_pin, "bk": new_bk, "new_nte": new_nte, "new_sub": new_sub, "cmp": cmp_c, "brn": brn_c, "old_nte": old_nte, "pno": p_vno, "dno_str": str(p_vno)},
        )
        if upd_ym1.rowcount == 0 and p_vno > 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKYM1" (
                        "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                        "DEPYM1", "PRTYM1", "PRCYM1", "CQPYM1", "CQSYM1", "ATPYM1", "CYTYM1", "CYRYM1",
                        "ACYYM1", "BCYYM1", "AVCYM1", "AMTYM1", "BALYM1", "AVBYM1",
                        "CQDYM1", "CDTYM1", "PINYM1", "BNKYM1", "NTEYM1", "SUBYM1", "NTPYM1", "FLGYM1"
                    ) VALUES (
                        'A', :yar, :vno, :cmp, :brn, :idt, '175', :dno_str, 1,
                        :dep, 'N', 'U', 'U', :cqs, 'C', 'BHT', 1.0,
                        :amt, 0, 0, :amt, :amt, 0,
                        :dt, 0, :pin, :bk, :new_nte, :new_sub, :ntp, 'N'
                    )
                """),
                {"yar": chq_yar, "vno": vno_c, "cmp": cmp_c, "brn": brn_c, "idt": pay_dt_num, "dno_str": str(p_vno), "dep": dep_c, "cqs": cqs, "amt": amt, "dt": new_dt_num, "pin": new_pin, "bk": new_bk, "new_nte": new_nte, "new_sub": new_sub, "ntp": ntp},
            )
        db.execute(
            text("""
                UPDATE iszdta."BIKYM2"
                SET "CQDYM2" = :dt, "PINYM2" = :pin, "BNKYM2" = :bk, "NTEYM2" = :new_nte, "SUBYM2" = :new_sub
                WHERE CAST(COALESCE("YARYM2", 26) AS INTEGER) = :yar
                  AND COALESCE(NULLIF(TRIM("CMPYM2"), ''), '99') = :cmp
                  AND COALESCE(NULLIF(TRIM("BRNYM2"), ''), '00') = :brn
                  AND TRIM(COALESCE("DCDYM2", '171')) IN ('171', '170', '402', '175')
                  AND COALESCE(TRIM("PRTYM2"), 'N') != 'Y'
                  AND (
                      (:pno > 0 AND CAST(COALESCE("DNOYM2", 0) AS INTEGER) = :pno AND TRIM(COALESCE("NTEYM2", '')) = :old_nte)
                      OR (:pno = 0 AND TRIM(COALESCE("NTEYM2", '')) = :old_nte)
                  )
            """),
            {"yar": chq_yar, "dt": new_dt_num, "pin": new_pin, "bk": new_bk, "new_nte": new_nte, "new_sub": new_sub, "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "old_nte": old_nte},
        )
        if p_vno > 0:
            db.execute(
                text("""
                    UPDATE iszdta."BIKRT1"
                    SET "DDTRT1" = :dt, "PINRT1" = :pin, "BAKRT1" = :bk, "NOTRT1" = :new_nte
                    WHERE CAST(COALESCE("YARRT1", 26) AS INTEGER) = :yar
                      AND TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
                      AND "DNORT1" = :pno AND TRIM(COALESCE("NOTRT1", '')) = :old_nte
                """),
                {"yar": chq_yar, "dt": new_dt_num, "pin": new_pin, "bk": new_bk, "new_nte": new_nte, "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "old_nte": old_nte},
            )
            db.execute(
                text('UPDATE iszdta."GSKGT1" SET "CHQGT1" = :new_chq WHERE CAST(COALESCE("YARGT1", 26) AS INTEGER) = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn AND "DNOGT1" = :pno AND TRIM("CHQGT1") = :old_chq'),
                {"yar": chq_yar, "new_chq": new_chq[:12], "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "old_chq": old_chq[:12]},
            )
            db.execute(
                text('UPDATE iszdta."GSKGMM" SET "CHQGMM" = :new_chq WHERE CAST(COALESCE("YARGMM", 26) AS INTEGER) = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn AND "DNOGMM" = :pno AND TRIM("CHQGMM") = :old_chq'),
                {"yar": chq_yar, "new_chq": new_chq[:12], "cmp": cmp_c, "brn": brn_c, "pno": p_vno, "old_chq": old_chq[:12]},
            )
        db.commit()
        return {
            "status": "success",
            "cheque_no": new_chq,
            "message": f"บันทึกการแก้ไขข้อมูลเช็คเป็นเลขที่ {new_chq} เรียบร้อยแล้ว",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขข้อมูลเช็ค: {str(exc)}")


app210_router = APIRouter()


@app210_router.get("/app210c/lookups")
def api_app210_lookups(
    company: str = Query("99"),
    branch: str = Query("00"),
    clear_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_app210_lookups(db, company=company, branch=branch, clear_date=clear_date)


@app210_router.get("/app210c/next-voucher-no")
def api_app210_next_voucher_no(
    company: str = Query("99"),
    branch: str = Query("00"),
    clear_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    now = datetime.now()
    default_dt = (now.year % 100) * 10000 + now.month * 100 + now.day
    clr_dt = parse_dmy_to_yymmdd(clear_date) or default_dt
    yy, mm = extract_year_month(clr_dt)
    return {
        "next_gl_voucher_no": allocate_biknb1_990(db, company, branch, clr_dt, commit_increment=False),
        "period": f"{mm:02d}/{yy:02d}",
    }


@app210_router.get("/app210c/cheques")
def api_app210_cheques(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=1000),
    limit: Optional[int] = None,
    search: Optional[str] = None,
    company: Optional[str] = None,
    branch: Optional[str] = None,
    vendor_code: Optional[str] = None,
    bank_code: Optional[str] = None,
    payin_type: Optional[str] = None,
    note_type: Optional[str] = None,
    clear_status: Optional[str] = None,
    cheque_status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return list_app210_cheques(
        db=db,
        page=page,
        page_size=page_size,
        limit=limit,
        search=search,
        company=company,
        branch=branch,
        vendor_code=vendor_code,
        bank_code=bank_code,
        payin_type=payin_type,
        note_type=note_type,
        clear_status=clear_status,
        cheque_status=cheque_status,
        date_from=date_from,
        date_to=date_to,
    )


@app210_router.get("/app210c/cheques/detail")
def api_app210_cheque_detail(
    cheque_no: str = Query(...),
    payment_voucher_no: Optional[int] = Query(None),
    company: str = Query("99"),
    branch: str = Query("00"),
    clear_date: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return get_app210_cheque_detail(
        db=db,
        cheque_no=cheque_no,
        payment_voucher_no=payment_voucher_no,
        company=company,
        branch=branch,
        clear_date=clear_date,
        fiscal_year=fiscal_year,
    )


@app210_router.post("/app210c/preview-gl")
def api_app210_preview_gl(req: App210PreviewGlRequest, db: Session = Depends(get_db)):
    return preview_app210_gl(db, req)


@app210_router.post("/app210c/clear")
def api_app210_clear(req: App210ClearRequest, db: Session = Depends(get_db)):
    return clear_app210_cheques(db, req)


@app210_router.post("/app210c/change-cheque")
def api_app210_change_cheque(req: App210ChangeChequeRequest, db: Session = Depends(get_db)):
    return change_app210_cheque(db, req)
