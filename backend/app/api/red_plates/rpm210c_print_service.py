"""
Order/Customer/Vehicle lookup & Print Payload builders (RPM211PT, RPM212PT, CRM222P) for RPM210C.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.red_plates.red_common import (
    ddmmyy_to_yymmdd,
    f,
    fmt_doc,
    i,
    load_bikcde_map,
    load_product_map,
    resolve_salesman,
    s,
    thai_baht_text,
    yymmdd_to_ddmmyy,
)
from app.api.red_plates.rpm210c_schemas import PAYMENT_METHOD_LABELS


def parse_filter_date(raw: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or 6-digit YYMMDD into numeric YYMMDD."""
    if raw is None:
        return None
    t = str(raw).strip()
    if not t:
        return None
    if "/" in t or "-" in t:
        return ddmmyy_to_yymmdd(t)
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        yy, mm, dd = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        if 15 <= yy <= 49 and 1 <= mm <= 12 and 1 <= dd <= 31:
            return int(digits)
        return ddmmyy_to_yymmdd(digits)
    return ddmmyy_to_yymmdd(t)


def resolve_customer_extended(db: Session, cno: str, brn: str = "") -> Dict[str, str]:
    """Resolve full customer info including present/registered addresses and tax ID."""
    code = s(cno)
    empty = {
        "name": "", "short_name": "", "phone": "", "address": "",
        "present_address": "", "present_phone": "",
        "reg_address": "", "reg_phone": "", "tax_id": "",
    }
    if not code:
        return empty
    if code[0] == "1" and len(code) > 1 and code[1:].isdigit():
        epn = int(code[1:])
        row = db.execute(text("""
            SELECT TRIM(COALESCE("PREMAS", '')), TRIM(COALESCE("FNMMAS", '')), TRIM(COALESCE("LNMMAS", '')),
                   TRIM(COALESCE("PHNMAS", '')), TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", '')),
                   TRIM(COALESCE("PA1MAS", '')), TRIM(COALESCE("PA2MAS", '')), TRIM(COALESCE("PTLMAS", '')),
                   TRIM(COALESCE("RA1MAS", '')), TRIM(COALESCE("RA2MAS", '')), TRIM(COALESCE("RTLMAS", ''))
            FROM iszdta."BIKMAS"
            WHERE "EPNMAS" = :epn AND TRIM(COALESCE("ETYMAS", '')) = '1'
            ORDER BY (CASE WHEN TRIM(COALESCE("DIVMAS", '')) = :brn THEN 0 ELSE 1 END) ASC
            LIMIT 1
        """), {"epn": epn, "brn": s(brn)}).fetchone()
        if row:
            pre_tnm = db.execute(text("""
                SELECT TRIM(COALESCE("TNMCDE", '')) FROM iszdta."BIKCDE"
                WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='PE' AND TRIM("CNOCDE")=:pre LIMIT 1
            """), {"pre": s(row[0])}).scalar() or ""
            id_card = db.execute(text("""
                SELECT TRIM(COALESCE("CDNECI", '')) FROM iszdta."BIKECI"
                WHERE "EPNECI" = :epn AND TRIM(COALESCE("ETYECI", '')) = '1'
                  AND TRIM(COALESCE("CDCECI", '')) = '001' LIMIT 1
            """), {"epn": epn}).scalar() or ""
            short_nm = f"{s(row[1])} {s(row[2])}".strip()
            full_nm = " ".join(p for p in (s(pre_tnm), s(row[1]), s(row[2])) if p).strip()
            base_addr = f"{s(row[4])} {s(row[5])}".strip()
            pres_addr = f"{s(row[6])} {s(row[7])}".strip() or base_addr
            reg_addr = f"{s(row[9])} {s(row[10])}".strip() or base_addr
            return {
                "name": full_nm or short_nm,
                "short_name": short_nm,
                "phone": s(row[3]),
                "address": base_addr or pres_addr,
                "present_address": pres_addr,
                "present_phone": s(row[8]) or s(row[3]),
                "reg_address": reg_addr,
                "reg_phone": s(row[11]) or s(row[3]),
                "tax_id": s(id_card),
            }
    row = db.execute(text("""
        SELECT TRIM(COALESCE("TNMCM1", '')), TRIM(COALESCE("TA1CM1", '')), TRIM(COALESCE("TA2CM1", ''))
        FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1
    """), {"cno": code}).fetchone()
    if row and s(row[0]):
        am3 = db.execute(text("""
            SELECT TRIM(COALESCE("DTLAM3", '')), COALESCE("CRLAM3", 0), COALESCE("BFIAM3", 0)
            FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno
            ORDER BY (CASE WHEN TRIM(COALESCE("ACCAM3", ''))='0000' THEN 0 ELSE 1 END) ASC LIMIT 1
        """), {"cno": code}).fetchone()
        cmx = db.execute(text("""
            SELECT TRIM(COALESCE("TAXCMX", '')), TRIM(COALESCE("TELCMX", '')),
                   TRIM(COALESCE("TA1CMX", '')), TRIM(COALESCE("TA2CMX", ''))
            FROM iszdta."BIKCMX" WHERE TRIM("CNOCMX") = :cno LIMIT 1
        """), {"cno": code}).fetchone()
        tax_id = ""
        if am3 and (s(am3[0]) or i(am3[1]) > 0):
            tax_id = f"{s(am3[0])}{i(am3[1]):09d}" if i(am3[1]) > 0 else s(am3[0])
        elif cmx and s(cmx[0]):
            tax_id = s(cmx[0])
        addr = f"{s(row[1])} {s(row[2])}".strip()
        if not addr and cmx:
            addr = f"{s(cmx[2])} {s(cmx[3])}".strip()
        phone = s(cmx[1]) if cmx else ""
        return {
            "name": s(row[0]),
            "short_name": s(row[0]),
            "phone": phone,
            "address": addr,
            "present_address": addr,
            "present_phone": phone,
            "reg_address": addr,
            "reg_phone": phone,
            "tax_id": tax_id,
        }
    sty_nm = db.execute(text("""
        SELECT TRIM(COALESCE("TCUSTY", COALESCE("ECUSTY", '')))
        FROM iszdta."BIKSTY" WHERE TRIM("CNOSTY") = :cno LIMIT 1
    """), {"cno": code}).scalar()
    if sty_nm:
        return {
            **empty,
            "name": s(sty_nm),
            "short_name": s(sty_nm),
        }
    return empty


