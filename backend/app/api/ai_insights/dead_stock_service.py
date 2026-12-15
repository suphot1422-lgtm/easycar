"""
Dead Stock AI Service — 100% Read-Only analytics on iszdta inventory tables.
"""
from datetime import date
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import norm_pair_qty
from app.utils.unit_conversion import effective_cvt


def yymmdd_to_date(val: Any) -> Optional[date]:
    """Convert AS/400 numeric YYMMDD or YYYYMMDD into Python date safely."""
    try:
        n = int(val or 0)
    except Exception:
        return None
    if n <= 0:
        return None
    s = str(n)
    if len(s) == 8:
        yyyy, mm, dd = int(s[0:4]), int(s[4:6]), int(s[6:8])
    else:
        s = s.zfill(6)[-6:]
        yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
        yyyy = (1957 + yy) if yy >= 55 else (2000 + yy)
    try:
        return date(yyyy, mm, dd)
    except ValueError:
        return None


def fmt_dmy(dt: Optional[date]) -> str:
    """Format date as DD/MM/YY."""
    if not dt:
        return "-"
    return f"{dt.day:02d}/{dt.month:02d}/{str(dt.year)[-2:]}"


_TIER_ORDER = [
    ("CRITICAL", "วิกฤต (> 365 วัน)"),
    ("HIGH", "เสี่ยงสูง (181–365 วัน)"),
    ("WATCH", "เฝ้าระวัง (91–180 วัน)"),
    ("ANOMALY", "ข้อมูลผิดปกติ/ไม่ระบุวันที่"),
    ("HEALTHY", "หมุนเวียนปกติ (≤ 90 วัน)"),
]


def _build_ai_action(tier: str, cost: float, annual_usage: float, age_days: Optional[int]) -> str:
    if tier == "ANOMALY":
        return "ตรวจสอบวันที่รับเข้าและต้นทุนในทะเบียนสต็อก"
    if tier == "CRITICAL":
        if cost >= 500_000:
            return "เร่งจัดแคมเปญส่วนลด/ขายพ่วงแพ็กเกจ (ทุนจมสูง)"
        return "ลดราคาเคลียร์สต็อก 15–25% หรือโอนย้ายข้ามสาขา"
    if tier == "HIGH":
        if annual_usage <= 0:
            return "หยุดสั่งซื้อเพิ่มทันที และจับคู่ขายกับงานบริการ/ซ่อม"
        return "กระตุ้นยอดขายภายใน 60 วัน ก่อนเข้าเกณฑ์ค้างปี"
    if tier == "WATCH":
        return "ติดตามอัตราหมุนเวียนและปรับลดจุดสั่งซื้อใหม่"
    return "รักษาระดับสต็อกปกติ"


def _score_item(
    age_days: Optional[int],
    annual_usage: float,
    days_since_mov: int,
    q1: float,
    cost: float,
) -> int:
    if age_days is None:
        age_pts = 40
    elif age_days > 365:
        age_pts = 45
    elif age_days > 180:
        age_pts = 35
    elif age_days > 90:
        age_pts = 20
    else:
        age_pts = 5

    if annual_usage <= 0 and days_since_mov >= 180:
        vel_pts = 30
    elif annual_usage <= 0:
        vel_pts = 20
    elif annual_usage < q1:
        vel_pts = 10
    else:
        vel_pts = 0

    if cost >= 1_000_000:
        cap_pts = 15
    elif cost >= 200_000:
        cap_pts = 10
    elif cost >= 50_000:
        cap_pts = 5
    else:
        cap_pts = 2

    anom_pts = 10 if (age_days is None or q1 < 0 or (cost > 0 and q1 == 0)) else 0
    return min(100, age_pts + vel_pts + cap_pts + anom_pts)


def _classify_tier(age_days: Optional[int]) -> str:
    if age_days is None:
        return "ANOMALY"
    if age_days > 365:
        return "CRITICAL"
    if age_days > 180:
        return "HIGH"
    if age_days > 90:
        return "WATCH"
    return "HEALTHY"


