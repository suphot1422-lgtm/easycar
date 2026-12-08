"""Automatic GL Journal, VAT (BIKSV1), and WHT (BIKPV2) Engine for ARM210C."""
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.shared.customer_master import resolve_master_customer
from app.api.receipts.arm210.schemas import Arm210PreviewGlRequest
from app.api.receipts.arm210.lookups import (
    format_acc_from_va1,
    format_acc_from_va2,
    pad6,
    round2,
    split_account_7,
    yymmdd_to_dmy,
)


def _load_account_names(db: Session, company_code: str) -> Dict[str, str]:
    rows = db.execute(
        text("""
            SELECT TRIM("AGPAC1") || TRIM("ASGAC1") || TRIM("ATPAC1") || TRIM("ARNAC1") AS code,
                   TRIM(COALESCE("TNMAC1", "ENMAC1", '')) AS name
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
        """),
        {"cmp": company_code},
    ).mappings().all()
    out: Dict[str, str] = {}
    for r in rows:
        c = (r["code"] or "").strip()
        if c:
            out[c] = r["name"] or ""
            out[c.ljust(6, "0")[:6]] = r["name"] or ""
    return out


def _get_cde_acc(db: Session, cid: str, cno: str, use_va2: bool = False, default: str = "") -> str:
    row = db.execute(
        text("""
            SELECT "VA1CDE", "VA2CDE" FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = :cid AND TRIM("CNOCDE") = :cno
            LIMIT 1
        """),
        {"cid": cid, "cno": cno},
    ).mappings().first()
    if not row:
        return default
    acc = format_acc_from_va2(row["VA2CDE"]) if use_va2 else format_acc_from_va1(row["VA1CDE"])
    return acc or default


def _get_ar_account_gskcm2(db: Session, company_code: str, customer_code: str, default: str = "050120") -> str:
    cno = (customer_code or "").replace("-", "").strip()[:7]
    row = db.execute(
        text("""
            SELECT TRIM("ACCCM2") AS acc
            FROM iszdta."GSKCM2"
            WHERE TRIM("CMPCM2") = :cmp
              AND COALESCE(NULLIF(TRIM("STSCM2"), ''), 'A') != 'I'
              AND :cno >= TRIM("FCNCM2") AND :cno <= TRIM("TCNCM2")
            ORDER BY "LVLCM2" ASC
            LIMIT 1
        """),
        {"cmp": company_code, "cno": cno},
    ).mappings().first()
    return (row["acc"] if row and row["acc"] else default)[:7]


def _get_om5_info(db: Session, company_code: str, branch_code: str, serial_no: str) -> Dict[str, str]:
    if not serial_no:
        return {}
    row = db.execute(
        text("""
            SELECT TRIM(COALESCE(o."CNOOM5", '')) AS cno,
                   TRIM(COALESCE(o."STYOM5", '')) AS sty,
                   TRIM(COALESCE(o."STPOM5", '')) AS stp,
                   TRIM(COALESCE(o."ISDOM5", '')) AS isd,
                   TRIM(COALESCE(o."PRDOM5", '')) AS prd,
                   TRIM(COALESCE(p."TN1PM1", '')) AS tn1
            FROM iszdta."BIKOM5" o
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(o."PRDOM5")
            WHERE TRIM(o."CMPOM5") = :cmp AND TRIM(o."BRNOM5") = :brn AND TRIM(o."SEROM5") = :ser
            LIMIT 1
        """),
        {"cmp": company_code, "brn": branch_code, "ser": serial_no.strip()},
    ).mappings().first()
    return dict(row) if row else {}


def _get_vat_rate(db: Session) -> Decimal:
    val = db.execute(
        text('SELECT "VA2CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'VA\' AND TRIM("CNOCDE")=\'5\' LIMIT 1')
    ).scalar()
    try:
        r = Decimal(str(val or 7))
        return r if r > 0 else Decimal("7")
    except Exception:
        return Decimal("7")


