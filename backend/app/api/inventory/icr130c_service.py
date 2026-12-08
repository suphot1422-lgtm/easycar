"""
ICR130C Service Engine — รายงานการเคลื่อนไหวประจำวันระบบสินค้า (Daily Stock Movement)
AS/400 Blueprint: ISZLIB/DAYSRC (ICR130C, ICR130, ICR131, ICR130S, ICR130PT, ICR131PT)
Source Table: iszdta."BIKIT2" (joins BIKPM1, BIKSTY, BIKCDE)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session


def format_as400_date(val: Optional[Any]) -> str:
    """Format AS/400 numeric date (YYMMDD or YYYYMMDD) to DD/MM/YY (2-digit year)."""
    if not val or val == 0:
        return ""
    try:
        s = str(int(val)).zfill(6)
        if len(s) == 6:
            return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
        if len(s) == 8:
            return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    except Exception:
        pass
    return str(val)


def parse_date_to_as400(date_str: Optional[Any]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYMMDD int/str to AS/400 numeric YYMMDD."""
    if date_str is None:
        return None
    if isinstance(date_str, int):
        return date_str if date_str > 0 else None
    clean = str(date_str).strip()
    if not clean:
        return None
    clean_sep = clean.replace("-", "/").replace(".", "/")
    parts = clean_sep.split("/")
    if len(parts) == 3:
        dd = parts[0].zfill(2)
        mm = parts[1].zfill(2)
        yy = parts[2][-2:].zfill(2)
        if dd.isdigit() and mm.isdigit() and yy.isdigit():
            return int(f"{yy}{mm}{dd}")
    if clean.isdigit():
        if len(clean) == 6:
            return int(clean)
        if len(clean) == 8:
            return int(clean[2:])
    return None


def _ebcdic_sort_key(code: str) -> tuple:
    c = (code or "").strip()
    return (1 if c[:1].isdigit() else 0, c)


def get_icr130_options(db: Session) -> Dict[str, Any]:
    """Load companies (CM), branches (BN), warehouses (WH), and document types (DC 220/221)."""
    rows = db.execute(text("""
        SELECT TRIM("CIDCDE") AS cid,
               TRIM("CNOCDE") AS cno,
               COALESCE(TRIM("TNMCDE"), '') AS tnm,
               COALESCE(TRIM("ENMCDE"), '') AS enm
        FROM iszdta."BIKCDE"
        WHERE ("STSCDE" IS NULL OR TRIM("STSCDE") != 'I')
          AND "CNOCDE" IS NOT NULL
          AND TRIM("CNOCDE") != ''
          AND TRIM("CIDCDE") IN ('CM', 'BN', 'WH', 'DC')
    """)).mappings().fetchall()

    companies: List[Dict[str, str]] = []
    branches: List[Dict[str, str]] = []
    warehouses: List[Dict[str, str]] = []
    dc_map: Dict[str, Dict[str, str]] = {}

    for r in rows:
        cid = r["cid"] or ""
        cno = r["cno"] or ""
        tnm = r["tnm"] or cno
        enm = r["enm"] or tnm
        if cid == "CM":
            companies.append({"code": cno, "name": tnm, "name_en": enm})
        elif cid == "BN":
            if len(cno) == 4:
                branches.append({"company_code": cno[:2], "code": cno[2:4], "name": tnm, "name_en": enm})
            else:
                branches.append({"company_code": "", "code": cno, "name": tnm, "name_en": enm})
        elif cid == "WH":
            warehouses.append({"code": cno, "name": tnm, "name_en": enm})
        elif cid == "DC":
            dc_map[cno] = {"name": tnm, "name_en": enm}

    companies.sort(key=lambda x: _ebcdic_sort_key(x["code"]))
    branches.sort(key=lambda x: (x["company_code"], _ebcdic_sort_key(x["code"])))
    warehouses.sort(key=lambda x: _ebcdic_sort_key(x["code"]))

    doc_codes = [
        {
            "code": "220",
            "name": dc_map.get("220", {}).get("name") or "รับสินค้าระหว่างคลัง",
            "name_en": dc_map.get("220", {}).get("name_en") or "Transfer Warehouse : Receive",
        },
        {
            "code": "221",
            "name": dc_map.get("221", {}).get("name") or "โอนสินค้าระหว่างคลัง",
            "name_en": dc_map.get("221", {}).get("name_en") or "Transfer Warehouse : Issue",
        },
    ]
    return {
        "companies": companies,
        "branches": branches,
        "warehouses": warehouses,
        "doc_codes": doc_codes,
    }


