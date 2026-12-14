"""
GLR510C & GLR520C Business Logic Service
Replicates AS/400 GLR510..GLR516 (Detail Asset Depreciation) & GLR520..GLR521 (Summary Asset Depreciation).
"""
from collections import OrderedDict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    format_as400_date,
    load_asset_group_names,
    load_branch_names,
    load_department_names,
    make_asset_code,
    parse_date_to_as400,
)
from app.api.assets.glm190_service import add_one_day_yymmdd, count_days_duedte
from app.api.assets.asset_reports_common import (
    compute_asset_depreciation_as_of,
    get_fiscal_year_bounds,
    load_disposal_and_transfer_maps,
    load_report_filters_meta,
    month_headers_for,
    ymd_sort_key,
)


def _today_as400() -> int:
    n = datetime.now()
    return int(f"{str(n.year)[-2:]}{n.month:02d}{n.day:02d}")


def _fetch_grouped_assets(db: Session, cmp: str) -> List[Dict[str, Any]]:
    rows = db.execute(text("""
        SELECT TRIM("BRNAS1") AS brn, TRIM("DEPAS1") AS dep, TRIM("ASBAS1") AS asb,
               TRIM("ASTAS1") AS ast, COALESCE("SERAS1", 0) AS ser, COALESCE("YPSAS1", 0) AS yps,
               TRIM(COALESCE("TYPAS1", '101')) AS typ, COALESCE("STDAS1", 0) AS std_ymd,
               COALESCE("ENDAS1", 0) AS end_ymd, COALESCE("RDVAS1", 0) AS rdv_ymd,
               COALESCE("SDTAS1", 0) AS sdt_ymd, COALESCE("EDTAS1", 0) AS edt_ymd,
               COALESCE("ADTAS1", 0) AS adt_ymd, COALESCE("YARAS1", 0) AS yar,
               COALESCE("CSTAS1", 0) AS cst, COALESCE("ADPAS1", 0) AS adp, COALESCE("SALAS1", 0) AS sal,
               COALESCE("TATAS1", 0) AS tat,
               COALESCE("A01AS1", 0) AS a01, COALESCE("A02AS1", 0) AS a02, COALESCE("A03AS1", 0) AS a03,
               COALESCE("A04AS1", 0) AS a04, COALESCE("A05AS1", 0) AS a05, COALESCE("A06AS1", 0) AS a06,
               COALESCE("A07AS1", 0) AS a07, COALESCE("A08AS1", 0) AS a08, COALESCE("A09AS1", 0) AS a09,
               COALESCE("A10AS1", 0) AS a10, COALESCE("A11AS1", 0) AS a11, COALESCE("A12AS1", 0) AS a12,
               TRIM(COALESCE("PD1AS1", '')) AS pd1, TRIM(COALESCE("RCDAS1", '')) AS rcd,
               TRIM(COALESCE("RNOAS1", '')) AS rno, TRIM(COALESCE("VNOAS1", '')) AS vno,
               TRIM(COALESCE("BARAS1", '')) AS bar
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND COALESCE(NULLIF(TRIM("STSAS1"), ''), 'A') = 'A'
        ORDER BY TRIM("ASBAS1"), TRIM("TYPAS1"), TRIM("BRNAS1"), TRIM("DEPAS1"),
                 TRIM("ASTAS1"), "SERAS1", "YPSAS1"
    """), {"cmp": cmp}).mappings().fetchall()

    grouped: OrderedDict[Tuple[str, str, str, int], Dict[str, Any]] = OrderedDict()
    for r in rows:
        key = (r["brn"].zfill(2)[:2], r["asb"], r["ast"], int(r["ser"]))
        raw_row = {
            "YPSAS1": int(r["yps"]),
            "STDAS1": int(r["std_ymd"]),
            "ENDAS1": int(r["end_ymd"]),
            "CSTAS1": float(r["cst"]),
            "ADPAS1": float(r["adp"]),
            "TATAS1": float(r["tat"]),
            **{f"A{m:02d}AS1": float(r[f"a{m:02d}"]) for m in range(1, 13)},
        }
        if key not in grouped:
            grouped[key] = {
                "branch_code": key[0],
                "dept_code": str(r["dep"] or "00").zfill(2)[:2],
                "group_code": key[1],
                "type_code": key[2],
                "serial_no": key[3],
                "dep_type": str(r["typ"] or "101"),
                "rdv_ymd": int(r["rdv_ymd"]),
                "sdt_ymd": int(r["sdt_ymd"]),
                "edt_ymd": int(r["edt_ymd"]),
                "adt_ymd": int(r["adt_ymd"]),
                "years": int(r["yar"]),
                "salvage": float(r["sal"]),
                "asset_name": str(r["pd1"] or key[2]),
                "rcd": str(r["rcd"] or ""),
                "rno": str(r["rno"] or ""),
                "vendor_code": str(r["vno"] or ""),
                "barcode": str(r["bar"] or "") or make_asset_code(key[1], key[2], key[3]),
                "rows": [],
            }
        grouped[key]["rows"].append(raw_row)
    return list(grouped.values())