def resolve_order_vehicle(
    db: Session,
    cmp_code: str,
    brn_code: str,
    order_year: int,
    order_no: int,
    customer_code: str = "",
) -> Dict[str, Any]:
    """Fetch order/vehicle info from BIKOM5 (or fallback BIKOT5) + BIKPM1 + BIKCDE(BD/IC)."""
    om = db.execute(text("""
        SELECT o."YAROM5", o."ORDOM5", o."ODTOM5", TRIM(COALESCE(o."CNOOM5", '')),
               COALESCE(o."SMNOM5", 0), TRIM(COALESCE(o."SEROM5", '')),
               TRIM(COALESCE(o."STYOM5", '')), TRIM(COALESCE(o."PRDOM5", '')),
               TRIM(COALESCE(o."COLOM5", ''))
        FROM iszdta."BIKOM5" o
        WHERE TRIM(o."CMPOM5") = :cmp AND TRIM(o."BRNOM5") = :brn
          AND TRIM(o."DCDOM5") = '102' AND o."ORDOM5" = :ord AND COALESCE(o."SEQOM5", 0) = 0
        ORDER BY (CASE WHEN o."YAROM5" = :yar THEN 0 ELSE 1 END) ASC, o."YAROM5" DESC
        LIMIT 1
    """), {"cmp": s(cmp_code), "brn": s(brn_code), "ord": i(order_no), "yar": i(order_year)}).fetchone()
    if not om:
        om = db.execute(text("""
            SELECT o."YAROT5", o."ORDOT5", o."ODTOT5", TRIM(COALESCE(o."CNOOT5", '')),
                   COALESCE(o."SMNOT5", 0), TRIM(COALESCE(o."SEROT5", '')),
                   TRIM(COALESCE(o."STYOT5", '')), TRIM(COALESCE(o."PRDOT5", '')),
                   TRIM(COALESCE(o."COLOT5", ''))
            FROM iszdta."BIKOT5" o
            WHERE TRIM(o."CMPOT5") = :cmp AND TRIM(o."BRNOT5") = :brn
              AND TRIM(o."DCDOT5") = '102' AND o."ORDOT5" = :ord AND COALESCE(o."SEQOT5", 0) = 0
            ORDER BY (CASE WHEN o."YAROT5" = :yar THEN 0 ELSE 1 END) ASC, o."YAROT5" DESC
            LIMIT 1
        """), {"cmp": s(cmp_code), "brn": s(brn_code), "ord": i(order_no), "yar": i(order_year)}).fetchone()
    if not om:
        return {}
    prd_code = s(om[7])
    col_code = s(om[8])
    pm1 = db.execute(text("""
        SELECT TRIM(COALESCE("TN1PM1", '')), TRIM(COALESCE("BRDPM1", ''))
        FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :prd LIMIT 1
    """), {"prd": prd_code}).fetchone() if prd_code else None
    bd_map = load_bikcde_map(db, "BD")
    ic_map = load_bikcde_map(db, "IC")
    brd_code = s(pm1[1]) if pm1 else ""
    smn_code = i(om[4])
    return {
        "order_year": i(om[0]),
        "order_no": i(om[1]),
        "order_date_ymd": i(om[2]),
        "order_date": yymmdd_to_ddmmyy(om[2]),
        "customer_code": s(om[3]) or s(customer_code),
        "salesman_code": smn_code,
        "salesman_name": resolve_salesman(db, cmp_code, smn_code),
        "chassis_no": s(om[5]),
        "engine_no": s(om[6]),
        "product_code": prd_code,
        "product_name": s(pm1[0]) if pm1 and s(pm1[0]) else prd_code,
        "brand_name": bd_map.get(brd_code, {}).get("tnm", ""),
        "color_code": col_code,
        "color_name": ic_map.get(col_code, {}).get("tnm", col_code),
    }



