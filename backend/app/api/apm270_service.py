"""
APM270C Service — จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ (Online Process Payment Reserved P/V)
Blueprint: AS/400 Library ISZLIB/PURSRC(APM270)
Tables: BIKNB1, BIKRT1, BIKRT3, BIKYM1, BIKYM2, GSKGT1, GSKGMM, GSKGT2, GSKAC1, BIKVM1, BIKVM3, BIKCDE
"""
from datetime import datetime
import logging
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.services.document_number import get_next_biknb1_doc_no, parse_date_to_year_month

logger = logging.getLogger(__name__)


def _fmt_dmy(num_date: Optional[Any]) -> str:
    if num_date is None:
        return ""
    try:
        val = int(num_date)
        if val == 0:
            return ""
        s = str(val).zfill(6)
        if len(s) == 6:
            return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
        if len(s) == 8:
            return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    except Exception:
        pass
    return str(num_date)


def _parse_yymmdd(date_str: Optional[str]) -> Optional[int]:
    if not date_str or not str(date_str).strip():
        return None
    cleaned = str(date_str).strip().replace("-", "/").replace(".", "/")
    parts = cleaned.split("/")
    if len(parts) == 3:
        dd, mm, yy = parts[0].zfill(2), parts[1].zfill(2), parts[2].zfill(2)
        if len(yy) == 4:
            yy = yy[2:4]
        try:
            return int(f"{yy}{mm}{dd}")
        except Exception:
            return None
    if len(cleaned) == 6 and cleaned.isdigit():
        return int(f"{cleaned[4:6]}{cleaned[2:4]}{cleaned[0:2]}")
    return None


def apm270_approved_voucher_detail(voucher_no: int, db: Session) -> Dict[str, Any]:
    h_sql = text("""
        SELECT 
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS voucher_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT3"), ''), TRIM(r."VNORT3")) AS payee_name,
            TRIM(v3."TAXVM3") AS tax_id,
            TRIM(v."TA1VM1") AS address1,
            TRIM(v."TA2VM1") AS address2,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(TRIM(bk."TNMCDE"), TRIM(r."BAKRT3")) AS bank_name,
            COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT3") = TRIM(v3."VNOVM3")
        LEFT JOIN LATERAL (
            SELECT c."TNMCDE" FROM iszdta."BIKCDE" c
            WHERE c."CIDCDE" = 'BK' AND TRIM(c."CNOCDE") = TRIM(r."BAKRT3") LIMIT 1
        ) bk ON TRUE
        WHERE r."DNORT3" = :v_no AND TRIM(r."DCDRT3") IN ('176', '177')
        LIMIT 1
    """)
    h = db.execute(h_sql, {"v_no": voucher_no}).mappings().fetchone()
    if not h:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบอนุมัติการจ่ายเงินเลขที่ {voucher_no}")

    inv_rows = db.execute(text("""
        SELECT 
            COALESCE(r."SEQRT3", 1) AS seq_no,
            TRIM(r."DEPRT3") AS dept_code,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            r."DNORT3" AS reserved_no,
            r."IDTRT3" AS reserved_date_num,
            TRIM(r."RDNRT3") AS invoice_no,
            r."RDTRT3" AS invoice_date_num,
            COALESCE(r."AMTRT3", 0) AS invoice_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount
        FROM iszdta."BIKRT3" r
        WHERE r."DNORT3" = :v_no
          AND r."DCDRT3" IN ('171', '251', '253')
          AND COALESCE(TRIM(r."STSRT3"), 'A') != 'I'
          AND COALESCE(TRIM(r."TCFRT3"), 'N') != 'Y'
        ORDER BY r."SEQRT3" ASC
    """), {"v_no": voucher_no}).mappings().fetchall()

    invoices = []
    for ir in inv_rows:
        gross = float(ir["invoice_amount"] or 0)
        wht = float(ir["wht_amount"] or 0)
        invoices.append({
            "seq_no": int(ir["seq_no"]),
            "dept_code": ir["dept_code"] or "01",
            "fiscal_year": int(ir["fiscal_year"]),
            "reserved_no": int(ir["reserved_no"]),
            "reserved_date": _fmt_dmy(ir["reserved_date_num"]),
            "invoice_no": ir["invoice_no"] or "",
            "invoice_date": _fmt_dmy(ir["invoice_date_num"]) or _fmt_dmy(ir["reserved_date_num"]),
            "invoice_amount": gross,
            "balance_amount": gross,
            "amount_to_pay": gross,
            "wht_amount": wht,
            "net_amount": max(0.0, round(gross - wht, 2)),
        })

    if not invoices:
        gross = float(h["approved_amount"] or 0)
        invoices.append({
            "seq_no": 1,
            "dept_code": "01",
            "fiscal_year": 26,
            "reserved_no": int(h["voucher_no"]),
            "reserved_date": _fmt_dmy(h["voucher_date_num"]),
            "invoice_no": f"INV-{voucher_no}",
            "invoice_date": _fmt_dmy(h["voucher_date_num"]),
            "invoice_amount": gross,
            "balance_amount": gross,
            "amount_to_pay": gross,
            "wht_amount": 0.0,
            "net_amount": gross,
        })

    gl_rows = db.execute(text("""
        SELECT 
            COALESCE(g."SEQGT2", 1) AS seq_no,
            TRIM(g."PFXGT2") AS prefix_code,
            CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
            COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), '') AS account_name,
            TRIM(g."DCRGT2") AS debit_credit,
            COALESCE(g."AMTGT2", 0) AS amount,
            TRIM(g."NARGT2") AS narrative
        FROM iszdta."GSKGT2" g
        LEFT JOIN (
            SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
            FROM iszdta."GSKAC1"
            GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
        ) a ON g."CMPGT2" = a."CMPAC1" AND g."AGPGT2" = a."AGPAC1"
           AND g."ASGGT2" = a."ASGAC1" AND g."ATPGT2" = a."ATPAC1" AND g."ARNGT2" = a."ARNAC1"
        WHERE g."DNOGT2" = :v_no AND COALESCE(TRIM(g."STSGT2"), 'A') != 'I'
        ORDER BY g."SEQGT2" ASC
    """), {"v_no": voucher_no}).mappings().fetchall()

    gl_entries = []
    for r in gl_rows:
        dcr = (r["debit_credit"] or "D").upper()
        amt = float(r["amount"] or 0)
        pfx = r["prefix_code"] or "00-00"
        if len(pfx) == 4 and "-" not in pfx:
            pfx = f"{pfx[:2]}-{pfx[2:]}"
        desc = r["narrative"] or r["account_name"] or ""
        gl_entries.append({
            "seq_no": int(r["seq_no"]),
            "line_no": int(r["seq_no"]),
            "prefix_code": pfx,
            "account_code": r["account_code"] or "",
            "account_name": r["account_name"] or desc,
            "description": desc,
            "debit_credit": dcr,
            "amount": amt,
            "debit": amt if dcr == "D" else 0.0,
            "credit": amt if dcr == "C" else 0.0,
            "narrative": desc,
            "status": "A",
        })

    return {
        "voucher_no": int(h["voucher_no"]),
        "voucher_date": _fmt_dmy(h["voucher_date_num"]),
        "due_date": _fmt_dmy(h["due_date_num"]) or _fmt_dmy(h["voucher_date_num"]),
        "vendor_code": h["vendor_code"] or "",
        "payee_name": h["payee_name"] or "",
        "tax_id": h["tax_id"] or "",
        "address1": h["address1"] or "",
        "address2": h["address2"] or "",
        "bank_code": h["bank_code"] or "SCB",
        "bank_name": h["bank_name"] or "CU-ไทยพาณิชย์ 523-3-03824-6",
        "payin_type": h["payin_type"] or "L",
        "approved_amount": float(h["approved_amount"] or 0),
        "narrative": h["narrative"] or "",
        "invoices": invoices,
        "gl_entries": gl_entries,
    }


