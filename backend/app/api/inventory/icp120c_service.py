"""
ICP120C Service — ปิดสิ้นเดือนและยกยอดสินค้าคงคลัง (Month-End Inventory Closing & Carry Forward)
AS/400 Blueprint: ISZLIB/MONSRC (ICP120 — 73 lines, BIKIM1 -> BIKIM6 -> BIKIM5)

STRICT RULE:
- NEVER read, write, update, or delete iszdta."BIKIM2" during month-end closing.
- Only snapshot iszdta."BIKIM1" -> iszdta."BIKIM6" (MONIM6 = MMYY)
  and carry forward iszdta."BIKIM6" -> iszdta."BIKIM5" (CMYIM5 = MMYY).
"""
from __future__ import annotations

import calendar
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.inventory.inv_report_common import load_inv_lookups

TRANSIT_WAREHOUSES = ("GD1", "GD2", "GD3")
TRANSIT_LABELS = {
    "GD1": "คลังระหว่างขนส่ง",
    "GD2": "คลังโอนระหว่างสาขา",
    "GD3": "คลังระหว่างโอนอู่ต่อเติม",
}


def _validate_period(month: int, year: int) -> tuple[int, int, int]:
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="กรุณาระบุเดือนระหว่าง 01 ถึง 12")
    if year < 0 or year > 99:
        raise HTTPException(status_code=400, detail="กรุณาระบุปีเป็นตัวเลข 2 หลัก (00–99)")
    mmyy = month * 100 + year
    return month, year, mmyy


def _format_period_label(month: int, year: int) -> str:
    return f"{month:02d}/{year:02d}"


def _next_period_label(month: int, year: int) -> str:
    if month == 12:
        return f"01/{(year + 1) % 100:02d}"
    return f"{month + 1:02d}/{year:02d}"


def _closing_yymmdd(month: int, year: int) -> int:
    full_year = 2000 + year if year < 50 else 1900 + year
    last_day = calendar.monthrange(full_year, month)[1]
    return year * 10000 + month * 100 + last_day


def _list_closed_periods(db: Session, company_code: str) -> List[Dict[str, Any]]:
    cmp_val = (company_code or "99").strip()
    sql = text("""
        WITH im6 AS (
            SELECT
                "MONIM6"::int AS mmyy,
                COUNT(*) AS im6_rows,
                COALESCE(SUM(COALESCE("QT3IM6", 0)), 0) AS qty1,
                COALESCE(SUM(COALESCE("QT4IM6", 0)), 0) AS qty2,
                COALESCE(SUM(COALESCE("CT3IM6", 0)), 0) AS cost1,
                COALESCE(SUM(COALESCE("CT4IM6", 0)), 0) AS cost2
            FROM iszdta."BIKIM6"
            WHERE TRIM(COALESCE("CMPIM6", '')) = :cmp
            GROUP BY "MONIM6"
        ),
        im5 AS (
            SELECT
                "CMYIM5"::int AS mmyy,
                COUNT(*) AS im5_rows,
                COALESCE(SUM(COALESCE("QT1IM5", 0)), 0) AS qty1,
                COALESCE(SUM(COALESCE("CT1IM5", 0)), 0) AS cost1
            FROM iszdta."BIKIM5"
            WHERE TRIM(COALESCE("CMPIM5", '')) = :cmp
            GROUP BY "CMYIM5"
        )
        SELECT
            COALESCE(im6.mmyy, im5.mmyy) AS mmyy,
            COALESCE(im6.im6_rows, 0) AS im6_rows,
            COALESCE(im5.im5_rows, 0) AS im5_rows,
            COALESCE(im5.qty1, im6.qty1, 0) AS qty1,
            COALESCE(im6.qty2, 0) AS qty2,
            COALESCE(im5.cost1, im6.cost1, 0) AS cost1,
            COALESCE(im6.cost2, 0) AS cost2
        FROM im6
        FULL OUTER JOIN im5 ON im6.mmyy = im5.mmyy
        ORDER BY (COALESCE(im6.mmyy, im5.mmyy) % 100) DESC, (COALESCE(im6.mmyy, im5.mmyy) / 100) DESC
    """)
    rows = db.execute(sql, {"cmp": cmp_val}).mappings().fetchall()
    result: List[Dict[str, Any]] = []
    for r in rows:
        mmyy = int(r["mmyy"] or 0)
        mm = mmyy // 100
        yy = mmyy % 100
        result.append({
            "mmyy": mmyy,
            "month": mm,
            "year": yy,
            "period_label": _format_period_label(mm, yy),
            "next_period_label": _next_period_label(mm, yy),
            "im6_rows": int(r["im6_rows"] or 0),
            "im5_rows": int(r["im5_rows"] or 0),
            "total_qty1": float(r["qty1"] or 0),
            "total_qty2": float(r["qty2"] or 0),
            "total_cost1": float(r["cost1"] or 0),
            "total_cost2": float(r["cost2"] or 0),
        })
    return result


