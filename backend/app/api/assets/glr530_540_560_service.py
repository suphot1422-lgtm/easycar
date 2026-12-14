"""
GLR530C, GLR540C & GLR560C Business Logic Service
Replicates AS/400 GLR530 (Register), GLR540/541/542 (Movements), and GLR560 (Sale Gain/Loss).
"""
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    format_as400_date,
    load_asset_group_names,
    load_branch_names,
    load_department_names,
    load_doc_type_names,
    make_asset_code,
    parse_date_to_as400,
)
from app.api.assets.asset_reports_common import (
    _d2,
    compute_asset_depreciation_as_of,
    get_fiscal_year_bounds,
    load_disposal_and_transfer_maps,
    load_report_filters_meta,
    ymd_sort_key,
)
from app.api.assets.glr510_520_service import _fetch_grouped_assets, _today_as400


def get_glr530_report(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    item_from: Optional[str] = None,
    item_to: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    dep_type: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    brn_f = (branch_code or "").strip()
    grp_f = (asset_group or "").strip()
    it_from = (item_from or "").strip().upper()
    it_to = (item_to or "").strip().upper()
    df_num = parse_date_to_as400(date_from) if date_from else 0
    dt_num = parse_date_to_as400(date_to) if date_to else 0

    as_num = dt_num or _today_as400()
    bounds = get_fiscal_year_bounds(db, cmp_c, as_num)
    assets = _fetch_grouped_assets(db, cmp_c)
    ev = load_disposal_and_transfer_maps(db, cmp_c)
    branch_names = load_branch_names(db, cmp_c)
    dept_names = load_department_names(db, cmp_c)
    group_names = load_asset_group_names(db)
    meta = load_report_filters_meta(db, cmp_c)

    items: List[Dict[str, Any]] = []
    sub_branch: Dict[str, Dict[str, Any]] = {}

    for a in assets:
        brn = a["branch_code"]
        grp = a["group_code"]
        typ_c = a["type_code"]
        ser = a["serial_no"]
        if brn_f and brn != brn_f:
            continue
        if grp_f and grp != grp_f:
            continue
        if grp_f:
            sub_item = typ_c[2:4]
            if it_from and sub_item < it_from:
                continue
            if it_to and sub_item > it_to:
                continue
        if dep_type == "1" and a["dep_type"] != "100":
            continue
        if dep_type == "2" and a["dep_type"] != "101":
            continue

        k = (grp, typ_c, ser)
        tr_in = ev["transfers_in"].get(k)
        pur = ev["purchases"].get(k)
        src_as2 = tr_in or pur
        gl_dt_num = int((src_as2 or {}).get("rdt") or a["rdv_ymd"] or 0)
        if df_num and ymd_sort_key(gl_dt_num) < ymd_sort_key(df_num):
            continue
        if dt_num and ymd_sort_key(gl_dt_num) > ymd_sort_key(dt_num):
            continue

        # RTNFND original invoice lookup for transfer-in
        inv_no = a["rno"]
        inv_dt_num = a["rdv_ymd"]
        if tr_in:
            paired = [x for x in ev["by_rno"].get(f"607:{tr_in['rno']}", []) if int(x["rsq"]) == int(tr_in["rsq"]) - 1]
            if paired:
                orig_p = ev["by_bar"].get(paired[0]["bar"])
                if orig_p:
                    inv_no = orig_p["rno"]
                    inv_dt_num = int(orig_p["rdv"] or 0)
        elif pur:
            inv_no = pur["rno"]
            inv_dt_num = int(pur["rdv"] or 0)

        # CALBAL disposal lookup (604/605/609)
        disps = ev["disposals"].get(k, [])
        disp = disps[-1] if disps else None
        disp_date = format_as400_date(disp["rdv"]) if disp else ""
        disp_doc = disp["rno"].split("/")[-1].strip() if disp and disp.get("rno") else ""
        status = "S" if (disp and disp["rcd"] == "604") else "D" if (disp and disp["rcd"] == "605") else "N" if (disp and disp["rcd"] == "609") else "A"

        calc = compute_asset_depreciation_as_of(a["rows"], as_num, bounds["bf_ymd"], bounds["bl_ymd"], is_oct_sep=False)

        item = {
            "branch_code": brn,
            "branch_name": branch_names.get(brn, f"สาขา {brn}"),
            "dept_code": a["dept_code"],
            "dept_name": dept_names.get(a["dept_code"], f"แผนก {a['dept_code']}"),
            "group_code": grp,
            "group_name": group_names.get(grp, f"หมวด {grp}"),
            "gl_date": format_as400_date(gl_dt_num),
            "gl_doc_no": int((src_as2 or {}).get("rdn") or 0),
            "gl_book": str((src_as2 or {}).get("rdc") or a["rcd"] or ""),
            "invoice_no": inv_no,
            "invoice_date": format_as400_date(inv_dt_num),
            "barcode": a["barcode"],
            "asset_code": make_asset_code(grp, typ_c, ser),
            "asset_name": a["asset_name"],
            "vendor_code": a["vendor_code"],
            "cost": calc["cost"],
            "accumulated_depreciation": calc["bl_acc_dep"],
            "net_book_value": calc["bl_value"],
            "salvage_value": a["salvage"],
            "start_date": format_as400_date(a["sdt_ymd"] or a["rdv_ymd"]),
            "end_date": format_as400_date(a["edt_ymd"]),
            "years": a["years"],
            "dep_type": a["dep_type"],
            "disposal_date": disp_date,
            "disposal_doc_no": disp_doc,
            "status": status,
        }
        items.append(item)

        sb = sub_branch.setdefault(brn, {
            "branch_code": brn, "branch_name": item["branch_name"],
            "count": 0, "cost": 0.0, "accumulated_depreciation": 0.0, "net_book_value": 0.0,
        })
        sb["count"] += 1
        sb["cost"] = round(sb["cost"] + item["cost"], 2)
        sb["accumulated_depreciation"] = round(sb["accumulated_depreciation"] + item["accumulated_depreciation"], 2)
        sb["net_book_value"] = round(sb["net_book_value"] + item["net_book_value"], 2)

    return {
        **meta,
        "total": len(items),
        "items": items,
        "subtotals_by_branch": list(sub_branch.values()),
        "grand_total": {
            "count": len(items),
            "cost": round(sum(i["cost"] for i in items), 2),
            "accumulated_depreciation": round(sum(i["accumulated_depreciation"] for i in items), 2),
            "net_book_value": round(sum(i["net_book_value"] for i in items), 2),
        },
    }


def get_glr540_report(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    tx_type: str = "ALL",
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    brn_f = (branch_code or "").strip()
    grp_f = (asset_group or "").strip()
    df_num = parse_date_to_as400(date_from) if date_from else 0
    dt_num = parse_date_to_as400(date_to) if date_to else 0
    as_num = dt_num or _today_as400()
    bounds = get_fiscal_year_bounds(db, cmp_c, as_num)

    # Preload BIKAS1 rows keyed by (brn, asb, ast, ser)
    as1_rows = db.execute(text("""
        SELECT TRIM("BRNAS1") AS brn, TRIM("ASBAS1") AS asb, TRIM("ASTAS1") AS ast,
               COALESCE("SERAS1", 0) AS ser, COALESCE("YPSAS1", 0) AS yps,
               COALESCE("STDAS1", 0) AS std_ymd, COALESCE("ENDAS1", 0) AS end_ymd,
               COALESCE("CSTAS1", 0) AS cst, COALESCE("ADPAS1", 0) AS adp, COALESCE("TATAS1", 0) AS tat,
               COALESCE("A01AS1", 0) AS a01, COALESCE("A02AS1", 0) AS a02, COALESCE("A03AS1", 0) AS a03,
               COALESCE("A04AS1", 0) AS a04, COALESCE("A05AS1", 0) AS a05, COALESCE("A06AS1", 0) AS a06,
               COALESCE("A07AS1", 0) AS a07, COALESCE("A08AS1", 0) AS a08, COALESCE("A09AS1", 0) AS a09,
               COALESCE("A10AS1", 0) AS a10, COALESCE("A11AS1", 0) AS a11, COALESCE("A12AS1", 0) AS a12
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND COALESCE(NULLIF(TRIM("STSAS1"), ''), 'A') = 'A'
        ORDER BY "YPSAS1" ASC
    """), {"cmp": cmp_c}).mappings().fetchall()
    as1_map: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = {}
    for r in as1_rows:
        k = (r["brn"].zfill(2)[:2], r["asb"], r["ast"], int(r["ser"]))
        as1_map.setdefault(k, []).append({
            "YPSAS1": int(r["yps"]), "STDAS1": int(r["std_ymd"]), "ENDAS1": int(r["end_ymd"]),
            "CSTAS1": float(r["cst"]), "ADPAS1": float(r["adp"]), "TATAS1": float(r["tat"]),
            **{f"A{m:02d}AS1": float(r[f"a{m:02d}"]) for m in range(1, 13)},
        })

    # Preload BIKIT2 607 transfer pairs & BIKVM1 vendor names
    it2_rows = db.execute(text("""
        SELECT TRIM("BRNIT2") AS brn, TRIM("DCDIT2") AS dcd, COALESCE("DNOIT2", 0) AS dno,
               COALESCE("SEQIT2", 0) AS seq, TRIM("ITNIT2") AS itn, TRIM("SERIT2") AS ser_bar
        FROM iszdta."BIKIT2"
        WHERE "CMPIT2" = :cmp AND TRIM("DCDIT2") = '607' AND COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') = 'A'
    """), {"cmp": cmp_c}).mappings().fetchall()
    it2_map = {(r["brn"], str(r["dcd"]), int(r["dno"]), int(r["seq"])): str(r["ser_bar"]) for r in it2_rows}

    vm_rows = db.execute(text('SELECT TRIM("VNOVM1") AS vno, TRIM(COALESCE("TNMVM1", \'\')) AS tnm FROM iszdta."BIKVM1"')).mappings().fetchall()
    vm_map = {str(r["vno"]): str(r["tnm"]) for r in vm_rows}

    as2_rows = db.execute(text("""
        SELECT TRIM("BRNAS2") AS brn, TRIM("ABBAS2") AS abb, TRIM("DEPAS2") AS dep,
               TRIM("RCDAS2") AS rcd, TRIM("RNOAS2") AS rno, COALESCE("RSQAS2", 0) AS rsq,
               COALESCE("RDVAS2", 0) AS rdv, COALESCE("RDTAS2", 0) AS rdt,
               TRIM("RDCAS2") AS rdc, COALESCE("RDNAS2", 0) AS rdn, COALESCE("RSEAS2", 1) AS rse,
               TRIM("ASBAS2") AS asb, TRIM("ASTAS2") AS ast, COALESCE("SERAS2", 0) AS ser,
               TRIM("BARAS2") AS bar, TRIM(COALESCE("PD1AS2", '')) AS pd1, TRIM(COALESCE("VNOAS2", '')) AS vno,
               COALESCE("STDAS2", 0) AS std_ymd, COALESCE("FDTAS2", 0) AS fdt_ymd, COALESCE("ENDAS2", 0) AS end_ymd,
               COALESCE("YARAS2", 0) AS yar, COALESCE("CSTAS2", 0) AS cst, COALESCE("ADPAS2", 0) AS adp,
               TRIM(COALESCE("STSAS2", 'A')) AS sts
        FROM iszdta."BIKAS2"
        WHERE "CMPAS2" = :cmp AND COALESCE(NULLIF(TRIM("STSAS2"), ''), 'A') != 'I'
        ORDER BY "ASBAS2", "RDVAS2" DESC, "RNOAS2" DESC, "RSQAS2" ASC
    """), {"cmp": cmp_c}).mappings().fetchall()

    tx_rcd_map = {"1": "603", "2": "604", "3": "607", "4": "607", "5": "605", "6": "609"}
    target_rcd = tx_rcd_map.get(tx_type)
    branch_names = load_branch_names(db, cmp_c)
    group_names = load_asset_group_names(db)
    doc_labels = load_doc_type_names(db)
    meta = load_report_filters_meta(db, cmp_c)

    items: List[Dict[str, Any]] = []
    sub_grp: Dict[str, Dict[str, Any]] = {}
    for r in as2_rows:
        rcd = str(r["rcd"] or "")
        rsq = int(r["rsq"] or 0)
        brn = str(r["brn"] or "").zfill(2)[:2]
        abb = str(r["abb"] or brn).zfill(2)[:2]
        asb = str(r["asb"] or "")

        if target_rcd and rcd != target_rcd:
            continue
        if tx_type == "3" and not (rcd == "607" and rsq % 10 == 0):
            continue
        if tx_type == "4" and not (rcd == "607" and rsq % 10 != 0):
            continue

        row_brn = abb if (tx_type == "4" or (rcd == "607" and rsq % 10 != 0)) else brn
        if brn_f and row_brn != brn_f:
            continue
        if grp_f and asb != grp_f:
            continue

        dt_chk = int(r["rdt"] or r["rdv"] or 0)
        if df_num and ymd_sort_key(dt_chk) < ymd_sort_key(df_num):
            continue
        if dt_num and ymd_sort_key(dt_chk) > ymd_sort_key(dt_num):
            continue

        ser = int(r["ser"] or 0)
        ast = str(r["ast"] or "")
        cost = float(_d2(r["cst"]))
        key1 = (row_brn, asb, ast, ser)
        hist = as1_map.get(key1, [])
        if tx_type == "4":
            acc_dep = float(_d2(hist[0]["ADPAS1"])) if hist else float(_d2(r["adp"]))
        elif rcd in ("604", "605", "609") and float(_d2(r["adp"])) > 0:
            acc_dep = float(_d2(r["adp"]))
        else:
            acc_dep = compute_asset_depreciation_as_of(hist, as_num, bounds["bf_ymd"], bounds["bl_ymd"])["bl_acc_dep"]
        nbv = round(max(0.0, cost - acc_dep), 2)

        bar = str(r["bar"] or "") or make_asset_code(asb, ast, ser)
        other_bar = ""
        if rcd == "607":
            rdn = int(r["rdn"] or 0)
            other_bar = it2_map.get((brn, "607", rdn, rsq), "") or it2_map.get((brn, "607", rdn, int(r["rse"] or 1) * 10), "")

        m_label = (
            "โอนออกทรัพย์สิน" if (rcd == "607" and rsq % 10 == 0)
            else "รับโอนทรัพย์สิน" if (rcd == "607" and rsq % 10 != 0)
            else doc_labels.get(rcd, f"ประเภท {rcd}")
        )
        item = {
            "branch_code": row_brn,
            "branch_name": branch_names.get(row_brn, f"สาขา {row_brn}"),
            "dept_code": str(r["dep"] or "00").zfill(2)[:2],
            "group_code": asb,
            "group_name": group_names.get(asb, f"หมวด {asb}"),
            "rcd_type": rcd,
            "movement_type": m_label,
            "gl_date": format_as400_date(dt_chk),
            "gl_doc_no": int(r["rdn"] or 0),
            "gl_book": str(r["rdc"] or ""),
            "doc_no": str(r["rno"] or ""),
            "date": format_as400_date(r["rdv"]),
            "asset_code": make_asset_code(asb, ast, ser),
            "barcode": bar,
            "transfer_barcode": other_bar,
            "asset_name": str(r["pd1"] or ast),
            "vendor_code": str(r["vno"] or ""),
            "vendor_name": vm_map.get(str(r["vno"] or ""), ""),
            "start_date": format_as400_date(r["std_ymd"]),
            "end_date": format_as400_date(r["fdt_ymd"] or r["end_ymd"]),
            "years": int(r["yar"] or 0),
            "cost": cost,
            "acc_dep": acc_dep,
            "book_value": nbv,
            "status": str(r["sts"] or "A"),
        }
        items.append(item)
        sg = sub_grp.setdefault(asb, {"group_code": asb, "group_name": item["group_name"], "count": 0, "cost": 0.0, "acc_dep": 0.0, "book_value": 0.0})
        sg["count"] += 1
        sg["cost"] = round(sg["cost"] + cost, 2)
        sg["acc_dep"] = round(sg["acc_dep"] + acc_dep, 2)
        sg["book_value"] = round(sg["book_value"] + nbv, 2)

    return {
        **meta,
        "total": len(items),
        "items": items,
        "subtotals_by_group": list(sub_grp.values()),
        "grand_total": {
            "count": len(items),
            "cost": round(sum(i["cost"] for i in items), 2),
            "acc_dep": round(sum(i["acc_dep"] for i in items), 2),
            "book_value": round(sum(i["book_value"] for i in items), 2),
        },
    }


def get_glr560_report(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    as_date: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    report_lang: str = "1",
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    brn_f = (branch_code or "").strip()
    grp_f = (asset_group or "").strip()
    df_num = parse_date_to_as400(date_from) if date_from else 0
    dt_num = parse_date_to_as400(date_to) if date_to else 0
    as_num = parse_date_to_as400(as_date) if as_date else _today_as400()
    bounds = get_fiscal_year_bounds(db, cmp_c, as_num)

    # Active sale records (BIKAS2 RCDAS2='604')
    rows = db.execute(text("""
        SELECT TRIM(a2."BRNAS2") AS brn, TRIM(a2."ASBAS2") AS asb, TRIM(a2."ASTAS2") AS ast,
               COALESCE(a2."SERAS2", 0) AS ser, TRIM(a2."RNOAS2") AS rno,
               COALESCE(a2."RSQAS2", 0) AS rsq, COALESCE(a2."RDVAS2", 0) AS rdv,
               COALESCE(a2."STDAS2", 0) AS std_ymd, COALESCE(a2."ENDAS2", 0) AS end_ymd,
               COALESCE(a2."CSTAS2", 0) AS cst, COALESCE(a2."ADPAS2", 0) AS adp,
               COALESCE(a2."SALAS2", 0) AS sal_as2, TRIM(COALESCE(a2."PD1AS2", '')) AS pd1,
               TRIM(a2."BARAS2") AS bar,
               COALESCE(it2."AT1IT2", 0) AS it2_price,
               COALESCE(sv1."VAMSV1", 0) AS sv1_vat
        FROM iszdta."BIKAS2" a2
        LEFT JOIN iszdta."BIKIT2" it2
            ON it2."CMPIT2" = a2."CMPAS2" AND it2."BRNIT2" = a2."BRNAS2"
           AND TRIM(it2."DCDIT2") = '604' AND it2."DNOIT2" = COALESCE(a2."RDNAS2", 0)
           AND it2."SEQIT2" = COALESCE(a2."RSQAS2", 10)
        LEFT JOIN iszdta."BIKSV1" sv1
            ON sv1."CMPSV1" = a2."CMPAS2" AND TRIM(sv1."RCDSV1") = '112'
           AND sv1."RDNSV1" = COALESCE(a2."RDNAS2", 0) AND TRIM(sv1."RDCSV1") = '604'
        WHERE a2."CMPAS2" = :cmp AND a2."RCDAS2" = '604'
          AND COALESCE(NULLIF(TRIM(a2."STSAS2"), ''), 'A') != 'I'
        ORDER BY a2."BRNAS2", a2."ASBAS2", a2."ENDAS2" DESC, a2."RDVAS2" DESC
    """), {"cmp": cmp_c}).mappings().fetchall()

    # Preload BIKAS1 for SIMCAL as of as_num
    as1_rows = db.execute(text("""
        SELECT TRIM("BRNAS1") AS brn, TRIM("ASBAS1") AS asb, TRIM("ASTAS1") AS ast,
               COALESCE("SERAS1", 0) AS ser, COALESCE("YPSAS1", 0) AS yps,
               COALESCE("STDAS1", 0) AS std_ymd, COALESCE("ENDAS1", 0) AS end_ymd,
               COALESCE("CSTAS1", 0) AS cst, COALESCE("ADPAS1", 0) AS adp, COALESCE("TATAS1", 0) AS tat,
               COALESCE("A01AS1", 0) AS a01, COALESCE("A02AS1", 0) AS a02, COALESCE("A03AS1", 0) AS a03,
               COALESCE("A04AS1", 0) AS a04, COALESCE("A05AS1", 0) AS a05, COALESCE("A06AS1", 0) AS a06,
               COALESCE("A07AS1", 0) AS a07, COALESCE("A08AS1", 0) AS a08, COALESCE("A09AS1", 0) AS a09,
               COALESCE("A10AS1", 0) AS a10, COALESCE("A11AS1", 0) AS a11, COALESCE("A12AS1", 0) AS a12
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND COALESCE(NULLIF(TRIM("STSAS1"), ''), 'A') = 'A'
        ORDER BY "YPSAS1" ASC
    """), {"cmp": cmp_c}).mappings().fetchall()
    as1_map: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = {}
    for r in as1_rows:
        k = (r["brn"].zfill(2)[:2], r["asb"], r["ast"], int(r["ser"]))
        as1_map.setdefault(k, []).append({
            "YPSAS1": int(r["yps"]), "STDAS1": int(r["std_ymd"]), "ENDAS1": int(r["end_ymd"]),
            "CSTAS1": float(r["cst"]), "ADPAS1": float(r["adp"]), "TATAS1": float(r["tat"]),
            **{f"A{m:02d}AS1": float(r[f"a{m:02d}"]) for m in range(1, 13)},
        })

    branch_names = load_branch_names(db, cmp_c)
    group_names = load_asset_group_names(db)
    meta = load_report_filters_meta(db, cmp_c)

    items: List[Dict[str, Any]] = []
    sub_grp: Dict[str, Dict[str, Any]] = {}
    sub_brn: Dict[str, Dict[str, Any]] = {}

    for r in rows:
        brn = str(r["brn"] or "").zfill(2)[:2]
        asb = str(r["asb"] or "")
        ast = str(r["ast"] or "")
        ser = int(r["ser"] or 0)
        if brn_f and brn != brn_f:
            continue
        if grp_f and asb != grp_f:
            continue

        sale_dt = int(r["rdv"] or r["end_ymd"] or 0)
        if df_num and ymd_sort_key(sale_dt) < ymd_sort_key(df_num):
            continue
        if dt_num and ymd_sort_key(sale_dt) > ymd_sort_key(dt_num):
            continue

        cost = float(_d2(r["cst"]))
        hist = as1_map.get((brn, asb, ast, ser), [])
        sim_dep = compute_asset_depreciation_as_of(hist, as_num, bounds["bf_ymd"], bounds["bl_ymd"])["bl_acc_dep"] if hist else 0.0
        acc_dep = float(_d2(r["adp"])) if float(_d2(r["adp"])) > 0 else sim_dep
        book_val = round(max(0.0, cost - acc_dep), 2)

        sale_price = float(_d2(r["it2_price"])) or float(_d2(r["sal_as2"]))
        vat_amt = float(_d2(r["sv1_vat"])) or float((Decimal(str(sale_price)) * Decimal("0.07")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
        total_sold = round(sale_price + vat_amt, 2)
        gain_loss = round(sale_price - book_val, 2)

        item = {
            "branch_code": brn,
            "branch_name": branch_names.get(brn, f"สาขา {brn}"),
            "group_code": asb,
            "group_name": group_names.get(asb, f"หมวด {asb}"),
            "doc_no": str(r["rno"] or ""),
            "sale_date": format_as400_date(sale_dt),
            "purchase_date": format_as400_date(r["std_ymd"]),
            "asset_code": make_asset_code(asb, ast, ser),
            "barcode": str(r["bar"] or "") or make_asset_code(asb, ast, ser),
            "asset_name": str(r["pd1"] or ast),
            "unit_qty": 1,
            "cost": cost,
            "acc_dep": acc_dep,
            "book_value": book_val,
            "sale_price": sale_price,
            "vat_amount": vat_amt,
            "total_sold": total_sold,
            "gain_loss": gain_loss,
            "gain_loss_type": "กำไรจากการขาย" if gain_loss > 0 else "ขาดทุนจากการขาย" if gain_loss < 0 else "เท่าทุน",
        }
        items.append(item)

        sg = sub_grp.setdefault(asb, {"group_code": asb, "group_name": item["group_name"], "count": 0, "cost": 0.0, "acc_dep": 0.0, "book_value": 0.0, "sale_price": 0.0, "vat_amount": 0.0, "total_sold": 0.0, "gain_loss": 0.0})
        sb = sub_brn.setdefault(brn, {"branch_code": brn, "branch_name": item["branch_name"], "count": 0, "cost": 0.0, "acc_dep": 0.0, "book_value": 0.0, "sale_price": 0.0, "vat_amount": 0.0, "total_sold": 0.0, "gain_loss": 0.0})
        for bucket in (sg, sb):
            bucket["count"] += 1
            for kf in ("cost", "acc_dep", "book_value", "sale_price", "vat_amount", "total_sold", "gain_loss"):
                bucket[kf] = round(bucket[kf] + item[kf], 2)

    return {
        **meta,
        "as_date": format_as400_date(as_num),
        "total": len(items),
        "items": items,
        "subtotals_by_group": list(sub_grp.values()),
        "subtotals_by_branch": list(sub_brn.values()),
        "grand_total": {
            "count": len(items),
            **{kf: round(sum(i[kf] for i in items), 2) for kf in ("cost", "acc_dep", "book_value", "sale_price", "vat_amount", "total_sold", "gain_loss")},
        },
    }
