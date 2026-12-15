"""
Cashflow Forecast, What-If Simulator & Anomaly Detection Service
100% Read-Only against iszdta AR (BIKAM1), AP (BIKRT1, BIKVM1), GL Cash (GSKGT1) & Dead Stock.
"""
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.ar.arq110_service import _build_customer_name_map
from app.api.ai_insights.dead_stock_service import analyze_dead_stock, fmt_dmy, yymmdd_to_date


_BUCKETS = [
    ("d0_15", "1–15 วัน", 0, 15),
    ("d16_30", "16–30 วัน", 16, 30),
    ("d31_45", "31–45 วัน", 31, 45),
    ("d46_60", "46–60 วัน", 46, 60),
    ("d61_75", "61–75 วัน", 61, 75),
    ("d76_90", "76–90 วัน", 76, 90),
]


def _bucket_key(days_to_due: int) -> str:
    if days_to_due < 0:
        return "overdue"
    for key, _lbl, lo, hi in _BUCKETS:
        if lo <= days_to_due <= hi:
            return key
    return "d90_plus"


def _resolve_anchor_date(db: Session, company_code: str) -> date:
    """Use latest transaction date in AR/AP snapshot so forecast buckets align to live dataset."""
    params: Dict[str, Any] = {}
    ar_cond = 'COALESCE(TRIM("STSAM1"), \'A\') != \'I\''
    ap_cond = 'COALESCE(TRIM("STSRT1"), \'A\') != \'I\''
    if company_code != "ALL":
        ar_cond += ' AND TRIM("CMPAM1") = :cmp'
        ap_cond += ' AND TRIM("CMPRT1") = :cmp'
        params["cmp"] = company_code

    max_ar = db.execute(text(f'SELECT MAX("IDTAM1") FROM iszdta."BIKAM1" WHERE {ar_cond}'), params).scalar()
    max_ap = db.execute(text(f'SELECT MAX("RDTRT1") FROM iszdta."BIKRT1" WHERE {ap_cond}'), params).scalar()
    candidates = [d for d in (yymmdd_to_date(max_ar), yymmdd_to_date(max_ap)) if d is not None]
    return max(candidates) if candidates else date.today()