def lookup_order(
    db: Session,
    company_code: str,
    branch_code: str,
    order_year: int,
    order_no: int,
    exclude_doc_no: Optional[int] = None,
) -> Dict[str, Any]:
    """Lookup car sales order in BIKOM5 (DCD='102', SEQ=0) and check duplicate deposit in BIKRT7."""
    cmp_c = s(company_code)
    brn_c = s(branch_code)
    ord_n = i(order_no)
    ord_y = i(order_year)
    if not cmp_c or not brn_c or ord_n <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุบริษัท สาขา และเลขที่ใบคำขอให้ครบถ้วน")

    ov = resolve_order_vehicle(db, cmp_c, brn_c, ord_y, ord_n)
    if not ov:
        raise HTTPException(status_code=404, detail=f"ไม่พบเลขที่ใบคำขอขายรถยนต์ {ord_n}")

    cno = ov["customer_code"]
    cust = resolve_customer_extended(db, cno, brn_c)

    dup_params: Dict[str, Any] = {"cmp": cmp_c, "brn": brn_c, "cno": cno, "ord": ord_n}
    excl_sql = ""
    if exclude_doc_no and i(exclude_doc_no) > 0:
        excl_sql = ' AND "DNORT7" != :ex_dno'
        dup_params["ex_dno"] = i(exclude_doc_no)

    dup_dno = db.execute(text(f"""
        SELECT "DNORT7" FROM iszdta."BIKRT7"
        WHERE TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND TRIM("CNORT7") = :cno AND "RORRT7" = :ord
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
          {excl_sql}
        LIMIT 1
    """), dup_params).scalar()

    short_nm = cust["short_name"] or cust["name"]
    return {
        "order_year": ov["order_year"],
        "order_no": ov["order_no"],
        "order_no_fmt": fmt_doc(ov["order_no"]),
        "order_date": ov["order_date"],
        "customer_code": cno,
        "customer_name": cust["name"] or cno,
        "customer_short_name": short_nm,
        "customer_address": cust["address"],
        "customer_phone": cust["phone"],
        "customer_tax_id": cust["tax_id"],
        "salesman_code": ov["salesman_code"],
        "salesman_name": ov["salesman_name"],
        "chassis_no": ov["chassis_no"],
        "engine_no": ov["engine_no"],
        "product_code": ov["product_code"],
        "product_name": ov["product_name"],
        "brand_name": ov["brand_name"],
        "color_code": ov["color_code"],
        "color_name": ov["color_name"],
        "default_remark": f"รับเงินมัดจำป้ายแดง {short_nm}".strip() if short_nm else "รับเงินมัดจำป้ายแดง",
        "has_existing_deposit": dup_dno is not None,
        "existing_doc_no": i(dup_dno) if dup_dno is not None else None,
    }