def apm270_vendor_approved_vouchers(
    vendor_code: str,
    company: Optional[str],
    branch: Optional[str],
    voucher_no: Optional[int],
    db: Session,
) -> Dict[str, Any]:
    clean_vno = vendor_code.strip()
    v_row = db.execute(text("""
        SELECT 
            TRIM(m1."TNMVM1") AS vendor_name,
            TRIM(m1."TA1VM1") AS address1,
            TRIM(m1."TA2VM1") AS address2,
            TRIM(m3."TAXVM3") AS tax_id,
            TRIM(m3."BNKVM3") AS bank_code,
            COALESCE(TRIM(bk."TNMCDE"), TRIM(m3."BNKVM3")) AS bank_name
        FROM iszdta."BIKVM1" m1
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m1."VNOVM1") = TRIM(m3."VNOVM3")
        LEFT JOIN LATERAL (
            SELECT c."TNMCDE" FROM iszdta."BIKCDE" c
            WHERE c."CIDCDE" = 'BK' AND TRIM(c."CNOCDE") = TRIM(m3."BNKVM3") LIMIT 1
        ) bk ON TRUE
        WHERE TRIM(m1."VNOVM1") = :vno
        LIMIT 1
    """), {"vno": clean_vno}).mappings().fetchone()

    vendor_name = (v_row["vendor_name"] if v_row and v_row["vendor_name"] else "").strip()
    address1 = (v_row["address1"] if v_row and v_row["address1"] else "").strip()
    address2 = (v_row["address2"] if v_row and v_row["address2"] else "").strip()
    tax_id = (v_row["tax_id"] if v_row and v_row["tax_id"] else "").strip()
    default_bank = (v_row["bank_code"] if v_row and v_row["bank_code"] else "").strip()
    default_bank_name = (v_row["bank_name"] if v_row and v_row["bank_name"] else "").strip()
    default_payin = "L"

    v_cond = [
        'TRIM(r."VNORT3") = :vno',
        "COALESCE(TRIM(r.\"TCFRT3\"), 'N') != 'Y'",
        "COALESCE(TRIM(r.\"STSRT3\"), 'A') != 'I'",
    ]
    params: Dict[str, Any] = {"vno": clean_vno}
    if company and company != "ALL":
        v_cond.append('TRIM(r."CMPRT3") = :cmp')
        params["cmp"] = company.strip()
    if branch and branch != "ALL":
        v_cond.append('TRIM(r."BRNRT3") = :brn')
        params["brn"] = branch.strip()
    if voucher_no:
        v_cond.append('r."DNORT3" = :v_no')
        params["v_no"] = voucher_no

    inv_where = " AND ".join(v_cond + ['r."DCDRT3" IN (\'171\', \'251\', \'253\')'])
    inv_rows = db.execute(text(f"""
        SELECT 
            COALESCE(r."SEQRT3", 1) AS seq_no,
            TRIM(r."DEPRT3") AS dept_code,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            r."DNORT3" AS reserved_no,
            r."IDTRT3" AS reserved_date_num,
            TRIM(r."RDNRT3") AS invoice_no,
            r."RDTRT3" AS invoice_date_num,
            COALESCE(r."AMTRT3", 0) AS invoice_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(
                NULLIF(TRIM(r."BAKRT3"), ''),
                (SELECT NULLIF(TRIM(h."BAKRT3"), '') FROM iszdta."BIKRT3" h
                 WHERE h."DNORT3" = r."DNORT3" AND TRIM(h."CMPRT3") = TRIM(r."CMPRT3")
                   AND TRIM(h."BRNRT3") = TRIM(r."BRNRT3") AND h."DCDRT3" IN ('176', '177')
                 ORDER BY h."SEQRT3" ASC LIMIT 1),
                ''
            ) AS bank_code,
            COALESCE(
                NULLIF(TRIM(r."PINRT3"), ''),
                (SELECT NULLIF(TRIM(h."PINRT3"), '') FROM iszdta."BIKRT3" h
                 WHERE h."DNORT3" = r."DNORT3" AND TRIM(h."CMPRT3") = TRIM(r."CMPRT3")
                   AND TRIM(h."BRNRT3") = TRIM(r."BRNRT3") AND h."DCDRT3" IN ('176', '177')
                 ORDER BY h."SEQRT3" ASC LIMIT 1),
                ''
            ) AS payin_type
        FROM iszdta."BIKRT3" r
        WHERE {inv_where}
        ORDER BY r."DNORT3" ASC, r."SEQRT3" ASC
    """), params).mappings().fetchall()

    invoices = []
    voucher_set = set()
    approved_vouchers = []
    total_invoice_amt = 0.0
    total_wht_amt = 0.0
    total_net_amt = 0.0

    for idx, ir in enumerate(inv_rows, 1):
        v_no = int(ir["reserved_no"])
        gross_amt = float(ir["invoice_amount"] or 0)
        wht_amt = float(ir["wht_amount"] or 0)
        net_amt = max(0.0, round(gross_amt - wht_amt, 2))
        total_invoice_amt += gross_amt
        total_wht_amt += wht_amt
        total_net_amt += net_amt

        if ir["bank_code"]:
            default_bank = ir["bank_code"]
        if ir["payin_type"]:
            default_payin = ir["payin_type"]

        if v_no not in voucher_set:
            voucher_set.add(v_no)
            approved_vouchers.append({
                "voucher_no": v_no,
                "voucher_date": _fmt_dmy(ir["reserved_date_num"]),
                "amount": gross_amt,
                "net_amount": net_amt,
            })

        invoices.append({
            "seq_no": idx,
            "dept_code": ir["dept_code"] or "01",
            "fiscal_year": int(ir["fiscal_year"]),
            "reserved_no": v_no,
            "reserved_date": _fmt_dmy(ir["reserved_date_num"]),
            "invoice_no": ir["invoice_no"] or f"INV-{v_no}",
            "invoice_date": _fmt_dmy(ir["invoice_date_num"]) or _fmt_dmy(ir["reserved_date_num"]),
            "invoice_amount": gross_amt,
            "balance_amount": gross_amt,
            "amount_to_pay": gross_amt,
            "wht_amount": wht_amt,
            "net_amount": net_amt,
        })

    if not invoices:
        hdr_where = " AND ".join(v_cond + ['r."DCDRT3" IN (\'176\', \'177\')'])
        hdr_rows = db.execute(text(f"""
            SELECT 
                r."DNORT3" AS reserved_no,
                r."IDTRT3" AS reserved_date_num,
                COALESCE(r."AMTRT3", 0) AS invoice_amount,
                COALESCE(r."VAMRT3", 0) AS wht_amount,
                TRIM(r."BAKRT3") AS bank_code,
                TRIM(r."PINRT3") AS payin_type
            FROM iszdta."BIKRT3" r
            WHERE {hdr_where}
            ORDER BY r."DNORT3" ASC
        """), params).mappings().fetchall()
        for idx, hr in enumerate(hdr_rows, 1):
            v_no = int(hr["reserved_no"])
            gross_amt = float(hr["invoice_amount"] or 0)
            wht_amt = float(hr["wht_amount"] or 0)
            net_amt = max(0.0, round(gross_amt - wht_amt, 2))
            total_invoice_amt += gross_amt
            total_wht_amt += wht_amt
            total_net_amt += net_amt
            if hr["bank_code"]:
                default_bank = hr["bank_code"]
            if hr["payin_type"]:
                default_payin = hr["payin_type"]
            approved_vouchers.append({
                "voucher_no": v_no,
                "voucher_date": _fmt_dmy(hr["reserved_date_num"]),
                "amount": gross_amt,
                "net_amount": net_amt,
            })
            invoices.append({
                "seq_no": idx,
                "dept_code": "01",
                "fiscal_year": 26,
                "reserved_no": v_no,
                "reserved_date": _fmt_dmy(hr["reserved_date_num"]),
                "invoice_no": f"INV-{v_no}",
                "invoice_date": _fmt_dmy(hr["reserved_date_num"]),
                "invoice_amount": gross_amt,
                "balance_amount": gross_amt,
                "amount_to_pay": gross_amt,
                "wht_amount": wht_amt,
                "net_amount": net_amt,
            })

    if default_bank and not default_bank_name:
        bk_row = db.execute(text("""
            SELECT TRIM("TNMCDE") AS bank_name FROM iszdta."BIKCDE"
            WHERE "CIDCDE" = 'BK' AND TRIM("CNOCDE") = :b_code LIMIT 1
        """), {"b_code": default_bank}).mappings().fetchone()
        if bk_row and bk_row["bank_name"]:
            default_bank_name = bk_row["bank_name"].strip()

    gl_templates: Dict[int, List[Dict[str, Any]]] = {}
    all_v_nos = list({int(v["voucher_no"]) for v in approved_vouchers if v.get("voucher_no")})
    if all_v_nos:
        gt_rows = db.execute(text("""
            SELECT 
                g."DNOGT2" AS voucher_no,
                COALESCE(g."SEQGT2", 1) AS seq_no,
                TRIM(g."PFXGT2") AS prefix_code,
                CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
                COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), '') AS account_name,
                TRIM(g."DCRGT2") AS debit_credit,
                COALESCE(g."AMTGT2", 0) AS amount,
                TRIM(g."NARGT2") AS narrative
            FROM iszdta."GSKGT2" g
            LEFT JOIN (
                SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
                FROM iszdta."GSKAC1"
                GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
            ) a ON g."CMPGT2" = a."CMPAC1" AND g."AGPGT2" = a."AGPAC1"
               AND g."ASGGT2" = a."ASGAC1" AND g."ATPGT2" = a."ATPAC1" AND g."ARNGT2" = a."ARNAC1"
            WHERE g."DNOGT2" = ANY(:v_nos) AND COALESCE(TRIM(g."STSGT2"), 'A') != 'I'
            ORDER BY g."DNOGT2" ASC, g."SEQGT2" ASC
        """), {"v_nos": all_v_nos}).mappings().fetchall()
        for r in gt_rows:
            v_key = int(r["voucher_no"])
            gl_templates.setdefault(v_key, [])
            dcr = (r["debit_credit"] or "D").upper()
            amt = float(r["amount"] or 0)
            pfx = r["prefix_code"] or "00-00"
            if len(pfx) == 4 and "-" not in pfx:
                pfx = f"{pfx[:2]}-{pfx[2:]}"
            desc = r["narrative"] or r["account_name"] or ""
            gl_templates[v_key].append({
                "seq_no": int(r["seq_no"]),
                "prefix_code": pfx,
                "account_code": r["account_code"] or "",
                "account_name": r["account_name"] or desc,
                "description": desc,
                "debit_credit": dcr,
                "amount": amt,
                "narrative": desc,
            })

    final_bank = default_bank or "SCB"
    bk_name_row = db.execute(
        text("""SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'BK' AND TRIM("CNOCDE") = :bk LIMIT 1"""),
        {"bk": final_bank},
    ).scalar()
    final_bank_name = (bk_name_row or default_bank_name or final_bank).strip()

    return {
        "vendor_code": clean_vno,
        "vendor_name": vendor_name,
        "tax_id": tax_id,
        "address1": address1,
        "address2": address2,
        "bank_code": final_bank,
        "bank_name": final_bank_name,
        "payin_type": default_payin,
        "approved_vouchers": approved_vouchers,
        "invoices": invoices,
        "gl_templates": gl_templates,
        "total_amount": round(total_invoice_amt, 2),
        "total_wht": round(total_wht_amt, 2),
        "net_amount": round(total_net_amt, 2),
    }