def get_icp120_options(db: Session, company_code: str = "99") -> Dict[str, Any]:
    lk = load_inv_lookups(db)
    now = datetime.now()
    cur_yy = now.year % 100
    years = sorted({f"{cur_yy:02d}", f"{(cur_yy - 1) % 100:02d}", "26", "25"}, reverse=True)
    return {
        "companies": lk["companies"] or [{"code": "99", "name": "บ.ระยองอีซูซุเซลส์ จก."}],
        "warehouses": lk["warehouses"],
        "years": years,
        "default_month": f"{now.month:02d}",
        "default_year": f"{cur_yy:02d}",
        "closed_periods": _list_closed_periods(db, company_code),
    }


def get_icp120_preview(
    db: Session,
    company_code: str = "99",
    month: int = 12,
    year: int = 26,
    warehouse: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 200,
    offset: int = 0,
) -> Dict[str, Any]:
    mm, yy, mmyy = _validate_period(month, year)
    cmp_val = (company_code or "99").strip()

    base_conds = [
        'TRIM(COALESCE(m."CMPIM1", \'\')) = :cmp',
        'COALESCE(TRIM(m."STSIM1"), \'A\') != \'I\'',
        '(COALESCE(m."QT1IM1", 0) != 0 OR COALESCE(m."QT2IM1", 0) != 0 OR COALESCE(m."CT1IM1", 0) != 0 OR COALESCE(m."CT2IM1", 0) != 0)',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "mmyy": mmyy}

    # Overall summary for company (unfiltered by search/warehouse so Pre-Check reflects true closing scope)
    summary_sql = text(f"""
        SELECT
            COUNT(*) AS total_rows,
            COALESCE(SUM(COALESCE(m."QT1IM1", 0)), 0) AS total_qty1,
            COALESCE(SUM(COALESCE(m."QT2IM1", 0)), 0) AS total_qty2,
            COALESCE(SUM(COALESCE(m."CT1IM1", 0)), 0) AS total_cost1,
            COALESCE(SUM(COALESCE(m."CT2IM1", 0)), 0) AS total_cost2
        FROM iszdta."BIKIM1" m
        WHERE {' AND '.join(base_conds)}
    """)
    s_row = db.execute(summary_sql, params).mappings().first() or {}

    transit_sql = text(f"""
        SELECT
            TRIM(COALESCE(m."WHSIM1", '')) AS whs,
            COUNT(*) AS row_count,
            COALESCE(SUM(COALESCE(m."QT1IM1", 0)), 0) AS qty1,
            COALESCE(SUM(COALESCE(m."CT1IM1", 0)), 0) AS cost1
        FROM iszdta."BIKIM1" m
        WHERE {' AND '.join(base_conds)}
          AND TRIM(COALESCE(m."WHSIM1", '')) IN ('GD1', 'GD2', 'GD3')
        GROUP BY 1
        ORDER BY 1
    """)
    t_rows = db.execute(transit_sql, params).mappings().fetchall()
    transit_breakdown = [
        {
            "warehouse": r["whs"],
            "label": TRANSIT_LABELS.get(r["whs"], r["whs"]),
            "row_count": int(r["row_count"] or 0),
            "qty1": float(r["qty1"] or 0),
            "cost1": float(r["cost1"] or 0),
        }
        for r in t_rows
    ]

    im6_cnt = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKIM6" WHERE TRIM(COALESCE("CMPIM6", \'\')) = :cmp AND "MONIM6" = :mmyy'),
        params,
    ).scalar() or 0
    im5_cnt = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKIM5" WHERE TRIM(COALESCE("CMPIM5", \'\')) = :cmp AND "CMYIM5" = :mmyy'),
        params,
    ).scalar() or 0

    # Filtered table rows
    list_conds = list(base_conds)
    list_params: Dict[str, Any] = {"cmp": cmp_val, "limit": limit, "offset": offset}
    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        list_conds.append('TRIM(COALESCE(m."WHSIM1", \'\')) = :whs')
        list_params["whs"] = warehouse.strip()
    if search and search.strip():
        list_params["s"] = f"%{search.strip()}%"
        list_conds.append("""
            (TRIM(COALESCE(m."ITNIM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(m."SERIM1", '')) ILIKE :s
             OR TRIM(COALESCE(m."WHSIM1", '')) ILIKE :s)
        """)

    filtered_total = db.execute(
        text(f"""
            SELECT COUNT(*)
            FROM iszdta."BIKIM1" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM1") = TRIM(p."ITNPM1")
            WHERE {' AND '.join(list_conds)}
        """),
        list_params,
    ).scalar() or 0

    items_sql = text(f"""
        SELECT
            TRIM(COALESCE(m."WHSIM1", '')) AS warehouse,
            TRIM(COALESCE(w."TNMCDE", '')) AS warehouse_name,
            TRIM(COALESCE(m."ITNIM1", '')) AS item_code,
            TRIM(COALESCE(p."TN1PM1", '')) AS item_name,
            TRIM(COALESCE(m."COLIM1", '')) AS color_code,
            TRIM(COALESCE(m."SERIM1", '')) AS serial_no,
            COALESCE(m."QT1IM1", 0) AS qty1,
            COALESCE(m."QT2IM1", 0) AS qty2,
            COALESCE(m."CT1IM1", 0) AS cost1,
            COALESCE(m."CT2IM1", 0) AS cost2
        FROM iszdta."BIKIM1" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(w."CIDCDE") = 'WH' AND TRIM(w."CNOCDE") = TRIM(m."WHSIM1")
        WHERE {' AND '.join(list_conds)}
        ORDER BY m."WHSIM1", m."ITNIM1", m."SERIM1"
        LIMIT :limit OFFSET :offset
    """)
    items = [
        {
            "warehouse": r["warehouse"],
            "warehouse_name": r["warehouse_name"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "color_code": r["color_code"],
            "serial_no": r["serial_no"],
            "qty1": float(r["qty1"] or 0),
            "qty2": float(r["qty2"] or 0),
            "cost1": float(r["cost1"] or 0),
            "cost2": float(r["cost2"] or 0),
            "is_transit": r["warehouse"] in TRANSIT_WAREHOUSES,
        }
        for r in db.execute(items_sql, list_params).mappings().fetchall()
    ]

    # Closed carry-forward rows for selected period (from BIKIM5)
    closed_items: List[Dict[str, Any]] = []
    if im5_cnt > 0:
        c_conds = ['TRIM(COALESCE(m."CMPIM5", \'\')) = :cmp', 'm."CMYIM5" = :mmyy']
        c_params: Dict[str, Any] = {"cmp": cmp_val, "mmyy": mmyy, "limit": limit, "offset": offset}
        if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
            c_conds.append('TRIM(COALESCE(m."WHSIM5", \'\')) = :whs')
            c_params["whs"] = warehouse.strip()
        if search and search.strip():
            c_params["s"] = f"%{search.strip()}%"
            c_conds.append("""
                (TRIM(COALESCE(m."ITNIM5", '')) ILIKE :s
                 OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
                 OR TRIM(COALESCE(m."SERIM5", '')) ILIKE :s
                 OR TRIM(COALESCE(m."WHSIM5", '')) ILIKE :s)
            """)
        c_sql = text(f"""
            SELECT
                TRIM(COALESCE(m."WHSIM5", '')) AS warehouse,
                TRIM(COALESCE(w."TNMCDE", '')) AS warehouse_name,
                TRIM(COALESCE(m."ITNIM5", '')) AS item_code,
                TRIM(COALESCE(p."TN1PM1", '')) AS item_name,
                TRIM(COALESCE(m."COLIM5", '')) AS color_code,
                TRIM(COALESCE(m."SERIM5", '')) AS serial_no,
                COALESCE(m."QT1IM5", 0) AS qty1,
                COALESCE(m."QT2IM5", 0) AS qty2,
                COALESCE(m."CT1IM5", 0) AS cost1,
                COALESCE(m."CT2IM5", 0) AS cost2
            FROM iszdta."BIKIM5" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM5") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" w ON TRIM(w."CIDCDE") = 'WH' AND TRIM(w."CNOCDE") = TRIM(m."WHSIM5")
            WHERE {' AND '.join(c_conds)}
            ORDER BY m."WHSIM5", m."ITNIM5", m."SERIM5"
            LIMIT :limit OFFSET :offset
        """)
        closed_items = [
            {
                "warehouse": r["warehouse"],
                "warehouse_name": r["warehouse_name"],
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "color_code": r["color_code"],
                "serial_no": r["serial_no"],
                "qty1": float(r["qty1"] or 0),
                "qty2": float(r["qty2"] or 0),
                "cost1": float(r["cost1"] or 0),
                "cost2": float(r["cost2"] or 0),
                "is_transit": r["warehouse"] in TRANSIT_WAREHOUSES,
            }
            for r in db.execute(c_sql, c_params).mappings().fetchall()
        ]

    return {
        "company_code": cmp_val,
        "month": mm,
        "year": yy,
        "mmyy": mmyy,
        "period_label": _format_period_label(mm, yy),
        "next_period_label": _next_period_label(mm, yy),
        "summary": {
            "total_rows": int(s_row.get("total_rows") or 0),
            "total_qty1": float(s_row.get("total_qty1") or 0),
            "total_qty2": float(s_row.get("total_qty2") or 0),
            "total_cost1": float(s_row.get("total_cost1") or 0),
            "total_cost2": float(s_row.get("total_cost2") or 0),
            "transit_rows": sum(x["row_count"] for x in transit_breakdown),
            "transit_cost": sum(x["cost1"] for x in transit_breakdown),
            "transit_breakdown": transit_breakdown,
            "already_closed": (im6_cnt > 0 or im5_cnt > 0),
            "im6_rows": int(im6_cnt),
            "im5_rows": int(im5_cnt),
        },
        "filtered_total": int(filtered_total),
        "items": items,
        "closed_items": closed_items,
        "closed_periods": _list_closed_periods(db, cmp_val),
    }


def process_icp120_month_end(
    db: Session,
    company_code: str,
    month: int,
    year: int,
    force_overwrite: bool = False,
) -> Dict[str, Any]:
    """
    Execute Month-End Inventory Closing in 1 Atomic Transaction:
      Step 1 (ICP210): Snapshot active BIKIM1 -> BIKIM6 (MONIM6 = MMYY)
      Step 2 (ICP120): Carry forward non-zero BIKIM6 -> BIKIM5 (CMYIM5 = MMYY)
    NEVER touches BIKIM2.
    """
    mm, yy, mmyy = _validate_period(month, year)
    cmp_val = (company_code or "99").strip()
    if not cmp_val:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรหัสบริษัท")

    close_yymmdd = _closing_yymmdd(mm, yy)
    params = {"cmp": cmp_val, "mmyy": mmyy, "close_dt": close_yymmdd}

    existing_im6 = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKIM6" WHERE TRIM(COALESCE("CMPIM6", \'\')) = :cmp AND "MONIM6" = :mmyy'),
        params,
    ).scalar() or 0
    existing_im5 = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKIM5" WHERE TRIM(COALESCE("CMPIM5", \'\')) = :cmp AND "CMYIM5" = :mmyy'),
        params,
    ).scalar() or 0

    if (existing_im6 > 0 or existing_im5 > 0) and not force_overwrite:
        raise HTTPException(
            status_code=409,
            detail=f"งวด {_format_period_label(mm, yy)} ของบริษัท {cmp_val} มีการปิดสิ้นเดือนไว้แล้ว ({existing_im5:,} รายการ) หากต้องการปิดงวดทับใหม่กรุณายืนยัน",
        )

    try:
        # Step 1: ICP210 — Replace BIKIM6 snapshot for (company_code, MMYY) from active BIKIM1
        db.execute(
            text('DELETE FROM iszdta."BIKIM6" WHERE TRIM(COALESCE("CMPIM6", \'\')) = :cmp AND "MONIM6" = :mmyy'),
            params,
        )
        res_im6 = db.execute(
            text("""
                INSERT INTO iszdta."BIKIM6" (
                    "STSIM6", "MONIM6", "ITNIM6", "COLIM6", "SERIM6", "CMPIM6", "WHSIM6",
                    "QT1IM6", "QT2IM6", "CT1IM6", "CT2IM6",
                    "QT3IM6", "QT4IM6", "CT3IM6", "CT4IM6", "CDTIM6"
                )
                SELECT
                    COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A'),
                    :mmyy,
                    "ITNIM1",
                    COALESCE("COLIM1", ''),
                    COALESCE("SERIM1", ''),
                    "CMPIM1",
                    "WHSIM1",
                    COALESCE("QT1IM1", 0),
                    COALESCE("QT2IM1", 0),
                    COALESCE("CT1IM1", 0),
                    COALESCE("CT2IM1", 0),
                    COALESCE("QT1IM1", 0),
                    COALESCE("QT2IM1", 0),
                    COALESCE("CT1IM1", 0),
                    COALESCE("CT2IM1", 0),
                    COALESCE(NULLIF("CDTIM1", 0), :close_dt)
                FROM iszdta."BIKIM1"
                WHERE TRIM(COALESCE("CMPIM1", '')) = :cmp
                  AND COALESCE(TRIM("STSIM1"), 'A') != 'I'
                  AND (
                      COALESCE("QT1IM1", 0) != 0
                      OR COALESCE("QT2IM1", 0) != 0
                      OR COALESCE("CT1IM1", 0) != 0
                      OR COALESCE("CT2IM1", 0) != 0
                  )
            """),
            params,
        )

        # Step 2: ICP120 (73-line version) — Carry forward non-zero BIKIM6 -> BIKIM5 (NO BIKIM2 touch)
        db.execute(
            text('DELETE FROM iszdta."BIKIM5" WHERE TRIM(COALESCE("CMPIM5", \'\')) = :cmp AND "CMYIM5" = :mmyy'),
            params,
        )
        res_im5 = db.execute(
            text("""
                INSERT INTO iszdta."BIKIM5" (
                    "STSIM5", "CMYIM5", "ITNIM5", "COLIM5", "SERIM5", "CMPIM5", "WHSIM5",
                    "QT1IM5", "QT2IM5", "CT1IM5", "CT2IM5"
                )
                SELECT
                    COALESCE(NULLIF(TRIM("STSIM6"), ''), 'A'),
                    "MONIM6",
                    "ITNIM6",
                    COALESCE("COLIM6", ''),
                    COALESCE("SERIM6", ''),
                    "CMPIM6",
                    "WHSIM6",
                    COALESCE("QT3IM6", 0),
                    COALESCE("QT4IM6", 0),
                    COALESCE("CT3IM6", 0),
                    COALESCE("CT4IM6", 0)
                FROM iszdta."BIKIM6"
                WHERE TRIM(COALESCE("CMPIM6", '')) = :cmp
                  AND "MONIM6" = :mmyy
                  AND (
                      COALESCE("QT3IM6", 0) != 0
                      OR COALESCE("QT4IM6", 0) != 0
                      OR COALESCE("CT3IM6", 0) != 0
                      OR COALESCE("CT4IM6", 0) != 0
                  )
            """),
            params,
        )

        totals = db.execute(
            text("""
                SELECT
                    COALESCE(SUM(COALESCE("QT1IM5", 0)), 0) AS qty1,
                    COALESCE(SUM(COALESCE("QT2IM5", 0)), 0) AS qty2,
                    COALESCE(SUM(COALESCE("CT1IM5", 0)), 0) AS cost1,
                    COALESCE(SUM(COALESCE("CT2IM5", 0)), 0) AS cost2
                FROM iszdta."BIKIM5"
                WHERE TRIM(COALESCE("CMPIM5", '')) = :cmp AND "CMYIM5" = :mmyy
            """),
            params,
        ).mappings().first() or {}

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดระหว่างปิดสิ้นเดือนสินค้าคงคลัง: {e}")

    im6_inserted = int(res_im6.rowcount or 0)
    im5_inserted = int(res_im5.rowcount or 0)

    return {
        "status": "success",
        "message": f"ปิดสิ้นเดือนงวด {_format_period_label(mm, yy)} และสร้างยอดยกมางวด {_next_period_label(mm, yy)} เรียบร้อยแล้ว ({im5_inserted:,} รายการ)",
        "company_code": cmp_val,
        "month": mm,
        "year": yy,
        "mmyy": mmyy,
        "period_label": _format_period_label(mm, yy),
        "next_period_label": _next_period_label(mm, yy),
        "im6_inserted": im6_inserted,
        "im5_inserted": im5_inserted,
        "total_qty1": float(totals.get("qty1") or 0),
        "total_qty2": float(totals.get("qty2") or 0),
        "total_cost1": float(totals.get("cost1") or 0),
        "total_cost2": float(totals.get("cost2") or 0),
    }


def rollback_icp120_month_end(
    db: Session,
    company_code: str,
    month: int,
    year: int,
) -> Dict[str, Any]:
    """Remove month-end closing records for (company_code, MMYY) from BIKIM6 and BIKIM5 only."""
    mm, yy, mmyy = _validate_period(month, year)
    cmp_val = (company_code or "99").strip()
    params = {"cmp": cmp_val, "mmyy": mmyy}

    try:
        r5 = db.execute(
            text('DELETE FROM iszdta."BIKIM5" WHERE TRIM(COALESCE("CMPIM5", \'\')) = :cmp AND "CMYIM5" = :mmyy'),
            params,
        )
        r6 = db.execute(
            text('DELETE FROM iszdta."BIKIM6" WHERE TRIM(COALESCE("CMPIM6", \'\')) = :cmp AND "MONIM6" = :mmyy'),
            params,
        )
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดระหว่างยกเลิกการปิดงวด: {e}")

    return {
        "status": "success",
        "message": f"ยกเลิกการปิดสิ้นเดือนงวด {_format_period_label(mm, yy)} เรียบร้อยแล้ว",
        "im5_deleted": int(r5.rowcount or 0),
        "im6_deleted": int(r6.rowcount or 0),
    }