def _load_ar_data(db: Session, cmp_clean: str, anchor_dt: date) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM("STSAM1"), \'A\') != \'I\'', 'COALESCE("BALAM1", 0) > 0']
    params: Dict[str, Any] = {}
    if cmp_clean != "ALL":
        conds.append('TRIM("CMPAM1") = :cmp')
        params["cmp"] = cmp_clean

    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE("CMPAM1", '')) AS company_code,
            TRIM(COALESCE("CNOAM1", '')) AS cust_code,
            TRIM(COALESCE("DCDAM1", '')) AS doc_code,
            TRIM(COALESCE("DNOAM1", '')) AS doc_no,
            COALESCE("IDTAM1", 0) AS inv_dt,
            COALESCE("DDTAM1", 0) AS due_dt,
            COALESCE("CRTAM1", 0) AS credit_days,
            COALESCE("AMTAM1", 0) AS inv_amt,
            COALESCE("BALAM1", 0) AS balance_amt
        FROM iszdta."BIKAM1"
        WHERE {" AND ".join(conds)}
    """), params).mappings().fetchall()

    cust_map = _build_customer_name_map(db)
    buckets: Dict[str, float] = {k: 0.0 for k, _, _, _ in _BUCKETS}
    buckets["overdue"] = 0.0
    buckets["d90_plus"] = 0.0

    debtors: Dict[str, Dict[str, Any]] = {}
    total_open = 0.0

    for r in rows:
        bal = float(r["balance_amt"] or 0)
        total_open += bal
        inv_dt = yymmdd_to_date(r["inv_dt"])
        due_dt = yymmdd_to_date(r["due_dt"])
        if not due_dt:
            cr = int(r["credit_days"] or 0)
            due_dt = (inv_dt + timedelta(days=cr if cr > 0 else 30)) if inv_dt else anchor_dt

        days_to_due = (due_dt - anchor_dt).days
        b_key = _bucket_key(days_to_due)
        buckets[b_key] = round(buckets[b_key] + bal, 2)

        cno = r["cust_code"] or "-"
        c_info = cust_map.get(cno) or {}
        cname = (c_info.get("customer_name") or "").strip() or f"รหัสลูกหนี้ {cno}"
        d_entry = debtors.setdefault(
            cno,
            {
                "customer_code": cno,
                "customer_name": cname,
                "doc_count": 0,
                "balance": 0.0,
                "overdue_amount": 0.0,
                "nearest_due_dt": due_dt,
            },
        )
        d_entry["doc_count"] += 1
        d_entry["balance"] = round(d_entry["balance"] + bal, 2)
        if days_to_due < 0:
            d_entry["overdue_amount"] = round(d_entry["overdue_amount"] + bal, 2)
        if due_dt < d_entry["nearest_due_dt"]:
            d_entry["nearest_due_dt"] = due_dt

    top_debtors = []
    for d in sorted(debtors.values(), key=lambda x: x["balance"], reverse=True)[:10]:
        top_debtors.append({
            "customer_code": d["customer_code"],
            "customer_name": d["customer_name"],
            "doc_count": d["doc_count"],
            "balance": d["balance"],
            "overdue_amount": d["overdue_amount"],
            "share_pct": round(d["balance"] / total_open * 100.0, 1) if total_open > 0 else 0.0,
            "nearest_due_date": fmt_dmy(d["nearest_due_dt"]),
        })

    return {
        "total_open": round(total_open, 2),
        "doc_count": len(rows),
        "buckets": buckets,
        "top_debtors": top_debtors,
    }


def _load_ap_data(db: Session, cmp_clean: str, anchor_dt: date) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM(r."STSRT1"), \'A\') != \'I\'', 'COALESCE(r."AMTRT1", 0) > 0']
    params: Dict[str, Any] = {}
    if cmp_clean != "ALL":
        conds.append('TRIM(r."CMPRT1") = :cmp')
        params["cmp"] = cmp_clean

    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(r."VNORT1", '')) AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(v."ENMVM1"), ''), TRIM(r."VNORT1"), '') AS vendor_name,
            COALESCE(r."RDTRT1", 0) AS doc_dt,
            COALESCE(r."IDTRT1", 0) AS due_dt,
            COALESCE(r."AMTRT1", 0) AS amount
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        WHERE {" AND ".join(conds)}
    """), params).mappings().fetchall()

    buckets: Dict[str, float] = {k: 0.0 for k, _, _, _ in _BUCKETS}
    buckets["overdue"] = 0.0
    buckets["d90_plus"] = 0.0
    vendors: Dict[str, Dict[str, Any]] = {}
    due_day_totals: Dict[str, float] = {}
    total_open = 0.0

    for r in rows:
        amt = float(r["amount"] or 0)
        total_open += amt
        doc_dt = yymmdd_to_date(r["doc_dt"])
        due_dt = yymmdd_to_date(r["due_dt"])
        if not due_dt:
            due_dt = (doc_dt + timedelta(days=30)) if doc_dt else anchor_dt

        days_to_due = (due_dt - anchor_dt).days
        b_key = _bucket_key(days_to_due)
        buckets[b_key] = round(buckets[b_key] + amt, 2)

        due_lbl = fmt_dmy(due_dt)
        due_day_totals[due_lbl] = round(due_day_totals.get(due_lbl, 0.0) + amt, 2)

        vno = r["vendor_code"] or "-"
        vname = (r["vendor_name"] or "").strip() or f"ผู้จำหน่าย {vno}"
        v_entry = vendors.setdefault(
            vno,
            {"vendor_code": vno, "vendor_name": vname, "doc_count": 0, "amount": 0.0, "nearest_due_dt": due_dt},
        )
        v_entry["doc_count"] += 1
        v_entry["amount"] = round(v_entry["amount"] + amt, 2)
        if due_dt < v_entry["nearest_due_dt"]:
            v_entry["nearest_due_dt"] = due_dt

    top_vendors = []
    for v in sorted(vendors.values(), key=lambda x: x["amount"], reverse=True)[:10]:
        top_vendors.append({
            "vendor_code": v["vendor_code"],
            "vendor_name": v["vendor_name"],
            "doc_count": v["doc_count"],
            "amount": v["amount"],
            "share_pct": round(v["amount"] / total_open * 100.0, 1) if total_open > 0 else 0.0,
            "nearest_due_date": fmt_dmy(v["nearest_due_dt"]),
        })

    peak_day: Tuple[str, float] = ("-", 0.0)
    if due_day_totals:
        peak_day = max(due_day_totals.items(), key=lambda kv: kv[1])

    return {
        "total_open": round(total_open, 2),
        "doc_count": len(rows),
        "buckets": buckets,
        "top_vendors": top_vendors,
        "peak_due_date": peak_day[0],
        "peak_due_amount": peak_day[1],
    }