def _get_customer_tax_id(db: Session, company_code: str, branch_code: str, cno: str) -> str:
    clean = (cno or "").replace("-", "").strip()
    if clean.startswith("1") and len(clean) == 7 and clean[1:].isdigit():
        epn = int(clean[1:])
        val = db.execute(
            text("""
                SELECT TRIM("CDNECI") FROM iszdta."BIKECI"
                WHERE "EPNECI" = :epn AND TRIM(COALESCE("CDCECI", '')) IN ('001', '')
                LIMIT 1
            """),
            {"epn": epn},
        ).scalar()
        return (val or "").strip()
    row = db.execute(
        text("""
            SELECT TRIM(COALESCE("DTLAM3", '')) || COALESCE(CAST("CRLAM3" AS TEXT), '') AS tax
            FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = '0000'
            LIMIT 1
        """),
        {"cno": clean},
    ).mappings().first()
    if row and row["tax"] and row["tax"] != "0":
        return row["tax"][:15]
    return ""


def _make_gl_row(
    seq: int,
    prefix: str,
    account_code: str,
    acc_names: Dict[str, str],
    description: str,
    cheque_no: str,
    debit: Decimal,
    credit: Decimal,
    link_code: str = "N",
) -> Dict[str, Any]:
    clean_acc = (account_code or "").strip()[:7]
    return {
        "seq_no": seq,
        "prefix_code": (prefix or "")[:6],
        "account_code": clean_acc,
        "account_name": acc_names.get(clean_acc, acc_names.get(clean_acc[:6], "")),
        "description": (description or "")[:60],
        "cheque_no": (cheque_no or "")[:12],
        "debit": float(round2(debit)),
        "credit": float(round2(credit)),
        "link_code": link_code or "N",
        "status": "A",
    }


