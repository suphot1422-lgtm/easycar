"""Persistence, Reverse-and-Repost Edit, Cancel (RTNOLD), and Print Assembly for ARM210C."""
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.shared.customer_master import resolve_master_customer
from app.api.receipts.arm210.schemas import (
    Arm210CancelRequest,
    Arm210PreviewGlRequest,
    Arm210PrintLogRequest,
    Arm210SaveRequest,
)
from app.api.receipts.arm210.lookups import (
    dmy_to_yymmdd,
    format_acc_from_va1,
    get_cutoff_date_401,
    get_default_bank_for_branch,
    pad6,
    round2,
    split_account_7,
    validate_dmy_date,
    yymmdd_to_dmy,
)
from app.api.receipts.arm210.accounting import (
    _get_ar_account_gskcm2,
    _get_cde_acc,
    _get_customer_tax_id,
    _get_om5_info,
    _get_vat_rate,
    _load_account_names,
    build_auto_gl_and_tax,
)

PAY_TYPE_LABELS = {
    "1": "เงินสด",
    "2": "เงินโอน",
    "3": "เช็ค",
    "4": "บัตรเครดิต",
}


def _resolve_customer_name_sql(alias: str) -> str:
    return f"""
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (
                SELECT NULLIF(TRIM(
                    COALESCE(pe."TNMCDE", '') || ' ' || COALESCE(m."FNMMAS", '') || ' ' || COALESCE(m."LNMMAS", '')
                ), '')
                FROM iszdta."BIKMAS" m
                LEFT JOIN iszdta."BIKCDE" pe
                  ON TRIM(pe."CIDCDE") = 'PE' AND TRIM(pe."CNOCDE") = TRIM(m."PREMAS")
                WHERE TRIM({alias}."CNORT2") ~ '^1[0-9]{{6}}$'
                  AND m."EPNMAS" = CAST(SUBSTRING(TRIM({alias}."CNORT2") FROM 2 FOR 6) AS BIGINT)
                LIMIT 1
            ),
            (
                SELECT NULLIF(TRIM("TNMSV1"), '')
                FROM iszdta."BIKSV1"
                WHERE TRIM("CNOSV1") = TRIM({alias}."CNORT2") AND "TNMSV1" IS NOT NULL
                LIMIT 1
            ),
            TRIM({alias}."CNORT2")
        )
    """


def list_arm210_receipts(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    status: Optional[str] = "ALL",
    customer_code: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ['TRIM("DCDRT2") IN (\'177\', \'171\')']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() not in ("", "ALL"):
        conds.append('TRIM(r."CMPRT2") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip() not in ("", "ALL"):
        conds.append('TRIM(r."BRNRT2") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if dept_code and dept_code.strip() not in ("", "ALL"):
        conds.append('TRIM(r."DEPRT2") = :dep')
        params["dep"] = dept_code.strip()[:2]
    if customer_code and customer_code.strip():
        cno_clean = customer_code.replace("-", "").strip()
        conds.append('TRIM(r."CNORT2") ILIKE :cno')
        params["cno"] = f"%{cno_clean}%"
    if from_date and from_date.strip():
        fd = dmy_to_yymmdd(from_date)
        if fd > 0:
            conds.append('COALESCE(r."IDTRT2", 0) >= :fd')
            params["fd"] = fd
    if to_date and to_date.strip():
        td = dmy_to_yymmdd(to_date)
        if td > 0:
            conds.append('COALESCE(r."IDTRT2", 0) <= :td')
            params["td"] = td
    if search and search.strip():
        s = f"%{search.strip()}%"
        conds.append("""(
            LPAD(CAST(CAST(r."DNORT2" AS BIGINT) AS TEXT), 6, '0') ILIKE :s
            OR CAST(r."DNORT2" AS TEXT) ILIKE :s
            OR TRIM(r."CNORT2") ILIKE :s
            OR COALESCE(c."TNMCM1", '') ILIKE :s
            OR COALESCE(r."NOTRT2", '') ILIKE :s
            OR COALESCE(r."BAKRT2", '') ILIKE :s
            OR COALESCE(r."RDNRT2", '') ILIKE :s
        )""")
        params["s"] = s

    cust_expr = _resolve_customer_name_sql("r")
    sql = text(f"""
        WITH grouped AS (
            SELECT
                CAST(COALESCE(r."YARRT2", 0) AS INTEGER) AS fiscal_year,
                TRIM(r."CMPRT2") AS company_code,
                TRIM(r."BRNRT2") AS branch_code,
                CAST(COALESCE(r."DNORT2", 0) AS BIGINT) AS receipt_no_num,
                MAX(CASE WHEN TRIM(r."DCDRT2") = '177' AND COALESCE(NULLIF(TRIM(r."STSRT2"), ''), 'A') = 'A' THEN 1 ELSE 0 END) AS has_177_active,
                MAX(CASE WHEN COALESCE(NULLIF(TRIM(r."STSRT2"), ''), 'A') = 'A' THEN 1 ELSE 0 END) AS has_any_active,
                COALESCE(
                    MAX(CASE WHEN TRIM(r."DCDRT2") = '177' AND COALESCE(NULLIF(TRIM(r."STSRT2"), ''), 'A') = 'A' THEN COALESCE(r."AMTRT2", 0) END),
                    SUM(CASE WHEN TRIM(r."DCDRT2") = '171' AND COALESCE(NULLIF(TRIM(r."STSRT2"), ''), 'A') = 'A' THEN COALESCE(r."AMTRT2", 0) ELSE 0 END),
                    MAX(COALESCE(r."AMTRT2", 0))
                ) AS net_amount,
                COALESCE(
                    NULLIF(SUM(CASE WHEN TRIM(r."DCDRT2") = '171' AND COALESCE(NULLIF(TRIM(r."STSRT2"), ''), 'A') = 'A' THEN COALESCE(r."AMTRT2", 0) ELSE 0 END), 0),
                    MAX(COALESCE(r."AMTRT2", 0))
                ) AS gross_amount,
                MAX(COALESCE(r."IDTRT2", 0)) AS receipt_date_num,
                MAX(TRIM(COALESCE(r."CNORT2", ''))) AS customer_code,
                MAX({cust_expr}) AS customer_name,
                MAX(TRIM(COALESCE(r."DEPRT2", '01'))) AS dept_code,
                MAX(TRIM(COALESCE(r."PTPRT2", 'P'))) AS receipt_cat,
                MAX(TRIM(COALESCE(r."NTYRT2", '1'))) AS payment_type,
                MAX(TRIM(COALESCE(r."BAKRT2", ''))) AS bank_code,
                MAX(TRIM(COALESCE(r."NOTRT2", ''))) AS cheque_no,
                MAX(COALESCE(r."DDTRT2", 0)) AS cheque_date_num,
                MAX(TRIM(COALESCE(r."PINRT2", ''))) AS payin_type,
                MAX(TRIM(COALESCE(r."RRCRT2", ''))) AS ref_receipt_no,
                MAX(TRIM(COALESCE(r."TGLRT2", 'N'))) AS transfer_gl,
                MAX(TRIM(COALESCE(r."NARRT2", ''))) AS gl_description,
                STRING_AGG(DISTINCT NULLIF(TRIM(r."RDNRT2"), ''), ', ') AS ref_invoices,
                COUNT(DISTINCT NULLIF(TRIM(r."RDNRT2"), '')) AS items_count
            FROM iszdta."BIKRT2" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
            WHERE {' AND '.join(conds)}
            GROUP BY r."YARRT2", r."CMPRT2", r."BRNRT2", r."DNORT2"
        )
        SELECT
            g.*,
            TRIM(COALESCE(bk."TNMCDE", '')) AS bank_name,
            COALESCE((
                SELECT TRIM(COALESCE(am1."CQSAM1", ''))
                FROM iszdta."BIKAM1" am1
                WHERE TRIM(am1."CMPAM1") = g.company_code
                  AND TRIM(am1."BRNAM1") = g.branch_code
                  AND am1."YARAM1" = g.fiscal_year
                  AND TRIM(am1."DCDAM1") = '175'
                  AND (TRIM(am1."DNOAM1") = LPAD(CAST(g.receipt_no_num AS TEXT), 6, '0') OR TRIM(am1."DNOAM1") = CAST(g.receipt_no_num AS TEXT))
                  AND COALESCE(NULLIF(TRIM(am1."STSAM1"), ''), 'A') = 'A'
                LIMIT 1
            ), '') AS cheque_status,
            COALESCE((
                SELECT SUM(COALESCE(pv."VAMPV2", 0))
                FROM iszdta."BIKPV2" pv
                WHERE TRIM(pv."CMPPV2") = g.company_code
                  AND TRIM(pv."BRNPV2") = g.branch_code
                  AND pv."YARPV2" = g.fiscal_year
                  AND TRIM(pv."DCDPV2") = '401'
                  AND pv."DNOPV2" = g.receipt_no_num
                  AND COALESCE(NULLIF(TRIM(pv."STSPV2"), ''), 'A') = 'A'
            ), 0) AS wht_amount
        FROM grouped g
        LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = g.bank_code
        ORDER BY g.receipt_date_num DESC, g.receipt_no_num DESC
    """)

    rows = db.execute(sql, params).mappings().all()
    st_filter = (status or "ALL").strip().upper()
    items: List[Dict[str, Any]] = []
    tot_gross = Decimal("0.00")
    tot_wht = Decimal("0.00")
    tot_net = Decimal("0.00")

    for r in rows:
        is_active = int(r["has_any_active"] or 0) > 0
        cqs = (r["cheque_status"] or "").strip().upper()
        if not is_active:
            row_status, status_label = "I", "ยกเลิก"
        elif cqs in ("D", "P", "C"):
            row_status, status_label = "D", "นำฝากเช็คแล้ว"
        else:
            row_status, status_label = "A", "ปกติ"

        if st_filter != "ALL" and row_status != st_filter:
            continue

        gross = round2(r["gross_amount"])
        net = round2(r["net_amount"])
        wht = round2(r["wht_amount"])
        if wht == Decimal("0.00") and gross > net:
            wht = round2(gross - net)

        if is_active:
            tot_gross += gross
            tot_wht += wht
            tot_net += net

        pt = (r["payment_type"] or "1").strip()
        items.append({
            "fiscal_year": int(r["fiscal_year"] or 0),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "receipt_no": pad6(r["receipt_no_num"]),
            "receipt_no_num": int(r["receipt_no_num"] or 0),
            "receipt_date": yymmdd_to_dmy(r["receipt_date_num"]),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"] or r["customer_code"],
            "dept_code": r["dept_code"],
            "receipt_category": "S" if r["receipt_cat"] == "C" else "C",
            "payment_type": pt,
            "payment_type_name": PAY_TYPE_LABELS.get(pt, "เงินสด"),
            "bank_code": r["bank_code"],
            "bank_name": r["bank_name"] or r["bank_code"],
            "cheque_no": r["cheque_no"],
            "cheque_date": yymmdd_to_dmy(r["cheque_date_num"]),
            "payin_type": r["payin_type"],
            "ref_receipt_no": r["ref_receipt_no"],
            "ref_invoices": r["ref_invoices"] or "",
            "items_count": int(r["items_count"] or 0),
            "gross_amount": float(gross),
            "wht_amount": float(wht),
            "net_amount": float(net),
            "status": row_status,
            "status_label": status_label,
            "cheque_status": cqs,
            "transfer_gl": r["transfer_gl"],
            "gl_description": r["gl_description"],
        })

    total = len(items)
    paged = items[offset: offset + limit]
    return {
        "items": paged,
        "total": total,
        "total_gross": float(tot_gross),
        "total_wht": float(tot_wht),
        "total_net": float(tot_net),
    }


def _build_print_data(
    db: Session,
    header_row: Dict[str, Any],
    allocations: List[Dict[str, Any]],
    gl_lines: List[Dict[str, Any]],
    vat_records: List[Dict[str, Any]],
    wht_records: List[Dict[str, Any]],
) -> Dict[str, Any]:
    cmp_val = header_row["company_code"]
    brn_val = header_row["branch_code"]
    cno = header_row["customer_code"]
    cust = resolve_master_customer(db, cno) if cno else None

    comp_name = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE", \'\')) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": cmp_val},
    ).scalar() or "บ.ระยองอีซูซุเซลส์ จก."
    branch_name = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE", \'\')) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": f"{cmp_val}{brn_val}"},
    ).scalar() or ("สำนักงานใหญ่" if brn_val == "00" else f"สาขา {brn_val}")

    if cmp_val == "77":
        pfx = "BPRY-" if brn_val == "00" else f"BP{brn_val}-"
        issuing_branch = "สำนักงานใหญ่" if brn_val == "00" else "สาขา 00001"
    else:
        pfx = "RY-" if brn_val == "00" else ("PD-" if brn_val == "01" else "BP-")
        issuing_branch = "สำนักงานใหญ่" if brn_val == "00" else ("สาขา 00001" if brn_val == "01" else "สาขา 00002")

    first_alloc = allocations[0] if allocations else None
    wcode = (first_alloc["doc_code"] if first_alloc else "") or ""
    first_dno = (first_alloc["invoice_no"] if first_alloc else "") or ""
    sfx = first_dno[6:8] if len(first_dno) >= 8 else ""
    serial_no = (first_alloc.get("serial_no") if first_alloc else "") or ""
    om5 = _get_om5_info(db, cmp_val, brn_val, serial_no)

    doc_title = "ใบเสร็จรับเงิน"
    item_desc = "รถยนต์พร้อมอุปกรณ์"
    has_vat_line = False
    stp = om5.get("stp", "")
    if wcode == "112":
        doc_title = "ใบเสร็จรับเงิน"
        item_desc = (first_alloc.get("description") if first_alloc else "") or "ค่าสินค้าและบริการ"
    elif sfx in ("/1", "/5"):
        doc_title = "ใบกำกับภาษี / ใบเสร็จรับเงิน"
        item_desc = "ค่าคอมมิสชั่น" if sfx == "/1" else "ค่าบริการ"
        has_vat_line = True
    elif sfx == "/3":
        doc_title = "ใบรับเงินแทน" if stp == "F" else "ใบเสร็จรับเงิน"
        item_desc = "ค่าประกันภัย"
    elif sfx == "/4":
        doc_title = "ใบรับเงินแทน"
        item_desc = "ค่าทะเบียน"
    elif sfx == "/6":
        doc_title = "ใบเสร็จรับเงิน"
        item_desc = "ค่าส่งเสริมการขาย"
    elif header_row.get("is_advance"):
        doc_title = "ใบรับเงินล่วงหน้า"
        item_desc = "รับเงินล่วงหน้า"

    tax_id = _get_customer_tax_id(db, cmp_val, brn_val, cno) if cno else ""
    alloc_total = round2(sum((round2(a.get("amount_paid") or 0) for a in allocations), Decimal("0.00")))
    tot_paid = alloc_total if alloc_total > Decimal("0.00") else round2(header_row["payment_amount"])
    vat_rate = _get_vat_rate(db)
    if has_vat_line:
        if vat_records:
            sub_amt = round2(sum((round2(v["amount"]) for v in vat_records), Decimal("0.00")))
            vat_amt = round2(sum((round2(v["vat_amount"]) for v in vat_records), Decimal("0.00")))
        else:
            sub_amt = round2(tot_paid / (Decimal("1") + vat_rate / Decimal("100")))
            vat_amt = round2(tot_paid - sub_amt)
    else:
        sub_amt = tot_paid
        vat_amt = Decimal("0.00")

    owner_name = ""
    if om5.get("cno") and om5["cno"] != cno:
        owner = resolve_master_customer(db, om5["cno"])
        owner_name = owner["tnm"] if owner else om5["cno"]

    return {
        "company_name": comp_name,
        "branch_name": branch_name,
        "issuing_branch": issuing_branch,
        "receipt_prefix": pfx,
        "receipt_no": header_row["receipt_no"],
        "receipt_date": header_row["receipt_date"],
        "doc_title": doc_title,
        "item_description": item_desc,
        "has_vat_line": has_vat_line,
        "subtotal_amount": float(sub_amt),
        "vat_amount": float(vat_amt),
        "total_amount": float(tot_paid),
        "customer_code": cno,
        "customer_name": (cust["tnm"] if cust else "") or header_row.get("customer_name", cno),
        "customer_tax_id": tax_id,
        "customer_address1": cust["ta1"] if cust else "",
        "customer_address2": cust["ta2"] if cust else "",
        "owner_name": owner_name,
        "order_no": om5.get("cno", ""),
        "product_name": om5.get("tn1", ""),
        "chassis_no": serial_no,
        "model_code": om5.get("sty", ""),
        "payment_type": header_row["payment_type"],
        "payment_type_name": PAY_TYPE_LABELS.get(header_row["payment_type"], "เงินสด"),
        "bank_code": header_row["bank_code"],
        "bank_name": header_row["bank_name"],
        "cheque_no": header_row["cheque_no"],
        "cheque_date": header_row["cheque_date"],
        "gl_description": header_row["gl_description"],
        "allocations": allocations,
        "gl_lines": gl_lines,
        "wht_records": wht_records,
    }