def _load_gl_cash(db: Session, cmp_clean: str) -> Dict[str, Any]:
    conds = [
        'COALESCE(TRIM("STSGT1"), \'A\') != \'I\'',
        'TRIM(COALESCE("AGPGT1", \'\')) = \'0\'',
        'TRIM(COALESCE("ASGGT1", \'\')) IN (\'1\', \'2\')',
    ]
    params: Dict[str, Any] = {}
    if cmp_clean != "ALL":
        conds.append('TRIM("CMPGT1") = :cmp')
        params["cmp"] = cmp_clean

    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE("ASGGT1", '')) AS subgrp,
            SUM(CASE WHEN TRIM(COALESCE("DCRGT1", '')) = 'D' THEN COALESCE("AMTGT1", 0) ELSE 0 END) AS dr_amt,
            SUM(CASE WHEN TRIM(COALESCE("DCRGT1", '')) = 'C' THEN COALESCE("AMTGT1", 0) ELSE 0 END) AS cr_amt
        FROM iszdta."GSKGT1"
        WHERE {" AND ".join(conds)}
        GROUP BY TRIM(COALESCE("ASGGT1", ''))
    """), params).mappings().fetchall()

    cash_net = 0.0
    bank_net = 0.0
    for r in rows:
        net = float(r["dr_amt"] or 0) - float(r["cr_amt"] or 0)
        if r["subgrp"] == "1":
            cash_net = round(net, 2)
        elif r["subgrp"] == "2":
            bank_net = round(net, 2)

    return {
        "cash_in_hand": cash_net,
        "bank_deposits": bank_net,
        "gl_cash_net": round(cash_net + bank_net, 2),
    }


def _build_anomalies(
    ar_data: Dict[str, Any],
    ap_data: Dict[str, Any],
    ds_summary: Dict[str, Any],
) -> List[Dict[str, Any]]:
    alerts: List[Dict[str, Any]] = []

    if ap_data["top_vendors"]:
        top_v = ap_data["top_vendors"][0]
        if top_v["share_pct"] >= 35.0:
            alerts.append({
                "severity": "critical",
                "category": "การกระจุกตัวเจ้าหนี้",
                "title": f"ยอดเจ้าหนี้กระจุกตัวที่ {top_v['vendor_name']} ({top_v['share_pct']:.1f}%)",
                "detail": f"มีรายการรอจ่าย {top_v['doc_count']} รายการ รวมเป็นสัดส่วนสูงกว่า 35% ของเจ้าหนี้ทั้งหมด",
                "amount_thb": top_v["amount"],
                "action": "วางแผนเจรจาแบ่งงวดชำระหรือหมุนเงินล่วงหน้าก่อนครบกำหนด",
            })

    if ap_data["peak_due_amount"] >= 1_000_000:
        alerts.append({
            "severity": "warning",
            "category": "ยอดจ่ายกระจุกตัวรายวัน",
            "title": f"วันครบกำหนด {ap_data['peak_due_date']} มียอดจ่ายออกสูงสุดกระจุกตัว",
            "detail": "ตรวจพบภาระจ่ายครบกำหนดพร้อมกันในวันเดียว อาจกระทบสภาพคล่องระยะสั้น",
            "amount_thb": ap_data["peak_due_amount"],
            "action": "กันเงินสดสำรองล่วงหน้าอย่างน้อย 7 วัน หรือจับคู่กับยอดเก็บลูกหนี้รายวัน",
        })

    if ar_data["top_debtors"]:
        top3_amt = round(sum(d["balance"] for d in ar_data["top_debtors"][:3]), 2)
        top3_pct = round(top3_amt / ar_data["total_open"] * 100.0, 1) if ar_data["total_open"] > 0 else 0.0
        if top3_pct >= 25.0:
            alerts.append({
                "severity": "warning",
                "category": "ลูกหนี้รายใหญ่ค้างรับ",
                "title": f"ลูกหนี้ 3 อันดับแรกคิดเป็น {top3_pct:.1f}% ของลูกหนี้คงค้างทั้งหมด",
                "detail": f"อันดับ 1 คือ {ar_data['top_debtors'][0]['customer_name']} มูลค่า {ar_data['top_debtors'][0]['balance']:,.2f} บาท",
                "amount_thb": top3_amt,
                "action": "ส่งแจ้งเตือนติดตามยอดและตรวจเช็ค/เอกสารวางบิลรายสัปดาห์",
            })

    if ds_summary["anomaly_count"] > 0:
        alerts.append({
            "severity": "warning",
            "category": "ความผิดปกติข้อมูลสต็อก",
            "title": f"พบสินค้า/รถคงคลังไม่ระบุวันที่รับเข้า {ds_summary['anomaly_count']} รายการ",
            "detail": "ทำให้คำนวณอายุสต็อกที่แท้จริงไม่ได้และเสี่ยงต่อยอดเงินจมค้างบัญชี",
            "amount_thb": ds_summary["anomaly_value"],
            "action": "ตรวจสอบเอกสารรับเข้าต้นงวดและปรับปรุงวันที่รับเข้าให้ครบถ้วน",
        })

    if ds_summary["carrying_cost_day"] > 0:
        alerts.append({
            "severity": "info",
            "category": "เงินทุนจมรายวัน",
            "title": f"Dead Stock กำลังเผาผลาญต้นทุนเงินทุนจมวันละ {ds_summary['carrying_cost_day']:,.0f} บาท",
            "detail": f"คิดเป็นต้นทุนถือครองประมาณ {ds_summary['carrying_cost_month']:,.0f} บาท/เดือน จากสต็อกค้าง > 180 วัน",
            "amount_thb": ds_summary["carrying_cost_year"],
            "action": "ตั้งเป้าระบาย Dead Stock อย่างน้อย 30% ในไตรมาสนี้เพื่อคืนเงินสดหมุนเวียน",
        })

    return alerts


def analyze_cashflow(
    db: Session,
    company_code: str = "99",
    dead_stock_clearance_pct: float = 30.0,
    ar_acceleration_pct: float = 40.0,
    discount_pct: float = 15.0,
) -> Dict[str, Any]:
    """Build 90-day cashflow forecast, What-If cash release simulator, and anomaly alerts."""
    cmp_clean = (company_code or "99").strip().upper()
    anchor_dt = _resolve_anchor_date(db, cmp_clean)

    ar_data = _load_ar_data(db, cmp_clean, anchor_dt)
    ap_data = _load_ap_data(db, cmp_clean, anchor_dt)
    gl_cash = _load_gl_cash(db, cmp_clean)
    ds = analyze_dead_stock(db, company_code=cmp_clean, page=1, page_size=1)
    ds_summary = ds["summary"]

    forecast: List[Dict[str, Any]] = []
    cum_net = 0.0
    inflow_90d = 0.0
    outflow_90d = 0.0
    for key, label, _lo, _hi in _BUCKETS:
        inflow = round(ar_data["buckets"].get(key, 0.0), 2)
        outflow = round(ap_data["buckets"].get(key, 0.0), 2)
        net = round(inflow - outflow, 2)
        cum_net = round(cum_net + net, 2)
        inflow_90d += inflow
        outflow_90d += outflow
        forecast.append({
            "bucket": key,
            "label": label,
            "inflow_ar": inflow,
            "outflow_ap": outflow,
            "net_flow": net,
            "cumulative_net": cum_net,
        })

    ar_overdue = ar_data["buckets"].get("overdue", 0.0)
    ap_overdue = ap_data["buckets"].get("overdue", 0.0)
    ar_accel_base = ar_overdue if ar_overdue > 0 else ar_data["total_open"]
    cash_from_ds = round(
        ds_summary["dead_stock_value"] * (dead_stock_clearance_pct / 100.0) * (1.0 - discount_pct / 100.0),
        2,
    )
    cash_from_ar = round(ar_accel_base * (ar_acceleration_pct / 100.0), 2)
    total_unlocked = round(cash_from_ds + cash_from_ar, 2)

    return {
        "company_code": cmp_clean,
        "anchor_date": fmt_dmy(anchor_dt),
        "gl_cash": gl_cash,
        "ar": ar_data,
        "ap": ap_data,
        "dead_stock_link": {
            "total_stock_value": ds_summary["total_stock_value"],
            "dead_stock_value": ds_summary["dead_stock_value"],
            "dead_stock_pct": ds_summary["dead_stock_pct"],
            "carrying_cost_day": ds_summary["carrying_cost_day"],
            "carrying_cost_month": ds_summary["carrying_cost_month"],
        },
        "summary_90d": {
            "inflow_90d": round(inflow_90d, 2),
            "outflow_90d": round(outflow_90d, 2),
            "net_90d": round(inflow_90d - outflow_90d, 2),
            "ar_overdue": round(ar_overdue, 2),
            "ap_overdue": round(ap_overdue, 2),
            "daily_ar_target": round((inflow_90d + ar_overdue) / 90.0, 2),
            "daily_ap_avg": round((outflow_90d + ap_overdue) / 90.0, 2),
        },
        "what_if": {
            "dead_stock_clearance_pct": dead_stock_clearance_pct,
            "discount_pct": discount_pct,
            "ar_acceleration_pct": ar_acceleration_pct,
            "ar_base_amount": round(ar_accel_base, 2),
            "cash_from_dead_stock": cash_from_ds,
            "cash_from_ar_accel": cash_from_ar,
            "total_unlocked_cash": total_unlocked,
            "daily_cash_boost_90d": round(total_unlocked / 90.0, 2),
            "saved_carrying_cost_month": round(
                ds_summary["carrying_cost_month"] * (dead_stock_clearance_pct / 100.0), 2
            ),
        },
        "forecast": forecast,
        "anomalies": _build_anomalies(ar_data, ap_data, ds_summary),
    }