def _load_dc_mv_maps(db: Session) -> Dict[str, Dict[str, Dict[str, str]]]:
    rows = db.execute(text("""
        SELECT TRIM("CIDCDE") AS cid,
               TRIM("CNOCDE") AS cno,
               COALESCE(TRIM("TNMCDE"), '') AS tnm,
               COALESCE(TRIM("ENMCDE"), '') AS enm
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") IN ('DC', 'MV')
          AND "CNOCDE" IS NOT NULL
    """)).mappings().fetchall()
    maps: Dict[str, Dict[str, Dict[str, str]]] = {"DC": {}, "MV": {}}
    for r in rows:
        cid = r["cid"]
        cno = r["cno"]
        if cid in maps and cno:
            maps[cid][cno] = {"th": r["tnm"] or cno, "en": r["enm"] or r["tnm"] or cno}
    return maps


def list_icr130_daily_movements(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    doc_date: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    from_wh: Optional[str] = None,
    from_wh_from: Optional[str] = None,
    from_wh_to: Optional[str] = None,
    to_wh: Optional[str] = None,
    to_wh_from: Optional[str] = None,
    to_wh_to: Optional[str] = None,
    doc_code: Optional[str] = None,
    sort_by: Optional[str] = "1",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """List Daily Inventory Movements from BIKIT2 matching ICR130/ICR131."""
    conditions = [
        '(m."STSIT2" IS NULL OR TRIM(m."STSIT2") != \'I\')',
        "TRIM(COALESCE(m.\"MOVIT2\", '')) NOT IN ('02', '04')",
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(m."CMPIT2") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('TRIM(m."BRNIT2") = :brn')
        params["brn"] = branch_code.strip()

    dd_int = parse_date_to_as400(doc_date)
    dt_from_int = parse_date_to_as400(date_from)
    dt_to_int = parse_date_to_as400(date_to)
    if dd_int:
        conditions.append('m."IDTIT2" = :dd')
        params["dd"] = dd_int
    if dt_from_int:
        conditions.append('m."IDTIT2" >= :dt_from')
        params["dt_from"] = dt_from_int
    if dt_to_int:
        conditions.append('m."IDTIT2" <= :dt_to')
        params["dt_to"] = dt_to_int

    fwh1 = (from_wh_from or "").strip()
    fwh2 = (from_wh_to or "").strip()
    if fwh1 and fwh1 != "ALL":
        conditions.append('TRIM(m."FWHIT2") >= :fwh1')
        params["fwh1"] = fwh1
    if fwh2 and fwh2 != "ALL":
        conditions.append('TRIM(m."FWHIT2") <= :fwh2')
        params["fwh2"] = fwh2
    if not fwh1 and not fwh2 and from_wh and from_wh.strip() and from_wh.strip() != "ALL":
        conditions.append('TRIM(m."FWHIT2") = :fwh')
        params["fwh"] = from_wh.strip()

    twh1 = (to_wh_from or "").strip()
    twh2 = (to_wh_to or "").strip()
    if twh1 and twh1 != "ALL":
        conditions.append('TRIM(m."TWHIT2") >= :twh1')
        params["twh1"] = twh1
    if twh2 and twh2 != "ALL":
        conditions.append('TRIM(m."TWHIT2") <= :twh2')
        params["twh2"] = twh2
    if not twh1 and not twh2 and to_wh and to_wh.strip() and to_wh.strip() != "ALL":
        conditions.append('TRIM(m."TWHIT2") = :twh')
        params["twh"] = to_wh.strip()

    dcd_clean = (doc_code or "").strip()
    if dcd_clean and dcd_clean != "ALL":
        if dcd_clean == "220":
            conditions.append("COALESCE(TRIM(m.\"FOMIT2\"), '') IN ('1', '')")
        elif dcd_clean == "221":
            conditions.append("COALESCE(TRIM(m.\"FOMIT2\"), '') IN ('2', '')")
        else:
            conditions.append('TRIM(m."DCDIT2") = :dcd')
            params["dcd"] = dcd_clean

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE(m."ITNIT2", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(m."SERIT2", '')) ILIKE :s
             OR TRIM(COALESCE(s."SNOSTY", '')) ILIKE :s
             OR CAST(m."DNOIT2" AS TEXT) ILIKE :s
             OR TRIM(COALESCE(m."DCDIT2", '')) ILIKE :s
             OR TRIM(COALESCE(m."DESIT2", '')) ILIKE :s
             OR TRIM(COALESCE(m."FWHIT2", '')) ILIKE :s
             OR TRIM(COALESCE(m."TWHIT2", '')) ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)
    effective_sort = "2" if sort_by == "2" else "1"
    if effective_sort == "1":
        order_by = (
            'TRIM(m."CMPIT2") ASC, m."IDTIT2" DESC, TRIM(m."FWHIT2") ASC, '
            'TRIM(m."TWHIT2") ASC, TRIM(m."DCDIT2") ASC, m."DNOIT2" ASC, m."SEQIT2" ASC'
        )
    else:
        order_by = (
            'TRIM(m."CMPIT2") ASC, TRIM(m."BRNIT2") ASC, m."IDTIT2" DESC, '
            'TRIM(m."DCDIT2") ASC, m."DNOIT2" ASC, TRIM(m."FWHIT2") ASC, m."SEQIT2" ASC'
        )

    sql = text(f"""
        SELECT
            COALESCE(TRIM(m."STSIT2"), 'A') AS status,
            TRIM(COALESCE(m."CMPIT2", '')) AS company_code,
            TRIM(COALESCE(m."BRNIT2", '')) AS branch_code,
            COALESCE(TRIM(br."TNMCDE"), TRIM(m."BRNIT2"), '') AS branch_name,
            m."IDTIT2" AS doc_date,
            TRIM(COALESCE(m."FOMIT2", '')) AS form_flag,
            TRIM(COALESCE(m."MOVIT2", '')) AS raw_mov_type,
            TRIM(COALESCE(m."DCDIT2", '')) AS raw_doc_code,
            m."DNOIT2" AS doc_no,
            m."SEQIT2" AS seq_no,
            TRIM(COALESCE(m."ITNIT2", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m."ITNIT2"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNIT2"), '') AS item_name_en,
            TRIM(COALESCE(m."COLIT2", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COLIT2"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COLIT2"), '') AS color_name_en,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(TRIM(p."UE1PM1"), ''), 'UNIT') AS unit_en,
            COALESCE(TRIM(p."UE2PM1"), '') AS unit2_en,
            TRIM(COALESCE(m."SERIT2", '')) AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(COALESCE(m."FWHIT2", '')) AS from_whs,
            COALESCE(NULLIF(TRIM(fw."TNMCDE"), ''), TRIM(m."FWHIT2"), '') AS from_wh_name,
            TRIM(COALESCE(m."TWHIT2", '')) AS to_whs,
            COALESCE(NULLIF(TRIM(tw."TNMCDE"), ''), TRIM(m."TWHIT2"), '') AS to_wh_name,
            COALESCE(m."QT1IT2", 0) AS qt1,
            COALESCE(m."QT2IT2", 0) AS qt2,
            COALESCE(m."UC1IT2", 0) AS uc1,
            COALESCE(m."UC2IT2", 0) AS uc2,
            COALESCE(m."CT1IT2", 0) AS ct1,
            COALESCE(m."CT2IT2", 0) AS ct2,
            TRIM(COALESCE(m."DESIT2", '')) AS description
        FROM iszdta."BIKIT2" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON COALESCE(TRIM(m."SERIT2"), '') != '' AND TRIM(m."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(m."COLIT2") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(m."FWHIT2") = TRIM(fw."CNOCDE") AND TRIM(fw."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(m."TWHIT2") = TRIM(tw."CNOCDE") AND TRIM(tw."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" br ON TRIM(m."CMPIT2") || TRIM(m."BRNIT2") = TRIM(br."CNOCDE") AND TRIM(br."CIDCDE") = 'BN'
        WHERE {where_clause}
        ORDER BY {order_by}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    dc_mv = _load_dc_mv_maps(db)
    items: List[Dict[str, Any]] = []
    total_qty = 0.0
    total_qty2 = 0.0
    total_amount = 0.0

    for r in rows:
        fom = r["form_flag"]
        if effective_sort == "1":
            eff_dcd = "220" if fom == "1" else "221"
            eff_mov = "02" if fom == "1" else "01"
        else:
            eff_dcd = r["raw_doc_code"]
            eff_mov = r["raw_mov_type"]

        qt1 = float(r["qt1"] or 0)
        qt2 = float(r["qt2"] or 0)
        uc1 = float(r["uc1"] or 0)
        uc2 = float(r["uc2"] or 0)
        ct1 = float(r["ct1"] or 0)
        ct2 = float(r["ct2"] or 0)
        cost1 = (qt1 * uc1) if uc1 != 0 else ct1
        cost2 = (qt2 * uc2) if uc2 != 0 else ct2
        line_amt = round(cost1 + cost2, 2)
        unit_cost = round(uc1 if uc1 != 0 else (ct1 / qt1 if qt1 else 0.0), 2)

        d_val = int(r["doc_date"]) if r["doc_date"] is not None else 0
        dc_info = dc_mv["DC"].get(eff_dcd, {"th": eff_dcd, "en": eff_dcd})
        mv_info = dc_mv["MV"].get(eff_mov, {"th": eff_mov, "en": eff_mov})

        total_qty += qt1
        total_qty2 += qt2
        total_amount += line_amt

        items.append({
            "status": r["status"],
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "branch_name": r["branch_name"],
            "doc_date": d_val,
            "doc_date_formatted": format_as400_date(d_val),
            "form_flag": fom,
            "mov_type": eff_mov,
            "mov_name": mv_info["th"],
            "mov_name_en": mv_info["en"],
            "doc_code": eff_dcd,
            "doc_name": dc_info["th"],
            "doc_name_en": dc_info["en"],
            "doc_no": int(r["doc_no"]) if r["doc_no"] is not None else 0,
            "seq_no": int(r["seq_no"]) if r["seq_no"] is not None else 0,
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "item_name_en": r["item_name_en"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "color_name_en": r["color_name_en"],
            "cvt_qty": float(r["cvt_qty"] or 1),
            "unit": r["unit"],
            "unit2": r["unit2"],
            "unit_en": r["unit_en"],
            "unit2_en": r["unit2_en"],
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "from_whs": r["from_whs"],
            "from_wh_name": r["from_wh_name"],
            "to_whs": r["to_whs"],
            "to_wh_name": r["to_wh_name"],
            "qty": qt1,
            "qty2": qt2,
            "cost": unit_cost,
            "total_amount": line_amt,
            "description": r["description"],
        })

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_qty2": total_qty2,
        "total_amount": round(total_amount, 2),
        "sort_by": effective_sort,
        "items": items,
    }