def _select_latest_rt7_batch(rows: List[Any]) -> List[Any]:
    """From all BIKRT7 rows of a doc, return active rows if any; otherwise latest cancelled batch."""
    active = [r for r in rows if s(r["sts"]) != "I"]
    if active:
        return active
    if not rows:
        return []
    max_ddt = max(i(r["ddt"]) for r in rows)
    latest = [r for r in rows if i(r["ddt"]) == max_ddt]
    return latest if latest else rows


def build_crm222_payload(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
) -> Dict[str, Any]:
    """Build CRM222P cancel deposit listing payload from BIKRT7/BIKRT4."""
    rows = db.execute(text("""
        SELECT TRIM(COALESCE("STSRT7", '')) AS sts, "YARRT7" AS yar,
               TRIM("CMPRT7") AS cmp, TRIM("BRNRT7") AS brn,
               TRIM(COALESCE("CNORT7", '')) AS cno, TRIM(COALESCE("REGRT7", '')) AS reg,
               "RGNRT7" AS rgn, TRIM(COALESCE("PRVRT7", '')) AS prv,
               "RORRT7" AS ror, TRIM(COALESCE("DEPRT7", '01')) AS dep,
               "IDTRT7" AS idt, TRIM("DCDRT7") AS dcd, "DNORT7" AS dno, "SEQRT7" AS seq,
               COALESCE("AMTRT7", 0) AS amt, "DDTRT7" AS ddt,
               TRIM(COALESCE("BAKRT7", '')) AS bak, TRIM(COALESCE("NARRT7", '')) AS nar
        FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") IN ('176', '171')
        ORDER BY "SEQRT7" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารรับเงินมัดจำป้ายแดง")

    batch = _select_latest_rt7_batch(rows)
    hdrs = [r for r in batch if s(r["dcd"]) == "176"]
    dtls = [r for r in batch if s(r["dcd"]) == "171"]
    h = hdrs[0] if hdrs else batch[0]

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    bk_map = load_bikcde_map(db, "BK")
    ac_map = load_bikcde_map(db, "AC")
    tr_map = load_bikcde_map(db, "TR")

    cno = s(h["cno"])
    cust = resolve_customer_extended(db, cno, brn_c)
    ov = resolve_order_vehicle(db, cmp_c, brn_c, yar, i(h["ror"]), cno)
    now = datetime.now()
    tot_amt = round(f(h["amt"]), 2)
    items = []
    for idx, d in enumerate(dtls or [h], start=1):
        prv = s(d["prv"])
        prv_nm = ac_map.get(prv, {}).get("tnm", prv)
        plate_str = f"{s(d['reg'])}-{i(d['rgn'])}" if s(d["reg"]) or i(d["rgn"]) else "-"
        items.append({
            "seq": idx,
            "plate_no": plate_str,
            "province_name": prv_nm,
            "description": f"ยกเลิกรับเงินมัดจำป้ายแดง {plate_str} {prv_nm}".strip(),
            "amount": round(f(d["amt"]), 2),
        })

    bak = s(h["bak"])
    return {
        "form_type": "CRM222P",
        "report_title": "รายงานการยกเลิกใบรับเงินมัดจำป้ายแดง",
        "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
        "branch_code": brn_c,
        "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
        "print_date": now.strftime("%d/%m/") + f"{now.year % 100:02d}",
        "print_time": now.strftime("%H:%M:%S"),
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "cancel_date": yymmdd_to_ddmmyy(h["ddt"]),
        "receipt_date": yymmdd_to_ddmmyy(h["idt"]),
        "customer_code": cno,
        "customer_name": cust["name"] or cno,
        "order_no": i(h["ror"]),
        "order_date": ov.get("order_date", ""),
        "bank_code": bak,
        "bank_name": bk_map.get(bak, {}).get("tnm", bak),
        "receipt_type_name": tr_map.get("98", {}).get("tnm", "เงินมัดจำป้ายแดง"),
        "remark": s(h["nar"]),
        "items": items,
        "total_amount": tot_amt,
        "thai_baht_text": thai_baht_text(tot_amt),
        "signatures": ["ผู้จัดทำ", "หัวหน้าสำนักงาน", "ผู้จัดการสาขา"],
    }


def build_print_payload(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    reprint: bool = False,
) -> Dict[str, Any]:
    """Build print payload: CRM222P if cancelled, RPM211PT if yar>=19, RPM212PT if yar<19."""
    rows = db.execute(text("""
        SELECT TRIM(COALESCE("STSRT7", '')) AS sts, "YARRT7" AS yar,
               TRIM("CMPRT7") AS cmp, TRIM("BRNRT7") AS brn,
               TRIM(COALESCE("CNORT7", '')) AS cno, TRIM(COALESCE("REGRT7", '')) AS reg,
               "RGNRT7" AS rgn, TRIM(COALESCE("PRVRT7", '')) AS prv,
               "RORRT7" AS ror, TRIM(COALESCE("DEPRT7", '01')) AS dep,
               "IDTRT7" AS idt, TRIM("DCDRT7") AS dcd, "DNORT7" AS dno, "SEQRT7" AS seq,
               COALESCE("AMTRT7", 0) AS amt, "DDTRT7" AS ddt,
               TRIM(COALESCE("PINRT7", '')) AS pin, TRIM(COALESCE("BAKRT7", '')) AS bak,
               TRIM(COALESCE("NOTRT7", '')) AS not_no, TRIM(COALESCE("NTYRT7", '1')) AS nty,
               TRIM(COALESCE("NARRT7", '')) AS nar
        FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") IN ('176', '171')
        ORDER BY "SEQRT7" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารรับเงินมัดจำป้ายแดง")

    active = [r for r in rows if s(r["sts"]) != "I"]
    if not active:
        return build_crm222_payload(db, yar, cmp_c, brn_c, dno)

    hdrs = [r for r in active if s(r["dcd"]) == "176"]
    dtls = [r for r in active if s(r["dcd"]) == "171"]
    h = hdrs[0] if hdrs else active[0]

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    bk_map = load_bikcde_map(db, "BK")
    ac_map = load_bikcde_map(db, "AC")

    cno = s(h["cno"])
    cust = resolve_customer_extended(db, cno, brn_c)
    ov = resolve_order_vehicle(db, cmp_c, brn_c, yar, i(h["ror"]), cno)
    is_modern = yar >= 19
    form_type = "RPM211PT" if is_modern else "RPM212PT"
    brn_pfx = "RY-" if brn_c == "00" else ("PD-" if brn_c == "01" else f"{brn_c}-")
    receipt_prefix = f"RP {brn_pfx}" if is_modern else brn_pfx
    brn_tax = "สำนักงานใหญ่" if brn_c == "00" else ("สาขา 00001" if brn_c == "01" else bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c))

    tot_amt = round(f(h["amt"]), 2)
    lines: List[Dict[str, Any]] = []
    sum_ex_vat = 0.0
    for d in (dtls or [h]):
        line_amt = round(f(d["amt"]), 2)
        prv = s(d["prv"])
        prv_nm = ac_map.get(prv, {}).get("tnm", prv)
        plate_str = f"{s(d['reg'])}-{i(d['rgn'])}" if s(d["reg"]) or i(d["rgn"]) else ""
        desc = f"รับเงินมัดจำป้ายแดง หมายเลข {plate_str} {prv_nm}".strip()
        if is_modern:
            ex_vat = round(line_amt / 1.07, 2)
            sum_ex_vat = round(sum_ex_vat + ex_vat, 2)
            lines.append({"description": desc, "amount": ex_vat})
        else:
            lines.append({"description": desc, "amount": line_amt})
    vat_amt = round(tot_amt - sum_ex_vat, 2) if is_modern else 0.0
    if is_modern:
        lines.append({"description": "ภาษีมูลค่าเพิ่ม 7 %", "amount": vat_amt})

    now = datetime.now()
    nty = s(h["nty"]) or "1"
    bak = s(h["bak"])
    reprint_lbl = ("* Reprint *" if is_modern else "** Reprint **") if reprint else ""
    return {
        "form_type": form_type,
        "is_reprint": bool(reprint),
        "reprint_label": reprint_lbl,
        "print_date": now.strftime("%d/%m/") + f"{now.year % 100:02d}",
        "print_time": now.strftime("%H:%M:%S"),
        "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
        "branch_code": brn_c,
        "branch_tax_title": brn_tax,
        "title": f"ใบรับเงินแทน ล่วงหน้า {brn_tax}",
        "receipt_prefix": receipt_prefix,
        "receipt_no": f"{receipt_prefix}{fmt_doc(dno)}",
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "receipt_date": yymmdd_to_ddmmyy(h["idt"]),
        "order_no": i(h["ror"]),
        "order_no_fmt": fmt_doc(h["ror"]),
        "customer_code": cno,
        "customer_name": cust["name"] or cno,
        "customer_tax_id": cust["tax_id"] if is_modern else "",
        "present_address": cust["present_address"],
        "present_phone": cust["present_phone"],
        "reg_address": cust["reg_address"],
        "reg_phone": cust["reg_phone"],
        "brand_name": ov.get("brand_name", "") if is_modern else "",
        "product_name": ov.get("product_name", ""),
        "engine_no": ov.get("engine_no", ""),
        "color_name": ov.get("color_name", "") if is_modern else "",
        "chassis_no": ov.get("chassis_no", ""),
        "reg_car": "",
        "lines": lines,
        "subtotal_ex_vat": sum_ex_vat if is_modern else tot_amt,
        "vat_amount": vat_amt,
        "total_amount": tot_amt,
        "thai_baht_text": thai_baht_text(tot_amt),
        "payment_method": nty,
        "payment_method_label": PAYMENT_METHOD_LABELS.get(nty, nty),
        "bank_code": bak,
        "bank_name": bk_map.get(bak, {}).get("tnm", bak),
        "cheque_no": s(h["not_no"]),
        "cheque_date": yymmdd_to_ddmmyy(h["ddt"]) if nty in ("2", "3") else "",
        "remark": s(h["nar"]),
    }