def _build_updgass_lines(
    db: Session,
    cmp_val: str,
    brn_val: str,
    dept_val: str,
    nar: str,
    cheque_no: str,
    allocs: List[Any],
    acc_names: Dict[str, str],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """UPDGAS + WRTSV1 logic when ITPAM1 = '2'."""
    gl_rows: List[Dict[str, Any]] = []
    vat_rows: List[Dict[str, Any]] = []
    vat_rate = _get_vat_rate(db)
    vat_out_acc = _get_cde_acc(db, "AV", "7", default="542000")
    seq = 1
    for a in allocs:
        if (a.itp_flag or "").strip() != "2":
            continue
        inv_digits = "".join(ch for ch in (a.invoice_no or "") if ch.isdigit())
        dno_num = int(inv_digits) if inv_digits else 0
        src_lines = db.execute(
            text("""
                SELECT TRIM("PFXGT1") AS pfx,
                       TRIM("AGPGT1")||TRIM("ASGGT1")||TRIM("ATPGT1")||TRIM("ARNGT1") AS acc,
                       COALESCE("AMTGT1", 0) AS amt,
                       TRIM(COALESCE("VATGT1", 'N')) AS vat_flg,
                       TRIM(COALESCE("LNKGT1", 'N')) AS lnk
                FROM iszdta."GSKGT1"
                WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
                  AND TRIM("DCDGT1") = '406' AND "DNOGT1" = :dno
                  AND TRIM(COALESCE("DCRGT1", '')) = 'C'
                  AND COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I'
                ORDER BY "SEQGT1" ASC
            """),
            {"cmp": cmp_val, "brn": brn_val, "dno": dno_num},
        ).mappings().all() if dno_num > 0 else []

        for s in src_lines:
            amt = round2(s["amt"])
            if amt <= 0:
                continue
            gl_rows.append(_make_gl_row(seq, s["pfx"], s["acc"], acc_names, nar, cheque_no, amt, Decimal("0"), s["lnk"]))
            seq += 1
        for s in src_lines:
            amt = round2(s["amt"])
            if amt <= 0:
                continue
            if (s["vat_flg"] or "N") == "N":
                mapped = db.execute(
                    text("""
                        SELECT TRIM("ACCPM5") FROM iszdta."GSKPM5"
                        WHERE TRIM("CMPPM5") = :cmp
                          AND (TRIM("AGPPM5")||TRIM("ASGPM5")||TRIM("ATPPM5")||TRIM("ARNPM5") = :acc OR TRIM("ACNPM5") = :acc)
                        LIMIT 1
                    """),
                    {"cmp": cmp_val, "acc": (s["acc"] or "").strip()},
                ).scalar()
                cr_acc = (mapped or s["acc"] or "").strip()
            else:
                cr_acc = vat_out_acc
            gl_rows.append(_make_gl_row(seq, f"{brn_val}{dept_val}", cr_acc, acc_names, nar, cheque_no, Decimal("0"), amt, "N"))
            seq += 1

        tot_inv = round2(a.amount_paid)
        base_amt = round2(tot_inv / (Decimal("1") + vat_rate / Decimal("100")))
        vat_amt = round2(tot_inv - base_amt)
        vat_rows.append({
            "seq_no": len(vat_rows) + 1,
            "status": "A",
            "link_mode": "2",
            "doc_type_opt": "1",
            "doc_code": "112",
            "branch_code": brn_val,
            "dept_code": dept_val,
            "tax_inv_no": "",
            "tax_inv_date": a.invoice_date,
            "customer_code": "",
            "account_code": vat_out_acc,
            "account_name": acc_names.get(vat_out_acc, ""),
            "currency_code": "BHT",
            "exchange_rate": 1.0,
            "currency_amount": float(base_amt),
            "amount": float(base_amt),
            "vat_flag": "Y",
            "vat_type": "5",
            "vat_rate": float(vat_rate),
            "vat_amount": float(vat_amt),
            "serial_no": a.serial_no or "",
        })
    return gl_rows, vat_rows


def build_auto_gl_and_tax(db: Session, req: Arm210PreviewGlRequest) -> Dict[str, Any]:
    cmp_val = (req.company_code or "99").strip()[:2]
    brn_val = (req.branch_code or "00").strip()[:2]
    dept_val = (req.dept_code or "01").strip()[:2]
    cno = (req.customer_code or "").replace("-", "").strip()[:7]
    cust = resolve_master_customer(db, cno) if cno else None
    cust_name = (cust["tnm"] if cust else "") or cno
    cust_addr1 = cust["ta1"] if cust else ""
    cust_addr2 = cust["ta2"] if cust else ""
    cust_wht_type = (cust.get("income_type") or "").strip() if cust else ""
    cust_wht_name = (cust.get("income_type_name") or "").strip() if cust else ""
    cust_wht_rate = float(cust.get("wht_rate") or 0.0) if cust else 0.0
    tax_id = _get_customer_tax_id(db, cmp_val, brn_val, cno) if cno else ""

    acc_names = _load_account_names(db, cmp_val)
    bank_acc = _get_cde_acc(db, "BK", (req.bank_code or "").strip(), default="025000")
    ar_acc = _get_ar_account_gskcm2(db, cmp_val, cno, default="050120")
    vat_rate = _get_vat_rate(db)

    selected = [a for a in (req.allocations or []) if round2(a.amount_paid) != Decimal("0.00")]
    pbal = sum((round2(a.amount_paid) for a in selected), Decimal("0.00"))
    wht_base_pre_vat = Decimal("0.00")
    row_wht_type = ""
    row_wht_name = ""
    row_wht_rate = 0.0
    for a in selected:
        amt_a = round2(a.amount_paid)
        is_vat_a = (getattr(a, "vat_flag", "Y") or "Y").strip().upper() != "N" and getattr(a, "has_vat", True)
        v_rate_a = Decimal(str(a.vat_rate if is_vat_a else 0))
        if is_vat_a and v_rate_a > 0:
            wht_base_pre_vat += round2(amt_a / (Decimal("1") + v_rate_a / Decimal("100")))
        else:
            wht_base_pre_vat += amt_a
        if not row_wht_type and (getattr(a, "wht_type_code", "") or "").strip():
            row_wht_type = (a.wht_type_code or "").strip()
            row_wht_name = (a.wht_type_name or "").strip()
            row_wht_rate = float(a.wht_rate or 0.0)
    wht_base_pre_vat = round2(wht_base_pre_vat)
    if row_wht_type:
        cust_wht_type = row_wht_type
        if row_wht_name:
            cust_wht_name = row_wht_name
        if row_wht_rate > 0:
            cust_wht_rate = row_wht_rate
    pamt = round2(req.payment_amount)
    if pamt == Decimal("0.00") and pbal > Decimal("0.00"):
        pamt = pbal
    if req.is_advance and pamt > Decimal("0.00"):
        pbal = pamt

    first_alloc = selected[0] if selected else None
    wcode = (first_alloc.doc_code or "").strip() if first_alloc else ("171" if req.is_advance else "")
    first_dno = (first_alloc.invoice_no or "").strip() if first_alloc else ""
    first_suffix = first_dno[6:8] if len(first_dno) >= 8 else ""
    cheque_ref = (req.cheque_no or "").strip()
    nar = (req.gl_description or "").strip()
    if not nar:
        if first_dno:
            nar = f"INV.{first_dno},{cno} {cust_name}".strip()[:60]
        else:
            nar = f"รับชำระเงิน {cno} {cust_name}".strip()[:60]

    gl_lines: List[Dict[str, Any]] = []
    vat_records: List[Dict[str, Any]] = []
    wht_records: List[Dict[str, Any]] = []
    seq = 1
    before_vat = Decimal("0.00")
    vat_amount = Decimal("0.00")

    if req.is_advance or (not selected and pamt > Decimal("0.00")):
        adv_acc = _get_cde_acc(db, "TR", "01", default=ar_acc)
        gl_lines.append(_make_gl_row(seq, f"{brn_val}00", bank_acc, acc_names, nar, cheque_ref, pamt, Decimal("0"), "N"))
        seq += 1
        gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", adv_acc, acc_names, nar, cheque_ref, Decimal("0"), pamt, "N"))
    elif wcode in ("112", "125", "127"):
        # Branch A: HEDGEN
        gl_lines.append(_make_gl_row(seq, f"{brn_val}00", bank_acc, acc_names, nar, cheque_ref, pamt, Decimal("0"), "N"))
        seq += 1
        if wcode == "112":
            gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", ar_acc, acc_names, nar, cheque_ref, Decimal("0"), pbal, "N"))
            seq += 1
        elif wcode == "127":
            gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", "860920", acc_names, nar, cheque_ref, Decimal("0"), pbal, "N"))
            seq += 1
        else:
            dept_buckets: Dict[str, Decimal] = {}
            for a in selected:
                d = (a.dept_code or dept_val).strip()[:2]
                dept_buckets[d] = dept_buckets.get(d, Decimal("0.00")) + round2(a.amount_paid)
            for d, damt in dept_buckets.items():
                cr_acc = "050310" if d == "03" else "050210"
                gl_lines.append(_make_gl_row(seq, f"{brn_val}{d}", cr_acc, acc_names, nar, cheque_ref, Decimal("0"), damt, "N"))
                seq += 1
        diff = round2(pbal - pamt)
        if abs(diff) >= Decimal("0.01"):
            wht_recv_acc = _get_cde_acc(db, "AV", "F", default="091200")
            pfx_diff = f"{brn_val}00" if wcode == "112" else f"{brn_val}03"
            if diff > 0:
                gl_lines.append(_make_gl_row(seq, pfx_diff, wht_recv_acc, acc_names, nar, cheque_ref, diff, Decimal("0"), "6"))
                wht_records.append({
                    "seq_no": 1, "status": "A", "wht_mode": "R", "branch_code": brn_val, "dept_code": dept_val,
                    "pay_date": req.receipt_date, "account_code": wht_recv_acc, "account_name": acc_names.get(wht_recv_acc, ""),
                    "payee_name": cust_name, "address1": cust_addr1, "address2": cust_addr2, "tax_id": tax_id,
                    "cert_date": req.receipt_date,
                    "income_type": cust_wht_type or "06",
                    "income_type_name": cust_wht_name or "ค่านายหน้า",
                    "wht_rate": cust_wht_rate if cust_wht_rate > 0 else 3.0,
                    "base_amount": float(wht_base_pre_vat if wht_base_pre_vat > 0 else pbal),
                    "wht_amount": float(diff),
                })
            else:
                gl_lines.append(_make_gl_row(seq, pfx_diff, wht_recv_acc, acc_names, nar, cheque_ref, Decimal("0"), abs(diff), "N"))
    elif first_suffix in ("/1", "/5"):
        # Branch B: HEDCOM
        manual_bvat = sum((round2(a.before_vat) for a in selected if round2(a.before_vat) > 0), Decimal("0.00"))
        if manual_bvat > Decimal("0.00"):
            before_vat = manual_bvat
        else:
            before_vat = round2(pbal / (Decimal("1") + vat_rate / Decimal("100")))
        vat_amount = round2(pbal - before_vat)
        com_acc = _get_cde_acc(db, "AV", "10" if first_suffix == "/1" else "12", default="860400")
        vat_acc = _get_cde_acc(db, "AV", "7", default="542000")
        gl_lines.append(_make_gl_row(seq, f"{brn_val}00", bank_acc, acc_names, nar, cheque_ref, pamt, Decimal("0"), "N"))
        seq += 1
        gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", com_acc, acc_names, nar, cheque_ref, Decimal("0"), before_vat, "N"))
        seq += 1
        gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", vat_acc, acc_names, nar, cheque_ref, Decimal("0"), vat_amount, "2"))
        seq += 1
        diff = round2(pbal - pamt)
        if abs(diff) >= Decimal("0.01"):
            wht_recv_acc = _get_cde_acc(db, "AV", "F", default="091200")
            gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", wht_recv_acc, acc_names, nar, cheque_ref, diff if diff > 0 else Decimal("0"), abs(diff) if diff < 0 else Decimal("0"), "6" if diff > 0 else "N"))
            if diff > 0:
                wht_records.append({
                    "seq_no": 1, "status": "A", "wht_mode": "R", "branch_code": brn_val, "dept_code": dept_val,
                    "pay_date": req.receipt_date, "account_code": wht_recv_acc, "account_name": acc_names.get(wht_recv_acc, ""),
                    "payee_name": cust_name, "address1": cust_addr1, "address2": cust_addr2, "tax_id": tax_id,
                    "cert_date": req.receipt_date,
                    "income_type": cust_wht_type or "06",
                    "income_type_name": cust_wht_name or "ค่านายหน้า",
                    "wht_rate": cust_wht_rate if cust_wht_rate > 0 else 3.0,
                    "base_amount": float(before_vat),
                    "wht_amount": float(diff),
                })
        vat_records.append({
            "seq_no": 1, "status": "A", "link_mode": "2", "doc_type_opt": "1", "doc_code": "115",
            "branch_code": brn_val, "dept_code": dept_val,
            "tax_inv_no": f"401/{pad6(req.receipt_no)}{first_suffix}" if req.receipt_no else "",
            "tax_inv_date": req.receipt_date, "customer_code": cno,
            "account_code": com_acc, "account_name": acc_names.get(com_acc, ""),
            "currency_code": "BHT", "exchange_rate": 1.0,
            "currency_amount": float(before_vat), "amount": float(before_vat),
            "vat_flag": "Y", "vat_type": "5", "vat_rate": float(vat_rate), "vat_amount": float(vat_amount),
            "serial_no": first_alloc.serial_no if first_alloc else "",
        })
    else:
        # Branch C: HEDCTL + WRTGT1 (+ UPDGAS if ITPAM1='2')
        om5 = _get_om5_info(db, cmp_val, brn_val, first_alloc.serial_no if first_alloc else "")
        stp = om5.get("stp", "")
        if not req.gl_description and om5:
            nar = f"INV.{first_dno},{om5.get('sty','')},{om5.get('cno','')} {cust_name}".strip()[:60]
        gl_lines.append(_make_gl_row(seq, f"{brn_val}00", bank_acc, acc_names, nar, cheque_ref, pamt, Decimal("0"), "N"))
        seq += 1

        suffix_totals: Dict[str, Decimal] = {}
        for a in selected:
            dno = (a.invoice_no or "").strip()
            sfx = dno[6:8] if len(dno) >= 8 and dno[6:8] in ("/2", "/3", "/4", "/6") else ""
            suffix_totals[sfx] = suffix_totals.get(sfx, Decimal("0.00")) + round2(a.amount_paid)

        for sfx, sam in suffix_totals.items():
            if sfx == "":
                cr_acc = _get_cde_acc(db, "TR", "11", default="050110") if stp == "S" else ar_acc
            elif sfx == "/2":
                cr_acc = _get_cde_acc(db, "TR", "02", use_va2=True, default="050130")
            elif sfx == "/3":
                cr_acc = _get_cde_acc(db, "TR", "03", use_va2=(stp != "S"), default="583000" if stp == "S" else "050140")
            elif sfx == "/4":
                cr_acc = _get_cde_acc(db, "TR", "04", default="582000")
            else:
                cr_acc = "580300" if cno == "2406021" else ar_acc
            gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", cr_acc, acc_names, nar, cheque_ref, Decimal("0"), sam, "N"))
            seq += 1

        diff = round2(pbal - pamt)
        if abs(diff) >= Decimal("0.01"):
            wht_pay_acc = _get_cde_acc(db, "AV", "B", default="580300")
            if diff > 0:
                gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", wht_pay_acc, acc_names, nar, cheque_ref, diff, Decimal("0"), "5"))
                eff_rate = cust_wht_rate if cust_wht_rate > 0 else 3.0
                eff_base = wht_base_pre_vat if cust_wht_rate > 0 and wht_base_pre_vat > 0 else round2(diff / (Decimal(str(eff_rate)) / Decimal("100")))
                wht_records.append({
                    "seq_no": 1, "status": "A", "wht_mode": "R" if cust_wht_rate > 0 else "B", "branch_code": brn_val, "dept_code": dept_val,
                    "pay_date": req.receipt_date, "account_code": wht_pay_acc, "account_name": acc_names.get(wht_pay_acc, ""),
                    "payee_name": cust_name, "address1": cust_addr1, "address2": cust_addr2, "tax_id": tax_id,
                    "cert_date": req.receipt_date,
                    "income_type": cust_wht_type or "15",
                    "income_type_name": cust_wht_name or "ค่าส่งเสริมการขาย",
                    "wht_rate": eff_rate,
                    "base_amount": float(eff_base),
                    "wht_amount": float(diff),
                })
            else:
                gl_lines.append(_make_gl_row(seq, f"{brn_val}{dept_val}", wht_pay_acc, acc_names, nar, cheque_ref, Decimal("0"), abs(diff), "N"))

        if any((a.itp_flag or "").strip() == "2" for a in selected):
            gas_gl, gas_vat = _build_updgass_lines(db, cmp_val, brn_val, dept_val, nar, cheque_ref, selected, acc_names)
            for gl in gas_gl:
                gl["seq_no"] = seq
                gl_lines.append(gl)
                seq += 1
            for vr in gas_vat:
                vr["customer_code"] = cno
                vr["tax_inv_no"] = f"401/{pad6(req.receipt_no)}" if req.receipt_no else ""
                vat_records.append(vr)

    tot_db = sum((round2(g["debit"]) for g in gl_lines if g["status"] == "A"), Decimal("0.00"))
    tot_cr = sum((round2(g["credit"]) for g in gl_lines if g["status"] == "A"), Decimal("0.00"))
    return {
        "gl_lines": gl_lines,
        "vat_records": vat_records,
        "wht_records": wht_records,
        "totals": {
            "gross": float(pbal),
            "before_vat": float(before_vat),
            "vat_amount": float(vat_amount),
            "wht_diff": float(round2(pbal - pamt)),
            "net": float(pamt),
            "total_debit": float(tot_db),
            "total_credit": float(tot_cr),
            "is_balanced": abs(tot_db - tot_cr) < Decimal("0.01"),
        },
    }