def get_arm210_receipt_detail(
    db: Session,
    receipt_no: str,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
) -> Dict[str, Any]:
    rno_digits = "".join(ch for ch in (receipt_no or "") if ch.isdigit())
    if not rno_digits:
        raise HTTPException(status_code=400, detail="เลขที่ใบเสร็จรับเงินไม่ถูกต้อง")
    rno_num = int(rno_digits)
    cmp_val = (company_code or "99").strip()[:2]

    conds = ['TRIM("CMPRT2") = :cmp', '"DNORT2" = :dno', 'TRIM("DCDRT2") IN (\'177\', \'171\')']
    params: Dict[str, Any] = {"cmp": cmp_val, "dno": rno_num}
    if branch_code and branch_code.strip() not in ("", "ALL"):
        conds.append('TRIM("BRNRT2") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if fiscal_year is not None:
        conds.append('"YARRT2" = :yar')
        params["yar"] = int(fiscal_year)

    rt2_rows = db.execute(
        text(f"""
            SELECT * FROM iszdta."BIKRT2"
            WHERE {' AND '.join(conds)}
            ORDER BY CASE WHEN COALESCE(NULLIF(TRIM("STSRT2"), ''), 'A') = 'A' THEN 0 ELSE 1 END,
                     CASE WHEN TRIM("DCDRT2") = '177' THEN 0 ELSE 1 END,
                     "SEQRT2" ASC
        """),
        params,
    ).mappings().all()
    if not rt2_rows:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลใบเสร็จรับเงิน")

    active_rows = [r for r in rt2_rows if (r["STSRT2"] or "A").strip() == "A"]
    src_rows = active_rows if active_rows else rt2_rows
    hdr_177 = next((r for r in src_rows if (r["DCDRT2"] or "").strip() == "177"), src_rows[0])
    det_171 = [r for r in src_rows if (r["DCDRT2"] or "").strip() == "171"]

    yar = int(hdr_177["YARRT2"] or 0)
    brn = (hdr_177["BRNRT2"] or "00").strip()
    cno = (hdr_177["CNORT2"] or "").strip()
    cust = resolve_master_customer(db, cno) if cno else None
    cust_name = (cust["tnm"] if cust else "") or cno
    idt_num = int(hdr_177["IDTRT2"] or 0)
    idt_s = str(idt_num).zfill(6) if idt_num > 0 else "260101"
    period_year = int(idt_s[0:2])
    period_month = int(idt_s[2:4])

    bk_code = (hdr_177["BAKRT2"] or "").strip()
    bk_name = db.execute(
        text('SELECT TRIM(COALESCE("TNMCDE", \'\')) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": bk_code},
    ).scalar() or ""

    chq_row = db.execute(
        text("""
            SELECT TRIM(COALESCE("CQSAM1", '')) AS cqs
            FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn AND "YARAM1" = :yar
              AND TRIM("DCDAM1") = '175'
              AND (TRIM("DNOAM1") = :dno_p OR TRIM("DNOAM1") = :dno_s)
              AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') = 'A'
            LIMIT 1
        """),
        {"cmp": cmp_val, "brn": brn, "yar": yar, "dno_p": pad6(rno_num), "dno_s": str(rno_num)},
    ).mappings().first()
    cheque_status = (chq_row["cqs"] if chq_row else "").strip().upper()
    is_cancelled = not bool(active_rows)
    is_gl_transferred = (hdr_177["TGLRT2"] or "N").strip().upper() == "Y"
    is_cheque_deposited = cheque_status in ("D", "P", "C")

    lock_reason = ""
    if is_cancelled:
        lock_reason = "เอกสารนี้ถูกยกเลิกแล้ว"
    elif is_cheque_deposited:
        lock_reason = "เช็ครับของใบเสร็จนี้นำฝากธนาคารแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    elif is_gl_transferred:
        lock_reason = "เอกสารถูกโอนปิดบัญชีแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    allocations: List[Dict[str, Any]] = []
    for d in det_171:
        rdn = (d["RDNRT2"] or "").strip()
        rdc = (d["RDCRT2"] or "").strip()
        if not rdn and (d["PTPRT2"] or "").strip() == "A":
            continue
        am1 = db.execute(
            text("""
                SELECT COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal,
                       TRIM(COALESCE("ITPAM1", '')) AS itp, TRIM(COALESCE("SERAM1", '')) AS ser,
                       TRIM(COALESCE("CYTAM1", 'BHT')) AS cyt, COALESCE("CYRAM1", 1) AS cyr
                FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("DCDAM1") = :rdc AND TRIM("DNOAM1") = :rdn AND "SEQAM1" = :rsq
                LIMIT 1
            """),
            {"cmp": cmp_val, "brn": brn, "rdc": rdc, "rdn": rdn, "rsq": int(d["RSQRT2"] or 0)},
        ).mappings().first()
        amt_paid = float(d["AMTRT2"] or 0)
        bal_now = float(am1["bal"] or 0) if am1 else 0.0
        vad_flag = (d.get("VADRT2") or "Y").strip().upper() or "Y"
        vpt_rate = float(d.get("VPTRT2") if d.get("VPTRT2") is not None else 7.0)
        vtp_code = (d.get("VTPRT2") or "").strip()
        vpc_rate = float(d.get("VPCRT2") or 0.0)
        vam_amt = float(d.get("VAMRT2") or 0.0)
        allocations.append({
            "company_code": cmp_val,
            "branch_code": brn,
            "dept_code": (d["DEPRT2"] or "01").strip(),
            "fiscal_year": int(str(int(d["RDTRT2"] or 0)).zfill(6)[0:2]) if d["RDTRT2"] else yar,
            "doc_code": rdc,
            "invoice_no": rdn,
            "seq_no": int(d["RSQRT2"] or 0),
            "invoice_date": yymmdd_to_dmy(d["RDTRT2"]),
            "currency_code": (am1["cyt"] if am1 else (d["CYTRT2"] or "BHT")).strip() or "BHT",
            "exchange_rate": float(am1["cyr"] if am1 else (d["CYRRT2"] or 1)) or 1.0,
            "invoice_amount": float(am1["amt"] or amt_paid) if am1 else amt_paid,
            "balance_amount": bal_now + amt_paid if not is_cancelled else bal_now,
            "amount_paid": amt_paid,
            "before_vat": 0.0,
            "vat_amount": 0.0,
            "discount_amount": 0.0,
            "itp_flag": am1["itp"] if am1 else "",
            "serial_no": am1["ser"] if am1 else "",
            "has_vat": vad_flag != "N",
            "vat_flag": vad_flag,
            "vat_rate": vpt_rate if vad_flag != "N" else 0.0,
            "wht_type_code": vtp_code,
            "wht_type_name": "",
            "wht_rate": vpc_rate,
            "wht_amount": vam_amt,
        })

    acc_names = _load_account_names(db, cmp_val)
    gt1_rows = db.execute(
        text("""
            SELECT * FROM iszdta."GSKGT1"
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "YARGT1" = :yar AND TRIM("DCDGT1") = '401' AND "DNOGT1" = :dno
            ORDER BY "SEQGT1" ASC
        """),
        {"cmp": cmp_val, "brn": brn, "yar": yar, "dno": rno_num},
    ).mappings().all()
    gl_lines: List[Dict[str, Any]] = []
    for g in gt1_rows:
        g_sts = (g["STSGT1"] or "A").strip() or "A"
        if not is_cancelled and g_sts == "I":
            continue
        acc_code = f"{(g['AGPGT1'] or '').strip()}{(g['ASGGT1'] or '').strip()}{(g['ATPGT1'] or '').strip()}{(g['ARNGT1'] or '').strip()}"
        dcr = (g["DCRGT1"] or "D").strip().upper()
        amt_g = float(g["AMTGT1"] or 0)
        gl_lines.append({
            "seq_no": int(g["SEQGT1"] or 0),
            "prefix_code": (g["PFXGT1"] or "").strip(),
            "account_code": acc_code,
            "account_name": acc_names.get(acc_code, acc_names.get(acc_code[:6], "")),
            "description": (g["NARGT1"] or "").strip(),
            "cheque_no": (g["CHQGT1"] or "").strip(),
            "debit": amt_g if dcr == "D" else 0.0,
            "credit": amt_g if dcr == "C" else 0.0,
            "link_code": (g["LNKGT1"] or "N").strip() or "N",
            "status": g_sts,
        })

    sv1_rows = db.execute(
        text("""
            SELECT * FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn AND "YARSV1" = :yar
              AND (
                (TRIM(COALESCE("RDCSV1", '')) = '401' AND "RDNSV1" = :dno)
                OR TRIM("RNOSV1") LIKE :rno_like
              )
            ORDER BY "RSQSV1" ASC
        """),
        {"cmp": cmp_val, "brn": brn, "yar": yar, "dno": rno_num, "rno_like": f"401/{pad6(rno_num)}%"},
    ).mappings().all()
    vat_records = [
        {
            "seq_no": int(v["RSQSV1"] or 1),
            "status": (v["STSSV1"] or "A").strip() or "A",
            "link_mode": "2",
            "doc_type_opt": "1",
            "doc_code": (v["RCDSV1"] or "112").strip(),
            "branch_code": (v["BRNSV1"] or brn).strip(),
            "dept_code": (v["DEPSV1"] or "01").strip(),
            "tax_inv_no": (v["RNOSV1"] or "").strip(),
            "tax_inv_date": yymmdd_to_dmy(v["RDVSV1"]),
            "customer_code": (v["CNOSV1"] or cno).strip(),
            "account_code": f"{(v['AGPSV1'] or '').strip()}{(v['ASGSV1'] or '').strip()}{(v['ATPSV1'] or '').strip()}{(v['ARNSV1'] or '').strip()}",
            "account_name": (v["TNMSV1"] or "").strip(),
            "currency_code": (v["CYTSV1"] or "BHT").strip(),
            "exchange_rate": float(v["CYRSV1"] or 1),
            "currency_amount": float(v["AC1SV1"] or 0),
            "amount": float(v["AT1SV1"] or 0),
            "vat_flag": (v["VATSV1"] or "Y").strip(),
            "vat_type": (v["VTESV1"] or "5").strip(),
            "vat_rate": float(v["VPCSV1"] or 7),
            "vat_amount": float(v["VAMSV1"] or 0),
            "serial_no": (v["SERSV1"] or "").strip(),
        }
        for v in sv1_rows
    ]

    pv2_rows = db.execute(
        text("""
            SELECT p.*, TRIM(COALESCE(pt."TNMCDE", '')) AS tpi_name
            FROM iszdta."BIKPV2" p
            LEFT JOIN iszdta."BIKCDE" pt ON TRIM(pt."CIDCDE") = 'PT' AND TRIM(pt."CNOCDE") = TRIM(p."TPIPV2")
            WHERE TRIM(p."CMPPV2") = :cmp AND TRIM(p."BRNPV2") = :brn
              AND p."YARPV2" = :yar AND TRIM(p."DCDPV2") = '401' AND p."DNOPV2" = :dno
            ORDER BY p."SEQPV2" ASC
        """),
        {"cmp": cmp_val, "brn": brn, "yar": yar, "dno": rno_num},
    ).mappings().all()
    wht_records = [
        {
            "seq_no": int(p["SEQPV2"] or 1),
            "status": (p["STSPV2"] or "A").strip() or "A",
            "wht_mode": (p["WTHPV2"] or "R").strip(),
            "branch_code": (p["BRNPV2"] or brn).strip(),
            "dept_code": (p["DEPPV2"] or "01").strip(),
            "pay_date": yymmdd_to_dmy(p["IDTPV2"]),
            "account_code": f"{(p['AGPPV2'] or '').strip()}{(p['ASGPV2'] or '').strip()}{(p['ATPPV2'] or '').strip()}{(p['ARNPV2'] or '').strip()}",
            "account_name": (p["ANMPV2"] or "").strip(),
            "payee_name": (p["TNMPV2"] or "").strip(),
            "address1": (p["TA1PV2"] or "").strip(),
            "address2": (p["TA2PV2"] or "").strip(),
            "tax_id": (p["TAXPV2"] or "").strip(),
            "cert_date": yymmdd_to_dmy(p["TDTPV2"]),
            "income_type": (p["TPIPV2"] or "").strip(),
            "income_type_name": (p["tpi_name"] or "").strip(),
            "wht_rate": float(p["VPCPV2"] or 0),
            "base_amount": float(p["AMTPV2"] or 0),
            "wht_amount": float(p["VAMPV2"] or 0),
        }
        for p in pv2_rows
    ]

    net_amt = float(hdr_177["AMTRT2"] or 0)
    if (hdr_177["DCDRT2"] or "").strip() == "171":
        net_amt = sum(float(x["AMTRT2"] or 0) for x in det_171)

    hdr_vat_rt2 = (hdr_177.get("VATRT2") or "").strip().upper()
    has_row_wht = any((al.get("wht_amount") or 0) > 0 for al in allocations)
    has_pv2_wht = any((w.get("wht_amount") or 0) > 0 for w in wht_records)
    if hdr_vat_rt2 in ("Y", "N") and (hdr_vat_rt2 == "Y" or (not has_pv2_wht and not has_row_wht)):
        wht_flag = hdr_vat_rt2
    else:
        wht_flag = "Y" if (has_row_wht or has_pv2_wht) else "N"

    # Fallback for legacy receipts (saved before BIKRT2 WHT columns existed)
    if wht_flag == "Y" and not has_row_wht and allocations and wht_records:
        first_w = wht_records[0]
        w_code_fb = first_w.get("income_type") or ""
        w_name_fb = first_w.get("income_type_name") or ""
        w_rate_fb = float(first_w.get("wht_rate") or 0.0)
        tot_wht_fb = sum(float(w.get("wht_amount") or 0.0) for w in wht_records)
        if len(allocations) == 1:
            allocations[0]["wht_type_code"] = w_code_fb
            allocations[0]["wht_type_name"] = w_name_fb
            allocations[0]["wht_rate"] = w_rate_fb
            allocations[0]["wht_amount"] = round(tot_wht_fb, 2)
        else:
            for al in allocations:
                al["wht_type_code"] = w_code_fb
                al["wht_type_name"] = w_name_fb
                al["wht_rate"] = w_rate_fb
                v_div = 1.0 + ((al.get("vat_rate") or 7.0) / 100.0) if al.get("vat_flag") != "N" else 1.0
                base_al = round((al.get("amount_paid") or 0.0) / v_div, 2)
                al["wht_amount"] = round(base_al * w_rate_fb / 100.0, 2)

    is_adv = any((d["PTPRT2"] or "").strip() == "A" and not (d["RDNRT2"] or "").strip() for d in det_171)
    header = {
        "company_code": cmp_val,
        "branch_code": brn,
        "fiscal_year": yar,
        "period_month": period_month,
        "period_year": period_year,
        "receipt_no": pad6(rno_num),
        "receipt_no_num": rno_num,
        "receipt_category": "S" if (hdr_177["PTPRT2"] or "").strip() == "C" else "C",
        "ref_receipt_no": (hdr_177["RRCRT2"] or "").strip(),
        "receipt_date": yymmdd_to_dmy(idt_num),
        "customer_group": "1" if cno.startswith("1") else "2",
        "customer_code": cno,
        "customer_name": cust_name,
        "customer_address1": cust["ta1"] if cust else "",
        "customer_address2": cust["ta2"] if cust else "",
        "withholding_tax_flag": wht_flag,
        "wht_income_type": (cust.get("income_type") or "") if cust else "",
        "wht_income_type_name": (cust.get("income_type_name") or "") if cust else "",
        "wht_rate": float(cust.get("wht_rate") or 0.0) if cust else 0.0,
        "display_from_year": 25,
        "payment_type": (hdr_177["NTYRT2"] or "1").strip(),
        "payment_amount": net_amt,
        "payin_type": (hdr_177["PINRT2"] or "").strip(),
        "bank_code": bk_code,
        "bank_name": bk_name,
        "cheque_no": (hdr_177["NOTRT2"] or "").strip(),
        "cheque_date": yymmdd_to_dmy(hdr_177["DDTRT2"]),
        "gl_description": (hdr_177["NARRT2"] or "").strip(),
        "dept_code": (hdr_177["DEPRT2"] or "01").strip(),
        "is_advance": is_adv,
        "status": "I" if is_cancelled else ("D" if is_cheque_deposited else "A"),
        "cheque_status": cheque_status,
        "is_editable": not (is_cancelled or is_cheque_deposited or is_gl_transferred),
        "is_cancellable": not (is_cancelled or is_cheque_deposited or is_gl_transferred),
        "lock_reason": lock_reason,
    }

    return {
        "header": header,
        "allocations": allocations,
        "gl_lines": gl_lines,
        "vat_records": vat_records,
        "wht_records": wht_records,
        "print_data": _build_print_data(db, header, allocations, gl_lines, vat_records, wht_records),
    }


def _reverse_existing_receipt(db: Session, yar: int, cmp_val: str, brn_val: str, dno_num: int) -> None:
    """Authentic AS/400 RTNOLD: reverse GL, VAT, WHT, AR balances, BIKAM3, BIKAM2, and BIKRT2."""
    rt2_rows = db.execute(
        text("""
            SELECT * FROM iszdta."BIKRT2"
            WHERE "YARRT2" = :yar AND TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
              AND "DNORT2" = :dno AND TRIM("DCDRT2") IN ('177', '171', '132', '159', '172')
              AND COALESCE(NULLIF(TRIM("STSRT2"), ''), 'A') = 'A'
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    ).mappings().all()

    # 1. RTNGT1 & RTNGMM: Soft-cancel GL journal rows
    db.execute(
        text("""
            UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND TRIM("DCDGT1") = '401' AND "DNOGT1" = :dno
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    )
    db.execute(
        text("""
            UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
            WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
              AND TRIM("DCDGMM") = '401' AND "DNOGMM" = :dno
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    )

    # 2. RTNSV1: Delete linked VAT rows & DCDAM1='702'
    sv1_del = db.execute(
        text("""
            DELETE FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND (
                (TRIM(COALESCE("RDCSV1", '')) = '401' AND "RDNSV1" = :dno)
                OR TRIM("RNOSV1") LIKE :rno_like
              )
            RETURNING TRIM("RNOSV1") AS rno
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num, "rno_like": f"401/{pad6(dno_num)}%"},
    ).fetchall()
    for sr in sv1_del:
        if sr[0]:
            db.execute(
                text("""
                    DELETE FROM iszdta."BIKAM1"
                    WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                      AND TRIM("DCDAM1") = '702' AND TRIM("DNOAM1") = :rno AND "SEQAM1" = 0
                """),
                {"yar": yar, "cmp": cmp_val, "brn": brn_val, "rno": sr[0]},
            )

    # 3. RTNAM2: Delete BIKPV2 & soft-cancel BIKAM2
    db.execute(
        text("""
            DELETE FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn
              AND TRIM("DCDPV2") = '401' AND "DNOPV2" = :dno
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    )
    db.execute(
        text("""
            UPDATE iszdta."BIKAM2" SET "STSAM2" = 'I'
            WHERE "YARAM2" = :yar AND TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
              AND TRIM("DCDAM2") IN ('171', '132', '159', '172') AND "DNOAM2" = :dno
              AND COALESCE(NULLIF(TRIM("STSAM2"), ''), 'A') = 'A'
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    )

    # 4. RTNAM1 & RTNAM3: Restore invoice BALAM1/BCYAM1/PRCAM1='U' and subtract BIKAM3 accumulators
    for r in rt2_rows:
        dcd = (r["DCDRT2"] or "").strip()
        if dcd not in ("171", "132", "159", "172"):
            continue
        rdc = (r["RDCRT2"] or "").strip()
        rdn = (r["RDNRT2"] or "").strip()
        rsq = int(r["RSQRT2"] or 0)
        amt = round2(r["AMTRT2"])
        cat = round2(r["CATRT2"])
        if rdc and rdn:
            inv_yar = int(str(int(r["RDTRT2"] or 0)).zfill(6)[0:2]) if int(r["RDTRT2"] or 0) > 0 else yar
            sign = Decimal("-1") if dcd == "132" else Decimal("1")
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM1"
                    SET "PRCAM1" = 'U',
                        "BALAM1" = COALESCE("BALAM1", 0) + :amt_delta,
                        "BCYAM1" = COALESCE("BCYAM1", 0) + :cat_delta
                    WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                      AND TRIM("DCDAM1") = :rdc AND TRIM("DNOAM1") = :rdn AND "SEQAM1" = :rsq
                """),
                {
                    "amt_delta": amt * sign,
                    "cat_delta": cat * sign,
                    "yar": inv_yar,
                    "cmp": cmp_val,
                    "brn": brn_val,
                    "rdc": rdc,
                    "rdn": rdn,
                    "rsq": rsq,
                },
            )

        # RTNAM3 reversal
        cno = (r["CNORT2"] or "").strip()
        dep = (r["DEPRT2"] or "01").strip()[:2]
        acc_am3 = f"{cmp_val}{dep}"
        nty = (r["NTYRT2"] or "1").strip()
        ptp = (r["PTPRT2"] or "").strip()
        if dcd == "171":
            if ptp == "A":
                if nty in ("1", "4"):
                    db.execute(
                        text("""
                            UPDATE iszdta."BIKAM3"
                            SET "MCHAM3" = COALESCE("MCHAM3", 0) - :amt,
                                "YRCAM3" = COALESCE("YRCAM3", 0) - :amt,
                                "ARCAM3" = COALESCE("ARCAM3", 0) - :amt
                            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") IN (:acc1, :acc2)
                        """),
                        {"amt": amt, "cno": cno, "acc1": acc_am3, "acc2": f"{dep}{cmp_val}"},
                    )
                else:
                    db.execute(
                        text("""
                            UPDATE iszdta."BIKAM3"
                            SET "PDCAM3" = COALESCE("PDCAM3", 0) - :amt,
                                "ARCAM3" = COALESCE("ARCAM3", 0) - :amt
                            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") IN (:acc1, :acc2)
                        """),
                        {"amt": amt, "cno": cno, "acc1": acc_am3, "acc2": f"{dep}{cmp_val}"},
                    )
            else:
                if nty == "1":
                    db.execute(
                        text("""
                            UPDATE iszdta."BIKAM3"
                            SET "MCHAM3" = COALESCE("MCHAM3", 0) - :amt,
                                "YRCAM3" = COALESCE("YRCAM3", 0) - :amt
                            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") IN (:acc1, :acc2)
                        """),
                        {"amt": amt, "cno": cno, "acc1": acc_am3, "acc2": f"{dep}{cmp_val}"},
                    )
                elif nty == "4":
                    db.execute(
                        text("""
                            UPDATE iszdta."BIKAM3"
                            SET "MRCAM3" = COALESCE("MRCAM3", 0) - :amt,
                                "YRCAM3" = COALESCE("YRCAM3", 0) - :amt
                            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") IN (:acc1, :acc2)
                        """),
                        {"amt": amt, "cno": cno, "acc1": acc_am3, "acc2": f"{dep}{cmp_val}"},
                    )
                elif nty in ("2", "3"):
                    db.execute(
                        text("""
                            UPDATE iszdta."BIKAM3"
                            SET "PDCAM3" = COALESCE("PDCAM3", 0) - :amt
                            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") IN (:acc1, :acc2)
                        """),
                        {"amt": amt, "cno": cno, "acc1": acc_am3, "acc2": f"{dep}{cmp_val}"},
                    )

    # 5. Soft-cancel PDC ('175') and Advance ('171') rows in BIKAM1
    db.execute(
        text("""
            UPDATE iszdta."BIKAM1" SET "STSAM1" = 'I'
            WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
              AND TRIM("DCDAM1") IN ('175', '171')
              AND (TRIM("DNOAM1") = :dno_p OR TRIM("DNOAM1") = :dno_s)
              AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') = 'A'
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno_p": pad6(dno_num), "dno_s": str(dno_num)},
    )

    # 6. Soft-cancel BIKRT2 & clean BIKSPP
    db.execute(
        text("""
            UPDATE iszdta."BIKRT2" SET "STSRT2" = 'I'
            WHERE "YARRT2" = :yar AND TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
              AND "DNORT2" = :dno AND TRIM("DCDRT2") IN ('177', '171', '132', '159', '172')
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    )
    db.execute(
        text("""
            DELETE FROM iszdta."BIKSPP"
            WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn
              AND TRIM("DCDSPP") = '401' AND "ORDSPP" = :dno
        """),
        {"cmp": cmp_val, "brn": brn_val, "dno": dno_num},
    )


def _allocate_next_biknb1(db: Session, cmp_val: str, brn_val: str, dcd_val: str, yy: int, mm: int) -> int:
    """Thread-safe monthly numbering via BIKNB1 (N01NB1..N12NB1). NEVER SELECT MAX + 1."""
    col_name = f"N{mm:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col_name}" AS cur_val
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
            FOR UPDATE
        """),
        {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "yar": yy},
    ).mappings().first()

    if row is None:
        base_vals = {f"n{m:02d}": m * 10000 for m in range(1, 13)}
        next_no = mm * 10000 + 1
        base_vals[f"n{mm:02d}"] = next_no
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
            {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "yar": yy, **base_vals},
        )
        return next_no

    cur_num = int(row["cur_val"] or 0)
    next_no = (mm * 10000 + 1) if cur_num <= 0 else (cur_num + 1)
    db.execute(
        text(f"""
            UPDATE iszdta."BIKNB1" SET "{col_name}" = :nxt
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
        """),
        {"nxt": next_no, "cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "yar": yy},
    )
    return next_no


def _upsert_bikrt2_row(db: Session, row_data: Dict[str, Any]) -> None:
    row_data.setdefault("vat_rt2", "N")
    row_data.setdefault("vad_rt2", "Y")
    row_data.setdefault("vpt_rt2", Decimal("7"))
    row_data.setdefault("vtp_rt2", "")
    row_data.setdefault("vpc_rt2", Decimal("0"))
    row_data.setdefault("vam_rt2", Decimal("0"))
    exists = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKRT2"
            WHERE "YARRT2" = :yar AND TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
              AND TRIM("DCDRT2") = :dcd AND "DNORT2" = :dno AND "SEQRT2" = :seq
            LIMIT 1
        """),
        {"yar": row_data["yar"], "cmp": row_data["cmp"], "brn": row_data["brn"],
         "dcd": row_data["dcd"], "dno": row_data["dno"], "seq": row_data["seq"]},
    ).scalar()
    if exists:
        db.execute(
            text("""
                UPDATE iszdta."BIKRT2" SET
                    "STSRT2" = 'A', "CNORT2" = :cno, "RDCRT2" = :rdc, "RDNRT2" = :rdn,
                    "RSQRT2" = :rsq, "RDTRT2" = :rdt, "RRCRT2" = :rrc, "DEPRT2" = :dep,
                    "PTPRT2" = :ptp, "IDTRT2" = :idt, "CYTRT2" = :cyt, "CYRRT2" = :cyr,
                    "ATPRT2" = 'C', "CATRT2" = :cat, "AMTRT2" = :amt,
                    "REGRT2" = :reg, "ARERT2" = :are, "SUBRT2" = :sub, "AMPRT2" = :amp,
                    "CTPRT2" = :ctp, "CPSRT2" = :cps, "DDTRT2" = :ddt, "PINRT2" = :pin,
                    "BAKRT2" = :bak, "NOTRT2" = :not_no, "NTYRT2" = :nty, "TGLRT2" = 'N',
                    "RGCRT2" = '401', "RGDRT2" = :dno, "RGSRT2" = 1, "TCFRT2" = 'N', "NARRT2" = :nar,
                    "VATRT2" = :vat_rt2, "VADRT2" = :vad_rt2, "VPTRT2" = :vpt_rt2,
                    "VTPRT2" = :vtp_rt2, "VPCRT2" = :vpc_rt2, "VAMRT2" = :vam_rt2
                WHERE "YARRT2" = :yar AND TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
                  AND TRIM("DCDRT2") = :dcd AND "DNORT2" = :dno AND "SEQRT2" = :seq
            """),
            row_data,
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKRT2" (
                    "STSRT2", "YARRT2", "CMPRT2", "BRNRT2", "CNORT2",
                    "RDCRT2", "RDNRT2", "RSQRT2", "RDTRT2", "RRCRT2",
                    "DEPRT2", "PTPRT2", "IDTRT2", "DCDRT2", "DNORT2", "SEQRT2",
                    "CYTRT2", "CYRRT2", "ATPRT2", "CATRT2", "AMTRT2",
                    "REGRT2", "ARERT2", "SUBRT2", "AMPRT2", "CTPRT2", "CPSRT2",
                    "DDTRT2", "PINRT2", "BAKRT2", "NOTRT2", "NTYRT2",
                    "TGLRT2", "RGCRT2", "RGDRT2", "RGSRT2", "TCFRT2", "NARRT2",
                    "VATRT2", "VADRT2", "VPTRT2", "VTPRT2", "VPCRT2", "VAMRT2"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :cno,
                    :rdc, :rdn, :rsq, :rdt, :rrc,
                    :dep, :ptp, :idt, :dcd, :dno, :seq,
                    :cyt, :cyr, 'C', :cat, :amt,
                    :reg, :are, :sub, :amp, :ctp, :cps,
                    :ddt, :pin, :bak, :not_no, :nty,
                    'N', '401', :dno, 1, 'N', :nar,
                    :vat_rt2, :vad_rt2, :vpt_rt2, :vtp_rt2, :vpc_rt2, :vam_rt2
                )
            """),
            row_data,
        )


def _next_free_rt2_seq(db: Session, yar: int, cmp_val: str, brn_val: str, dcd_val: str, dno_num: int) -> int:
    rows = db.execute(
        text("""
            SELECT "SEQRT2", COALESCE(NULLIF(TRIM("STSRT2"), ''), 'A') AS sts
            FROM iszdta."BIKRT2"
            WHERE "YARRT2" = :yar AND TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
              AND TRIM("DCDRT2") = :dcd AND "DNORT2" = :dno
            ORDER BY "SEQRT2" ASC
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "dno": dno_num},
    ).fetchall()
    active_seqs = {int(r[0]) for r in rows if r[1] == "A"}
    inactive_seqs = sorted(int(r[0]) for r in rows if r[1] != "A")
    for s in inactive_seqs:
        if s >= 1 and s not in active_seqs:
            return s
    k = 1
    while k in active_seqs:
        k += 1
    return k


def save_arm210_receipt(db: Session, req: Arm210SaveRequest, edit_receipt_no: Optional[str] = None) -> Dict[str, Any]:
    cmp_val = (req.company_code or "99").strip()[:2]
    brn_val = (req.branch_code or "00").strip()[:2]
    dept_val = (req.dept_code or "01").strip()[:2]
    mm = int(req.period_month or 0)
    yy = int(req.period_year or 0)
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง (เดือนต้องอยู่ระหว่าง 01 ถึง 12)")

    ok_dt, rec_ymd, dt_mm, dt_yy = validate_dmy_date(req.receipt_date)
    if not ok_dt:
        raise HTTPException(status_code=400, detail="วันที่รับเงินไม่ถูกต้อง กรุณาระบุในรูปแบบ วัน/เดือน/ปี (เช่น 25/11/26)")
    if dt_mm != mm or dt_yy != yy:
        raise HTTPException(status_code=400, detail=f"วันที่รับเงิน ({req.receipt_date}) ไม่อยู่ในงวดบัญชีที่เลือก ({mm:02d}/{yy:02d})")

    cutoff = get_cutoff_date_401(db)
    if cutoff["cutoff_yymmdd"] > 0 and rec_ymd < cutoff["cutoff_yymmdd"]:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่รับเงิน ({req.receipt_date}) น้อยกว่าวันที่ปิดงวดระบบรับเงิน ({cutoff['cutoff_formatted']}) ไม่สามารถบันทึกได้",
        )

    cno = (req.customer_code or "").replace("-", "").strip()[:7]
    cust = resolve_master_customer(db, cno) if cno else None
    if not cust:
        raise HTTPException(status_code=400, detail="ไม่พบรหัสลูกหนี้ในทะเบียน กรุณาตรวจสอบหรือกดปุ่มค้นหาลูกหนี้")
    cno = cust["cno"][:7]

    ptp = (req.payment_type or "1").strip()[:1]
    if ptp not in ("1", "2", "3", "4"):
        raise HTTPException(status_code=400, detail="วิธีชำระเงินไม่ถูกต้อง (ต้องเป็น เงินสด, เงินโอน, เช็ค หรือ บัตรเครดิต)")

    pamt = round2(req.payment_amount)
    if pamt <= Decimal("0.00"):
        raise HTTPException(status_code=400, detail="ยอดเงินที่รับจริงต้องมากกว่า 0.00 บาท")

    bk_code = (req.bank_code or "").strip()[:3]
    cq_no = (req.cheque_no or "").strip()[:8]
    cq_date_str = (req.cheque_date or "").strip()
    pin_type = (req.payin_type or "").strip().upper()[:1]
    cq_ymd = 0

    if ptp in ("1", "4"):
        if cq_no or cq_date_str or pin_type:
            raise HTTPException(status_code=400, detail="การรับชำระด้วยเงินสดหรือบัตรเครดิต ต้องไม่ระบุเลขที่เช็ค วันที่เช็ค หรือประเภทโอน")
        if not bk_code:
            bk_code = get_default_bank_for_branch(db, brn_val)
        if not bk_code:
            raise HTTPException(status_code=400, detail="กรุณาเลือกรหัสธนาคาร / บัญชีรับเงิน")
    else:
        if pin_type not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาเลือกประเภทเช็ค/โอน (ในเขต หรือ ต่างจังหวัด)")
        if not bk_code:
            raise HTTPException(status_code=400, detail="กรุณาเลือกรหัสธนาคาร")
        if not cq_no:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค หรือเลขอ้างอิงการโอน")
        ok_cq, cq_ymd, _, _ = validate_dmy_date(cq_date_str)
        if not ok_cq:
            raise HTTPException(status_code=400, detail="วันที่เช็ค / วันที่โอนไม่ถูกต้อง")

    bk_exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": bk_code},
    ).scalar()
    if not bk_exists:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคาร '{bk_code}' ในระบบ")

    if edit_receipt_no is None and ptp in ("2", "3"):
        dup_chq = db.execute(
            text("""
                SELECT TRIM("DNOAM1") FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("BNKAM1") = :bnk AND TRIM("NTEAM1") = :nte
                  AND TRIM("DCDAM1") = '175'
                  AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') = 'A'
                LIMIT 1
            """),
            {"cmp": cmp_val, "brn": brn_val, "bnk": bk_code, "nte": cq_no},
        ).scalar()
        if dup_chq:
            raise HTTPException(status_code=400, detail=f"เลขที่เช็ค '{cq_no}' ธนาคาร '{bk_code}' มีใช้งานอยู่แล้วในใบเสร็จเลขที่ {pad6(dup_chq)}")

    selected = [a for a in (req.allocations or []) if round2(a.amount_paid) != Decimal("0.00")]
    if not req.is_advance and not selected:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบกำกับภาษีที่ต้องการรับชำระอย่างน้อย 1 รายการ หรือเลือกโหมดรับเงินล่วงหน้า")

    # If Edit mode, verify lock guards and reverse old receipt BEFORE validating invoice balances
    pvc_no: int
    is_edit = edit_receipt_no is not None
    if is_edit:
        rno_digits = "".join(ch for ch in edit_receipt_no if ch.isdigit())
        if not rno_digits:
            raise HTTPException(status_code=400, detail="เลขที่ใบเสร็จรับเงินที่ต้องการแก้ไขไม่ถูกต้อง")
        pvc_no = int(rno_digits)
        detail_check = get_arm210_receipt_detail(db, pad6(pvc_no), cmp_val, brn_val, yy)
        if not detail_check["header"]["is_editable"]:
            raise HTTPException(status_code=400, detail=detail_check["header"]["lock_reason"] or "ไม่สามารถแก้ไขใบเสร็จรับเงินนี้ได้")
        _reverse_existing_receipt(db, yy, cmp_val, brn_val, pvc_no)

    # Validate each selected invoice in BIKAM1
    verified_allocs: List[Tuple[Any, Dict[str, Any]]] = []
    for a in selected:
        inv_no = (a.invoice_no or "").strip()
        inv_dcd = (a.doc_code or "").strip()
        amt_paid = round2(a.amount_paid)
        if amt_paid <= Decimal("0.00"):
            raise HTTPException(status_code=400, detail=f"ยอดรับชำระของใบกำกับ {inv_no} ต้องมากกว่า 0.00 บาท")
        am1 = db.execute(
            text("""
                SELECT * FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND "YARAM1" = :yar AND TRIM("CNOAM1") = :cno
                  AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno AND "SEQAM1" = :seq
                FOR UPDATE
            """),
            {"cmp": cmp_val, "brn": (a.branch_code or brn_val).strip()[:2], "yar": int(a.fiscal_year),
             "cno": cno, "dcd": inv_dcd, "dno": inv_no, "seq": int(a.seq_no or 0)},
        ).mappings().first()
        if not am1 or (am1["STSAM1"] or "A").strip() != "A":
            raise HTTPException(status_code=400, detail=f"ไม่พบใบกำกับภาษี {inv_no} ที่ยังเปิดค้างชำระในระบบ")
        bal_now = round2(am1["BALAM1"])
        sfx = inv_no[6:8] if len(inv_no) >= 8 else ""
        if sfx not in ("/1", "/5") and amt_paid > bal_now + Decimal("0.005"):
            raise HTTPException(
                status_code=400,
                detail=f"ยอดรับชำระใบกำกับ {inv_no} ({float(amt_paid):,.2f}) เกินกว่ายอดหนี้คงเหลือ ({float(bal_now):,.2f})",
            )
        verified_allocs.append((a, dict(am1)))

    # GL lines: auto-build if omitted
    if not req.gl_lines:
        auto_res = build_auto_gl_and_tax(db, Arm210PreviewGlRequest(**req.model_dump()))
        gl_dicts = auto_res["gl_lines"]
        vat_dicts = req.vat_records or auto_res["vat_records"]
        wht_dicts = req.wht_records or auto_res["wht_records"]
    else:
        gl_dicts = [g.model_dump() for g in req.gl_lines]
        vat_dicts = [v.model_dump() for v in req.vat_records]
        wht_dicts = [w.model_dump() for w in req.wht_records]

    active_gl = [g for g in gl_dicts if (g.get("status") or "A") == "A"]
    if not active_gl:
        raise HTTPException(status_code=400, detail="ต้องมีรายการลงบัญชีแยกประเภทที่ใช้งานอยู่อย่างน้อย 1 บรรทัด")

    tot_db = Decimal("0.00")
    tot_cr = Decimal("0.00")
    for idx, g in enumerate(active_gl, start=1):
        acc = (g.get("account_code") or "").strip()
        db_v = round2(g.get("debit"))
        cr_v = round2(g.get("credit"))
        if not acc:
            raise HTTPException(status_code=400, detail=f"บรรทัดบัญชีที่ {idx}: กรุณาระบุรหัสบัญชี")
        if db_v == Decimal("0.00") and cr_v == Decimal("0.00"):
            raise HTTPException(status_code=400, detail=f"บรรทัดบัญชีที่ {idx}: กรุณาระบุยอดเดบิตหรือเครดิต")
        if db_v > Decimal("0.00") and cr_v > Decimal("0.00"):
            raise HTTPException(status_code=400, detail=f"บรรทัดบัญชีที่ {idx}: ห้ามระบุทั้งเดบิตและเครดิตในบรรทัดเดียวกัน")
        tot_db += db_v
        tot_cr += cr_v
    if abs(tot_db - tot_cr) >= Decimal("0.01"):
        raise HTTPException(
            status_code=400,
            detail=f"ยอดลงบัญชีเดบิต ({float(tot_db):,.2f}) และเครดิต ({float(tot_cr):,.2f}) ไม่สมดุลกัน",
        )

    if not is_edit:
        pvc_no = _allocate_next_biknb1(db, cmp_val, brn_val, "401", yy, mm)

    now_ymd = int(datetime.now().strftime("%y%m%d"))
    now_hms = int(datetime.now().strftime("%H%M%S"))
    usr = (req.user_id or "ADMIN").strip()[:10]
    nar_hdr = (req.gl_description or "").strip()[:60]
    ptp_rt2 = "C" if (req.receipt_category or "C").upper() == "S" else "P"
    reg, are, sub = cust["reg"][:1], cust["are"][:1], cust["sub"][:1]
    amp, ctp, cps = cust["amp"][:2], cust["ctp"][:2], cust["cps"][:3]
    cps4 = cust["cps"][:4]
    acc_names = _load_account_names(db, cmp_val)

    # 1. Write BIKRT2 Header (DCDRT2='177', SEQRT2=1)
    first_am1 = verified_allocs[0][1] if verified_allocs else {}
    hdr_wht_flag = "Y" if (req.withholding_tax_flag or "N").strip().upper() == "Y" else "N"
    hdr_wht_sum = round2(sum((round2(a.wht_amount or 0) for a, _ in verified_allocs), Decimal("0.00")))
    if hdr_wht_sum == Decimal("0.00") and req.wht_records:
        hdr_wht_sum = round2(sum((round2(w.wht_amount or 0) for w in req.wht_records), Decimal("0.00")))
    first_alloc_req = verified_allocs[0][0] if verified_allocs else None
    _upsert_bikrt2_row(db, {
        "yar": yy, "cmp": cmp_val, "brn": brn_val, "cno": cno,
        "rdc": (first_am1.get("DCDAM1") or "").strip()[:3],
        "rdn": (first_am1.get("DNOAM1") or "").strip()[:30],
        "rsq": int(first_am1.get("SEQAM1") or 0),
        "rdt": int(first_am1.get("IDTAM1") or 0),
        "rrc": (req.ref_receipt_no or "").strip()[:15],
        "dep": dept_val, "ptp": ptp_rt2, "idt": rec_ymd, "dcd": "177",
        "dno": pvc_no, "seq": 1, "cyt": "BHT", "cyr": Decimal("1"),
        "cat": pamt, "amt": pamt, "reg": reg, "are": are, "sub": sub,
        "amp": amp, "ctp": ctp, "cps": cps, "ddt": cq_ymd, "pin": pin_type,
        "bak": bk_code, "not_no": cq_no, "nty": ptp, "nar": nar_hdr,
        "vat_rt2": hdr_wht_flag,
        "vad_rt2": ((first_alloc_req.vat_flag or "Y").strip().upper()[:1] if first_alloc_req else "Y"),
        "vpt_rt2": round2(first_alloc_req.vat_rate if first_alloc_req else 7.0),
        "vtp_rt2": ((first_alloc_req.wht_type_code or "").strip()[:2] if first_alloc_req and hdr_wht_flag == "Y" else ""),
        "vpc_rt2": round2(first_alloc_req.wht_rate if first_alloc_req and hdr_wht_flag == "Y" else 0.0),
        "vam_rt2": hdr_wht_sum if hdr_wht_flag == "Y" else Decimal("0.00"),
    })

    # 2. Write BIKRT2 Detail ('171'), BIKAM2 ('171' with MAX(RSQAM2)+1), Update BIKAM1 & BIKAM3
    rsq_am2_tracker: Dict[Tuple[str, str, int, str, str], int] = {}
    if req.is_advance:
        seq_rt2 = _next_free_rt2_seq(db, yy, cmp_val, brn_val, "171", pvc_no)
        _upsert_bikrt2_row(db, {
            "yar": yy, "cmp": cmp_val, "brn": brn_val, "cno": cno,
            "rdc": "", "rdn": "", "rsq": 0, "rdt": 0,
            "rrc": (req.ref_receipt_no or "").strip()[:15],
            "dep": dept_val, "ptp": "A", "idt": rec_ymd, "dcd": "171",
            "dno": pvc_no, "seq": seq_rt2, "cyt": "BHT", "cyr": Decimal("1"),
            "cat": pamt, "amt": pamt, "reg": reg, "are": are, "sub": sub,
            "amp": amp, "ctp": ctp, "cps": cps, "ddt": cq_ymd, "pin": pin_type,
            "bak": bk_code, "not_no": cq_no, "nty": ptp, "nar": nar_hdr,
        })
        # Advance open-AR row in BIKAM1 (DCDAM1='171')
        adv_seq = int(db.execute(
            text("""
                SELECT COALESCE(MAX("SEQAM1"), 0) + 1 FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND "YARAM1"=:yar
                  AND TRIM("CNOAM1")=:cno AND TRIM("DCDAM1")='171' AND TRIM("DNOAM1")=:dno
            """),
            {"cmp": cmp_val, "brn": brn_val, "yar": yy, "cno": cno, "dno": pad6(pvc_no)},
        ).scalar() or 1)
        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM1" (
                    "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1", "DCDAM1", "DNOAM1", "SEQAM1",
                    "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1", "CQPAM1", "CQSAM1", "ATPAM1", "CYTAM1",
                    "CYRAM1", "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1", "REGAM1", "AREAM1", "SUBAM1",
                    "AMPAM1", "CTPAM1", "DTLAM1", "SDTAM1", "CRTAM1", "CDTAM1", "BNKAM1", "NTEAM1",
                    "PAYAM1", "NTYAM1"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :idt, '171', :dno, :seq,
                    :brn, :dep, '', 'U', 'U', 'P', 'C', '',
                    1, :amt, :amt, :amt, :amt, :reg, :are, :sub,
                    :amp, :ctp, :cps4, 0, 0, :ddt, :bak, :nte, :pin, :nty
                )
            """),
            {"yar": yy, "cno": cno, "cmp": cmp_val, "idt": rec_ymd, "dno": pad6(pvc_no), "seq": adv_seq,
             "brn": brn_val, "dep": dept_val, "amt": pamt, "reg": reg, "are": are, "sub": sub,
             "amp": amp, "ctp": ctp, "cps4": cps4, "ddt": cq_ymd, "bak": bk_code, "nte": cq_no,
             "pin": pin_type, "nty": ptp},
        )
    else:
        for a, am1 in verified_allocs:
            amt_paid = round2(a.amount_paid)
            rate = Decimal(str(am1.get("CYRAM1") or 1))
            cat_paid = round2(amt_paid * rate)
            inv_dcd = (am1["DCDAM1"] or "").strip()[:3]
            inv_dno = (am1["DNOAM1"] or "").strip()[:30]
            inv_seq = int(am1.get("SEQAM1") or 0)
            inv_yar = int(am1.get("YARAM1") or yy)
            inv_idt = int(am1.get("IDTAM1") or 0)
            inv_dep = (am1.get("DEPAM1") or dept_val).strip()[:2]

            seq_rt2 = _next_free_rt2_seq(db, yy, cmp_val, brn_val, "171", pvc_no)
            row_vad = "N" if ((a.vat_flag or "").strip().upper() == "N" or a.has_vat is False) else "Y"
            row_vpt = round2(a.vat_rate if row_vad == "Y" else 0.0)
            row_vtp = (a.wht_type_code or "").strip()[:2] if hdr_wht_flag == "Y" else ""
            row_vpc = round2(a.wht_rate or 0.0) if hdr_wht_flag == "Y" else Decimal("0.00")
            row_vam = round2(a.wht_amount or 0.0) if hdr_wht_flag == "Y" else Decimal("0.00")
            _upsert_bikrt2_row(db, {
                "yar": yy, "cmp": cmp_val, "brn": brn_val, "cno": cno,
                "rdc": inv_dcd, "rdn": inv_dno, "rsq": inv_seq, "rdt": inv_idt,
                "rrc": (req.ref_receipt_no or "").strip()[:15],
                "dep": inv_dep, "ptp": ptp_rt2, "idt": rec_ymd, "dcd": "171",
                "dno": pvc_no, "seq": seq_rt2, "cyt": (am1.get("CYTAM1") or "BHT").strip()[:3], "cyr": rate,
                "cat": cat_paid, "amt": amt_paid, "reg": reg, "are": are, "sub": sub,
                "amp": amp, "ctp": ctp, "cps": cps, "ddt": cq_ymd, "pin": pin_type,
                "bak": bk_code, "not_no": cq_no, "nty": ptp, "nar": nar_hdr,
                "vat_rt2": hdr_wht_flag, "vad_rt2": row_vad, "vpt_rt2": row_vpt,
                "vtp_rt2": row_vtp, "vpc_rt2": row_vpc, "vam_rt2": row_vam,
            })

            # BIKAM2_pkey = (CMPAM2, BRNAM2, YARAM2, RDCAM2, RDNAM2, RSQAM2) -> ALWAYS MAX(RSQAM2)+1
            pk_key = (cmp_val, brn_val, yy, inv_dcd, inv_dno)
            if pk_key not in rsq_am2_tracker:
                nxt_rsq = int(db.execute(
                    text("""
                        SELECT COALESCE(MAX("RSQAM2"), 0) + 1
                        FROM iszdta."BIKAM2"
                        WHERE TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
                          AND "YARAM2" = :yar AND TRIM("RDCAM2") = :rdc AND TRIM("RDNAM2") = :rdn
                    """),
                    {"cmp": cmp_val, "brn": brn_val, "yar": yy, "rdc": inv_dcd, "rdn": inv_dno},
                ).scalar() or 1)
                rsq_am2_tracker[pk_key] = nxt_rsq
            else:
                rsq_am2_tracker[pk_key] += 1
            rsq_am2 = rsq_am2_tracker[pk_key]

            db.execute(
                text("""
                    INSERT INTO iszdta."BIKAM2" (
                        "STSAM2", "YARAM2", "CNOAM2", "CMPAM2", "RDTAM2", "RDCAM2", "RDNAM2", "RSQAM2",
                        "BRNAM2", "DEPAM2", "PRTAM2", "IDTAM2", "DCDAM2", "DNOAM2", "SEQAM2", "ATPAM2",
                        "ACYAM2", "AMTAM2", "REGAM2", "AREAM2", "SUBAM2", "AMPAM2", "CTPAM2", "DTLAM2",
                        "CDTAM2", "PAYAM2", "BNKAM2", "NTEAM2", "NTPAM2", "DDTAM2"
                    ) VALUES (
                        'A', :yar, :cno, :cmp, :rdt, :rdc, :rdn, :rsq,
                        :brn, :dep, 'Y', :idt, '171', :dno, :seq, 'C',
                        :acy, :amt, :reg, :are, :sub, :amp, :ctp, :dtl,
                        :cdt, :pay, :bnk, :nte, :ntp, 0
                    )
                """),
                {
                    "yar": yy, "cno": cno, "cmp": cmp_val, "rdt": inv_idt, "rdc": inv_dcd, "rdn": inv_dno,
                    "rsq": rsq_am2, "brn": brn_val, "dep": inv_dep, "idt": rec_ymd, "dno": pvc_no,
                    "seq": seq_rt2, "acy": cat_paid, "amt": amt_paid, "reg": reg, "are": are, "sub": sub,
                    "amp": amp, "ctp": ctp, "dtl": cps4, "cdt": cq_ymd, "pay": pin_type,
                    "bnk": bk_code, "nte": cq_no, "ntp": ptp,
                },
            )

            # Update BIKAM1 balance
            new_bal = max(Decimal("0.00"), round2(am1["BALAM1"]) - amt_paid)
            new_bcy = max(Decimal("0.00"), round2(am1["BCYAM1"]) - cat_paid) if round2(am1["BCYAM1"]) != Decimal("0.00") else Decimal("0.00")
            new_prc = "P" if new_bal <= Decimal("0.005") else "U"
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM1"
                    SET "BALAM1" = :bal, "BCYAM1" = :bcy, "PRCAM1" = :prc
                    WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn AND "YARAM1" = :yar
                      AND TRIM("CNOAM1") = :cno AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno AND "SEQAM1" = :seq
                """),
                {"bal": new_bal, "bcy": new_bcy, "prc": new_prc, "cmp": cmp_val,
                 "brn": (am1["BRNAM1"] or brn_val).strip()[:2], "yar": inv_yar,
                 "cno": cno, "dcd": inv_dcd, "dno": inv_dno, "seq": inv_seq},
            )

            # Update BIKAM3 summary
            acc_am3 = f"{cmp_val}{inv_dep}"
            if ptp == "1":
                db.execute(text('UPDATE iszdta."BIKAM3" SET "MCHAM3"=COALESCE("MCHAM3",0)+:a, "YRCAM3"=COALESCE("YRCAM3",0)+:a WHERE TRIM("CNOAM3")=:c AND TRIM("ACCAM3")=:k'), {"a": amt_paid, "c": cno, "k": acc_am3})
            elif ptp == "4":
                db.execute(text('UPDATE iszdta."BIKAM3" SET "MRCAM3"=COALESCE("MRCAM3",0)+:a, "YRCAM3"=COALESCE("YRCAM3",0)+:a WHERE TRIM("CNOAM3")=:c AND TRIM("ACCAM3")=:k'), {"a": amt_paid, "c": cno, "k": acc_am3})
            elif ptp in ("2", "3"):
                db.execute(text('UPDATE iszdta."BIKAM3" SET "PDCAM3"=COALESCE("PDCAM3",0)+:a WHERE TRIM("CNOAM3")=:c AND TRIM("ACCAM3")=:k'), {"a": amt_paid, "c": cno, "k": acc_am3})

    if req.is_advance:
        acc_am3 = f"{cmp_val}{dept_val}"
        if ptp in ("1", "4"):
            db.execute(text('UPDATE iszdta."BIKAM3" SET "MCHAM3"=COALESCE("MCHAM3",0)+:a, "YRCAM3"=COALESCE("YRCAM3",0)+:a, "ARCAM3"=COALESCE("ARCAM3",0)+:a WHERE TRIM("CNOAM3")=:c AND TRIM("ACCAM3")=:k'), {"a": pamt, "c": cno, "k": acc_am3})
        else:
            db.execute(text('UPDATE iszdta."BIKAM3" SET "PDCAM3"=COALESCE("PDCAM3",0)+:a, "ARCAM3"=COALESCE("ARCAM3",0)+:a WHERE TRIM("CNOAM3")=:c AND TRIM("ACCAM3")=:k'), {"a": pamt, "c": cno, "k": acc_am3})

    # 3. PDC / Transfer Receivable in BIKAM1 (DCDAM1='175', SEQAM1=1)
    if ptp in ("2", "3"):
        pdc_exists = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND "YARAM1"=:yar
                  AND TRIM("CNOAM1")=:cno AND TRIM("DCDAM1")='175' AND TRIM("DNOAM1")=:dno AND "SEQAM1"=1
                LIMIT 1
            """),
            {"cmp": cmp_val, "brn": brn_val, "yar": yy, "cno": cno, "dno": pad6(pvc_no)},
        ).scalar()
        pdc_params = {
            "yar": yy, "cno": cno, "cmp": cmp_val, "idt": rec_ymd, "dno": pad6(pvc_no),
            "brn": brn_val, "dep": dept_val, "amt": pamt, "reg": reg, "are": are, "sub": sub,
            "amp": amp, "ctp": ctp, "cps4": cps4, "cdt": cq_ymd, "bak": bk_code, "nte": cq_no,
            "pin": pin_type, "nty": ptp,
        }
        if pdc_exists:
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM1" SET
                        "STSAM1"='A', "IDTAM1"=:idt, "DEPAM1"=:dep, "PRTAM1"='', "PRCAM1"='U',
                        "CQPAM1"='U', "CQSAM1"='E', "ATPAM1"='C', "CYRAM1"=1,
                        "ACYAM1"=:amt, "BCYAM1"=:amt, "AMTAM1"=:amt, "BALAM1"=:amt,
                        "CDTAM1"=:cdt, "BNKAM1"=:bak, "NTEAM1"=:nte, "PAYAM1"=:pin, "NTYAM1"=:nty
                    WHERE TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND "YARAM1"=:yar
                      AND TRIM("CNOAM1")=:cno AND TRIM("DCDAM1")='175' AND TRIM("DNOAM1")=:dno AND "SEQAM1"=1
                """),
                pdc_params,
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKAM1" (
                        "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1", "DCDAM1", "DNOAM1", "SEQAM1",
                        "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1", "CQPAM1", "CQSAM1", "ATPAM1", "CYTAM1",
                        "CYRAM1", "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1", "REGAM1", "AREAM1", "SUBAM1",
                        "AMPAM1", "CTPAM1", "DTLAM1", "SDTAM1", "CRTAM1", "CDTAM1", "BNKAM1", "NTEAM1",
                        "PAYAM1", "NTYAM1"
                    ) VALUES (
                        'A', :yar, :cno, :cmp, :idt, '175', :dno, 1,
                        :brn, :dep, '', 'U', 'U', 'E', 'C', '',
                        1, :amt, :amt, :amt, :amt, :reg, :are, :sub,
                        :amp, :ctp, :cps4, 0, 0, :cdt, :bak, :nte, :pin, :nty
                    )
                """),
                pdc_params,
            )

    # 4. Write GSKGT1 & GSKGMM (1:1 mirrored GL lines)
    first_vat = vat_dicts[0] if vat_dicts else None
    ref_rcd = (first_vat.get("doc_code") or "177")[:3] if first_vat and first_vat.get("tax_inv_no") else "177"
    ref_rno = (first_vat.get("tax_inv_no") or pad6(pvc_no))[:15] if first_vat else pad6(pvc_no)
    ref_rdt = dmy_to_yymmdd(first_vat.get("tax_inv_date")) if first_vat and first_vat.get("tax_inv_date") else rec_ymd
    if ref_rdt <= 0:
        ref_rdt = rec_ymd

    for seq_idx, g in enumerate(gl_dicts, start=1):
        agp, asg, atp, arn = split_account_7(g.get("account_code"))
        db_v = round2(g.get("debit"))
        cr_v = round2(g.get("credit"))
        dcr = "D" if db_v >= cr_v else "C"
        amt_g = db_v if dcr == "D" else cr_v
        g_sts = (g.get("status") or "A")[:1]
        gl_params = {
            "sts": g_sts, "yar": yy, "cmp": cmp_val, "brn": brn_val, "prd": mm,
            "dcd": "401", "dno": pvc_no, "seq": seq_idx, "ddt": rec_ymd,
            "nar": (g.get("description") or nar_hdr)[:60],
            "rvc": cno, "rcd": ref_rcd, "rno": ref_rno, "rsq": 1, "rdt": ref_rdt,
            "pfx": (g.get("prefix_code") or f"{brn_val}00")[:6],
            "agp": agp, "asg": asg, "atp": atp, "arn": arn,
            "dcr": dcr, "amt": amt_g, "chq": (g.get("cheque_no") or cq_no)[:12],
            "lnk": (g.get("link_code") or "N")[:1],
            "usr": usr, "udt": now_ymd, "tim": now_hms,
        }
        for tbl, suffix in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
            exists_gl = db.execute(
                text(f"""
                    SELECT 1 FROM iszdta."{tbl}"
                    WHERE "YAR{suffix}"=:yar AND TRIM("CMP{suffix}")=:cmp AND TRIM("BRN{suffix}")=:brn
                      AND "PRD{suffix}"=:prd AND TRIM("DCD{suffix}")='401' AND "DNO{suffix}"=:dno AND "SEQ{suffix}"=:seq
                    LIMIT 1
                """),
                {"yar": yy, "cmp": cmp_val, "brn": brn_val, "prd": mm, "dno": pvc_no, "seq": seq_idx},
            ).scalar()
            if exists_gl:
                db.execute(
                    text(f"""
                        UPDATE iszdta."{tbl}" SET
                            "STS{suffix}"=:sts, "DDT{suffix}"=:ddt, "NAR{suffix}"=:nar,
                            "RVC{suffix}"=:rvc, "RCD{suffix}"=:rcd, "RNO{suffix}"=:rno, "RSQ{suffix}"=:rsq, "RDT{suffix}"=:rdt,
                            "PFX{suffix}"=:pfx, "AGP{suffix}"=:agp, "ASG{suffix}"=:asg, "ATP{suffix}"=:atp, "ARN{suffix}"=:arn,
                            "DCR{suffix}"=:dcr, "AMT{suffix}"=:amt, "CHQ{suffix}"=:chq, "LNK{suffix}"=:lnk,
                            "USR{suffix}"=:usr, "UDT{suffix}"=:udt, "TIM{suffix}"=:tim
                        WHERE "YAR{suffix}"=:yar AND TRIM("CMP{suffix}")=:cmp AND TRIM("BRN{suffix}")=:brn
                          AND "PRD{suffix}"=:prd AND TRIM("DCD{suffix}")='401' AND "DNO{suffix}"=:dno AND "SEQ{suffix}"=:seq
                    """),
                    gl_params,
                )
            else:
                db.execute(
                    text(f"""
                        INSERT INTO iszdta."{tbl}" (
                            "STS{suffix}", "YAR{suffix}", "CMP{suffix}", "BRN{suffix}", "PRD{suffix}",
                            "DCD{suffix}", "DNO{suffix}", "SEQ{suffix}", "BAT{suffix}", "DDT{suffix}",
                            "NAR{suffix}", "RVC{suffix}", "RCD{suffix}", "RNO{suffix}", "RSQ{suffix}", "RDT{suffix}",
                            "PFX{suffix}", "AGP{suffix}", "ASG{suffix}", "ATP{suffix}", "ARN{suffix}",
                            "DCR{suffix}", "AMT{suffix}", "CHQ{suffix}", "BNO{suffix}", "VAT{suffix}", "LNK{suffix}",
                            "USR{suffix}", "UDT{suffix}", "TIM{suffix}"
                        ) VALUES (
                            :sts, :yar, :cmp, :brn, :prd,
                            '401', :dno, :seq, 0, :ddt,
                            :nar, :rvc, :rcd, :rno, :rsq, :rdt,
                            :pfx, :agp, :asg, :atp, :arn,
                            :dcr, :amt, :chq, 0, 'N', :lnk,
                            :usr, :udt, :tim
                        )
                    """),
                    gl_params,
                )

    # 5. Write BIKSV1 (Sales/Output VAT)
    for v_idx, vr in enumerate(vat_dicts, start=1):
        agp, asg, atp, arn = split_account_7(vr.get("account_code"))
        rno_sv1 = (vr.get("tax_inv_no") or f"401/{pad6(pvc_no)}")[:15]
        rdv_sv1 = dmy_to_yymmdd(vr.get("tax_inv_date")) or rec_ymd
        amt_b = round2(vr.get("amount"))
        amt_c = round2(vr.get("currency_amount") or amt_b)
        v_amt = round2(vr.get("vat_amount"))
        db.execute(
            text("""
                INSERT INTO iszdta."BIKSV1" (
                    "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1",
                    "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "SERSV1", "CNOSV1",
                    "REGSV1", "ARESV1", "SUBSV1", "AMPSV1", "CTPSV1", "CPSSV1",
                    "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1", "ORTSV1",
                    "SDTSV1", "CRTSV1", "TTPSV1", "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
                    "CYTSV1", "CYRSV1", "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                    "VATSV1", "VTESV1", "VPCSV1", "VAMSV1", "VDNSV1", "VUPSV1", "VTMSV1", "PRTSV1", "VPRSV1"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :dep,
                    :rcd, :rno, :rsq, :rdv, :ser, :cno,
                    :reg, :are, :sub, :amp, :ctp, :cps4,
                    :agp, :asg, :atp, :arn, :tnm, 'T',
                    :sdt, 0, 'C', '401', :dno, 1, :rdt, :ddt,
                    :cyt, :cyr, :ac1, 0, :at1, 0,
                    :vat_flg, :vte, :vpc, :vam, 0, 'N', 0, 'N', 0
                )
            """),
            {
                "sts": (vr.get("status") or "A")[:1], "yar": yy, "cmp": cmp_val,
                "brn": (vr.get("branch_code") or brn_val)[:2], "dep": (vr.get("dept_code") or dept_val)[:2],
                "rcd": (vr.get("doc_code") or "112")[:3], "rno": rno_sv1, "rsq": v_idx,
                "rdv": rdv_sv1, "ser": (vr.get("serial_no") or "")[:20],
                "cno": (vr.get("customer_code") or cno)[:7],
                "reg": reg, "are": are, "sub": sub, "amp": amp, "ctp": ctp, "cps4": cps4,
                "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "tnm": (vr.get("account_name") or acc_names.get(vr.get("account_code") or "", ""))[:40],
                "sdt": rec_ymd, "dno": pvc_no, "rdt": rec_ymd, "ddt": cq_ymd or rec_ymd,
                "cyt": (vr.get("currency_code") or "BHT")[:3], "cyr": Decimal(str(vr.get("exchange_rate") or 1)),
                "ac1": amt_c, "at1": amt_b, "vat_flg": (vr.get("vat_flag") or "Y")[:1],
                "vte": (vr.get("vat_type") or "5")[:1], "vpc": int(round(float(vr.get("vat_rate") or 7))),
                "vam": v_amt,
            },
        )

    # 6. Write BIKPV2 (Withholding Tax)
    for w_idx, wr in enumerate(wht_dicts, start=1):
        agp, asg, atp, arn = split_account_7(wr.get("account_code"))
        w_mode = (wr.get("wht_mode") or "R").strip()[:1]
        if not is_edit and w_mode in ("A", "B"):
            _allocate_next_biknb1(db, cmp_val, brn_val, "W53", yy, mm)
        pay_ymd = dmy_to_yymmdd(wr.get("pay_date")) or rec_ymd
        cert_ymd = dmy_to_yymmdd(wr.get("cert_date")) or rec_ymd
        db.execute(
            text("""
                INSERT INTO iszdta."BIKPV2" (
                    "STSPV2", "YARPV2", "CMPPV2", "BRNPV2", "IDTPV2", "DCDPV2", "DNOPV2", "SEQPV2",
                    "DEPPV2", "VNOPV2", "REGPV2", "AREPV2", "SUBPV2", "AMPPV2", "VTPPV2",
                    "AGPPV2", "ASGPV2", "ATPPV2", "ARNPV2", "ANMPV2",
                    "TNMPV2", "TA1PV2", "TA2PV2", "TAXPV2", "TDTPV2", "WTHPV2",
                    "TPIPV2", "VPCPV2", "VAMPV2", "AMTPV2", "RDCPV2", "RDNPV2", "RSEPV2", "RDTPV2"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :idt, '401', :dno, :seq,
                    :dep, :vno, :reg, :are, :sub, :amp, :ctp,
                    :agp, :asg, :atp, :arn, :anm,
                    :tnm, :ta1, :ta2, :tax, :tdt, :wth,
                    :tpi, :vpc, :vam, :amt, '401', :dno, :seq, :rdt
                )
            """),
            {
                "sts": (wr.get("status") or "A")[:1], "yar": yy, "cmp": cmp_val,
                "brn": (wr.get("branch_code") or brn_val)[:2], "idt": pay_ymd, "dno": pvc_no, "seq": w_idx,
                "dep": (wr.get("dept_code") or dept_val)[:2], "vno": cno[-5:],
                "reg": reg, "are": are, "sub": sub, "amp": amp, "ctp": ctp,
                "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "anm": (wr.get("account_name") or acc_names.get(wr.get("account_code") or "", ""))[:40],
                "tnm": (wr.get("payee_name") or cust["tnm"])[:50],
                "ta1": (wr.get("address1") or cust["ta1"])[:50],
                "ta2": (wr.get("address2") or cust["ta2"])[:50],
                "tax": (wr.get("tax_id") or f"401-{pad6(pvc_no)}")[:15],
                "tdt": cert_ymd, "wth": w_mode,
                "tpi": (wr.get("income_type") or "06")[:2],
                "vpc": Decimal(str(wr.get("wht_rate") or 3)),
                "vam": round2(wr.get("wht_amount")),
                "amt": round2(wr.get("base_amount")),
                "rdt": rec_ymd,
            },
        )

    # 7. BIKSPP print spool entry
    db.execute(
        text('DELETE FROM iszdta."BIKSPP" WHERE TRIM("CMPSPP")=:cmp AND TRIM("BRNSPP")=:brn AND TRIM("DCDSPP")=\'401\' AND "ORDSPP"=:dno'),
        {"cmp": cmp_val, "brn": brn_val, "dno": pvc_no},
    )
    db.execute(
        text("""
            INSERT INTO iszdta."BIKSPP" ("CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP")
            VALUES (:cmp, :brn, '401', :dno, :dte, :tim, :usr, :sts)
        """),
        {"cmp": cmp_val, "brn": brn_val, "dno": pvc_no, "dte": now_ymd, "tim": now_hms, "usr": usr, "sts": "Y" if is_edit else "N"},
    )

    db.commit()
    return {
        "success": True,
        "receipt_no": pad6(pvc_no),
        "receipt_no_num": pvc_no,
        "fiscal_year": yy,
        "message": f"{'ปรับปรุงแก้ไข' if is_edit else 'บันทึกออก'}ใบเสร็จรับเงินเลขที่ {pad6(pvc_no)} เรียบร้อยแล้ว",
    }