def _load_ac1_names(db: Session, cmp: str) -> Dict[Tuple[str, str, str, str], Dict[str, str]]:
    rows = db.execute(text("""
        SELECT TRIM("AGPAC1") AS agp, TRIM("ASGAC1") AS asg,
               LPAD(TRIM("ATPAC1"), 2, '0') AS atp, LPAD(TRIM("ARNAC1"), 2, '0') AS arn,
               TRIM(COALESCE("TNMAC1", '')) AS th, TRIM(COALESCE("ENMAC1", '')) AS en
        FROM iszdta."GSKAC1" WHERE "CMPAC1" = :cmp
    """), {"cmp": cmp}).mappings().fetchall()
    return {
        (str(r["agp"]), str(r["asg"]), str(r["atp"]), str(r["arn"])): {"th": str(r["th"]), "en": str(r["en"])}
        for r in rows
    }


def get_glr510_report(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    asset_code: Optional[str] = None,
    serial_from: int = 0,
    serial_to: int = 0,
    vendor_from: Optional[str] = None,
    vendor_to: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_date: Optional[str] = None,
    bal_left_mode: str = "1",
    dep_type: Optional[str] = None,
    report_by: str = "3",
    report_lang: str = "1",
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    brn_f = (branch_code or "").strip()
    grp_f = (asset_group or "").strip()
    ast_f = (asset_code or "").strip().upper()
    v_from = (vendor_from or "").strip()
    v_to = (vendor_to or "").strip()
    df_num = parse_date_to_as400(date_from) if date_from else 0
    dt_num = parse_date_to_as400(date_to) if date_to else 0
    as_num = parse_date_to_as400(as_date) if as_date else _today_as400()
    as_yy = as_num // 10000

    bounds = get_fiscal_year_bounds(db, cmp_c, as_num)
    is_oct_sep = bounds["is_oct_sep"] and report_by == "4"
    bf_ymd, bl_ymd = bounds["bf_ymd"], bounds["bl_ymd"]

    assets = _fetch_grouped_assets(db, cmp_c)
    ev = load_disposal_and_transfer_maps(db, cmp_c)
    branch_names = load_branch_names(db, cmp_c)
    dept_names = load_department_names(db, cmp_c)
    group_names = load_asset_group_names(db)
    meta = load_report_filters_meta(db, cmp_c)

    mode = report_by if report_by in ("1", "2", "3", "4", "5", "6") else "3"
    exclude_disposed = mode in ("2", "5", "6")
    exclude_transfer_out = mode in ("2", "3", "5", "6")
    use_sdt_range = mode in ("3", "4")

    items: List[Dict[str, Any]] = []
    sub_group: Dict[str, Dict[str, Any]] = {}
    sub_branch: Dict[str, Dict[str, Any]] = {}

    for a in assets:
        brn = a["branch_code"]
        grp = a["group_code"]
        typ_code = a["type_code"]
        ser = a["serial_no"]
        if brn_f and brn != brn_f:
            continue
        if grp_f and grp != grp_f:
            continue
        if mode in ("1", "3", "4") and ast_f and typ_code != ast_f:
            continue
        if serial_from > 0 and ser < serial_from:
            continue
        if serial_to > 0 and ser > serial_to:
            continue
        if dep_type == "1" and a["dep_type"] != "100":
            continue
        if dep_type == "2" and a["dep_type"] != "101":
            continue

        vnd = a["vendor_code"]
        if v_from and vnd < v_from:
            continue
        if v_to and vnd > v_to:
            continue

        # Acquisition cutoff
        if ymd_sort_key(a["rdv_ymd"]) > ymd_sort_key(as_num):
            continue
        d_chk = a["sdt_ymd"] if use_sdt_range else a["rdv_ymd"]
        if df_num and ymd_sort_key(d_chk) < ymd_sort_key(df_num):
            continue
        if dt_num and ymd_sort_key(d_chk) > ymd_sort_key(dt_num):
            continue

        k = (grp, typ_code, ser)
        tr_in = ev["transfers_in"].get(k)
        tr_out = ev["transfers_out"].get(k)
        disps = ev["disposals"].get(k, [])

        if tr_in and ymd_sort_key(tr_in["rdv"]) > ymd_sort_key(as_num):
            continue
        if exclude_transfer_out and tr_out and ymd_sort_key(tr_out["rdv"]) <= ymd_sort_key(as_num):
            continue
        if exclude_disposed and any(ymd_sort_key(d["rdv"]) <= ymd_sort_key(as_num) for d in disps):
            continue
        if mode == "3":
            prior_sale = next((d for d in disps if d["rcd"] == "604" and (int(d["rdt"] or d["rdv"]) // 10000) < as_yy), None)
            if prior_sale:
                continue

        calc = compute_asset_depreciation_as_of(a["rows"], as_num, bf_ymd, bl_ymd, is_oct_sep=is_oct_sep)
        if bal_left_mode == "2" and round(calc["bl_value"], 2) != 1.00:
            continue

        # Transfer-from info for Mode 3
        tr_from_bar = ""
        orig_rec_date = ""
        if tr_in:
            paired = [x for x in ev["by_rno"].get(f"607:{tr_in['rno']}", []) if int(x["rsq"]) == int(tr_in["rsq"]) - 1]
            if paired:
                tr_from_bar = paired[0]["bar"]
                orig_p = ev["by_bar"].get(tr_from_bar)
                if orig_p:
                    orig_rec_date = format_as400_date(orig_p["rdv"])

        depr_days = 0
        if a["rdv_ymd"] and a["edt_ymd"]:
            d_cnt, _ = count_days_duedte(a["rdv_ymd"], a["edt_ymd"])
            depr_days = max(0, d_cnt)
        pur_date = format_as400_date(add_one_day_yymmdd(a["adt_ymd"])) if a["adt_ymd"] else format_as400_date(a["rdv_ymd"])
        rate_pct = int(100 // a["years"]) if a["years"] > 0 else 0

        item = {
            "branch_code": brn,
            "branch_name": branch_names.get(brn, f"สาขา {brn}"),
            "dept_code": a["dept_code"],
            "dept_name": dept_names.get(a["dept_code"], f"แผนก {a['dept_code']}"),
            "group_code": grp,
            "group_name": group_names.get(grp, f"หมวด {grp}"),
            "asset_code": make_asset_code(grp, typ_code, ser),
            "barcode": a["barcode"],
            "asset_name": a["asset_name"],
            "vendor_code": vnd,
            "rec_date": format_as400_date(a["sdt_ymd"] or a["rdv_ymd"]),
            "purchase_date": pur_date,
            "start_date": format_as400_date(a["sdt_ymd"] or a["rdv_ymd"]),
            "end_date": format_as400_date(a["edt_ymd"]),
            "salvage_value": a["salvage"],
            "transfer_from_barcode": tr_from_bar,
            "orig_rec_date": orig_rec_date,
            "rate_pct": rate_pct,
            "depr_days": depr_days,
            "dep_type": a["dep_type"],
            "cost": calc["cost"],
            "bf_acc_dep": calc["bf_acc_dep"],
            "bf_value": calc["bf_value"],
            "cur_period_dep": calc["cur_period_dep"],
            "bl_acc_dep": calc["bl_acc_dep"],
            "bl_value": calc["bl_value"],
            "accumulated_depreciation": calc["bl_acc_dep"],
            "net_book_value": calc["bl_value"],
            **{f"m{m:02d}": calc["months"][m - 1] for m in range(1, 13)},
            "total_depreciation": calc["cur_period_dep"],
        }
        items.append(item)

        sg = sub_group.setdefault(grp, {
            "group_code": grp, "group_name": item["group_name"], "count": 0,
            "cost": 0.0, "bf_acc_dep": 0.0, "bf_value": 0.0, "cur_period_dep": 0.0,
            "bl_acc_dep": 0.0, "bl_value": 0.0, **{f"m{m:02d}": 0.0 for m in range(1, 13)},
        })
        sb = sub_branch.setdefault(brn, {
            "branch_code": brn, "branch_name": item["branch_name"], "count": 0,
            "cost": 0.0, "bf_acc_dep": 0.0, "bf_value": 0.0, "cur_period_dep": 0.0,
            "bl_acc_dep": 0.0, "bl_value": 0.0, **{f"m{m:02d}": 0.0 for m in range(1, 13)},
        })
        for bucket in (sg, sb):
            bucket["count"] += 1
            for k_f in ("cost", "bf_acc_dep", "bf_value", "cur_period_dep", "bl_acc_dep", "bl_value"):
                bucket[k_f] = round(bucket[k_f] + item[k_f], 2)
            for m in range(1, 13):
                mk = f"m{m:02d}"
                bucket[mk] = round(bucket[mk] + item[mk], 2)

    grand_total = {
        "count": len(items),
        **{
            k_f: round(sum(i[k_f] for i in items), 2)
            for k_f in ("cost", "bf_acc_dep", "bf_value", "cur_period_dep", "bl_acc_dep", "bl_value")
        },
        **{f"m{m:02d}": round(sum(i[f"m{m:02d}"] for i in items), 2) for m in range(1, 13)},
    }

    return {
        **meta,
        "report_by": mode,
        "report_lang": report_lang,
        "as_date": format_as400_date(as_num),
        "is_oct_sep": is_oct_sep,
        "month_headers": month_headers_for(is_oct_sep, as_yy),
        "total": len(items),
        "items": items,
        "subtotals_by_group": list(sub_group.values()),
        "subtotals_by_branch": list(sub_branch.values()),
        "grand_total": grand_total,
    }


def get_glr520_report(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    as_date: Optional[str] = None,
    dep_type: Optional[str] = None,
    report_by: str = "1",
    report_lang: str = "1",
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    brn_f = (branch_code or "").strip()
    grp_f = (asset_group or "").strip()
    as_num = parse_date_to_as400(as_date) if as_date else _today_as400()
    mode = "2" if report_by == "2" else "1"

    bounds = get_fiscal_year_bounds(db, cmp_c, as_num)
    assets = _fetch_grouped_assets(db, cmp_c)
    ev = load_disposal_and_transfer_maps(db, cmp_c)
    ac1 = _load_ac1_names(db, cmp_c)
    branch_names = load_branch_names(db, cmp_c)
    group_names = load_asset_group_names(db)
    meta = load_report_filters_meta(db, cmp_c)

    grouped: OrderedDict[Tuple[str, str], Dict[str, Any]] = OrderedDict()
    for a in assets:
        brn = a["branch_code"]
        grp = a["group_code"]
        typ_c = a["type_code"]
        ser = a["serial_no"]
        if brn_f and brn != brn_f:
            continue
        if grp_f and grp != grp_f:
            continue
        if dep_type == "1" and a["dep_type"] != "100":
            continue
        if dep_type == "2" and a["dep_type"] != "101":
            continue
        if ymd_sort_key(a["rdv_ymd"]) > ymd_sort_key(as_num):
            continue

        k = (grp, typ_c, ser)
        tr_in = ev["transfers_in"].get(k)
        tr_out = ev["transfers_out"].get(k)
        disps = ev["disposals"].get(k, [])
        if tr_in and ymd_sort_key(tr_in["rdv"]) > ymd_sort_key(as_num):
            continue
        if mode == "2":
            if tr_out and ymd_sort_key(tr_out["rdv"]) <= ymd_sort_key(as_num):
                continue
            if any(ymd_sort_key(d["rdv"]) <= ymd_sort_key(as_num) for d in disps):
                continue

        calc = compute_asset_depreciation_as_of(a["rows"], as_num, bounds["bf_ymd"], bounds["bl_ymd"], is_oct_sep=False)

        if mode == "1":
            # GLR520 CALBLF / CALBAL zeroing after inclusion in count & cost
            prev_cutoff = ((as_num // 10000) - 1) * 10000 + 1231
            has_prior_disp = any(ymd_sort_key(int(d["rdt"] or d["rdv"])) <= ymd_sort_key(prev_cutoff) for d in disps) or (
                tr_out and ymd_sort_key(int(tr_out["rdt"] or tr_out["rdv"])) <= ymd_sort_key(prev_cutoff)
            )
            has_cur_disp = any(ymd_sort_key(int(d["rdt"] or d["rdv"])) <= ymd_sort_key(as_num) for d in disps) or (
                tr_out and ymd_sort_key(int(tr_out["rdt"] or tr_out["rdv"])) <= ymd_sort_key(as_num)
            )
            if has_prior_disp:
                calc["bf_acc_dep"] = 0.0
                calc["bf_value"] = 0.0
            if has_cur_disp:
                calc["bl_acc_dep"] = 0.0
                calc["bl_value"] = 0.0

        src_as2 = ev["purchases"].get(k) or tr_in
        if src_as2 and src_as2.get("agp"):
            acc_t = (src_as2["agp"], src_as2["asg"], src_as2["atp"].zfill(2), src_as2["arn"].zfill(2))
        else:
            acc_t = (grp[0], grp[1], "00", "00")
        acc_code = f"{acc_t[0]}-{acc_t[1]}-{acc_t[2]}-{acc_t[3]}"
        acc_names = ac1.get(acc_t, {})
        acc_name = acc_names.get("en" if report_lang == "2" else "th") or acc_names.get("th") or group_names.get(grp, f"หมวด {grp}")

        gk = (brn, grp)
        if gk not in grouped:
            grouped[gk] = {
                "branch_code": brn,
                "branch_name": branch_names.get(brn, f"สาขา {brn}"),
                "group_code": grp,
                "group_name": group_names.get(grp, f"หมวด {grp}"),
                "account_code": acc_code,
                "account_name": acc_name,
                "rate_pct": int(100 // a["years"]) if a["years"] > 0 else 0,
                "count": 0,
                "cost": 0.0,
                "bf_acc_dep": 0.0,
                "bf_value": 0.0,
                "cur_period_dep": 0.0,
                "bl_acc_dep": 0.0,
                "bl_value": 0.0,
            }
        g = grouped[gk]
        g["count"] += 1
        for k_f in ("cost", "bf_acc_dep", "bf_value", "cur_period_dep", "bl_acc_dep", "bl_value"):
            g[k_f] = round(g[k_f] + calc[k_f], 2)

    items = list(grouped.values())
    sub_brn: Dict[str, Dict[str, Any]] = {}
    for g in items:
        sb = sub_brn.setdefault(g["branch_code"], {
            "branch_code": g["branch_code"], "branch_name": g["branch_name"], "count": 0,
            "cost": 0.0, "bf_acc_dep": 0.0, "bf_value": 0.0, "cur_period_dep": 0.0, "bl_acc_dep": 0.0, "bl_value": 0.0,
        })
        sb["count"] += g["count"]
        for k_f in ("cost", "bf_acc_dep", "bf_value", "cur_period_dep", "bl_acc_dep", "bl_value"):
            sb[k_f] = round(sb[k_f] + g[k_f], 2)

    return {
        **meta,
        "report_by": mode,
        "as_date": format_as400_date(as_num),
        "total": len(items),
        "items": items,
        "subtotals_by_branch": list(sub_brn.values()),
        "grand_total": {
            "count": sum(g["count"] for g in items),
            **{
                k_f: round(sum(g[k_f] for g in items), 2)
                for k_f in ("cost", "bf_acc_dep", "bf_value", "cur_period_dep", "bl_acc_dep", "bl_value")
            },
        },
    }