def apm270_list_payments(
    page: int,
    page_size: int,
    company: Optional[str],
    branch: Optional[str],
    bank: Optional[str],
    status: Optional[str],
    date_from: Optional[str],
    date_to: Optional[str],
    search: Optional[str],
    db: Session,
) -> Dict[str, Any]:
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company and company != "ALL":
        conditions.append("company_code = :company")
        params["company"] = company.strip()
    if branch and branch != "ALL":
        conditions.append("branch_code = :branch")
        params["branch"] = branch.strip()
    if bank and bank != "ALL":
        conditions.append("bank_code = :bank")
        params["bank"] = bank.strip()

    st_upper = (status or "ALL").strip().upper()
    if st_upper == "A":
        conditions.append("status = 'A'")
    elif st_upper == "I":
        conditions.append("status = 'I'")

    if date_from:
        d_from_num = _parse_yymmdd(date_from)
        if d_from_num:
            conditions.append("payment_date_num >= :date_from")
            params["date_from"] = d_from_num
    if date_to:
        d_to_num = _parse_yymmdd(date_to)
        if d_to_num:
            conditions.append("payment_date_num <= :date_to")
            params["date_to"] = d_to_num

    if search and search.strip():
        conditions.append("""(
            CAST(payment_no AS TEXT) ILIKE :search
            OR CAST(ref_approval_no AS TEXT) ILIKE :search
            OR ref_invoices ILIKE :search
            OR vendor_code ILIKE :search
            OR vendor_name ILIKE :search
            OR narrative ILIKE :search
            OR bank_name ILIKE :search
            OR cheque_no ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    cte_sql = """
        WITH voucher_summary AS (
            SELECT 
                TRIM(r."CMPRT1") AS company_code,
                TRIM(r."BRNRT1") AS branch_code,
                r."DNORT1" AS payment_no,
                MAX(r."IDTRT1") AS payment_date_num,
                CASE WHEN BOOL_OR(COALESCE(TRIM(r."STSRT1"), 'A') != 'I') THEN 'A' ELSE 'I' END AS status,
                TRIM(r."VNORT1") AS vendor_code,
                MAX(COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1"))) AS vendor_name,
                TRIM(r."BAKRT1") AS bank_code,
                COALESCE(MAX(TRIM(bk."TNMCDE")), TRIM(r."BAKRT1"), 'SCB') AS bank_name,
                COALESCE(
                    NULLIF(MAX(TRIM(r."NOTRT1")), ''),
                    NULLIF(MAX(TRIM(ym2.cheque_no)), '')
                ) AS cheque_no,
                MAX(ym2.cheque_date_num) AS cheque_date_num,
                COALESCE(
                    NULLIF(MAX(r."RSDRT1"), 0),
                    MAX(rt3_ref.app_no)
                ) AS ref_approval_no,
                STRING_AGG(DISTINCT NULLIF(TRIM(r."RDNRT1"), ''), ', ') AS ref_invoices,
                MAX(TRIM(r."NARRT1")) AS narrative,
                MAX(TRIM(r."RRCRT1")) AS cash_receipt_no,
                MAX(COALESCE(TRIM(r."PINRT1"), 'L')) AS payin_type,
                MAX(r."PTPRT1") AS payment_type,
                GREATEST(
                    COALESCE(MAX(ym2.gross_paid), 0),
                    COALESCE(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                    COALESCE(SUM(r."AMTRT1"), 0)
                ) AS gross_amount,
                COALESCE(
                    NULLIF(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                    SUM(r."AMTRT1"),
                    0
                ) AS net_amount
            FROM iszdta."BIKRT1" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
            LEFT JOIN LATERAL (
                SELECT c."TNMCDE" FROM iszdta."BIKCDE" c
                WHERE c."CIDCDE" = 'BK' AND TRIM(c."CNOCDE") = TRIM(r."BAKRT1") LIMIT 1
            ) bk ON TRUE
            LEFT JOIN (
                SELECT
                    "DNOYM2",
                    MAX(TRIM("NTEYM2")) AS cheque_no,
                    MAX("RDTYM2") AS cheque_date_num,
                    SUM(COALESCE("AMTYM2", 0)) AS gross_paid
                FROM iszdta."BIKYM2"
                GROUP BY "DNOYM2"
            ) ym2 ON r."DNORT1" = ym2."DNOYM2"
            LEFT JOIN LATERAL (
                SELECT rt3."DNORT3" AS app_no
                FROM iszdta."BIKRT3" rt3
                WHERE rt3."RGDRT3" = r."DNORT1"
                ORDER BY rt3."DNORT3" ASC
                LIMIT 1
            ) rt3_ref ON TRUE
            GROUP BY r."CMPRT1", r."BRNRT1", r."DNORT1", r."VNORT1", r."BAKRT1"
        )
    """

    totals = db.execute(text(f"""
        {cte_sql}
        SELECT 
            COUNT(*) AS total_count,
            COUNT(CASE WHEN status = 'A' THEN 1 END) AS active_count,
            COUNT(CASE WHEN status = 'I' THEN 1 END) AS cancelled_count,
            COALESCE(SUM(CASE WHEN status = 'A' THEN net_amount ELSE 0 END), 0) AS total_amt
        FROM voucher_summary
        WHERE {where_clause}
    """), params).mappings().fetchone()

    total_count = int(totals["total_count"] if totals else 0)
    active_count = int(totals["active_count"] if totals else 0)
    cancelled_count = int(totals["cancelled_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    bank_rows = db.execute(text(f"""
        {cte_sql}
        SELECT DISTINCT bank_code AS code, bank_name AS name, COUNT(*) AS count
        FROM voucher_summary
        WHERE bank_code IS NOT NULL AND bank_code != ''
        GROUP BY bank_code, bank_name
        ORDER BY bank_code ASC
    """)).mappings().fetchall()
    banks = [{"code": br["code"], "name": br["name"], "count": int(br["count"])} for br in bank_rows]

    params["limit"] = page_size
    params["offset"] = (page - 1) * page_size
    rows = db.execute(text(f"""
        {cte_sql}
        SELECT * FROM voucher_summary
        WHERE {where_clause}
        ORDER BY payment_no DESC NULLS LAST, payment_date_num DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().fetchall()

    items = []
    for r in rows:
        gross = float(r["gross_amount"] or 0)
        net = float(r["net_amount"] or 0)
        wht = max(0.0, round(gross - net, 2))
        chq = str(r["cheque_no"] or "").strip()
        ref_app = str(r["ref_approval_no"] or "").strip() if r["ref_approval_no"] else ""
        ref_inv = str(r["ref_invoices"] or "").strip()
        items.append({
            "status": r["status"] or "A",
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "doc_code": "171",
            "payment_no": int(r["payment_no"]),
            "payment_date": _fmt_dmy(r["payment_date_num"]),
            "payment_date_num": int(r["payment_date_num"] or 0),
            "payment_date_formatted": _fmt_dmy(r["payment_date_num"]),
            "ref_approval_no": ref_app,
            "ref_voucher_no": ref_app or ref_inv,
            "ref_invoice_no": ref_inv,
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["vendor_name"] or "",
            "cash_receipt_no": r["cash_receipt_no"] or "",
            "payin_type": r["payin_type"] or "L",
            "gross_amount": gross,
            "wht_amount": wht,
            "net_amount": net,
            "amount": net,
            "total_amount": gross or net,
            "total_tax": wht,
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or "",
            "cheque_no": chq,
            "cheque_date": _fmt_dmy(r["cheque_date_num"]) if r.get("cheque_date_num") else "",
            "cheque_date_formatted": _fmt_dmy(r["cheque_date_num"]) if r.get("cheque_date_num") else "",
            "narrative": r["narrative"] or "",
            "payment_type": r["payment_type"] or "3",
        })

    return {
        "items": items,
        "total": total_count,
        "active_count": active_count,
        "cancelled_count": cancelled_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
        "banks": banks,
    }


def apm270_payment_detail(
    payment_no: int,
    doc_code: Optional[str],
    branch_code: Optional[str],
    company_code: Optional[str],
    db: Session,
) -> Dict[str, Any]:
    conditions = ['r."DNORT1" = :p_no']
    params: Dict[str, Any] = {"p_no": payment_no}
    if branch_code and isinstance(branch_code, str) and branch_code != "ALL":
        conditions.append('TRIM(r."BRNRT1") = :branch_code')
        params["branch_code"] = branch_code.strip()
    if company_code and isinstance(company_code, str) and company_code != "ALL":
        conditions.append('TRIM(r."CMPRT1") = :company_code')
        params["company_code"] = company_code.strip()

    where_clause = " AND ".join(conditions)
    h = db.execute(text(f"""
        SELECT 
            CASE WHEN BOOL_OR(COALESCE(TRIM(r."STSRT1"), 'A') != 'I') THEN 'A' ELSE 'I' END AS status,
            TRIM(r."CMPRT1") AS company_code,
            TRIM(r."BRNRT1") AS branch_code,
            MAX(TRIM(r."DCDRT1")) AS doc_code,
            r."DNORT1" AS payment_no,
            MAX(r."IDTRT1") AS payment_date_num,
            COALESCE(NULLIF(MAX(r."RSDRT1"), 0), MAX(rt3_ref.app_no)) AS ref_approval_no,
            STRING_AGG(DISTINCT NULLIF(TRIM(r."RDNRT1"), ''), ', ') AS ref_invoice_no,
            TRIM(r."VNORT1") AS vendor_code,
            MAX(COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1"))) AS vendor_name,
            MAX(COALESCE(TRIM(v3."TAXVM3"), '')) AS tax_id,
            MAX(COALESCE(TRIM(v."TA1VM1"), '')) AS address1,
            MAX(COALESCE(TRIM(v."TA2VM1"), '')) AS address2,
            TRIM(r."BAKRT1") AS bank_code,
            COALESCE(MAX(TRIM(bk."TNMCDE")), TRIM(r."BAKRT1"), 'SCB') AS bank_name,
            COALESCE(NULLIF(MAX(TRIM(r."NOTRT1")), ''), NULLIF(MAX(TRIM(ym2.cheque_no)), '')) AS cheque_no,
            MAX(ym2.cheque_date_num) AS cheque_date_num,
            MAX(TRIM(r."NARRT1")) AS narrative,
            MAX(TRIM(r."RRCRT1")) AS cash_receipt_no,
            MAX(COALESCE(TRIM(r."PINRT1"), 'L')) AS payin_type,
            MAX(r."PTPRT1") AS payment_type,
            GREATEST(
                COALESCE(MAX(ym2.gross_paid), 0),
                COALESCE(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                COALESCE(SUM(r."AMTRT1"), 0)
            ) AS gross_amount,
            COALESCE(
                NULLIF(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                SUM(r."AMTRT1"),
                0
            ) AS net_amount
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT1") = TRIM(v3."VNOVM3")
        LEFT JOIN LATERAL (
            SELECT c."TNMCDE" FROM iszdta."BIKCDE" c
            WHERE c."CIDCDE" = 'BK' AND TRIM(c."CNOCDE") = TRIM(r."BAKRT1") LIMIT 1
        ) bk ON TRUE
        LEFT JOIN (
            SELECT
                "DNOYM2",
                MAX(TRIM("NTEYM2")) AS cheque_no,
                MAX("RDTYM2") AS cheque_date_num,
                SUM(COALESCE("AMTYM2", 0)) AS gross_paid
            FROM iszdta."BIKYM2"
            GROUP BY "DNOYM2"
        ) ym2 ON r."DNORT1" = ym2."DNOYM2"
        LEFT JOIN LATERAL (
            SELECT rt3."DNORT3" AS app_no
            FROM iszdta."BIKRT3" rt3
            WHERE rt3."RGDRT3" = r."DNORT1"
            ORDER BY rt3."DNORT3" ASC
            LIMIT 1
        ) rt3_ref ON TRUE
        WHERE {where_clause}
        GROUP BY r."CMPRT1", r."BRNRT1", r."DNORT1", r."VNORT1", r."BAKRT1"
        LIMIT 1
    """), params).mappings().fetchone()

    if not h:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสำคัญจ่ายเลขที่ {payment_no}")

    h_status = (h["status"] or "A").strip().upper()
    is_cancelled = h_status == "I"
    line_status = "I" if is_cancelled else "A"
    gross_tot = float(h["gross_amount"] or 0)
    net_tot = float(h["net_amount"] or 0)
    wht_tot = max(0.0, round(gross_tot - net_tot, 2))
    ref_app_no = int(h["ref_approval_no"]) if h["ref_approval_no"] else 0

    invoices: List[Dict[str, Any]] = []
    if not is_cancelled:
        rt3_rows = db.execute(text("""
            SELECT 
                COALESCE(r."SEQRT3", 1) AS seq_no,
                COALESCE(r."YARRT3", 26) AS fiscal_year,
                r."DNORT3" AS reserved_no,
                r."IDTRT3" AS reserved_date_num,
                TRIM(r."RDNRT3") AS invoice_no,
                r."RDTRT3" AS invoice_date_num,
                TRIM(r."DEPRT3") AS department,
                COALESCE(r."AMTRT3", 0) AS invoice_amount,
                COALESCE(r."VAMRT3", 0) AS wht_amount,
                TRIM(r."NARRT3") AS narrative,
                TRIM(r."DCDRT3") AS doc_code
            FROM iszdta."BIKRT3" r
            WHERE r."RGDRT3" = :p_no
              AND COALESCE(TRIM(r."STSRT3"), 'A') != 'I'
            ORDER BY r."DNORT3" ASC, r."SEQRT3" ASC
        """), {"p_no": payment_no}).mappings().fetchall()

        detail_171 = [ir for ir in rt3_rows if ir["doc_code"] in ("171", "170", "251", "253")]
        target_rt3 = detail_171 if detail_171 else rt3_rows
        for idx, ir in enumerate(target_rt3, 1):
            inv_amt = float(ir["invoice_amount"] or 0)
            w_amt = float(ir["wht_amount"] or 0)
            n_amt = max(0.0, round(inv_amt - w_amt, 2))
            invoices.append({
                "selected": True,
                "status": "A",
                "seq_no": idx,
                "fiscal_year": int(ir["fiscal_year"] or 26),
                "reserved_no": int(ir["reserved_no"]) if ir["reserved_no"] else ref_app_no,
                "reserved_date": _fmt_dmy(ir["reserved_date_num"]),
                "invoice_no": ir["invoice_no"] or f"INV-{ir['reserved_no'] or payment_no}",
                "invoice_date": _fmt_dmy(ir["invoice_date_num"]) or _fmt_dmy(ir["reserved_date_num"]),
                "department": ir["department"] or "01",
                "invoice_amount": inv_amt,
                "balance_amount": inv_amt,
                "amount_to_pay": inv_amt,
                "wht_amount": w_amt,
                "net_amount": n_amt,
                "narrative": ir["narrative"] or "",
            })

    if not invoices:
        ym2_rows = db.execute(text("""
            SELECT 
                COALESCE(y."SEQYM2", 1) AS seq_no,
                COALESCE(y."YARYM2", 26) AS fiscal_year,
                TRIM(y."DEPYM2") AS department,
                TRIM(y."RDNYM2") AS invoice_no,
                y."IDTYM2" AS pay_date_num,
                COALESCE(y."AMTYM2", 0) AS paid_amount,
                rt3."DNORT3" AS reserved_no,
                rt3."IDTRT3" AS reserved_date_num,
                rt3."RDTRT3" AS invoice_date_num,
                COALESCE(rt3."AMTRT3", 0) AS rt3_gross,
                COALESCE(rt3."VAMRT3", 0) AS rt3_wht,
                TRIM(rt3."NARRT3") AS narrative
            FROM iszdta."BIKYM2" y
            LEFT JOIN LATERAL (
                SELECT r."DNORT3", r."IDTRT3", r."RDTRT3", r."AMTRT3", r."VAMRT3", r."NARRT3"
                FROM iszdta."BIKRT3" r
                WHERE TRIM(r."VNORT3") = TRIM(y."VNOYM2")
                  AND TRIM(r."RDNRT3") = TRIM(y."RDNYM2")
                  AND r."DCDRT3" IN ('171', '170', '251', '253')
                ORDER BY CASE WHEN r."DNORT3" = :ref_app THEN 0 ELSE 1 END, r."DNORT3" DESC
                LIMIT 1
            ) rt3 ON TRUE
            WHERE y."DNOYM2" = :p_no
            ORDER BY y."SEQYM2" ASC
        """), {"p_no": payment_no, "ref_app": ref_app_no}).mappings().fetchall()

        for idx, yr in enumerate(ym2_rows, 1):
            rt3_gross = float(yr["rt3_gross"] or 0)
            rt3_wht = float(yr["rt3_wht"] or 0)
            paid_amt = float(yr["paid_amount"] or 0)
            inv_amt = rt3_gross if rt3_gross > 0 else paid_amt
            w_amt = rt3_wht if rt3_gross > 0 else 0.0
            n_amt = max(0.0, round(inv_amt - w_amt, 2))
            res_no = int(yr["reserved_no"]) if yr["reserved_no"] else ref_app_no
            invoices.append({
                "selected": True,
                "status": line_status,
                "seq_no": idx,
                "fiscal_year": int(yr["fiscal_year"] or 26),
                "reserved_no": res_no,
                "reserved_date": _fmt_dmy(yr["reserved_date_num"]) or _fmt_dmy(yr["pay_date_num"]),
                "invoice_no": yr["invoice_no"] or f"INV-{payment_no}",
                "invoice_date": _fmt_dmy(yr["invoice_date_num"]) or _fmt_dmy(yr["pay_date_num"]),
                "department": yr["department"] or "01",
                "invoice_amount": inv_amt,
                "balance_amount": inv_amt,
                "amount_to_pay": inv_amt,
                "wht_amount": w_amt,
                "net_amount": n_amt,
                "narrative": yr["narrative"] or "",
            })

    if not invoices:
        rt1_rows = db.execute(text("""
            SELECT 
                COALESCE("SEQRT1", 1) AS seq_no,
                COALESCE("YARRT1", 26) AS fiscal_year,
                COALESCE("RSDRT1", 0) AS reserved_no,
                TRIM("RDNRT1") AS invoice_no,
                "IDTRT1" AS invoice_date_num,
                TRIM("DEPRT1") AS department,
                COALESCE("AMTRT1", 0) AS line_net,
                TRIM("NARRT1") AS narrative
            FROM iszdta."BIKRT1"
            WHERE "DNORT1" = :p_no
            ORDER BY "SEQRT1" ASC
        """), {"p_no": payment_no}).mappings().fetchall()
        for idx, ir in enumerate(rt1_rows, 1):
            amt = float(ir["line_net"] or 0)
            line_wht = wht_tot if len(rt1_rows) == 1 else 0.0
            line_gross = amt + line_wht
            r_no = int(ir["reserved_no"] or 0) or ref_app_no
            invoices.append({
                "selected": True,
                "status": line_status,
                "seq_no": idx,
                "fiscal_year": int(ir["fiscal_year"] or 26),
                "reserved_no": r_no,
                "reserved_date": _fmt_dmy(ir["invoice_date_num"]),
                "invoice_no": ir["invoice_no"] or f"PV-{payment_no}",
                "invoice_date": _fmt_dmy(ir["invoice_date_num"]),
                "department": ir["department"] or "00",
                "invoice_amount": line_gross,
                "balance_amount": line_gross,
                "amount_to_pay": line_gross,
                "wht_amount": line_wht,
                "net_amount": amt,
                "narrative": ir["narrative"] or h["narrative"] or "",
            })

    if invoices:
        gross_tot = round(sum(float(i["amount_to_pay"] or 0) for i in invoices), 2)
        wht_tot = round(sum(float(i["wht_amount"] or 0) for i in invoices), 2)
        net_tot = round(sum(float(i["net_amount"] or 0) for i in invoices), 2)

    raw_chq_val = str(h.get("cheque_no") or "").strip()
    if raw_chq_val == "0":
        raw_chq_val = ""

    referenced_voucher_nos = []
    for inv in invoices:
        v_no = inv.get("reserved_no")
        if v_no and isinstance(v_no, int) and v_no > 0 and v_no not in referenced_voucher_nos:
            referenced_voucher_nos.append(v_no)
    if not referenced_voucher_nos and ref_app_no > 0:
        referenced_voucher_nos.append(ref_app_no)

    gl_rows = db.execute(text("""
        SELECT 
            COALESCE(g."SEQGT1", 1) AS seq_no,
            TRIM(COALESCE(g."STSGT1", 'A')) AS gl_status,
            TRIM(g."PFXGT1") AS prefix_code,
            CONCAT(TRIM(g."AGPGT1"), '-', TRIM(g."ASGGT1"), '-', TRIM(g."ATPGT1"), '-', TRIM(g."ARNGT1")) AS account_code,
            COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT1"), '') AS account_name,
            TRIM(g."DCRGT1") AS debit_credit,
            COALESCE(g."AMTGT1", 0) AS amount,
            TRIM(g."CHQGT1") AS cheque_no,
            TRIM(g."NARGT1") AS narrative
        FROM iszdta."GSKGT1" g
        LEFT JOIN (
            SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
            FROM iszdta."GSKAC1"
            GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
        ) a ON g."CMPGT1" = a."CMPAC1" AND g."AGPGT1" = a."AGPAC1"
           AND g."ASGGT1" = a."ASGAC1" AND g."ATPGT1" = a."ATPAC1" AND g."ARNGT1" = a."ARNAC1"
        WHERE g."DNOGT1" = :p_no AND g."DCDGT1" IN ('402', '403', '401') AND COALESCE(g."STSGT1", 'A') != 'C'
        ORDER BY CASE WHEN g."DCDGT1" = '402' THEN 0 ELSE 1 END, g."SEQGT1" ASC
    """), {"p_no": payment_no}).mappings().fetchall()

    if not gl_rows and referenced_voucher_nos:
        gl_rows = db.execute(text("""
            SELECT 
                COALESCE(g."SEQGT2", 1) AS seq_no,
                'A' AS gl_status,
                TRIM(g."PFXGT2") AS prefix_code,
                CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
                COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), '') AS account_name,
                TRIM(g."DCRGT2") AS debit_credit,
                COALESCE(g."AMTGT2", 0) AS amount,
                '' AS cheque_no,
                TRIM(g."NARGT2") AS narrative
            FROM iszdta."GSKGT2" g
            LEFT JOIN (
                SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
                FROM iszdta."GSKAC1"
                GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
            ) a ON g."CMPGT2" = a."CMPAC1" AND g."AGPGT2" = a."AGPAC1"
               AND g."ASGGT2" = a."ASGAC1" AND g."ATPGT2" = a."ATPAC1" AND g."ARNGT2" = a."ARNAC1"
            WHERE g."DNOGT2" = ANY(:v_nos) AND g."DCDGT2" = '400' AND COALESCE(g."STSGT2", 'A') != 'C'
            ORDER BY g."DNOGT2" ASC, g."SEQGT2" ASC
        """), {"v_nos": referenced_voucher_nos}).mappings().fetchall()

    gl_entries = []
    for idx, r in enumerate(gl_rows, 1):
        dcr = (r["debit_credit"] or "D").upper()
        amt = float(r["amount"] or 0)
        pfx = r["prefix_code"] or "00-00"
        if len(pfx) == 4 and "-" not in pfx:
            pfx = f"{pfx[:2]}-{pfx[2:]}"
        desc = r["narrative"] or r["account_name"] or ""
        chq_line = r.get("cheque_no") or (raw_chq_val if dcr == "C" and ("0-2-" in (r["account_code"] or "") or "1-1-" in (r["account_code"] or "")) else "")
        gl_entries.append({
            "seq_no": idx,
            "line_no": idx,
            "prefix_code": pfx,
            "account_code": r["account_code"] or "",
            "account_name": r["account_name"] or desc,
            "description": desc,
            "debit_credit": dcr,
            "amount": amt,
            "debit": amt if dcr == "D" else 0.0,
            "credit": amt if dcr == "C" else 0.0,
            "cheque_no": chq_line,
            "narrative": desc,
            "status": "I" if is_cancelled else (r["gl_status"] or "A"),
        })

    resolved_chq_date = _fmt_dmy(h["cheque_date_num"]) if h.get("cheque_date_num") else _fmt_dmy(h["payment_date_num"])
    ref_app_str = str(ref_app_no) if ref_app_no > 0 else ""
    primary_inv_no = invoices[0]["invoice_no"] if invoices and invoices[0]["invoice_no"] else (h["ref_invoice_no"] or "")

    # Fetch WHT metadata (tax_model A/B/C/D, income type, rate, pre-VAT base) from BIKRT3 for APR272PT / PND3 / PND53
    wht_meta_row = None
    if referenced_voucher_nos:
        wht_meta_row = db.execute(text("""
            SELECT
                TRIM(COALESCE(r."VTERT3", '')) AS tax_model,
                TRIM(COALESCE(NULLIF(TRIM(r."VTPRT3"), ''), TRIM(r."CYTRT3"), '')) AS wht_type_code,
                COALESCE(TRIM(pt."TNMCDE"), '') AS wht_type_name,
                COALESCE(r."VPCRT3", 0) AS wht_rate,
                TRIM(COALESCE(r."VADRT3", 'Y')) AS vat_flag,
                COALESCE(r."VPTRT3", 7) AS vat_rate
            FROM iszdta."BIKRT3" r
            LEFT JOIN iszdta."BIKCDE" pt
              ON pt."CIDCDE" = 'PT' AND TRIM(pt."CNOCDE") = COALESCE(NULLIF(TRIM(r."VTPRT3"), ''), TRIM(r."CYTRT3"))
            WHERE r."DNORT3" = ANY(:v_nos)
              AND (COALESCE(r."VAMRT3", 0) > 0 OR TRIM(COALESCE(r."VTERT3", '')) != '')
            ORDER BY CASE WHEN r."DCDRT3" = '171' THEN 0 ELSE 1 END, r."SEQRT3" ASC
            LIMIT 1
        """), {"v_nos": referenced_voucher_nos}).mappings().fetchone()

    wht_tax_model = (wht_meta_row["tax_model"] if wht_meta_row and wht_meta_row["tax_model"] else "B").strip().upper()
    wht_type_code = (wht_meta_row["wht_type_code"] if wht_meta_row else "").strip()
    wht_type_name = (wht_meta_row["wht_type_name"] if wht_meta_row else "").strip() or "ค่าบริการ / ค่าจ้าง"
    wht_rate_val = float(wht_meta_row["wht_rate"] or 0) if wht_meta_row else 0.0
    wht_vat_flag = (wht_meta_row["vat_flag"] if wht_meta_row and wht_meta_row["vat_flag"] else "Y").strip().upper()
    wht_vat_rate = float(wht_meta_row["vat_rate"] or 7) if wht_meta_row else 7.0
    wht_base_amt = round(gross_tot / (1.0 + (wht_vat_rate if wht_vat_rate > 0 else 7.0) / 100.0), 2) if wht_vat_flag != "N" else gross_tot
    if wht_tot > 0 and wht_rate_val == 0 and wht_base_amt > 0:
        wht_rate_val = round(wht_tot / wht_base_amt * 100.0, 2)

    header = {
        "status": h_status,
        "company_code": h["company_code"] or "99",
        "branch_code": h["branch_code"] or "00",
        "doc_code": h["doc_code"] or "171",
        "payment_no": int(h["payment_no"]),
        "payment_date": _fmt_dmy(h["payment_date_num"]),
        "payment_date_num": int(h["payment_date_num"] or 0),
        "ref_approval_no": ref_app_str,
        "ref_voucher_no": ref_app_str or primary_inv_no,
        "ref_invoice_no": primary_inv_no,
        "vendor_code": h["vendor_code"] or "",
        "vendor_name": h["vendor_name"] or "",
        "payee_name": h["vendor_name"] or "",
        "tax_id": h["tax_id"] or "",
        "address1": h["address1"] or "",
        "address2": h["address2"] or "",
        "cash_receipt_no": h["cash_receipt_no"] or "",
        "payin_type": h["payin_type"] or "L",
        "payment_type": h["payment_type"] or "3",
        "bank_code": h["bank_code"] or "",
        "bank_name": h["bank_name"] or "",
        "cheque_no": raw_chq_val,
        "cheque_date": resolved_chq_date,
        "gross_amount": gross_tot,
        "amount": gross_tot,
        "total_amount": gross_tot,
        "wht_amount": wht_tot,
        "net_amount": net_tot,
        "tax_model": wht_tax_model,
        "wht_type_code": wht_type_code,
        "wht_type_name": wht_type_name,
        "wht_rate": wht_rate_val,
        "wht_base_amount": wht_base_amt,
        "narrative": h["narrative"] or "",
    }

    if not gl_entries:
        gl_entries.append({
            "seq_no": 1, "line_no": 1, "prefix_code": "00-01", "account_code": "5-3-01-00",
            "account_name": "เจ้าหนี้การค้า", "description": "เจ้าหนี้การค้า",
            "debit_credit": "D", "amount": gross_tot or net_tot, "debit": gross_tot or net_tot, "credit": 0.0,
            "cheque_no": "", "narrative": "เจ้าหนี้การค้า", "status": line_status,
        })
        if wht_tot > 0:
            gl_entries.append({
                "seq_no": 2, "line_no": 2, "prefix_code": "00-00", "account_code": "2-1-31-00",
                "account_name": "ภาษีเงินได้หัก ณ ที่จ่ายรอนำส่ง", "description": "ภาษีเงินได้หัก ณ ที่จ่ายรอนำส่ง",
                "debit_credit": "C", "amount": wht_tot, "debit": 0.0, "credit": wht_tot,
                "cheque_no": "", "narrative": "ภาษีหัก ณ ที่จ่าย", "status": line_status,
            })
        gl_entries.append({
            "seq_no": len(gl_entries) + 1, "line_no": len(gl_entries) + 1, "prefix_code": "00-00",
            "account_code": "0-2-11-10", "account_name": header["bank_name"] or "ธนาคาร",
            "description": header["bank_name"] or "ธนาคาร",
            "debit_credit": "C", "amount": net_tot, "debit": 0.0, "credit": net_tot,
            "cheque_no": raw_chq_val, "narrative": header["bank_name"] or "ธนาคาร", "status": line_status,
        })

    return {"header": header, "invoices": invoices, "gl_entries": gl_entries}


def apm270_save_payment(req: Any, db: Session) -> Dict[str, Any]:
    try:
        pay_dt_num = _parse_yymmdd(req.payment_date) or 260101
        chq_dt_num = _parse_yymmdd(req.cheque_date) if req.cheque_date else pay_dt_num
        cmp_clean = (req.company_code or "99").strip()[:2]
        brn_clean = (req.branch_code or "00").strip()[:2]
        vno_clean = (req.vendor_code or "").strip()[:5]
        chq_clean = (req.cheque_no or "").strip()[:15]
        bank_clean = (req.bank_code or "").strip()[:3]

        selected_invs = [
            inv for inv in (req.invoices or [])
            if getattr(inv, "selected", True) and (getattr(inv, "invoice_no", "") or "").strip()
        ]
        if not selected_invs and (req.net_amount or 0) <= 0:
            raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบอนุมัติจ่ายอย่างน้อย 1 รายการ")

        p_no = req.payment_no
        if p_no and p_no > 0:
            existing_rows = db.execute(text("""
                SELECT COALESCE(TRIM("STSRT1"), 'A') AS sts
                FROM iszdta."BIKRT1"
                WHERE "DNORT1" = :p_no AND TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
            """), {"p_no": p_no, "cmp": cmp_clean, "brn": brn_clean}).fetchall()
            if existing_rows and all(r[0] == "I" for r in existing_rows):
                raise HTTPException(
                    status_code=400,
                    detail=f"ใบจ่ายเงินเลขที่ {p_no} ถูกยกเลิกไปแล้ว ไม่สามารถบันทึกแก้ไขทับได้",
                )

            # Revert previous BIKYM1 deductions from active BIKYM2 (or fallback BIKRT3)
            prev_ym2 = db.execute(text("""
                SELECT TRIM("RDNYM2") AS inv_no, COALESCE("AMTYM2", 0) AS amt, TRIM("VNOYM2") AS vno
                FROM iszdta."BIKYM2"
                WHERE "DNOYM2" = :p_no AND COALESCE(TRIM("STSYM2"), 'A') != 'I' AND TRIM(COALESCE("RDCYM2", '602')) = '602'
            """), {"p_no": p_no}).mappings().fetchall()
            if prev_ym2:
                for py in prev_ym2:
                    if py["inv_no"]:
                        db.execute(text("""
                            UPDATE iszdta."BIKYM1"
                            SET "BALYM1" = LEAST(COALESCE("AMTYM1", 0), COALESCE("BALYM1", 0) + :amt)
                            WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                        """), {"amt": float(py["amt"]), "vno": py["vno"], "inv_no": py["inv_no"]})
            else:
                prev_rt3 = db.execute(text("""
                    SELECT TRIM("RDNRT3") AS inv_no, COALESCE("AMTRT3", 0) AS amt, TRIM("VNORT3") AS vno
                    FROM iszdta."BIKRT3"
                    WHERE "RGDRT3" = :p_no AND "RDNRT3" IS NOT NULL AND TRIM("RDNRT3") != ''
                """), {"p_no": p_no}).mappings().fetchall()
                for pi in prev_rt3:
                    db.execute(text("""
                        UPDATE iszdta."BIKYM1"
                        SET "BALYM1" = LEAST(COALESCE("AMTYM1", 0), COALESCE("BALYM1", 0) + :amt)
                        WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                    """), {"amt": float(pi["amt"]), "vno": pi["vno"], "inv_no": pi["inv_no"]})

            old_apps = [
                int(r[0]) for r in db.execute(text("""
                    SELECT DISTINCT "DNORT3" FROM iszdta."BIKRT3" WHERE "RGDRT3" = :p_no AND COALESCE("DNORT3", 0) > 0
                    UNION
                    SELECT DISTINCT "RSDRT1" FROM iszdta."BIKRT1" WHERE "DNORT1" = :p_no AND COALESCE("RSDRT1", 0) > 0
                """), {"p_no": p_no}).fetchall() if r[0]
            ]
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
                WHERE "RGDRT3" = :p_no
            """), {"p_no": p_no})
            for app_no in old_apps:
                db.execute(text("""
                    UPDATE iszdta."BIKRT3"
                    SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
                    WHERE "DNORT3" = :app_no AND "DCDRT3" IN ('176', '177')
                """), {"app_no": app_no})

            db.execute(text('DELETE FROM iszdta."BIKRT1" WHERE "DNORT1" = :p_no'), {"p_no": p_no})
            db.execute(text('DELETE FROM iszdta."BIKYM2" WHERE "DNOYM2" = :p_no'), {"p_no": p_no})
            db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE "DCDGT1" = \'402\' AND "DNOGT1" = :p_no'), {"p_no": p_no})
            db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE "DCDGMM" = \'402\' AND "DNOGMM" = :p_no'), {"p_no": p_no})

            year, month = parse_date_to_year_month(req.payment_date or pay_dt_num)
            col_name = f"N{month:02d}NB1"
            db.execute(text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = GREATEST("{col_name}", :p_no)
                WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = '402' AND "YARNB1" = :year
            """), {"p_no": p_no, "cmp": cmp_clean, "brn": brn_clean, "year": year})
        else:
            p_no = get_next_biknb1_doc_no(
                db=db, doc_code="402", company_code=cmp_clean, branch_code=brn_clean,
                doc_date=req.payment_date or pay_dt_num, commit_increment=True,
            )

        ins_rt1 = text("""
            INSERT INTO iszdta."BIKRT1" (
                "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "RDCRT1", "RDNRT1", "RSQRT1",
                "RDTRT1", "VNORT1", "DEPRT1", "PTPRT1", "IDTRT1", "DCDRT1", "DNORT1",
                "SEQRT1", "AMTRT1", "BAKRT1", "NOTRT1", "RGCRT1", "RGDRT1", "RGSRT1", "TCFRT1",
                "NARRT1", "RRCRT1", "PINRT1", "RSCRT1", "RSDRT1"
            ) VALUES (
                'A', :year, :cmp, :brn, '602', :ref_inv, :seq,
                :pay_dt, :vno, :dept, :ptp, :pay_dt, '171', :p_no,
                :seq, :amt, :bank, :chq_no, '402', :p_no, :seq, 'N',
                :narrative, :receipt_no, :pin, :rsc, :rsd
            )
        """)

        distinct_res_nos = set()
        if selected_invs:
            for idx, inv in enumerate(selected_invs, 1):
                line_gross = float(inv.amount_to_pay if (inv.amount_to_pay or 0) > 0 else (inv.invoice_amount or 0))
                line_wht = float(inv.wht_amount or 0)
                line_net = float(inv.net_amount) if inv.net_amount is not None and inv.net_amount > 0 else max(0.0, round(line_gross - line_wht, 2))
                ref_inv_clean = str(inv.invoice_no or "").strip()[:15]
                dept_clean = (getattr(inv, "dept_code", "") or getattr(inv, "department", "") or "01").strip()[:2]
                res_no = int(inv.reserved_no) if getattr(inv, "reserved_no", None) else 0
                if res_no > 0:
                    distinct_res_nos.add(res_no)

                db.execute(ins_rt1, {
                    "year": req.fiscal_year, "cmp": cmp_clean, "brn": brn_clean,
                    "ref_inv": ref_inv_clean, "seq": idx, "pay_dt": pay_dt_num,
                    "vno": vno_clean, "dept": dept_clean, "ptp": (req.payment_type or "3").strip()[:1],
                    "p_no": p_no, "amt": line_net, "bank": bank_clean, "chq_no": chq_clean[:8],
                    "narrative": (req.narrative or f"จ่ายชำระ {req.payee_name}").strip()[:60],
                    "receipt_no": (req.cash_receipt_no or "").strip()[:15],
                    "pin": (req.payin_type or "L").strip()[:1],
                    "rsc": "176" if res_no > 0 else "", "rsd": res_no if res_no > 0 else None,
                })

                db.execute(text("""
                    INSERT INTO iszdta."BIKYM2" (
                        "STSYM2", "YARYM2", "VNOYM2", "CMPYM2", "BRNYM2", "DEPYM2",
                        "DCDYM2", "DNOYM2", "SEQYM2", "ATPYM2", "RDCYM2", "RDNYM2", "RSQYM2",
                        "RDTYM2", "IDTYM2", "AMTYM2", "ACYYM2", "BNKYM2", "NTEYM2", "CQDYM2", "PRTYM2"
                    ) VALUES (
                        'A', :year, :vno, :cmp, :brn, :dept,
                        '171', :p_no, :seq, 'C', '602', :ref_inv, 0,
                        :chq_dt, :pay_dt, :amt, :net_amt, :bank, :chq_no, :chq_dt, 'N'
                    )
                """), {
                    "year": req.fiscal_year, "vno": vno_clean, "cmp": cmp_clean, "brn": brn_clean,
                    "dept": dept_clean, "p_no": p_no, "seq": idx, "ref_inv": ref_inv_clean,
                    "chq_dt": chq_dt_num or pay_dt_num, "pay_dt": pay_dt_num,
                    "amt": line_gross, "net_amt": line_net, "bank": bank_clean, "chq_no": chq_clean[:8],
                })

                if res_no > 0:
                    db.execute(text("""
                        UPDATE iszdta."BIKRT3"
                        SET "TCFRT3" = 'Y', "RGCRT3" = '402', "RGDRT3" = :p_no,
                            "RGSRT3" = :seq, "NOTRT3" = :chq_no, "BAKRT3" = :bank
                        WHERE "DNORT3" = :res_no AND TRIM("RDNRT3") = :inv_no
                          AND "DCDRT3" IN ('171', '170', '251', '253')
                    """), {
                        "p_no": p_no, "seq": idx, "chq_no": chq_clean[:8],
                        "bank": bank_clean, "res_no": res_no, "inv_no": ref_inv_clean,
                    })
                else:
                    db.execute(text("""
                        UPDATE iszdta."BIKRT3"
                        SET "TCFRT3" = 'Y', "RGCRT3" = '402', "RGDRT3" = :p_no,
                            "RGSRT3" = :seq, "NOTRT3" = :chq_no, "BAKRT3" = :bank
                        WHERE TRIM("VNORT3") = :vno AND TRIM("RDNRT3") = :inv_no
                          AND "DCDRT3" IN ('171', '170', '251', '253')
                    """), {
                        "p_no": p_no, "seq": idx, "chq_no": chq_clean[:8],
                        "bank": bank_clean, "vno": vno_clean, "inv_no": ref_inv_clean,
                    })

                if line_gross > 0:
                    db.execute(text("""
                        UPDATE iszdta."BIKYM1"
                        SET "BALYM1" = GREATEST(0, COALESCE("BALYM1", 0) - :pay_amt)
                        WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                    """), {"pay_amt": line_gross, "vno": vno_clean, "inv_no": ref_inv_clean})

            # Mark 176/177 header TCFRT3 = 'Y' ONLY if all active detail lines of that DNORT3 are now paid
            for res_no in distinct_res_nos:
                has_unpaid_detail = db.execute(text("""
                    SELECT 1 FROM iszdta."BIKRT3"
                    WHERE "DNORT3" = :res_no
                      AND "DCDRT3" IN ('171', '170', '251', '253')
                      AND COALESCE(TRIM("STSRT3"), 'A') != 'I'
                      AND COALESCE(TRIM("TCFRT3"), 'N') != 'Y'
                    LIMIT 1
                """), {"res_no": res_no}).scalar()
                if not has_unpaid_detail:
                    db.execute(text("""
                        UPDATE iszdta."BIKRT3"
                        SET "TCFRT3" = 'Y', "RGCRT3" = '402', "RGDRT3" = :p_no,
                            "RGSRT3" = 1, "NOTRT3" = :chq_no, "BAKRT3" = :bank
                        WHERE "DNORT3" = :res_no AND "DCDRT3" IN ('176', '177')
                    """), {"p_no": p_no, "chq_no": chq_clean[:8], "bank": bank_clean, "res_no": res_no})
        else:
            db.execute(ins_rt1, {
                "year": req.fiscal_year, "cmp": cmp_clean, "brn": brn_clean,
                "ref_inv": str(req.voucher_no or "")[:15], "seq": 1, "pay_dt": pay_dt_num,
                "vno": vno_clean, "dept": "00", "ptp": (req.payment_type or "3").strip()[:1],
                "p_no": p_no, "amt": req.net_amount or req.payment_amount, "bank": bank_clean,
                "chq_no": chq_clean[:8], "narrative": (req.narrative or f"จ่ายชำระ {req.payee_name}").strip()[:60],
                "receipt_no": (req.cash_receipt_no or "").strip()[:15],
                "pin": (req.payin_type or "L").strip()[:1], "rsc": "", "rsd": None,
            })

        prd_num = (pay_dt_num // 100) % 100 if pay_dt_num and ((pay_dt_num // 100) % 100) in range(1, 13) else datetime.now().month
        if req.gl_entries:
            for idx, gl in enumerate(req.gl_entries, 1):
                parts = [p.strip() for p in (gl.account_code or "").split("-")]
                agp = parts[0] if len(parts) > 0 else "0"
                asg = parts[1] if len(parts) > 1 else "0"
                atp = parts[2] if len(parts) > 2 else "00"
                arn = parts[3] if len(parts) > 3 else "00"
                gl_params = {
                    "year": req.fiscal_year, "cmp": cmp_clean, "brn": brn_clean,
                    "prd": prd_num, "p_no": p_no, "seq": idx, "dt": pay_dt_num,
                    "nar": (gl.narrative or req.narrative or "")[:60],
                    "vno": vno_clean, "ref_vno": str(req.voucher_no or "")[:15],
                    "pfx": (gl.prefix_code or "0000").replace("-", "")[:6],
                    "agp": agp[:1], "asg": asg[:1], "atp": atp[:2], "arn": arn[:3],
                    "dcr": (gl.debit_credit.upper() if gl.debit_credit else "D")[:1],
                    "amt": gl.amount, "chq_no": chq_clean[:12],
                }
                db.execute(text("""
                    INSERT INTO iszdta."GSKGT1" (
                        "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1",
                        "SEQGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "PFXGT1",
                        "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1"
                    ) VALUES (
                        'A', :year, :cmp, :brn, :prd, '402', :p_no,
                        :seq, :dt, :nar, :vno, '176', :ref_vno, :pfx,
                        :agp, :asg, :atp, :arn, :dcr, :amt, :chq_no, :p_no
                    )
                """), gl_params)
                db.execute(text("""
                    INSERT INTO iszdta."GSKGMM" (
                        "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM",
                        "SEQGMM", "DDTGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "PFXGMM",
                        "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM", "CHQGMM", "BNOGMM"
                    ) VALUES (
                        'A', :year, :cmp, :brn, :prd, '402', :p_no,
                        :seq, :dt, :nar, :vno, '176', :ref_vno, :pfx,
                        :agp, :asg, :atp, :arn, :dcr, :amt, :chq_no, :p_no
                    )
                """), gl_params)

        db.commit()
        return {"status": "success", "payment_no": p_no, "message": f"จัดทำใบจ่ายเงินเลขที่ {p_no} เรียบร้อยแล้ว"}

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error saving APM270C payment: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"เกิดข้อผิดพลาดในการบันทึกใบจ่ายเงิน: {str(e)}",
        )


def apm270_cancel_payment(
    payment_no: int,
    doc_code: Optional[str],
    branch_code: Optional[str],
    company_code: Optional[str],
    db: Session,
) -> Dict[str, Any]:
    try:
        conditions = ['"DNORT1" = :p_no']
        params: Dict[str, Any] = {"p_no": payment_no}
        if doc_code and doc_code != "ALL":
            conditions.append('TRIM("DCDRT1") = :doc_code')
            params["doc_code"] = doc_code.strip()
        if branch_code and branch_code != "ALL":
            conditions.append('TRIM("BRNRT1") = :branch_code')
            params["branch_code"] = branch_code.strip()
        if company_code and company_code != "ALL":
            conditions.append('TRIM("CMPRT1") = :company_code')
            params["company_code"] = company_code.strip()

        where_clause = " AND ".join(conditions)
        rt1_rows = db.execute(text(f"""
            SELECT COALESCE(TRIM("STSRT1"), 'A') AS sts, COALESCE("RSDRT1", 0) AS app_no
            FROM iszdta."BIKRT1"
            WHERE {where_clause}
        """), params).fetchall()

        if not rt1_rows:
            raise HTTPException(status_code=404, detail=f"ไม่พบใบจ่ายเงินเลขที่ {payment_no}")
        if all(r[0] == "I" for r in rt1_rows):
            raise HTTPException(status_code=400, detail=f"ใบจ่ายเงินเลขที่ {payment_no} ถูกยกเลิกไปแล้ว")

        # 1. Revert BIKYM1 balance from active BIKYM2 lines (fallback to BIKRT3 if none)
        active_ym2 = db.execute(text("""
            SELECT TRIM("RDNYM2") AS inv_no, COALESCE("AMTYM2", 0) AS amt, TRIM("VNOYM2") AS vno
            FROM iszdta."BIKYM2"
            WHERE "DNOYM2" = :p_no AND COALESCE(TRIM("STSYM2"), 'A') != 'I' AND TRIM(COALESCE("RDCYM2", '602')) = '602'
        """), {"p_no": payment_no}).mappings().fetchall()

        if active_ym2:
            for ym in active_ym2:
                if ym["inv_no"]:
                    db.execute(text("""
                        UPDATE iszdta."BIKYM1"
                        SET "BALYM1" = LEAST(COALESCE("AMTYM1", 0), COALESCE("BALYM1", 0) + :amt)
                        WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                    """), {"amt": float(ym["amt"]), "vno": ym["vno"], "inv_no": ym["inv_no"]})
        else:
            tied_invs = db.execute(text("""
                SELECT TRIM("RDNRT3") AS inv_no, COALESCE("AMTRT3", 0) AS amt, TRIM("VNORT3") AS vno
                FROM iszdta."BIKRT3"
                WHERE "RGDRT3" = :p_no AND "RDNRT3" IS NOT NULL AND TRIM("RDNRT3") != ''
            """), {"p_no": payment_no}).mappings().fetchall()
            for ti in tied_invs:
                if ti["inv_no"]:
                    db.execute(text("""
                        UPDATE iszdta."BIKYM1"
                        SET "BALYM1" = LEAST(COALESCE("AMTYM1", 0), COALESCE("BALYM1", 0) + :amt)
                        WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                    """), {"amt": float(ti["amt"]), "vno": ti["vno"], "inv_no": ti["inv_no"]})

        # 2. Collect all linked approval voucher numbers before unlinking BIKRT3
        linked_app_rows = db.execute(text(f"""
            SELECT DISTINCT "RSDRT1" AS app_no FROM iszdta."BIKRT1"
            WHERE {where_clause} AND COALESCE("RSDRT1", 0) > 0
            UNION
            SELECT DISTINCT "DNORT3" AS app_no FROM iszdta."BIKRT3"
            WHERE "RGDRT3" = :p_no AND COALESCE("DNORT3", 0) > 0
        """), params).fetchall()
        linked_app_nos = [int(r[0]) for r in linked_app_rows if r[0]]

        # 3. Mark STSRT1, STSYM2, STSGT1, STSGMM = 'I'
        db.execute(text(f'UPDATE iszdta."BIKRT1" SET "STSRT1" = \'I\' WHERE {where_clause}'), params)
        db.execute(text('UPDATE iszdta."BIKYM2" SET "STSYM2" = \'I\' WHERE "DNOYM2" = :p_no'), {"p_no": payment_no})
        db.execute(text('UPDATE iszdta."GSKGT1" SET "STSGT1" = \'I\' WHERE "DCDGT1" IN (\'402\', \'403\', \'401\') AND "DNOGT1" = :p_no'), {"p_no": payment_no})
        db.execute(text('UPDATE iszdta."GSKGMM" SET "STSGMM" = \'I\' WHERE "DCDGMM" IN (\'402\', \'403\', \'401\') AND "DNOGMM" = :p_no'), {"p_no": payment_no})

        # 4. Return BIKRT3 approval lines & headers back to pending queue (TCFRT3 = 'N', RGDRT3 = 0)
        db.execute(text("""
            UPDATE iszdta."BIKRT3"
            SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
            WHERE "RGDRT3" = :p_no
        """), {"p_no": payment_no})

        for app_no in linked_app_nos:
            has_unpaid = db.execute(text("""
                SELECT 1 FROM iszdta."BIKRT3"
                WHERE "DNORT3" = :app_no
                  AND (
                      ("DCDRT3" IN ('171', '170', '251', '253') AND COALESCE(TRIM("STSRT3"), 'A') != 'I' AND COALESCE(TRIM("TCFRT3"), 'N') != 'Y')
                      OR NOT EXISTS (
                          SELECT 1 FROM iszdta."BIKRT3" d
                          WHERE d."DNORT3" = :app_no AND d."DCDRT3" IN ('171', '170', '251', '253')
                      )
                  )
                LIMIT 1
            """), {"app_no": app_no}).scalar()
            if has_unpaid:
                db.execute(text("""
                    UPDATE iszdta."BIKRT3"
                    SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
                    WHERE "DNORT3" = :app_no AND "DCDRT3" IN ('176', '177')
                """), {"app_no": app_no})

        db.commit()
        return {"status": "success", "message": f"ยกเลิกใบจ่ายเงินเลขที่ {payment_no} เรียบร้อยแล้ว"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error cancelling APM270C payment: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"เกิดข้อผิดพลาดในการยกเลิกใบจ่ายเงิน: {str(e)}",
        )