def cancel_arm210_receipt(db: Session, receipt_no: str, req: Arm210CancelRequest) -> Dict[str, Any]:
    detail = get_arm210_receipt_detail(
        db=db,
        receipt_no=receipt_no,
        company_code=req.company_code,
        branch_code=req.branch_code,
        fiscal_year=req.fiscal_year,
    )
    hdr = detail["header"]
    if not hdr["is_cancellable"]:
        raise HTTPException(status_code=400, detail=hdr["lock_reason"] or "ไม่สามารถยกเลิกใบเสร็จรับเงินนี้ได้")

    _reverse_existing_receipt(
        db=db,
        yar=int(hdr["fiscal_year"]),
        cmp_val=hdr["company_code"],
        brn_val=hdr["branch_code"],
        dno_num=int(hdr["receipt_no_num"]),
    )
    db.commit()
    return {
        "success": True,
        "receipt_no": hdr["receipt_no"],
        "message": f"ยกเลิกใบเสร็จรับเงินเลขที่ {hdr['receipt_no']} และคืนยอดหนี้คงค้างเรียบร้อยแล้ว",
    }


def log_arm210_print(db: Session, receipt_no: str, req: Arm210PrintLogRequest) -> Dict[str, Any]:
    detail = get_arm210_receipt_detail(
        db=db,
        receipt_no=receipt_no,
        company_code=req.company_code,
        branch_code=req.branch_code,
        fiscal_year=req.fiscal_year,
    )
    hdr = detail["header"]
    db.execute(
        text("""
            UPDATE iszdta."BIKSPP" SET "STSSPP" = 'Y'
            WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn
              AND TRIM("DCDSPP") = '401' AND "ORDSPP" = :dno
        """),
        {"cmp": hdr["company_code"], "brn": hdr["branch_code"], "dno": int(hdr["receipt_no_num"])},
    )
    db.commit()
    return {"success": True, "receipt_no": hdr["receipt_no"], "print_data": detail["print_data"]}
