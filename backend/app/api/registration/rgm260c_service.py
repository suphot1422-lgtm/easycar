"""
RGM260C / RGM261: บันทึก/แก้ไข เงินรับแทนทะเบียน (Registration Receipt Entry)
AS/400 Blueprint: ISZLIB/REGSRC (RGM260C, RGM260, RGM261, CRM221, CRM222, RTNWTH)
Tables: BIKRT4 (176/171), BIKAM4, BIKAM5, BIKAM1, BIKNB1 (421/901/W03/W53),
        GSKGT1, GSKGMM, BIKPV2, BIKYM1 (602)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.gl.gl_common import build_account_search_condition
from .reg_common import (
    f, fmt_doc, fmt_ymd, format_gl_acct_6, get_lock_date_ymd,
    gregorian_ymd_today, i, insert_gl_line, load_bikcde_full_map,
    load_bikcde_map, load_customer_cache, load_product_map,
    next_biknb1_doc_no, number_to_thai_baht, parse_dmy_to_ymd_greg, s, split_gl_account,
)

CASH_BANK_BY_BRANCH = {
    "99": "SBH", "00": "SB0", "01": "SB1", "02": "SB2", "03": "SB3",
    "04": "SB4", "05": "SB5", "06": "SB6", "07": "SB7", "08": "SB8", "09": "SK9",
}
PAYMENT_METHODS = {"1": "เงินสด", "2": "โอนเงิน", "3": "เช็ค", "4": "บัตรเครดิต"}
PAY_IN_LABELS = {"L": "ในเขต", "U": "ต่างจังหวัด"}
WHT_TYPES = {
    "A4", "A5", "B1", "B2", "B3", "B4", "B5", "B6", "B7",
    "C1", "C2", "C3", "C4", "C5", "C6", "C7",
    "S1", "S2", "S3", "S4", "S5", "T1", "T2", "T3", "T4", "T5",
}
WHT_BANK_TYPES = {"A5", "B1", "B2", "B3", "B4", "B5", "B6", "B7", "T1", "T2", "T3", "T4", "T5"}
VAT_SPLIT_TYPES = {"25", "26", "28", "29", "30", "32"}
BRANCH_PREFIX = {"00": "RY-", "01": "PD-", "02": "BP-"}


class Rgm260AllocationItem(BaseModel):
    department: str = "01"
    ref_year: int = 0
    ref_dcd: str = "102"
    ref_doc_no: int = 0
    ref_seq: int = 2
    ref_date: str = ""
    receipt_type: str = "04"
    amount: float
    is_advance: bool = False


class Rgm260GlLineItem(BaseModel):
    prefix: str
    acct_code: str
    dcr: str  # 'D' or 'C'
    amount: float
    narration: str = ""
    cheque_no: str = ""
    sts: str = "A"  # 'A' or 'I' (SCRN05.STS#)
    link: str = "N"  # 'N', '1', '2' (SCRN05.LINK#)


class Rgm260SaveRequest(BaseModel):
    is_edit: bool = False
    doc_no: Optional[int] = None
    company_code: str = "88"
    branch_code: str = "00"
    period_mmyy: str  # 'MM/YY'
    receipt_date: str  # 'DD/MM/YY'
    customer_type: str = "1"
    customer_code: str
    payment_method: str = "1"  # 1=Cash, 2=Transfer, 3=Cheque, 4=Credit
    amount: float
    pay_in_type: str = ""  # 'L' or 'U' for 2/3
    bank_code: str = ""
    cheque_no: str = ""
    cheque_due_date: str = ""
    ref_transfer_no: str = ""
    notes: str = ""
    allocations: List[Rgm260AllocationItem]
    gl_lines: Optional[List[Rgm260GlLineItem]] = None


class Rgm260CancelRequest(BaseModel):
    reason: str = ""


def _parse_period_mmyy(raw: str) -> Tuple[int, int]:
    t = (raw or "").strip()
    parts = t.split("/") if "/" in t else ([t[:2], t[2:4]] if len(t) == 4 and t.isdigit() else [])
    if len(parts) != 2 or not all(p.isdigit() for p in parts):
        raise HTTPException(status_code=400, detail="งวดบัญชี (ดด/ปป) ไม่ถูกต้อง")
    mm, yy = int(parts[0]), int(parts[1]) % 100
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="เดือนในงวดบัญชีต้องอยู่ระหว่าง 01 ถึง 12")
    return mm, yy


def get_rgm260_options(db: Session) -> Dict[str, Any]:
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_full_map(db, "BK")
    tr_map = load_bikcde_full_map(db, "TR")
    _, lock_display = get_lock_date_ymd(db, "421")

    companies = [{"code": c, "name": cm_map.get(c, {}).get("tnm", c)} for c in ("88", "99")]
    branches = []
    for fc, v in sorted(bn_map.items()):
        if len(fc) >= 4 and fc[:2] in ("88", "99"):
            branches.append({"company_code": fc[:2], "code": fc[2:4], "name": v["tnm"]})
    departments = [{"code": k, "name": v["tnm"]} for k, v in sorted(dp_map.items())]
    banks = [
        {"code": k, "name": v["tnm"], "gl_acct": format_gl_acct_6(v["va1"])}
        for k, v in sorted(bk_map.items())
        if v["sts"] != "I"
    ]
    receipt_types = [
        {
            "code": k,
            "name": v["tnm"],
            "abb": v["abb"],
            "is_cpn": v["abb"] == "CPN",
            "gl_acct": format_gl_acct_6(v["va1"]),
        }
        for k, v in sorted(tr_map.items())
        if v["sts"] != "I" and k not in ("90", "91", "97", "98", "99")
    ]
    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "banks": banks,
        "receipt_types": receipt_types,
        "lock_date": lock_display,
        "cash_bank_by_branch": {
            brn: (code if code in bk_map else ("PTC" if "PTC" in bk_map else next(iter(bk_map), "SCS")))
            for brn, code in CASH_BANK_BY_BRANCH.items()
        },
    }


def list_rgm260_receipts(
    db: Session,
    *,
    company_code: str = "88",
    branch_code: str = "ALL",
    department: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    payment_method: str = "ALL",
    status: str = "ALL",
    action_filter: str = "ALL",
    search: Optional[str] = None,
    limit: int = 250,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ['TRIM(COALESCE(r."DCDRT4", \'\')) = \'176\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM(COALESCE(r."CMPRT4", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM(COALESCE(r."BRNRT4", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if department and department.upper() != "ALL":
        conds.append('TRIM(COALESCE(r."DEPRT4", \'\')) = :dep')
        params["dep"] = department.strip()
    if payment_method and payment_method.upper() != "ALL":
        conds.append('TRIM(COALESCE(r."NTYRT4", \'\')) = :pm')
        params["pm"] = payment_method.strip()
    f_ymd = parse_dmy_to_ymd_greg(from_date)
    t_ymd = parse_dmy_to_ymd_greg(to_date)
    if f_ymd:
        conds.append('r."IDTRT4" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('r."IDTRT4" <= :t_ymd')
        params["t_ymd"] = t_ymd
    if status.upper() == "ACTIVE":
        conds.append('COALESCE(TRIM(r."STSRT4"), \'\') != \'I\'')
    elif status.upper() == "CANCELLED":
        conds.append('TRIM(COALESCE(r."STSRT4", \'\')) = \'I\'')

    where_sql = " AND ".join(conds)
    rows = db.execute(text(f"""
        SELECT r."YARRT4", TRIM(r."CMPRT4"), TRIM(r."BRNRT4"), r."DNORT4", r."IDTRT4",
               TRIM(COALESCE(r."CNORT4", '')), COALESCE(r."AMTRT4", 0),
               TRIM(COALESCE(r."NTYRT4", '')), TRIM(COALESCE(r."PINRT4", '')),
               TRIM(COALESCE(r."BAKRT4", '')), TRIM(COALESCE(r."NOTRT4", '')),
               r."DDTRT4", TRIM(COALESCE(r."NARRT4", '')), TRIM(COALESCE(r."STSRT4", '')),
               TRIM(COALESCE(r."RDCRT4", '')), r."RDNRT4", TRIM(COALESCE(r."DEPRT4", ''))
        FROM iszdta."BIKRT4" r
        WHERE {where_sql}
        ORDER BY r."IDTRT4" DESC, r."DNORT4" DESC,
                 CASE WHEN COALESCE(TRIM(r."STSRT4"), '') != 'I' THEN 0 ELSE 1 END ASC
    """), params).fetchall()

    resolve_cust = load_customer_cache(db)
    bk_map = load_bikcde_map(db, "BK")
    lock_ymd, _ = get_lock_date_ymd(db, "421")
    act_flt = (action_filter or "ALL").strip().upper()
    q = (search or "").strip().lower()
    seen_docs = set()
    items = []
    active_count = 0
    cancelled_count = 0
    total_active_amt = 0.0

    for r in rows:
        yar_v, cmp_c, brn_c, dno = i(r[0]), s(r[1]), s(r[2]), i(r[3])
        doc_key = (yar_v, cmp_c, brn_c, dno)
        if doc_key in seen_docs:
            continue
        seen_docs.add(doc_key)
        cno = s(r[5])
        cust_info = resolve_cust(cno, brn_c)
        cname = cust_info.get("name") or f"ลูกค้า ({cno})"
        cheque_no = s(r[10])
        nar = s(r[12])
        if q:
            hay = f"{dno:06d} {dno} {cno} {cname} {cheque_no} {nar}".lower()
            if q not in hay:
                continue
        sts = s(r[13])
        rdc_v = s(r[14])
        idt_v = i(r[4])
        is_cancelled = sts == "I"
        can_edit = (not is_cancelled) and (rdc_v != "999") and (not lock_ymd or idt_v >= lock_ymd)
        can_cancel = can_edit and (cmp_c == "88")
        if act_flt == "EDITABLE" and not can_edit:
            continue
        if act_flt == "VIEW_ONLY" and can_edit:
            continue
        amt = f(r[6])
        if is_cancelled:
            cancelled_count += 1
        else:
            active_count += 1
            total_active_amt += amt
        pm = s(r[7])
        bk = s(r[9])
        items.append({
            "yar": i(r[0]),
            "company_code": cmp_c,
            "branch_code": brn_c,
            "department": s(r[16]),
            "doc_no": dno,
            "doc_no_fmt": fmt_doc(dno),
            "receipt_date": fmt_ymd(idt_v),
            "customer_code": cno,
            "customer_name": cname,
            "amount": amt,
            "payment_method": pm,
            "payment_method_label": PAYMENT_METHODS.get(pm, pm or "-"),
            "pay_in_type": s(r[8]),
            "bank_code": bk,
            "bank_name": bk_map.get(bk, {}).get("tnm", bk),
            "cheque_no": cheque_no,
            "cheque_due_date": fmt_ymd(r[11]),
            "notes": nar,
            "status_raw": sts or "A",
            "is_cancelled": is_cancelled,
            "status_label": "ยกเลิก" if is_cancelled else "ปกติ",
            "status_text": "ยกเลิก" if is_cancelled else "ปกติ",
            "can_edit": can_edit,
            "can_cancel": can_cancel,
        })

    total = len(items)
    sliced = items[offset: offset + limit]
    return {
        "items": sliced,
        "total": total,
        "total_amount": round(total_active_amt, 2),
        "active_count": active_count,
        "cancelled_count": cancelled_count,
    }


def get_open_receivables(
    db: Session,
    *,
    company_code: str = "88",
    branch_code: str = "00",
    customer_code: str = "",
    seq: str = "ALL",
) -> Dict[str, Any]:
    """SCRDA01/SCRN03: BIKAM4 PRCAM4<>'P' BALAM4>0 (RGM260: CMP 88/99; RGM261: CMP 99; SEQ 0/1/2/3)."""
    cmp_cond = (
        'TRIM(COALESCE(a."CMPAM4", \'\')) IN (\'99\', \'88\')'
        if company_code.strip() == "88"
        else 'TRIM(COALESCE(a."CMPAM4", \'\')) = :cmp'
    )
    seq_t = (seq or "ALL").strip().upper()
    conds = [
        cmp_cond,
        'COALESCE(TRIM(a."PRCAM4"), \'\') != \'P\'',
        'COALESCE(a."BALAM4", 0) > 0',
        'COALESCE(TRIM(a."STSAM4"), \'\') != \'I\'',
    ]
    params: Dict[str, Any] = {"cmp": company_code.strip()}
    if seq_t in ("0", "1", "2", "3"):
        conds.append('a."SEQAM4" = :seq_num')
        params["seq_num"] = int(seq_t)
    else:
        conds.append('a."SEQAM4" IN (0, 1, 2, 3)')
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM(COALESCE(a."BRNAM4", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if customer_code and customer_code.strip():
        conds.append('TRIM(COALESCE(a."CNOAM4", \'\')) = :cno')
        params["cno"] = customer_code.strip()

    rows = db.execute(text(f"""
        SELECT a."YARAM4", TRIM(a."CMPAM4"), TRIM(a."BRNAM4"), TRIM(a."DCDAM4"),
               a."DNOAM4", a."ORDAM4", a."SEQAM4", a."IDTAM4", TRIM(COALESCE(a."CNOAM4", '')),
               TRIM(COALESCE(a."DEPAM4", '01')), COALESCE(a."AMTAM4", 0), COALESCE(a."BALAM4", 0),
               TRIM(COALESCE(a."SERAM4", '')), TRIM(COALESCE(o."PRDOM5", '')),
               TRIM(COALESCE(o."COLOM5", '')), TRIM(COALESCE(o."STYOM5", '')),
               TRIM(COALESCE(o."SEROM5", '')), TRIM(COALESCE(o."STPOM5", '')),
               COALESCE(o."DWTOM5", 0)
        FROM iszdta."BIKAM4" a
        LEFT JOIN iszdta."BIKOM5" o
          ON o."YAROM5" = a."YARAM4" AND TRIM(o."CMPOM5") = '99'
         AND TRIM(o."BRNOM5") = TRIM(a."BRNAM4") AND TRIM(o."DCDOM5") = TRIM(a."DCDAM4")
         AND o."ORDOM5" = a."ORDAM4" AND COALESCE(o."SEQOM5", 0) = 0
        WHERE {" AND ".join(conds)}
        ORDER BY a."YARAM4" DESC, a."IDTAM4" DESC, a."DNOAM4" DESC
        LIMIT 200
    """), params).fetchall()

    resolve_cust = load_customer_cache(db)
    prod_map = load_product_map(db)
    items = []
    for r in rows:
        cno = s(r[8])
        brn = s(r[2])
        prd = s(r[13])
        items.append({
            "ref_year": i(r[0]),
            "company_code": s(r[1]),
            "branch_code": brn,
            "ref_dcd": s(r[3]),
            "ref_doc_no": i(r[4]),
            "order_no": i(r[5]),
            "ref_seq": i(r[6]),
            "ref_date": fmt_ymd(r[7]),
            "customer_code": cno,
            "customer_name": resolve_cust(cno, brn).get("name", cno),
            "department": s(r[9]) or "01",
            "amount": f(r[10]),
            "balance": f(r[11]),
            "model_code": prd,
            "model_name": prod_map.get(prd, prd),
            "color": s(r[14]),
            "engine_no": s(r[15]),
            "chassis_no": s(r[16]) or s(r[12]),
            "sale_type": s(r[17]),
            "down_payment_limit": f(r[18]),
        })
    return {"items": items, "total": len(items)}


def search_gl_accounts(db: Session, company_code: str = "88", q: str = "", limit: int = 50) -> Dict[str, Any]:
    conds = [
        'TRIM(COALESCE("STSAC1", \'\')) != \'I\'',
        'TRIM("CMPAC1") = :cmp',
        'TRIM(COALESCE("ATPAC1", \'\')) != \'\'',
        'TRIM(COALESCE("ARNAC1", \'\')) != \'\'',
    ]
    params: Dict[str, Any] = {"cmp": company_code.strip() or "88", "limit": limit}
    acc_cond = build_account_search_condition(q, params)
    if acc_cond:
        conds.append(acc_cond)
    rows = db.execute(text(f"""
        SELECT DISTINCT
            TRIM(COALESCE("AGPAC1", ''))||TRIM(COALESCE("ASGAC1", ''))||TRIM(COALESCE("ATPAC1", ''))||TRIM(COALESCE("ARNAC1", '')) AS code,
            TRIM(COALESCE("TNMAC1", '')) AS name
        FROM iszdta."GSKAC1"
        WHERE {" AND ".join(conds)}
        ORDER BY code ASC
        LIMIT :limit
    """), params).fetchall()
    return {"items": [{"acct_code": s(r[0]), "acct_name": s(r[1])} for r in rows if s(r[0])], "total": len([r for r in rows if s(r[0])])}


def _build_crm221_header_extras(
    db: Session, cmp_c: str, brn_c: str, brn_name: str, cno: str, ref_rows: List[Any]
) -> Dict[str, Any]:
    addr1, addr2, addr3, tax_id = "", "", "", ""
    reg_addr1, reg_addr2, reg_addr3, cust_branch_label = "", "", "", ""
    if cno.startswith("1") and len(cno) > 1 and cno[1:].isdigit():
        epn = int(cno[1:])
        m = db.execute(text("""
            SELECT TRIM(COALESCE("DA1MAS", '')), TRIM(COALESCE("DA2MAS", '')), TRIM(COALESCE("DZPMAS", '')),
                   TRIM(COALESCE("DTLMAS", '')), TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", '')),
                   TRIM(COALESCE("PHNMAS", '')), TRIM(COALESCE("RA1MAS", '')), TRIM(COALESCE("RA2MAS", '')),
                   TRIM(COALESCE("RZPMAS", '')), TRIM(COALESCE("RTLMAS", ''))
            FROM iszdta."BIKMAS"
            WHERE TRIM("DIVMAS") = :brn AND TRIM("ETYMAS") = '1' AND "EPNMAS" = :epn
            LIMIT 1
        """), {"brn": brn_c, "epn": epn}).fetchone()
        if m:
            addr1 = s(m[0]) or s(m[4])
            addr2 = f"{s(m[1]) or s(m[5])} {s(m[2])}".strip()
            tel = s(m[3]) or s(m[6])
            addr3 = f"โทร. {tel}" if tel else ""
            reg_addr1 = s(m[7])
            reg_addr2 = f"{s(m[8])} {s(m[9])}".strip()
            reg_addr3 = f"โทร. {s(m[10])}" if s(m[10]) else ""
        tax_id = s(db.execute(text("""
            SELECT TRIM(COALESCE("CDNECI", '')) FROM iszdta."BIKECI"
            WHERE TRIM("CMPECI") = :cmp AND TRIM("DIVECI") = :brn AND TRIM("ETYECI") = '1'
              AND "EPNECI" = :epn AND TRIM("CDCECI") = '001' LIMIT 1
        """), {"cmp": cmp_c, "brn": brn_c, "epn": epn}).scalar())
    else:
        cmx = db.execute(text("""
            SELECT TRIM(COALESCE("TNMCMX", '')), TRIM(COALESCE("TA1CMX", '')),
                   TRIM(COALESCE("TA2CMX", '')), TRIM(COALESCE("TELCMX", ''))
            FROM iszdta."BIKCMX" WHERE TRIM("CNOCMX") = :cno LIMIT 1
        """), {"cno": cno}).fetchone()
        if cmx:
            addr1, addr2 = s(cmx[0]) or s(cmx[1]), s(cmx[1]) if s(cmx[0]) else s(cmx[2])
            addr3 = f"{s(cmx[2]) if s(cmx[0]) else ''} {f'โทร. {s(cmx[3])}' if s(cmx[3]) else ''}".strip()
        else:
            cm1 = db.execute(text('SELECT TRIM(COALESCE("TA1CM1",\'\')), TRIM(COALESCE("TA2CM1",\'\')) FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1")=:cno LIMIT 1'), {"cno": cno}).fetchone()
            if cm1:
                addr1, addr2 = s(cm1[0]), s(cm1[1])
        reg_addr1, reg_addr2, reg_addr3 = addr1, addr2, addr3
        am3 = db.execute(text("""
            SELECT TRIM(COALESCE("DTLAM3",'')), "CRLAM3", TRIM(COALESCE("AMPAM3",'')), COALESCE("BFIAM3", 0)
            FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3")=:cno
            ORDER BY CASE WHEN TRIM("ACCAM3")='0000' THEN 0 ELSE 1 END ASC LIMIT 1
        """), {"cno": cno}).fetchone()
        if am3:
            if s(am3[0]) or i(am3[1]) > 0:
                raw_tid = f"{s(am3[0])}{i(am3[1]) if i(am3[1]) > 0 else ''}".strip()
                tax_id = "" if raw_tid == "00000000" else raw_tid
            if s(am3[2]):
                bfi = i(am3[3])
                if bfi > 0:
                    cust_branch_label = f"สาขาที่ {bfi:05d}"
                else:
                    cq_nm = s(db.execute(text("""
                        SELECT TRIM(COALESCE("TNMCDE",'')) FROM iszdta."BIKCDE"
                        WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='CQ' AND TRIM("CNOCDE")=:amp LIMIT 1
                    """), {"amp": s(am3[2])}).scalar())
                    cust_branch_label = cq_nm

    model_name, chassis_no, engine_no, contract_no, reg_plate = "", "", "", "", ""
    for d in ref_rows:
        rdn = i(d[1])
        rdt_n = i(d[3])
        if rdn > 0:
            om5 = db.execute(text("""
                SELECT TRIM(COALESCE("SEROM5", '')), TRIM(COALESCE("STYOM5", '')),
                       TRIM(COALESCE("PRDOM5", '')), TRIM(COALESCE("CN1OM5", ''))
                FROM iszdta."BIKOM5"
                WHERE TRIM("BRNOM5") = :brn AND "ORDOM5" = :ord AND "SEQOM5" = 0
                ORDER BY CASE WHEN "YAROM5" = :ryar THEN 0 ELSE 1 END ASC
                LIMIT 1
            """), {"brn": brn_c, "ord": rdn, "ryar": rdt_n // 10000 if rdt_n > 0 else 0}).fetchone()
            if om5:
                chassis_no, engine_no, prd, contract_no = s(om5[0]), s(om5[1]), s(om5[2]), s(om5[3])
                model_name = s(db.execute(text('SELECT TRIM(COALESCE("TN1PM1",\'\')) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:p LIMIT 1'), {"p": prd}).scalar()) or prd
                if chassis_no:
                    am7_r = db.execute(text("""
                        SELECT TRIM(COALESCE("RNOAM7", '')) FROM iszdta."BIKAM7"
                        WHERE TRIM("BRNAM7") = :brn AND TRIM("SERAM7") = :ser
                          AND COALESCE(TRIM("STSAM7"), '') != 'I'
                        ORDER BY "IDTAM7" DESC LIMIT 1
                    """), {"brn": brn_c, "ser": chassis_no}).scalar()
                    reg_plate = s(am7_r)
                break
            ot = db.execute(text("""
                SELECT TRIM(COALESCE("SEROT5", '')), TRIM(COALESCE("STYOT5", '')), TRIM(COALESCE("PRDOT5", ''))
                FROM iszdta."BIKOT5"
                WHERE TRIM("BRNOT5") = :brn AND "ORDOT5" = :ord LIMIT 1
            """), {"brn": brn_c, "ord": rdn}).fetchone()
            if ot:
                chassis_no, engine_no, prd = s(ot[0]), s(ot[1]), s(ot[2])
                model_name = s(db.execute(text('SELECT TRIM(COALESCE("TN1PM1",\'\')) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:p LIMIT 1'), {"p": prd}).scalar()) or prd
                break
    first_typ = s(ref_rows[0][6]) if ref_rows else ""
    ind24 = first_typ in ("01", "25", "26", "28", "29", "30", "32")
    ind25 = (not ind24) and (first_typ == "31")
    if ind25:
        doc_title = "ใบเสร็จรับเงิน"
    elif ind24:
        doc_title = "ใบเสร็จรับเงิน / ใบกำกับภาษี"
    elif brn_c == "01":
        doc_title = "ใบรับเงินแทน ออกโดย สาขา 00001"
    elif brn_c == "02":
        doc_title = "ใบรับเงินแทน ออกโดย สาขา 00002"
    else:
        doc_title = "ใบรับเงินแทน"
    tax_branch_note = ""
    if ind24 or ind25:
        sub_brn = "สาขา 00001" if brn_c == "01" else (brn_name or f"สาขา {brn_c}")
        tax_branch_note = f"สาขาที่ออกใบกำกับภาษี คือ {sub_brn}"

    crm222_bank_ref = ""
    if ref_rows:
        f_rdc, f_rdn, f_rdt = s(ref_rows[0][0]), i(ref_rows[0][1]), i(ref_rows[0][3])
        am5_r = db.execute(text("""
            SELECT TRIM(COALESCE("BNKAM5",'')), TRIM(COALESCE("NTEAM5",'')), TRIM(COALESCE("SERAM5",''))
            FROM iszdta."BIKAM5"
            WHERE TRIM("CMPAM5")=:cmp AND TRIM("BRNAM5")=:brn AND TRIM("CNOAM5")=:cno
              AND TRIM("RDCAM5")=:rdc AND TRIM("RDNAM5")=:rdn AND "RDTAM5"=:rdt
            ORDER BY "SEQAM5" ASC LIMIT 1
        """), {"cmp": cmp_c, "brn": brn_c, "cno": cno, "rdc": f_rdc, "rdn": str(f_rdn), "rdt": f_rdt}).fetchone()
        if am5_r and (s(am5_r[0]) or s(am5_r[1])):
            crm222_bank_ref = f"{s(am5_r[0])}/{s(am5_r[1])}{s(am5_r[2])}".strip("/")

    return {
        "addr1": addr1, "addr2": addr2, "addr3": addr3, "tax_id": tax_id,
        "reg_addr1": reg_addr1, "reg_addr2": reg_addr2, "reg_addr3": reg_addr3,
        "cust_branch_label": cust_branch_label,
        "crm221_doc_title": doc_title, "crm221_tax_branch_note": tax_branch_note,
        "hide_note": first_typ == "31", "crm222_bank_ref": crm222_bank_ref,
        "model_name": model_name, "chassis_no": chassis_no, "engine_no": engine_no,
        "contract_no": contract_no, "reg_plate": reg_plate,
    }


def get_rgm260_receipt_detail(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int) -> Dict[str, Any]:
    hdr = db.execute(text("""
        SELECT "YARRT4", TRIM("CMPRT4"), TRIM("BRNRT4"), "DNORT4", "IDTRT4",
               TRIM(COALESCE("CNORT4", '')), COALESCE("AMTRT4", 0),
               TRIM(COALESCE("NTYRT4", '')), TRIM(COALESCE("PINRT4", '')),
               TRIM(COALESCE("BAKRT4", '')), TRIM(COALESCE("NOTRT4", '')),
               "DDTRT4", TRIM(COALESCE("REFRT4", '')), TRIM(COALESCE("NARRT4", '')),
               TRIM(COALESCE("STSRT4", '')), TRIM(COALESCE("RDCRT4", ''))
        FROM iszdta."BIKRT4"
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND TRIM("DCDRT4") = '176' AND "DNORT4" = :dno
        ORDER BY CASE WHEN COALESCE(TRIM("STSRT4"), '') != 'I' THEN 0 ELSE 1 END ASC
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchone()
    if not hdr:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลใบรับเงินแทนทะเบียน")

    sts_cond = 'AND COALESCE(TRIM("STSRT4"), \'\') != \'I\'' if s(hdr[14]) != "I" else 'AND TRIM(COALESCE("STSRT4", \'\')) = \'I\''
    det_rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("RDCRT4", '')), "RDNRT4", "RSQRT4", "RDTRT4",
               TRIM(COALESCE("DEPRT4", '01')), TRIM(COALESCE("PTPRT4", 'C')),
               TRIM(COALESCE("TYPRT4", '')), COALESCE("AMTRT4", 0),
               TRIM(COALESCE("CPSRT4", '')), TRIM(COALESCE("STSRT4", '')), "SEQRT4"
        FROM iszdta."BIKRT4"
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND TRIM("DCDRT4") = '171' AND "DNORT4" = :dno {sts_cond}
        ORDER BY "SEQRT4" ASC
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchall()

    gl_rows = db.execute(text("""
        SELECT "SEQGT1", TRIM(COALESCE("PFXGT1", '')),
               TRIM("AGPGT1")||TRIM("ASGGT1")||TRIM("ATPGT1")||TRIM("ARNGT1") AS acct,
               TRIM(COALESCE("DCRGT1", 'D')), COALESCE("AMTGT1", 0),
               TRIM(COALESCE("NARGT1", '')), TRIM(COALESCE("CHQGT1", '')),
               TRIM(COALESCE("STSGT1", 'A')), TRIM(COALESCE("LNKGT1", 'N'))
        FROM iszdta."GSKGT1"
        WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
          AND TRIM("DCDGT1") = '421' AND "DNOGT1" = :dno AND COALESCE(TRIM("STSGT1"), '') != 'I'
        ORDER BY "SEQGT1" ASC
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchall()

    pv2_rows = db.execute(text("""
        SELECT TRIM(COALESCE("WTHPV2", '')), TRIM(COALESCE("TNMPV2", '')),
               TRIM(COALESCE("TAXPV2", '')), COALESCE("AMTPV2", 0),
               COALESCE("VAMPV2", 0), TRIM(COALESCE("RDCPV2", '')), "RDNPV2",
               TRIM(COALESCE("TA1PV2", '')), TRIM(COALESCE("TA2PV2", '')),
               TRIM(COALESCE("TPIPV2", '')), "TDTPV2", "SEQPV2"
        FROM iszdta."BIKPV2"
        WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn
          AND TRIM("DCDPV2") = '421' AND "DNOPV2" = :dno AND COALESCE(TRIM("STSPV2"), '') != 'I'
        ORDER BY "SEQPV2" ASC
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchall()

    tr_map = load_bikcde_full_map(db, "TR")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_map(db, "BK")
    bn_map = load_bikcde_map(db, "BN")
    cm_map = load_bikcde_map(db, "CM")
    resolve_cust = load_customer_cache(db)

    cno = s(hdr[5])
    cust_info = resolve_cust(cno, brn_c)
    brn_nm = bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c)
    extras = _build_crm221_header_extras(db, cmp_c, brn_c, brn_nm, cno, det_rows)
    allocations = []
    crm221_total = 0.0
    for r in det_rows:
        typ = s(r[6])
        cps = s(r[8])
        amt = f(r[7])
        is_cpn = cps == "CPN"
        if not is_cpn or typ in ("25", "28", "29", "30", "31", "32"):
            crm221_total += amt
        else:
            crm221_total -= amt
        vat_split = (typ in VAT_SPLIT_TYPES) or (yar >= 23 and typ == "01")
        net_amt = round(amt / 1.07, 2) if vat_split else amt
        vat_amt = round(amt - net_amt, 2) if vat_split else 0.0
        show_paren = is_cpn and (not vat_split) and (typ != "31")
        allocations.append({
            "seq": i(r[10]),
            "department": s(r[4]),
            "department_name": dp_map.get(s(r[4]), {}).get("tnm", s(r[4])),
            "ref_dcd": s(r[0]),
            "ref_doc_no": i(r[1]),
            "ref_seq": i(r[2]),
            "ref_date": fmt_ymd(r[3]),
            "is_advance": s(r[5]) == "A" or i(r[1]) == 0,
            "receipt_type": typ,
            "receipt_type_name": tr_map.get(typ, {}).get("tnm", typ),
            "is_cpn": is_cpn,
            "show_paren": show_paren,
            "amount": amt,
            "net_amount": net_amt,
            "vat_amount": vat_amt,
            "has_vat_split": vat_split,
        })

    accts = {
        s(r[0]): s(r[1])
        for r in db.execute(
            text('SELECT TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1"), TRIM(COALESCE("TNMAC1", \'\')) FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp'),
            {"cmp": cmp_c},
        ).fetchall()
    }
    pt_map = load_bikcde_map(db, "PT")
    cm3 = db.execute(text("""
        SELECT TRIM(COALESCE("TNMCM3",'')), TRIM(COALESCE("TA1CM3",'')),
               TRIM(COALESCE("TA2CM3",'')), TRIM(COALESCE("TIDCM3",''))
        FROM iszdta."BIKCM3"
        WHERE TRIM("CMPCM3")=:cmp AND TRIM("BRNCM3")=:brn LIMIT 1
    """), {"cmp": cmp_c, "brn": brn_c}).fetchone()
    cmp_tax_id = s(cm3[3]) if cm3 else ""
    cmp_addr = f"{s(cm3[1])} {s(cm3[2])}".strip() if cm3 else ""

    gl_lines = [
        {
            "seq": i(r[0]), "prefix": s(r[1]), "acct_code": s(r[2]),
            "acct_name": accts.get(s(r[2]), ""), "dcr": s(r[3]),
            "amount": f(r[4]), "narration": s(r[5]), "cheque_no": s(r[6]),
            "sts": s(r[7]) or "A", "link": s(r[8]) or "N",
        }
        for r in gl_rows
    ]
    wht_certs = [
        {
            "form_type": "ภ.ง.ด.3" if s(r[0]) == "A" else ("ภ.ง.ด.53" if s(r[0]) == "B" else "ภ.ง.ด.1"),
            "payee_name": s(r[1]), "tax_id": s(r[2]), "base_amount": f(r[3]),
            "wht_amount": f(r[4]), "cert_dcd": s(r[5]), "cert_no": fmt_doc(r[6]),
            "cert_no_full": f"{yar:02d}-{i(r[6]):06d}" if i(r[6]) > 0 else "",
            "payee_addr1": s(r[7]), "payee_addr2": s(r[8]),
            "income_type": s(r[9]) or "15",
            "income_type_name": pt_map.get(s(r[9]) or "15", {}).get("tnm", "ค่าส่งเสริมการขาย / ค่าบริการ"),
            "doc_date": fmt_ymd(r[10]),
            "thai_baht": number_to_thai_baht(f(r[4])),
            "base_thai_baht": number_to_thai_baht(f(r[3])),
            "company_tax_id": cmp_tax_id,
            "company_addr": cmp_addr,
            "customer_name": cust_info.get("name", cno),
        }
        for r in pv2_rows
    ]

    idt_num = i(hdr[4])
    mm = (idt_num // 100) % 100
    period_mmyy = f"{mm:02d}/{yar:02d}" if mm > 0 else f"01/{yar:02d}"
    pm = s(hdr[7])
    bk = s(hdr[9])
    is_cancelled = s(hdr[14]) == "I"
    lock_ymd, _ = get_lock_date_ymd(db, "421")
    can_edit = (not is_cancelled) and (s(hdr[15]) != "999") and (not lock_ymd or idt_num >= lock_ymd)
    can_cancel = can_edit and (cmp_c == "88")
    return {
        "yar": yar,
        "company_code": cmp_c,
        "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
        "branch_code": brn_c,
        "branch_name": brn_nm,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "doc_prefix": BRANCH_PREFIX.get(brn_c, f"{brn_c}-"),
        "receipt_date": fmt_ymd(idt_num),
        "period_mmyy": period_mmyy,
        "customer_type": "1" if cno.startswith("1") else "2",
        "customer_code": cno,
        "customer_name": cust_info.get("name", cno),
        "amount": f(hdr[6]),
        "payment_method": pm,
        "payment_method_label": PAYMENT_METHODS.get(pm, pm),
        "pay_in_type": s(hdr[8]),
        "bank_code": bk,
        "bank_name": bk_map.get(bk, {}).get("tnm", bk),
        "cheque_no": s(hdr[10]),
        "cheque_due_date": fmt_ymd(hdr[11]),
        "ref_transfer_no": s(hdr[12]),
        "notes": s(hdr[13]),
        "is_cancelled": is_cancelled,
        "status_label": "ยกเลิก" if is_cancelled else "ปกติ",
        "status_text": "ยกเลิก" if is_cancelled else "ปกติ",
        "can_edit": can_edit,
        "can_cancel": can_cancel,
        "thai_baht": number_to_thai_baht(crm221_total),
        "crm221_total": round(crm221_total, 2),
        "print_extras": extras,
        "allocations": allocations,
        "gl_lines": gl_lines,
        "wht_certs": wht_certs,
    }


def _get_order_tn1_prefix(db: Session, brn_c: str, rdn: int, rdt_num: int) -> str:
    if rdn <= 0:
        return ""
    ryar = rdt_num // 10000 if rdt_num > 0 else 0
    prd = s(db.execute(text("""
        SELECT TRIM(COALESCE("PRDOM5", '')) FROM iszdta."BIKOM5"
        WHERE TRIM("BRNOM5") = :brn AND "ORDOM5" = :ord AND "SEQOM5" = 0
        ORDER BY CASE WHEN "YAROM5" = :ryar THEN 0 ELSE 1 END ASC LIMIT 1
    """), {"brn": brn_c, "ord": rdn, "ryar": ryar}).scalar())
    if not prd:
        return ""
    return s(db.execute(text('SELECT TRIM(COALESCE("TN1PM1",\'\')) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:p LIMIT 1'), {"p": prd}).scalar()).upper()[:1]


def _build_default_gl_lines(
    db: Session,
    *,
    cmp_c: str,
    brn_c: str,
    bank_code: str,
    cno: str,
    amount: float,
    cheque_no: str,
    narration: str,
    allocations: List[Rgm260AllocationItem],
) -> List[Rgm260GlLineItem]:
    bk_map = load_bikcde_full_map(db, "BK")
    tr_map = load_bikcde_full_map(db, "TR")
    bank_acct = format_gl_acct_6(bk_map.get(bank_code, {}).get("va1")) or "020210"
    bank_pfx = "0000" if bank_code in ("RB0", "RK0", "RP0") else f"{brn_c}00"
    lines: List[Rgm260GlLineItem] = [
        Rgm260GlLineItem(
            prefix=bank_pfx, acct_code=bank_acct, dcr="D",
            amount=round(amount, 2), narration=narration[:60], cheque_no=cheque_no[:12],
        )
    ]
    net_alloc = 0.0
    last_dep = "01"
    for a in allocations:
        typ_c = a.receipt_type.strip()
        if typ_c == "97":
            continue
        tr = tr_map.get(typ_c, {})
        acct = format_gl_acct_6(tr.get("va1")) or "582000"
        is_cpn = tr.get("abb") == "CPN"
        dep = (a.department or "01").strip()[:2].zfill(2)
        if not a.is_advance and a.ref_doc_no > 0:
            rdt_n = parse_dmy_to_ymd_greg(a.ref_date) or 0
            if _get_order_tn1_prefix(db, brn_c, a.ref_doc_no, rdt_n) in ("G", "F", "N"):
                dep = "04"
        last_dep = dep
        lines.append(Rgm260GlLineItem(
            prefix=f"{brn_c}{dep}", acct_code=acct,
            dcr="D" if is_cpn else "C", amount=round(a.amount, 2),
            narration=narration[:60], cheque_no=cheque_no[:12],
        ))
        net_alloc += (-a.amount if is_cpn else a.amount)
        if typ_c in WHT_TYPES:
            wht = round(a.amount * 0.03, 2)
            if wht > 0:
                dr_acct = bank_acct if typ_c in WHT_BANK_TYPES else "931450"
                cr_acct = "580200" if cno.startswith("1") else "580300"
                lines.append(Rgm260GlLineItem(prefix=f"{brn_c}{dep}", acct_code=dr_acct, dcr="D", amount=wht, narration=narration[:60]))
                lines.append(Rgm260GlLineItem(prefix=f"{brn_c}{dep}", acct_code=cr_acct, dcr="C", amount=wht, narration=narration[:60]))

    diff = round(amount - net_alloc, 2)
    if abs(diff) >= 0.01:
        if diff > 0:
            over_acct = format_gl_acct_6(tr_map.get("90", {}).get("va1")) or "860800"
            lines.append(Rgm260GlLineItem(prefix=f"{brn_c}{last_dep}", acct_code=over_acct, dcr="C", amount=diff, narration="เงินรับเกิน"))
        else:
            under_acct = format_gl_acct_6(tr_map.get("91", {}).get("va1")) or "960800"
            lines.append(Rgm260GlLineItem(prefix=f"{brn_c}{last_dep}", acct_code=under_acct, dcr="D", amount=abs(diff), narration="เงินรับขาด"))
    return lines


def preview_rgm260_gl(db: Session, req: Rgm260SaveRequest) -> Dict[str, Any]:
    bank = req.bank_code.strip() or (CASH_BANK_BY_BRANCH.get(req.branch_code.strip(), "SB0") if req.payment_method == "1" else "SCS")
    nar = (req.notes or "").strip() or f"รับเงินค่าทะเบียน {req.customer_code.strip()}"
    lines = _build_default_gl_lines(
        db, cmp_c=req.company_code, brn_c=req.branch_code, bank_code=bank,
        cno=req.customer_code.strip(), amount=req.amount, cheque_no=req.cheque_no,
        narration=nar, allocations=req.allocations,
    )
    accts = {
        s(r[0]): s(r[1])
        for r in db.execute(
            text('SELECT TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1"), TRIM(COALESCE("TNMAC1", \'\')) FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp'),
            {"cmp": req.company_code.strip()},
        ).fetchall()
    }
    return {
        "lines": [
            {**ln.model_dump(), "acct_name": accts.get(ln.acct_code, "")}
            for ln in lines
        ],
        "total_debit": round(sum(ln.amount for ln in lines if ln.dcr == "D"), 2),
        "total_credit": round(sum(ln.amount for ln in lines if ln.dcr == "C"), 2),
    }


def _reverse_old_receipt(
    db: Session, yar: int, cmp_c: str, brn_c: str, dno: int
) -> Tuple[List[Tuple[str, int]], Dict[Tuple[int, str, int, int], float]]:
    """RTNOLD: reverse BIKAM5 (171/175), BIKAM4, BIKAM1 (175), BIKPV2, GSKGT1, GSKGMM, BIKRT4.
    Returns (ordered old_pv2_certs list, reversed_am4_map).
    """
    old_lines = db.execute(text("""
        SELECT TRIM(COALESCE("DCDRT4", '')), TRIM(COALESCE("RDCRT4", '')), "RDNRT4", "RSQRT4",
               "RDTRT4", COALESCE("AMTRT4", 0), TRIM(COALESCE("CPSRT4", '')), TRIM(COALESCE("PTPRT4", ''))
        FROM iszdta."BIKRT4"
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND TRIM("DCDRT4") IN ('171', '176') AND "DNORT4" = :dno AND COALESCE(TRIM("STSRT4"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    if not old_lines:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารเดิมที่ต้องการแก้ไข")
    if any(s(row[1]) == "999" for row in old_lines):
        raise HTTPException(status_code=400, detail="เอกสารนี้อ้างอิงรายการพิเศษ (999) ไม่สามารถแก้ไขได้")

    old_pv2_rows = db.execute(text("""
        SELECT "SEQPV2", TRIM(COALESCE("RDCPV2", '')), "RDNPV2"
        FROM iszdta."BIKPV2"
        WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn
          AND TRIM("DCDPV2") = '421' AND "DNOPV2" = :dno AND COALESCE(TRIM("STSPV2"), '') != 'I'
        ORDER BY "SEQPV2" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    old_pv2_certs = [(s(r[1]), i(r[2])) for r in old_pv2_rows if i(r[2]) > 0]
    reversed_am4: Dict[Tuple[int, str, int, int], float] = {}
    am4_cmp_sql = 'TRIM("CMPAM4") = \'99\'' if cmp_c == "99" else 'TRIM("CMPAM4") IN (\'99\', :cmp)'

    for row in old_lines:
        dcd, rdc, rdn, rsq, rdt, amt, cps, ptp = s(row[0]), s(row[1]), i(row[2]), i(row[3]), i(row[4]), f(row[5]), s(row[6]), s(row[7])
        if dcd == "171" and rdn > 0 and ptp != "A" and cps != "CPN":
            ref_yar = rdt // 10000 if rdt > 0 else yar
            db.execute(text(f"""
                UPDATE iszdta."BIKAM4"
                SET "BALAM4" = COALESCE("BALAM4", 0) + :amt,
                    "BCYAM4" = COALESCE("BALAM4", 0) + :amt,
                    "PRCAM4" = 'U'
                WHERE "YARAM4" = :ref_yar
                  AND {am4_cmp_sql} AND TRIM("BRNAM4") = :brn
                  AND TRIM("DCDAM4") = :rdc AND ("DNOAM4" = :rdn OR "ORDAM4" = :rdn) AND "SEQAM4" = :rsq
            """), {"amt": amt, "ref_yar": ref_yar, "cmp": cmp_c, "brn": brn_c, "rdc": rdc, "rdn": rdn, "rsq": rsq})
            key = (ref_yar, rdc, rdn, rsq)
            reversed_am4[key] = reversed_am4.get(key, 0.0) + amt

    for tbl, col_p in (("BIKAM5", "AM5"), ("BIKAM1", "AM1"), ("BIKRT4", "RT4")):
        dcd_cond = 'IN (\'171\', \'175\')' if tbl == "BIKAM5" else ('= \'175\' AND "SEQAM1" = 2' if tbl == "BIKAM1" else 'IN (\'171\', \'176\')')
        db.execute(text(f"""
            UPDATE iszdta."{tbl}" SET "STS{col_p}" = 'I'
            WHERE "YAR{col_p}" = :yar AND TRIM("CMP{col_p}") = :cmp AND TRIM("BRN{col_p}") = :brn
              AND TRIM("DCD{col_p}") {dcd_cond} AND TRIM("DNO{col_p}"::text) = :dno
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": str(dno)})

    for gl_tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
        db.execute(text(f"""
            DELETE FROM iszdta."{gl_tbl}"
            WHERE "YAR{sfx}" = :yar AND TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
              AND TRIM("DCD{sfx}") = '421' AND "DNO{sfx}" = :dno
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    db.execute(text("""
        DELETE FROM iszdta."BIKPV2"
        WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn
          AND TRIM("DCDPV2") = '421' AND "DNOPV2" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})
    return old_pv2_certs, reversed_am4


def save_rgm260_receipt(db: Session, req: Rgm260SaveRequest) -> Dict[str, Any]:
    cmp_c = req.company_code.strip()
    brn_c = req.branch_code.strip()
    cno = req.customer_code.strip()
    pm = req.payment_method.strip()
    if cmp_c not in ("88", "99"):
        raise HTTPException(status_code=400, detail="รหัสบริษัทต้องเป็น 88 หรือ 99 เท่านั้น")
    if not brn_c or f"{cmp_c}{brn_c}" not in load_bikcde_map(db, "BN"):
        raise HTTPException(status_code=400, detail="รหัสสาขาไม่ถูกต้อง")
    if pm not in PAYMENT_METHODS:
        raise HTTPException(status_code=400, detail="วิธีการรับเงินไม่ถูกต้อง (1=เงินสด, 2=โอน, 3=เช็ค, 4=บัตรเครดิต)")
    if req.amount <= 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินรับต้องมากกว่า 0")
    if not req.allocations:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการตัดยอดเงินรับแทนอย่างน้อย 1 รายการ")

    prd_mm, prd_yy = _parse_period_mmyy(req.period_mmyy)
    rcpt_ymd = parse_dmy_to_ymd_greg(req.receipt_date)
    if not rcpt_ymd or rcpt_ymd <= 0:
        raise HTTPException(status_code=400, detail="วันที่รับเงินไม่ถูกต้อง")
    rcpt_yy, rcpt_mm = rcpt_ymd // 10000, (rcpt_ymd // 100) % 100
    if rcpt_yy != prd_yy or rcpt_mm != prd_mm:
        raise HTTPException(status_code=400, detail="วันที่รับเงินไม่ตรงกับงวดบัญชีที่เลือก")
    lock_ymd, lock_disp = get_lock_date_ymd(db, "421")
    if lock_ymd and rcpt_ymd < lock_ymd:
        raise HTTPException(status_code=400, detail=f"ไม่สามารถบันทึกย้อนหลังก่อนวันที่ปิดงวด ({lock_disp}) ได้")

    cust_info = load_customer_cache(db)(cno, brn_c)
    if not cno or not cust_info.get("name"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสลูกค้าในระบบ")

    bk_map = load_bikcde_full_map(db, "BK")
    fallback_cash = CASH_BANK_BY_BRANCH.get(brn_c, "PTC")
    if fallback_cash not in bk_map:
        fallback_cash = "PTC" if "PTC" in bk_map else ""
    bank = req.bank_code.strip() or (fallback_cash if pm == "1" else "")
    if not bank or bank not in bk_map:
        raise HTTPException(status_code=400, detail="รหัสธนาคาร / บัญชีเงินสดไม่ถูกต้อง")

    pay_in = (req.pay_in_type or "").strip().upper()
    chq_no = (req.cheque_no or "").strip()
    chq_due = parse_dmy_to_ymd_greg(req.cheque_due_date) or 0
    if pm in ("1", "4") and (pay_in or chq_no or chq_due):
        raise HTTPException(status_code=400, detail="เงินสดหรือบัตรเครดิตต้องไม่กรอกข้อมูลเช็ค/ในเขต-ต่างจังหวัด")
    if pm in ("2", "3"):
        if pay_in not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาระบุประเภทในเขต (L) หรือต่างจังหวัด (U)")
        if not chq_no:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค / อ้างอิงการโอน")
        if chq_due <= 0:
            raise HTTPException(status_code=400, detail="วันที่เช็ค / วันครบกำหนดไม่ถูกต้อง")
        if not req.is_edit:
            dup = db.execute(text("""
                SELECT 1 FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("BNKAM1") = :bk AND TRIM("NTEAM1") = :chq
                  AND COALESCE(TRIM("STSAM1"), '') != 'I' LIMIT 1
            """), {"cmp": cmp_c, "brn": brn_c, "bk": bank, "chq": chq_no}).scalar()
            if dup:
                raise HTTPException(status_code=400, detail=f"เลขที่เช็ค {chq_no} ของธนาคาร {bank} ซ้ำในระบบแล้ว")

    tr_map = load_bikcde_full_map(db, "TR")
    dp_map = load_bikcde_map(db, "DP")
    for a in req.allocations:
        if a.amount <= 0:
            raise HTTPException(status_code=400, detail="ยอดเงินแต่ละรายการต้องมากกว่า 0")
        typ_c = a.receipt_type.strip()
        if typ_c in ("90", "91", "97", "98", "99"):
            raise HTTPException(status_code=400, detail=f"ไม่อนุญาตให้บันทึกรหัสประเภทเงินรับแทน {typ_c}")
        if typ_c not in tr_map:
            raise HTTPException(status_code=400, detail=f"ไม่พบประเภทเงินรับแทน {a.receipt_type}")
        if a.department.strip().zfill(2) not in dp_map:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {a.department}")
        is_cpn = tr_map[typ_c]["abb"] == "CPN"
        if not a.is_advance and a.ref_doc_no > 0:
            if a.ref_seq == 0 and typ_c not in ("01", "02") and not is_cpn:
                raise HTTPException(status_code=400, detail="ลำดับใบคำขอ 0 ต้องระบุประเภทเงินรับแทน 01, 02 หรือคูปองส่วนลดเท่านั้น")
            if a.ref_seq == 1 and typ_c != "03" and not is_cpn:
                raise HTTPException(status_code=400, detail="ลำดับใบคำขอ 1 ต้องระบุประเภทเงินรับแทน 03 หรือคูปองส่วนลดเท่านั้น")
            if a.ref_seq == 2 and typ_c != "04":
                raise HTTPException(status_code=400, detail="ลำดับใบคำขอ 2 (ค่าทะเบียน) ต้องระบุประเภทเงินรับแทน 04 เท่านั้น")
            if a.ref_seq == 3 and typ_c != "05":
                raise HTTPException(status_code=400, detail="ลำดับใบคำขอ 3 ต้องระบุประเภทเงินรับแทน 05 เท่านั้น")
        if cmp_c == "88" and abs(a.amount - req.amount) >= 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ระบบบริษัท 88 กำหนดให้จำนวนเงินตัดยอด ({a.amount:,.2f}) ต้องเท่ากับจำนวนเงินรับ ({req.amount:,.2f})",
            )

    notes = (req.notes or "").strip()
    if cmp_c == "88" and not notes:
        notes = f"รับเงินค่าทะเบียน {cust_info['name']}"[:60]

    gl_lines = req.gl_lines or _build_default_gl_lines(
        db, cmp_c=cmp_c, brn_c=brn_c, bank_code=bank, cno=cno,
        amount=req.amount, cheque_no=chq_no, narration=notes, allocations=req.allocations,
    )
    if req.gl_lines:
        valid_accts = {
            s(r[0]) for r in db.execute(
                text('SELECT TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1") FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp AND COALESCE(TRIM("STSAC1"), \'\') != \'I\''),
                {"cmp": cmp_c},
            ).fetchall()
        }
        valid_orgs = {
            s(r[0]) for r in db.execute(
                text('SELECT TRIM("DIVORG")||TRIM("DEPORG")||TRIM("SECORG") FROM iszdta."GSKORG" WHERE TRIM("CMPORG") = :cmp AND COALESCE(TRIM("STSORG"), \'\') != \'I\''),
                {"cmp": cmp_c},
            ).fetchall()
        }
        for gl in gl_lines:
            ac = (gl.acct_code or "").strip()
            px = (gl.prefix or "").strip()
            if ac not in valid_accts:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชี {ac} ในผังบัญชี")
            if px and valid_orgs and px not in valid_orgs and px[:4] not in {o[:4] for o in valid_orgs}:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสหน่วยงาน/แผนก {px} ในระบบ")

    active_gl = [ln for ln in gl_lines if (ln.sts or "A").strip().upper() != "I"]
    sum_dr = round(sum(ln.amount for ln in active_gl if ln.dcr.upper() == "D"), 2)
    sum_cr = round(sum(ln.amount for ln in active_gl if ln.dcr.upper() == "C"), 2)
    if abs(sum_dr - sum_cr) >= 0.01:
        raise HTTPException(status_code=400, detail=f"ยอดเดบิต ({sum_dr:,.2f}) ไม่เท่ากับเครดิต ({sum_cr:,.2f}) ไม่สามารถบันทึกได้")

    old_pv2_certs: List[Tuple[str, int]] = []
    reversed_am4: Dict[Tuple[int, str, int, int], float] = {}
    if req.is_edit:
        if not req.doc_no:
            raise HTTPException(status_code=400, detail="ไม่พบเลขที่เอกสารที่ต้องการแก้ไข")
        old_pv2_certs, reversed_am4 = _reverse_old_receipt(db, rcpt_yy, cmp_c, brn_c, req.doc_no)
        dno = int(req.doc_no)
    else:
        dno = next_biknb1_doc_no(db, rcpt_yy, cmp_c, brn_c, "421", rcpt_mm, commit_increment=True)

    am4_cmp_sql = 'TRIM("CMPAM4") = \'99\'' if cmp_c == "99" else 'TRIM("CMPAM4") IN (\'99\', :cmp)'
    for a in req.allocations:
        if not a.is_advance and a.ref_doc_no > 0 and tr_map[a.receipt_type.strip()]["abb"] != "CPN":
            rdt_n = parse_dmy_to_ymd_greg(a.ref_date) or 0
            ref_yar = a.ref_year if a.ref_year > 0 else (rdt_n // 10000 if rdt_n > 0 else rcpt_yy)
            rdc_c = (a.ref_dcd or "102").strip()
            am4_row = db.execute(text(f"""
                SELECT COALESCE("AMTAM4", 0), COALESCE("BALAM4", 0), TRIM(COALESCE("CMPAM4", '99'))
                FROM iszdta."BIKAM4"
                WHERE "YARAM4" = :ref_yar AND {am4_cmp_sql}
                  AND TRIM("BRNAM4") = :brn AND TRIM("DCDAM4") = :rdc
                  AND ("DNOAM4" = :rdn OR "ORDAM4" = :rdn) AND "SEQAM4" = :rsq LIMIT 1
            """), {"ref_yar": ref_yar, "cmp": cmp_c, "brn": brn_c, "rdc": rdc_c, "rdn": a.ref_doc_no, "rsq": a.ref_seq}).fetchone()
            if am4_row is not None:
                am4_amt, am4_bal, am4_cmp = f(am4_row[0]), f(am4_row[1]), s(am4_row[2])
                if a.amount > am4_bal + 0.01:
                    raise HTTPException(
                        status_code=400,
                        detail=f"ยอดตัดชำระ ({a.amount:,.2f}) เกินยอดคงเหลือ ({am4_bal:,.2f}) ของเอกสาร {a.ref_doc_no:06d}",
                    )
                if a.ref_seq == 0:
                    om5_r = db.execute(text("""
                        SELECT TRIM(COALESCE("STPOM5",'')), COALESCE("DWTOM5", 0)
                        FROM iszdta."BIKOM5"
                        WHERE "YAROM5"=:ref_yar AND TRIM("CMPOM5")=:acmp AND TRIM("BRNOM5")=:brn
                          AND TRIM("DCDOM5")='102' AND "ORDOM5"=:rdn AND COALESCE("SEQOM5", 0)=0 LIMIT 1
                    """), {"ref_yar": ref_yar, "acmp": am4_cmp, "brn": brn_c, "rdn": a.ref_doc_no}).fetchone()
                    if om5_r and s(om5_r[0]) == "F" and f(om5_r[1]) > 0:
                        pay_tot = (am4_amt - am4_bal) + a.amount
                        if pay_tot > f(om5_r[1]) + 0.01:
                            raise HTTPException(
                                status_code=400,
                                detail=f"ยอดรับเงินดาวน์สะสม ({pay_tot:,.2f}) เกินยอดเงินดาวน์ตามสัญญาไฟแนนซ์ ({f(om5_r[1]):,.2f})",
                            )

    last_a = req.allocations[-1]
    last_is_adv = last_a.is_advance or last_a.ref_doc_no <= 0
    last_dep = (last_a.department or "01").strip().zfill(2)
    last_typ = last_a.receipt_type.strip()
    last_abb = tr_map[last_typ]["abb"]
    last_rdc = "" if last_is_adv else (last_a.ref_dcd or "102").strip()
    last_rdn = 0 if last_is_adv else last_a.ref_doc_no
    last_rsq = 0 if last_is_adv else last_a.ref_seq
    last_rdt = 0 if last_is_adv else (parse_dmy_to_ymd_greg(last_a.ref_date) or 0)
    ddt_val = chq_due if pm in ("2", "3") else 0

    db.execute(text("""
        INSERT INTO iszdta."BIKRT4" (
            "STSRT4","YARRT4","CMPRT4","BRNRT4","CNORT4","RDCRT4","RDNRT4","RSQRT4","RDTRT4",
            "DEPRT4","PTPRT4","IDTRT4","DCDRT4","DNORT4","SEQRT4","CYTRT4","CYRRT4","ATPRT4",
            "TYPRT4","CPSRT4","AMTRT4","CATRT4","DDTRT4","PINRT4","BAKRT4","NOTRT4","NTYRT4",
            "TGLRT4","TCFRT4","RGCRT4","RGDRT4","RGSRT4","REFRT4","NARRT4"
        ) VALUES (
            'A', :yar, :cmp, :brn, :cno, :rdc, :rdn, :rsq, :rdt,
            :dep, 'P', :idt, '176', :dno, 1, 'BHT', 1, 'C',
            :typ, :cps, :amt, :amt, :ddt, :pin, :bak, :chq, :pm,
            'N', 'N', '421', :dno, 1, :ref, :nar
        )
    """), {
        "yar": rcpt_yy, "cmp": cmp_c, "brn": brn_c, "cno": cno[:7],
        "rdc": last_rdc[:3], "rdn": last_rdn, "rsq": last_rsq, "rdt": last_rdt,
        "dep": last_dep[:2], "idt": rcpt_ymd, "dno": dno,
        "typ": last_typ[:2], "cps": last_abb[:3], "amt": req.amount,
        "ddt": ddt_val, "pin": pay_in[:1], "bak": bank[:3], "chq": chq_no[:8],
        "pm": pm[:1], "ref": (req.ref_transfer_no or "")[:20], "nar": notes[:60],
    })

    cm1_geo = db.execute(text("""
        SELECT TRIM(COALESCE("REGCM1",'')), TRIM(COALESCE("ARECM1",'')), TRIM(COALESCE("SUBCM1",'')),
               TRIM(COALESCE("AMPCM1",'')), TRIM(COALESCE("CTPCM1",''))
        FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1")=:cno LIMIT 1
    """), {"cno": cno}).fetchone()
    reg_v, are_v, sub_v, amp_v, ctp_v = (s(cm1_geo[0]), s(cm1_geo[1]), s(cm1_geo[2]), s(cm1_geo[3]), s(cm1_geo[4])) if cm1_geo else ("", "", "", "", "")

    db.execute(text("""
        INSERT INTO iszdta."BIKAM1" (
            "STSAM1","YARAM1","CNOAM1","CMPAM1","IDTAM1","DCDAM1","DNOAM1","SEQAM1",
            "BRNAM1","DEPAM1","PRTAM1","PRCAM1","CQPAM1","CQSAM1","ATPAM1","CYTAM1","CYRAM1",
            "ACYAM1","BCYAM1","AMTAM1","BALAM1","REGAM1","AREAM1","SUBAM1","AMPAM1","CTPAM1",
            "BNKAM1","NTEAM1","PAYAM1","NTYAM1","CPDAM1","FLGAM1","ITPAM1",
            "CDTAM1","SDTAM1","DDTAM1","ABBAM1"
        ) VALUES (
            'A', :yar, :cno, :cmp, :idt, '175', :dno_s, 2,
            :brn, :dep, 'Y', 'U', 'P', 'E', 'D', 'BHT', 1,
            :amt, :amt, :amt, :amt, :reg, :are, :sub, :amp, :ctp,
            :bak, :chq, :pin, :pm, :idt, 'Y', '1',
            :ddt, :ddt, :ddt, 'CHQ'
        )
    """), {
        "yar": rcpt_yy, "cno": cno[:7], "cmp": cmp_c, "idt": rcpt_ymd,
        "dno_s": str(dno), "brn": brn_c, "dep": last_dep[:2], "amt": req.amount,
        "reg": reg_v, "are": are_v, "sub": sub_v, "amp": amp_v, "ctp": ctp_v,
        "bak": bank[:3], "chq": chq_no[:8], "pin": pay_in[:1], "pm": pm[:1], "ddt": ddt_val,
    })

    wht_gl_seqs = [
        g_idx for g_idx, gl in enumerate(gl_lines, 1)
        if (gl.sts or "A").strip().upper() != "I"
        and gl.dcr.upper() == "C"
        and (gl.acct_code or "").strip()[:6] in ("580200", "580300")
    ]
    wht_emit_idx = 0
    rt4_seq = 0
    for idx, a in enumerate(req.allocations, 1):
        rt4_seq += 1
        typ = a.receipt_type.strip()
        abb = tr_map[typ]["abb"]
        dep = a.department.strip().zfill(2)
        rdt_num = parse_dmy_to_ymd_greg(a.ref_date) or 0
        ref_yar = a.ref_year if a.ref_year > 0 else (rdt_num // 10000 if rdt_num > 0 else rcpt_yy)
        is_adv = a.is_advance or a.ref_doc_no <= 0
        rdc = "" if is_adv else (a.ref_dcd or "102").strip()
        rdn = 0 if is_adv else a.ref_doc_no
        rsq = 0 if is_adv else a.ref_seq
        db.execute(text("""
            INSERT INTO iszdta."BIKRT4" (
                "STSRT4","YARRT4","CMPRT4","BRNRT4","CNORT4","RDCRT4","RDNRT4","RSQRT4","RDTRT4",
                "DEPRT4","PTPRT4","IDTRT4","DCDRT4","DNORT4","SEQRT4","CYTRT4","CYRRT4","ATPRT4",
                "TYPRT4","CPSRT4","AMTRT4","CATRT4","DDTRT4","PINRT4","BAKRT4","NOTRT4","NTYRT4",
                "TGLRT4","TCFRT4","RGCRT4","RGDRT4","RGSRT4","NARRT4"
            ) VALUES (
                'A', :yar, :cmp, :brn, :cno, :rdc, :rdn, :rsq, :rdt,
                :dep, :ptp, :idt, '171', :dno, :seq, 'BHT', 1, 'C',
                :typ, :cps, :amt, :amt, :ddt, :pin, :bak, :chq, :pm,
                'N', 'N', '421', :dno, 1, :nar
            )
        """), {
            "yar": rcpt_yy, "cmp": cmp_c, "brn": brn_c, "cno": cno[:7],
            "rdc": rdc[:3], "rdn": rdn, "rsq": rsq, "rdt": rdt_num,
            "dep": dep[:2], "ptp": "A" if is_adv else "C", "idt": rcpt_ymd,
            "dno": dno, "seq": rt4_seq, "typ": typ[:2], "cps": abb[:3], "amt": a.amount,
            "ddt": ddt_val, "pin": pay_in[:1], "bak": bank[:3],
            "chq": chq_no[:8], "pm": pm[:1], "nar": notes[:60],
        })
        am5_dcds = (("171", "175") if pm in ("2", "3") else ("171",)) if (not is_adv and rdn > 0) else (("175",) if pm in ("2", "3") else ())
        for am5_dcd in am5_dcds:
            db.execute(text("""
                INSERT INTO iszdta."BIKAM5" (
                    "STSAM5","YARAM5","CNOAM5","CMPAM5","RDTAM5","RDCAM5","RDNAM5","RSQAM5",
                    "BRNAM5","DEPAM5","PRTAM5","IDTAM5","DCDAM5","DNOAM5","SEQAM5","ATPAM5",
                    "ACYAM5","AMTAM5","TYPAM5","CDTAM5","PAYAM5","BNKAM5","NTEAM5","NTPAM5","DDTAM5"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :rdt, :rdc, :rdn_s, :rsq,
                    :brn, :dep, 'Y', :idt, :am5_dcd, :dno, :seq, 'C',
                    :amt, :amt, :typ, :cdt, :pin, :bak, :chq, :pm, 0
                )
            """), {
                "yar": rcpt_yy, "cno": cno[:7], "cmp": cmp_c, "rdt": rdt_num,
                "rdc": rdc[:3], "rdn_s": str(rdn) if rdn else "", "rsq": rsq, "brn": brn_c,
                "dep": dep[:2], "idt": rcpt_ymd, "am5_dcd": am5_dcd, "dno": dno,
                "seq": idx, "amt": a.amount, "typ": typ[:2], "cdt": ddt_val,
                "pin": pay_in[:1], "bak": bank[:3], "chq": chq_no[:8], "pm": pm[:1],
            })
        if not is_adv and rdn > 0 and abb != "CPN":
            db.execute(text(f"""
                UPDATE iszdta."BIKAM4"
                SET "BALAM4" = GREATEST(0, COALESCE("BALAM4", 0) - :amt),
                    "BCYAM4" = GREATEST(0, COALESCE("BALAM4", 0) - :amt),
                    "PRCAM4" = CASE WHEN COALESCE("BALAM4", 0) - :amt <= 0.005 THEN 'P' ELSE 'U' END
                WHERE "YARAM4" = :ref_yar
                  AND {am4_cmp_sql} AND TRIM("BRNAM4") = :brn
                  AND TRIM("DCDAM4") = :rdc AND ("DNOAM4" = :rdn OR "ORDAM4" = :rdn) AND "SEQAM4" = :rsq
            """), {"amt": a.amount, "ref_yar": ref_yar, "cmp": cmp_c, "brn": brn_c, "rdc": rdc, "rdn": rdn, "rsq": rsq})

        if typ in WHT_TYPES:
            wht = round(a.amount * 0.03, 2)
            if wht > 0:
                if typ in WHT_BANK_TYPES:
                    rt4_seq += 1
                    db.execute(text("""
                        INSERT INTO iszdta."BIKRT4" (
                            "STSRT4","YARRT4","CMPRT4","BRNRT4","CNORT4","RDCRT4","RDNRT4","RSQRT4","RDTRT4",
                            "DEPRT4","PTPRT4","IDTRT4","DCDRT4","DNORT4","SEQRT4","CYTRT4","CYRRT4","ATPRT4",
                            "TYPRT4","CPSRT4","AMTRT4","CATRT4","DDTRT4","PINRT4","BAKRT4","NOTRT4","NTYRT4",
                            "TGLRT4","TCFRT4","RGCRT4","RGDRT4","RGSRT4","NARRT4"
                        ) VALUES (
                            'A', :yar, :cmp, :brn, :cno, :rdc, :rdn, :rsq, :rdt,
                            :dep, :ptp, :idt, '171', :dno, :seq, 'BHT', 1, 'C',
                            '97', '', :amt, :amt, :ddt, :pin, :bak, :chq, :pm,
                            'N', 'N', '421', :dno, :seq, :nar
                        )
                    """), {
                        "yar": rcpt_yy, "cmp": cmp_c, "brn": brn_c, "cno": cno[:7],
                        "rdc": rdc[:3], "rdn": rdn, "rsq": rsq, "rdt": rdt_num,
                        "dep": dep[:2], "ptp": "A" if is_adv else "C", "idt": rcpt_ymd,
                        "dno": dno, "seq": rt4_seq, "amt": wht,
                        "ddt": chq_due or rcpt_ymd, "pin": pay_in[:1], "bak": bank[:3],
                        "chq": chq_no[:8], "pm": pm[:1], "nar": notes[:60],
                    })
                reuse_pv2 = old_pv2_certs[wht_emit_idx] if wht_emit_idx < len(old_pv2_certs) else None
                pv2_seq = wht_gl_seqs[wht_emit_idx] if wht_emit_idx < len(wht_gl_seqs) else (idx + 3)
                wht_emit_idx += 1
                _insert_wht_pv2(
                    db, yar=rcpt_yy, cmp_c=cmp_c, brn_c=brn_c, idt=rcpt_ymd,
                    dno=dno, seq=pv2_seq, dep=dep, cno=cno,
                    payee_name=cust_info["name"], base_amt=a.amount, wht_amt=wht,
                    reuse_cert=reuse_pv2,
                )

    for g_idx, gl in enumerate(gl_lines, 1):
        gl_sts = (gl.sts or "A").strip().upper()
        gl_lnk = (gl.link or "N").strip().upper()[:1] or "N"
        insert_gl_line(
            db, yar=rcpt_yy, cmp_code=cmp_c, brn_code=brn_c, prd=prd_mm,
            dcd="421", dno=dno, seq=g_idx, ddt=rcpt_ymd, pfx=gl.prefix,
            acct_code=gl.acct_code, dcr=gl.dcr.upper(), amt=gl.amount,
            nar=gl.narration or notes,
            rvc=cno, rcd="171", rno=fmt_doc(dno), rsq=1, rdt=rcpt_ymd,
            chq=gl.cheque_no or chq_no, lnk=gl_lnk,
        )
        if gl_sts == "I":
            for gl_tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
                db.execute(text(f"""
                    UPDATE iszdta."{gl_tbl}" SET "STS{sfx}" = 'I'
                    WHERE "YAR{sfx}"=:yar AND TRIM("CMP{sfx}")=:cmp AND TRIM("BRN{sfx}")=:brn
                      AND "PRD{sfx}"=:prd AND TRIM("DCD{sfx}")='421' AND "DNO{sfx}"=:dno AND "SEQ{sfx}"=:seq
                """), {"yar": rcpt_yy, "cmp": cmp_c, "brn": brn_c, "prd": prd_mm, "dno": dno, "seq": g_idx})

    db.commit()
    return {
        "success": True,
        "yar": rcpt_yy,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"{'แก้ไข' if req.is_edit else 'บันทึก'}ใบรับเงินแทนเลขที่ {dno:06d} สำเร็จ",
    }


def _resolve_payee_tax_and_addr(db: Session, cmp_c: str, brn_c: str, cno: str) -> Tuple[str, str, str]:
    tax_id, ta1, ta2 = "", "", ""
    if cno.startswith("1") and len(cno) > 1 and cno[1:].isdigit():
        epn = int(cno[1:])
        tax_id = s(db.execute(text("""
            SELECT TRIM(COALESCE("CDNECI", '')) FROM iszdta."BIKECI"
            WHERE TRIM("CMPECI") = :cmp AND TRIM("DIVECI") = :brn AND TRIM("ETYECI") = '1'
              AND "EPNECI" = :epn AND TRIM("CDCECI") = '001' LIMIT 1
        """), {"cmp": cmp_c, "brn": brn_c, "epn": epn}).scalar())
        m = db.execute(text("""
            SELECT TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", '')),
                   TRIM(COALESCE("DA1MAS", '')), TRIM(COALESCE("DA2MAS", '')), TRIM(COALESCE("DZPMAS", ''))
            FROM iszdta."BIKMAS"
            WHERE TRIM("DIVMAS") = :brn AND TRIM("ETYMAS") = '1' AND "EPNMAS" = :epn LIMIT 1
        """), {"brn": brn_c, "epn": epn}).fetchone()
        if m:
            ta1 = s(m[0]) or s(m[2])
            ta2 = s(m[1]) or f"{s(m[3])} {s(m[4])}".strip()
    else:
        pvno2 = cno[1:6] if len(cno) >= 6 else cno[:5]
        tax_id = s(db.execute(text("""
            SELECT TRIM(COALESCE("TAXVM3", '')) FROM iszdta."BIKVM3"
            WHERE TRIM("VNOVM3") = :vno LIMIT 1
        """), {"vno": pvno2}).scalar())
        cm1 = db.execute(text("""
            SELECT TRIM(COALESCE("TA1CM1", '')), TRIM(COALESCE("TA2CM1", ''))
            FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1
        """), {"cno": cno}).fetchone()
        if cm1:
            ta1, ta2 = s(cm1[0]), s(cm1[1])
    return tax_id, ta1, ta2


def _insert_wht_pv2(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    idt: int,
    dno: int,
    seq: int,
    dep: str,
    cno: str,
    payee_name: str,
    base_amt: float,
    wht_amt: float,
    reuse_cert: Optional[Tuple[str, int]] = None,
) -> None:
    if reuse_cert and reuse_cert[1] > 0:
        cert_dcd, cert_no = reuse_cert[0] or ("W03" if cno.startswith("1") else "W53"), reuse_cert[1]
    else:
        cert_dcd = "W03" if cno.startswith("1") else "W53"
        month = (idt // 100) % 100
        cert_no = next_biknb1_doc_no(db, yar, cmp_c, brn_c, cert_dcd, month, commit_increment=True)
    tax_id, ta1, ta2 = _resolve_payee_tax_and_addr(db, cmp_c, brn_c, cno)
    pvno2 = cno[1:6] if len(cno) >= 6 else cno[:5]
    wht_acct = "580200" if cno.startswith("1") else "580300"
    agp, asg, atp, arn = split_gl_account(wht_acct)
    anm = s(db.execute(text("""
        SELECT TRIM(COALESCE("TNMAC1", '')) FROM iszdta."GSKAC1"
        WHERE TRIM("CMPAC1")=:cmp AND TRIM("AGPAC1")=:agp AND TRIM("ASGAC1")=:asg
          AND TRIM("ATPAC1")=:atp AND TRIM("ARNAC1")=:arn LIMIT 1
    """), {"cmp": cmp_c, "agp": agp, "asg": asg, "atp": atp, "arn": arn.strip()}).scalar())
    db.execute(text("""
        INSERT INTO iszdta."BIKPV2" (
            "STSPV2","YARPV2","CMPPV2","BRNPV2","IDTPV2","DCDPV2","DNOPV2","SEQPV2",
            "DEPPV2","VNOPV2","AGPPV2","ASGPV2","ATPPV2","ARNPV2","ANMPV2",
            "TNMPV2","TA1PV2","TA2PV2","TAXPV2","TDTPV2",
            "WTHPV2","TPIPV2","VPCPV2","VAMPV2","AMTPV2","RDCPV2","RDNPV2","RSEPV2","RDTPV2"
        ) VALUES (
            'A', :yar, :cmp, :brn, :idt, '421', :dno, :seq,
            :dep, :vno, :agp, :asg, :atp, :arn, :anm,
            :nam, :ta1, :ta2, :tax, :idt,
            :wht_f, '15', 3.0, :wam, :amt, :cdcd, :cno_doc, 0, :idt
        )
    """), {
        "yar": yar, "cmp": cmp_c, "brn": brn_c, "idt": idt, "dno": dno, "seq": seq,
        "dep": dep[:2], "vno": pvno2[:5], "agp": agp, "asg": asg, "atp": atp, "arn": arn,
        "anm": anm[:40], "nam": payee_name[:40],
        "ta1": ta1[:40], "ta2": ta2[:40], "tax": tax_id[:20],
        "wht_f": "A" if cert_dcd == "W03" else "B",
        "wam": wht_amt, "amt": base_amt, "cdcd": cert_dcd, "cno_doc": cert_no,
    })


def cancel_rgm260_receipt(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int) -> Dict[str, Any]:
    """RTNCAN: Cancel receipt STRICTLY Company 88 ONLY (per RGM260S/RGM261S), restore BIKAM4, write BIKAM5 '172', upsert BIKYM1 '602'."""
    cmp_c, brn_c = cmp_c.strip(), brn_c.strip()
    if cmp_c != "88":
        raise HTTPException(
            status_code=400,
            detail="ไม่อนุญาตให้ยกเลิกใบรับเงินแทนของบริษัท 99 (ยกเลิกคืนเงินได้เฉพาะบริษัท 88 เท่านั้น)",
        )
    hdr = db.execute(text("""
        SELECT "IDTRT4", TRIM(COALESCE("CNORT4", '')), TRIM(COALESCE("STSRT4", '')),
               COALESCE("AMTRT4", 0), TRIM(COALESCE("DEPRT4", '01')), TRIM(COALESCE("BAKRT4", '')),
               "DDTRT4", TRIM(COALESCE("PINRT4", '')), TRIM(COALESCE("NOTRT4", '')), TRIM(COALESCE("NTYRT4", '')),
               TRIM(COALESCE("RDCRT4", ''))
        FROM iszdta."BIKRT4"
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND TRIM("DCDRT4") = '176' AND "DNORT4" = :dno
        ORDER BY CASE WHEN COALESCE(TRIM("STSRT4"), '') != 'I' THEN 0 ELSE 1 END ASC
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()
    if not hdr:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินแทนทะเบียนที่ต้องการยกเลิก")
    if s(hdr[2]) == "I":
        raise HTTPException(status_code=400, detail="ใบรับเงินแทนฉบับนี้ถูกยกเลิกไปแล้ว")
    if s(hdr[10]) == "999":
        raise HTTPException(status_code=400, detail="เอกสารนี้อ้างอิงรายการพิเศษ (999) ไม่สามารถยกเลิกได้")

    lock_ymd, lock_disp = get_lock_date_ymd(db, "421")
    if lock_ymd and i(hdr[0]) < lock_ymd:
        raise HTTPException(status_code=400, detail=f"ไม่สามารถยกเลิกเอกสารก่อนวันที่ปิดงวด ({lock_disp}) ได้")

    det_rows = db.execute(text("""
        SELECT TRIM(COALESCE("RDCRT4", '')), "RDNRT4", "RSQRT4", "RDTRT4",
               TRIM(COALESCE("DEPRT4", '01')), TRIM(COALESCE("PTPRT4", 'C')),
               TRIM(COALESCE("TYPRT4", '')), COALESCE("AMTRT4", 0), TRIM(COALESCE("CPSRT4", '')),
               "SEQRT4"
        FROM iszdta."BIKRT4"
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND TRIM("DCDRT4") = '171' AND "DNORT4" = :dno AND COALESCE(TRIM("STSRT4"), '') != 'I'
        ORDER BY "SEQRT4" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()

    today_ymd = gregorian_ymd_today()
    rcpt_idt = i(hdr[0])
    rcpt_mm = (rcpt_idt // 100) % 100 or (today_ymd // 100) % 100
    rcpt_ddt = i(hdr[6]) or rcpt_idt
    rcpt_pin = s(hdr[7])
    rcpt_bak = s(hdr[5])
    rcpt_not = s(hdr[8])
    rcpt_nty = s(hdr[9])
    cno = s(hdr[1])
    tot_refund = 0.0

    for idx, row in enumerate(det_rows, 1):
        rdc, rdn, rsq, rdt = s(row[0]), i(row[1]), i(row[2]), i(row[3])
        dep, ptp, typ, amt, cps = s(row[4]), s(row[5]), s(row[6]), f(row[7]), s(row[8])
        if rdn > 0 and ptp != "A" and cps != "CPN":
            ref_yar = rdt // 10000 if rdt > 0 else yar
            db.execute(text("""
                UPDATE iszdta."BIKAM4"
                SET "BALAM4" = COALESCE("BALAM4", 0) + :amt,
                    "BCYAM4" = COALESCE("BALAM4", 0) + :amt,
                    "PRCAM4" = 'U'
                WHERE "YARAM4" = :ref_yar
                  AND TRIM("CMPAM4") IN ('99', :cmp) AND TRIM("BRNAM4") = :brn
                  AND TRIM("DCDAM4") = :rdc AND ("DNOAM4" = :rdn OR "ORDAM4" = :rdn) AND "SEQAM4" = :rsq
            """), {"amt": amt, "ref_yar": ref_yar, "cmp": cmp_c, "brn": brn_c, "rdc": rdc, "rdn": rdn, "rsq": rsq})
        tot_refund += (-amt if cps == "CPN" else amt)
        wco = next_biknb1_doc_no(db, yar, cmp_c, brn_c, "901", rcpt_mm, commit_increment=True)
        db.execute(text("""
            INSERT INTO iszdta."BIKAM5" (
                "STSAM5","YARAM5","CNOAM5","CMPAM5","RDTAM5","RDCAM5","RDNAM5","RSQAM5",
                "BRNAM5","DEPAM5","PRTAM5","IDTAM5","DCDAM5","DNOAM5","SEQAM5","ATPAM5",
                "ACYAM5","AMTAM5","TYPAM5","CDTAM5","PAYAM5","BNKAM5","NTEAM5","NTPAM5","DDTAM5"
            ) VALUES (
                'A', :yar, :cno, :cmp, :rdt, :rdc, :rdn_s, :rsq,
                :brn, :dep, 'Y', :idt, '172', :wco, 1, 'C',
                :neg_amt, :neg_amt, :typ, :ddt, :pin, :bak, :chq, :nty, :ddt
            )
        """), {
            "yar": yar, "cno": cno[:7], "cmp": cmp_c, "rdt": rdt,
            "rdc": rdc[:3], "rdn_s": str(rdn) if rdn else "", "rsq": rsq,
            "brn": brn_c, "dep": dep[:2], "idt": today_ymd, "wco": wco,
            "neg_amt": -amt, "typ": typ[:2],
            "ddt": rcpt_ddt, "pin": rcpt_pin[:1], "bak": rcpt_bak[:3], "chq": rcpt_not[:8], "nty": rcpt_nty[:1],
        })

    # RTNAM4 L1910-1949: only inactivate BIKAM5 '175' (keep '171' active to be offset by negative '172')
    db.execute(text("""
        UPDATE iszdta."BIKAM5" SET "STSAM5" = 'I'
        WHERE "YARAM5" = :yar AND TRIM("CMPAM5") = :cmp AND TRIM("BRNAM5") = :brn
          AND TRIM("DCDAM5") = '175' AND "DNOAM5" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})
    db.execute(text("""
        UPDATE iszdta."BIKAM1" SET "STSAM1" = 'I'
        WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
          AND TRIM("DCDAM1") = '175' AND TRIM("DNOAM1") = :dno_s AND "SEQAM1" = 2
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno_s": str(dno)})
    db.execute(text("""
        UPDATE iszdta."BIKRT4" SET "STSRT4" = 'I', "TCFRT4" = 'Y', "DDTRT4" = :tdt
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND TRIM("DCDRT4") IN ('171', '176') AND "DNORT4" = :dno
    """), {"tdt": today_ymd, "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    # UPDYM1 L1723-1792: ABBCDE from DC/901 + upsert BIKYM1 '602'
    abb_901 = s(db.execute(text("""
        SELECT TRIM(COALESCE("ABBCDE", '')) FROM iszdta."BIKCDE"
        WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
          AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
          AND TRIM("CNOCDE") = '901' LIMIT 1
    """)).scalar()) or "RV"
    ym1_yar = today_ymd // 10000
    ym1_dno = f"{brn_c}/421-{dno:06d}"
    ym1_params = {
        "yar": ym1_yar, "cmp": cmp_c, "brn": brn_c, "idt": today_ymd,
        "ydno": ym1_dno, "dep": s(hdr[4]) or "01", "amt": tot_refund,
        "ddt": rcpt_ddt, "abb": abb_901[:3],
    }
    exists_ym1 = db.execute(text("""
        SELECT 1 FROM iszdta."BIKYM1"
        WHERE "YARYM1"=:yar AND TRIM("CMPYM1")=:cmp AND TRIM("BRNYM1")=:brn
          AND TRIM("VNOYM1")='49994' AND TRIM("DCDYM1")='602'
          AND TRIM("DNOYM1")=:ydno AND "SEQYM1"=0 LIMIT 1
    """), ym1_params).scalar()
    if exists_ym1:
        db.execute(text("""
            UPDATE iszdta."BIKYM1"
            SET "STSYM1"='A', "DEPYM1"=:dep, "IDTYM1"=:idt, "DDTYM1"=:ddt, "ABBYM1"=:abb,
                "ACYYM1"=:amt, "BALYM1"=:amt, "BCYYM1"=:amt, "AMTYM1"=:amt, "AVCYM1"=:amt, "AVBYM1"=:amt
            WHERE "YARYM1"=:yar AND TRIM("CMPYM1")=:cmp AND TRIM("BRNYM1")=:brn
              AND TRIM("VNOYM1")='49994' AND TRIM("DCDYM1")='602'
              AND TRIM("DNOYM1")=:ydno AND "SEQYM1"=0
        """), ym1_params)
    else:
        db.execute(text("""
            INSERT INTO iszdta."BIKYM1" (
                "STSYM1","YARYM1","VNOYM1","CMPYM1","BRNYM1","IDTYM1","DCDYM1","DNOYM1","SEQYM1",
                "DEPYM1","PRTYM1","PRCYM1","ATPYM1","CYTYM1","CYRYM1","ACYYM1","BALYM1","BCYYM1",
                "AMTYM1","AVCYM1","AVBYM1","DDTYM1","FLGYM1","ABBYM1"
            ) VALUES (
                'A', :yar, '49994', :cmp, :brn, :idt, '602', :ydno, 0,
                :dep, 'Y', 'U', 'D', 'BHT', 1, :amt, :amt, :amt,
                :amt, :amt, :amt, :ddt, 'N', :abb
            )
        """), ym1_params)

    db.commit()
    return {
        "success": True,
        "doc_no": dno,
        "refund_ap_doc": ym1_dno,
        "refund_amount": round(tot_refund, 2),
        "message": f"ยกเลิกและตั้งคืนเงินใบรับแทนเลขที่ {dno:06d} สำเร็จ ({ym1_dno})",
    }