def _load_movement_and_usage(db: Session, company_code: str) -> tuple[Dict[str, Dict[str, Any]], Dict[str, float]]:
    mov_cond = ['COALESCE(TRIM("STSIM2"), \'A\') != \'I\'']
    mp_cond = ['COALESCE(TRIM("STSMP1"), \'A\') != \'I\'']
    params: Dict[str, Any] = {}
    if company_code != "ALL":
        mov_cond.append('TRIM("CMPIM2") = :cmp')
        mp_cond.append('TRIM("CMPMP1") = :cmp')
        params["cmp"] = company_code

    mov_rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE("ITNIM2", '')) AS item_code,
            MAX(COALESCE("IDTIM2", 0)) AS last_mov_dt,
            SUM(CASE WHEN TRIM(COALESCE("MOVIM2", '')) IN ('11', '01') THEN COALESCE("QT1IM2", 0) ELSE 0 END) AS issue_qty,
            COUNT(*) AS mov_count
        FROM iszdta."BIKIM2"
        WHERE {" AND ".join(mov_cond)}
        GROUP BY TRIM(COALESCE("ITNIM2", ''))
    """), params).mappings().fetchall()

    mov_map: Dict[str, Dict[str, Any]] = {}
    for r in mov_rows:
        code = r["item_code"]
        if code:
            mov_map[code] = {
                "last_mov_dt": r["last_mov_dt"],
                "issue_qty": float(r["issue_qty"] or 0),
                "mov_count": int(r["mov_count"] or 0),
            }

    q_cols = " + ".join([f'COALESCE("Q{i:02d}MP1", 0)' for i in range(1, 13)])
    mp_rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE("ITNMP1", '')) AS item_code,
            SUM({q_cols}) AS annual_usage
        FROM iszdta."BIKMP1"
        WHERE {" AND ".join(mp_cond)}
        GROUP BY TRIM(COALESCE("ITNMP1", ''))
    """), params).mappings().fetchall()

    usage_map: Dict[str, float] = {}
    for r in mp_rows:
        code = r["item_code"]
        if code:
            usage_map[code] = float(r["annual_usage"] or 0)
    return mov_map, usage_map


def analyze_dead_stock(
    db: Session,
    company_code: str = "99",
    warehouse: str = "ALL",
    risk_tier: str = "ALL",
    search: Optional[str] = None,
    carrying_rate_pct: float = 12.0,
    sort_by: str = "risk_desc",
    page: int = 1,
    page_size: int = 10,
) -> Dict[str, Any]:
    """Compute real-time Dead Stock AI risk scoring, carrying cost, and actionable recommendations."""
    cmp_clean = (company_code or "99").strip().upper()
    whs_clean = (warehouse or "ALL").strip().upper()
    tier_clean = (risk_tier or "ALL").strip().upper()
    rate = max(0.0, min(50.0, float(carrying_rate_pct or 12.0)))
    as_of_dt = date.today()

    mov_map, usage_map = _load_movement_and_usage(db, cmp_clean)

    conds = [
        'COALESCE(TRIM(i."STSIM1"), \'A\') != \'I\'',
        '(COALESCE(i."QT1IM1", 0) != 0 OR COALESCE(i."QT2IM1", 0) != 0 OR COALESCE(i."CT1IM1", 0) != 0 OR COALESCE(i."CT2IM1", 0) != 0)',
    ]
    params: Dict[str, Any] = {}
    if cmp_clean != "ALL":
        conds.append('TRIM(i."CMPIM1") = :cmp')
        params["cmp"] = cmp_clean

    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(i."CMPIM1", '')) AS company_code,
            TRIM(COALESCE(i."ITNIM1", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(i."ITNIM1"), '') AS item_name,
            TRIM(COALESCE(i."COLIM1", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COLIM1"), '') AS color_name,
            TRIM(COALESCE(i."SERIM1", '')) AS frame_no,
            TRIM(COALESCE(i."WHSIM1", '')) AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), TRIM(i."WHSIM1"), 'ไม่ระบุคลัง') AS warehouse_name,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'หน่วย') AS unit,
            COALESCE(i."QT1IM1", 0) AS qt1,
            COALESCE(i."QT2IM1", 0) AS qt2,
            COALESCE(i."CT1IM1", 0) AS ct1,
            COALESCE(i."CT2IM1", 0) AS ct2,
            COALESCE(i."CDTIM1", 0) AS cdt
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHSIM1") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(i."COLIM1") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        WHERE {" AND ".join(conds)}
    """), params).mappings().fetchall()

    all_items: List[Dict[str, Any]] = []
    whs_agg: Dict[str, Dict[str, Any]] = {}
    tier_agg: Dict[str, Dict[str, Any]] = {
        k: {"tier": k, "label": lbl, "count": 0, "value": 0.0}
        for k, lbl in _TIER_ORDER
    }

    total_qty = 0.0
    total_val = 0.0
    dead_val = 0.0
    dead_cnt = 0

    for r in rows:
        item_code = r["item_code"]
        cost = round(float(r["ct1"] or 0) + float(r["ct2"] or 0), 2)
        q1, _q2 = norm_pair_qty(r["qt1"], r["qt2"], effective_cvt(r["cvt_qty"]))
        q1_f = float(q1)
        rec_dt = yymmdd_to_date(r["cdt"])
        age_days = max(0, (as_of_dt - rec_dt).days) if rec_dt else None

        mv = mov_map.get(item_code, {})
        last_mov_dt = yymmdd_to_date(mv.get("last_mov_dt"))
        days_since_mov = max(0, (as_of_dt - last_mov_dt).days) if last_mov_dt else (age_days if age_days is not None else 999)
        annual_usage = round(float(usage_map.get(item_code, 0.0) + mv.get("issue_qty", 0.0)), 2)

        tier = _classify_tier(age_days)
        risk_score = _score_item(age_days, annual_usage, days_since_mov, q1_f, cost)
        c_year = round(cost * rate / 100.0, 2)
        c_month = round(c_year / 12.0, 2)
        c_day = round(c_year / 365.0, 2)

        whs = r["warehouse"] or "-"
        whs_name = r["warehouse_name"] or whs
        total_qty += q1_f
        total_val += cost
        if tier in ("CRITICAL", "HIGH"):
            dead_val += cost
            dead_cnt += 1

        tier_agg[tier]["count"] += 1
        tier_agg[tier]["value"] = round(tier_agg[tier]["value"] + cost, 2)

        w_entry = whs_agg.setdefault(
            whs,
            {"warehouse": whs, "warehouse_name": whs_name, "sku_count": 0, "total_value": 0.0, "dead_value": 0.0},
        )
        w_entry["sku_count"] += 1
        w_entry["total_value"] = round(w_entry["total_value"] + cost, 2)
        if tier in ("CRITICAL", "HIGH"):
            w_entry["dead_value"] = round(w_entry["dead_value"] + cost, 2)

        all_items.append({
            "company_code": r["company_code"],
            "item_code": item_code,
            "item_name": r["item_name"],
            "color_name": r["color_name"],
            "frame_no": r["frame_no"],
            "warehouse": whs,
            "warehouse_name": whs_name,
            "qty": q1_f,
            "unit": r["unit"],
            "cost_value": cost,
            "receive_date": fmt_dmy(rec_dt),
            "age_days": age_days,
            "annual_usage": annual_usage,
            "mov_count": int(mv.get("mov_count", 0)),
            "risk_score": risk_score,
            "risk_tier": tier,
            "carrying_cost_month": c_month,
            "carrying_cost_day": c_day,
            "ai_action": _build_ai_action(tier, cost, annual_usage, age_days),
        })

    by_tier = [
        {
            **v,
            "pct": round((v["value"] / total_val * 100.0), 1) if total_val > 0 else 0.0,
        }
        for v in tier_agg.values()
    ]
    by_warehouse = sorted(whs_agg.values(), key=lambda x: (x["dead_value"], x["total_value"]), reverse=True)[:10]
    whs_options = sorted(
        [{"code": v["warehouse"], "name": v["warehouse_name"]} for v in whs_agg.values()],
        key=lambda x: x["code"],
    )

    priority_actions = sorted(
        [it for it in all_items if it["risk_tier"] in ("CRITICAL", "HIGH", "ANOMALY")],
        key=lambda x: (x["risk_score"], x["cost_value"]),
        reverse=True,
    )[:5]

    filtered = all_items
    if whs_clean != "ALL":
        filtered = [it for it in filtered if it["warehouse"].upper() == whs_clean]
    if tier_clean != "ALL":
        filtered = [it for it in filtered if it["risk_tier"] == tier_clean]
    if search and search.strip():
        q = search.strip().lower()
        filtered = [
            it for it in filtered
            if q in it["item_code"].lower()
            or q in it["item_name"].lower()
            or q in it["frame_no"].lower()
            or q in it["warehouse_name"].lower()
        ]

    if sort_by == "cost_desc":
        filtered.sort(key=lambda x: x["cost_value"], reverse=True)
    elif sort_by == "age_desc":
        filtered.sort(key=lambda x: (x["age_days"] if x["age_days"] is not None else 99999), reverse=True)
    else:
        filtered.sort(key=lambda x: (x["risk_score"], x["cost_value"]), reverse=True)

    total_filtered = len(filtered)
    total_pages = max(1, (total_filtered + page_size - 1) // page_size)
    safe_page = max(1, min(page, total_pages))
    start = (safe_page - 1) * page_size
    page_items = filtered[start:start + page_size]

    dead_carry_year = round(dead_val * rate / 100.0, 2)
    return {
        "company_code": cmp_clean,
        "as_of_date": fmt_dmy(as_of_dt),
        "carrying_rate_pct": rate,
        "summary": {
            "total_sku": len(all_items),
            "total_qty": round(total_qty, 2),
            "total_stock_value": round(total_val, 2),
            "dead_stock_value": round(dead_val, 2),
            "dead_stock_pct": round((dead_val / total_val * 100.0), 1) if total_val > 0 else 0.0,
            "dead_stock_count": dead_cnt,
            "critical_value": tier_agg["CRITICAL"]["value"],
            "high_risk_value": tier_agg["HIGH"]["value"],
            "watch_value": tier_agg["WATCH"]["value"],
            "anomaly_value": tier_agg["ANOMALY"]["value"],
            "anomaly_count": tier_agg["ANOMALY"]["count"],
            "healthy_value": tier_agg["HEALTHY"]["value"],
            "carrying_cost_year": dead_carry_year,
            "carrying_cost_month": round(dead_carry_year / 12.0, 2),
            "carrying_cost_day": round(dead_carry_year / 365.0, 2),
            "potential_cash_release_30pct": round(dead_val * 0.30 * 0.85, 2),
        },
        "by_tier": by_tier,
        "by_warehouse": by_warehouse,
        "warehouses": whs_options,
        "priority_actions": priority_actions,
        "pagination": {
            "page": safe_page,
            "page_size": page_size,
            "total_items": total_filtered,
            "total_pages": total_pages,
        },
        "items": page_items,
    }
