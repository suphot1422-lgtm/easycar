"""
Shared Fixed Asset Report Calculation Engine (Phase 3: GLR510C, GLR520C, GLR530C, GLR540C, GLR560C).
Replicates AS/400 GSKDTE fiscal calendar, CALTAT/CA@TAT/CALNYR, SIMCAL, 999999 sentinel, and TRUNC(2) DIV math.
"""
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    load_asset_group_names,
    load_branch_names,
    load_company_names,
    load_department_names,
)
from app.api.assets.glm190_service import NDM, _split_yymmdd

_THAI_MONTHS_CAL = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
_THAI_MONTHS_OCT_SEP = ["ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย."]


def _d2(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def trunc_d2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_DOWN)


def to_4digit_year(yy: int) -> int:
    return 1900 + yy if yy >= 80 else 2000 + yy


def ymd_sort_key(ymd: int) -> int:
    if not ymd or ymd == 999999:
        return 99999999 if ymd == 999999 else 0
    yy, mm, dd = _split_yymmdd(int(ymd))
    return to_4digit_year(yy) * 10000 + mm * 100 + dd


def get_fiscal_year_bounds(db: Session, cmp: str, as_date_num: int) -> Dict[str, Any]:
    cmp_c = (cmp or "99").strip()
    as_yy, as_mm, _ = _split_yymmdd(as_date_num)
    as_key = ymd_sort_key(as_date_num)

    rows = db.execute(text("""
        SELECT "YARDTE", "SEDDTE", "D01DTE", "D12DTE"
        FROM iszdta."GSKDTE"
        WHERE TRIM("CMPDTE") = :cmp AND "SEDDTE" IN ('S', 'E')
        ORDER BY "YARDTE" ASC
    """), {"cmp": cmp_c}).mappings().fetchall()

    by_yar: Dict[int, Dict[str, int]] = {}
    for r in rows:
        y = int(r["YARDTE"] or 0)
        sed = str(r["SEDDTE"] or "").strip()
        by_yar.setdefault(y, {})[f"{sed}_01"] = int(r["D01DTE"] or 0)
        by_yar.setdefault(y, {})[f"{sed}_12"] = int(r["D12DTE"] or 0)

    for y in sorted(by_yar.keys()):
        d = by_yar[y]
        s_01 = d.get("S_01", 0)
        e_12 = d.get("E_12", 0)
        if s_01 and e_12 and ymd_sort_key(s_01) <= as_key <= ymd_sort_key(e_12):
            return {
                "fiscal_year": y,
                "bf_ymd": s_01,
                "bl_ymd": e_12,
                "start_month": (s_01 % 10000) // 100,
                "is_oct_sep": cmp_c == "77" and ((s_01 % 10000) // 100 == 10),
            }

    if cmp_c == "77":
        fy = (as_yy + 1) if as_mm >= 10 else as_yy
        bf_y = fy - 1 if fy > 0 else 99
        return {
            "fiscal_year": fy,
            "bf_ymd": bf_y * 10000 + 1001,
            "bl_ymd": fy * 10000 + 930,
            "start_month": 10,
            "is_oct_sep": True,
        }
    return {
        "fiscal_year": as_yy,
        "bf_ymd": as_yy * 10000 + 101,
        "bl_ymd": as_yy * 10000 + 1231,
        "start_month": 1,
        "is_oct_sep": False,
    }


def month_headers_for(is_oct_sep: bool, year_yy: int) -> List[str]:
    base = _THAI_MONTHS_OCT_SEP if is_oct_sep else _THAI_MONTHS_CAL
    return base


def _prorate_year_row_months(
    r: Dict[str, Any],
    start_m: int,
    as_yy: int,
    as_mm: int,
    as_dd: int,
    up_to_end_of_year: bool = False,
) -> Dict[int, Decimal]:
    std = int(r["STDAS1"] or 0)
    end = int(r["ENDAS1"] or 0)
    end_yy, end_mm, end_dd = _split_yymmdd(end)
    if end_mm == 99 or end == 999999:
        return {m: Decimal("0.00") for m in range(1, 13)}

    std_yy, std_mm, std_dd = _split_yymmdd(std)
    r_yy = end_yy or std_yy
    out: Dict[int, Decimal] = {}

    last_m = 12 if up_to_end_of_year else as_mm
    for m in range(start_m, last_m + 1):
        base_amt = _d2(r.get(f"A{m:02d}AS1"))
        if base_amt == Decimal("0.00"):
            out[m] = Decimal("0.00")
            continue
        if up_to_end_of_year or m < as_mm or r_yy < as_yy:
            out[m] = base_amt
        else:
            days_in_m = NDM[m] + (1 if m == 2 and as_yy % 4 == 0 else 0)
            if std_yy == as_yy and std_mm == m:
                noday = max(1, days_in_m - std_dd + 1)
                noday_cur = max(0, min(as_dd, days_in_m) - std_dd + 1)
            elif end_yy == as_yy and end_mm == m:
                noday = max(1, end_dd)
                noday_cur = max(0, min(as_dd, end_dd))
            else:
                noday = days_in_m
                noday_cur = min(as_dd, days_in_m)
            out[m] = trunc_d2(base_amt * Decimal(noday_cur) / Decimal(noday))
    return out


def compute_asset_depreciation_as_of(
    rows: List[Dict[str, Any]],
    as_date_num: int,
    bf_ymd: int,
    bl_ymd: int,
    is_oct_sep: bool = False,
) -> Dict[str, Any]:
    """Replicates AS/400 GLR511/512/516/520/521 TADP, WTAT, and monthly columns as of as_date_num."""
    if not rows:
        return {
            "cost": 0.0, "bf_acc_dep": 0.0, "bf_value": 0.0,
            "cur_period_dep": 0.0, "bl_acc_dep": 0.0, "bl_value": 0.0,
            "months": [0.0] * 12,
        }

    as_yy, as_mm, as_dd = _split_yymmdd(as_date_num)
    bf_yy, bf_mm, _ = _split_yymmdd(bf_ymd)
    bl_yy, _, _ = _split_yymmdd(bl_ymd)
    cost = _d2(rows[0].get("CSTAS1"))

    bf_acc_dep = Decimal("0.00")
    cur_period_dep = Decimal("0.00")
    month_map: Dict[int, Decimal] = {m: Decimal("0.00") for m in range(1, 13)}
    cur_found = False

    for idx, r in enumerate(rows):
        std = int(r.get("STDAS1") or 0)
        end = int(r.get("ENDAS1") or 0)
        std_yy = std // 10000
        end_yy = end // 10000

        if end != 999999 and ymd_sort_key(end) < ymd_sort_key(bf_ymd):
            bf_acc_dep += _d2(r.get("TATAS1"))
            continue

        if not cur_found and (end == 999999 or ymd_sort_key(std) <= ymd_sort_key(as_date_num)):
            cur_found = True
            bf_acc_dep += _d2(r.get("ADPAS1"))

            if end == 999999 or (end // 100) % 100 == 99:
                break

            if is_oct_sep:
                # Co. 77 Oct-Sep fiscal year: bf_yy row holds Oct(10), Nov(11), Dec(12)
                if std_yy == bf_yy or end_yy == bf_yy:
                    m_start = bf_mm if bf_yy == as_yy else 10
                    end_m_lim = as_mm if (as_yy == bf_yy) else 12
                    p1 = _prorate_year_row_months(
                        r, 10, bf_yy, end_m_lim, as_dd if as_yy == bf_yy else 31, up_to_end_of_year=(as_yy > bf_yy)
                    )
                    for slot_i, m_src in enumerate((10, 11, 12), start=1):
                        val = p1.get(m_src, Decimal("0.00"))
                        month_map[slot_i] = val
                        cur_period_dep += val
                    # Next row holds Jan(01)..Sep(09) if as_yy >= bl_yy
                    if as_yy >= bl_yy and idx + 1 < len(rows):
                        r_next = rows[idx + 1]
                        if int(r_next.get("ENDAS1") or 0) != 999999:
                            p2 = _prorate_year_row_months(r_next, 1, as_yy, min(9, as_mm), as_dd, up_to_end_of_year=False)
                            for m_src in range(1, 10):
                                val = p2.get(m_src, Decimal("0.00"))
                                month_map[m_src + 3] = val
                                cur_period_dep += val
                else:
                    # Asset starts directly in Jan..Sep of bl_yy
                    p2 = _prorate_year_row_months(r, 1, as_yy, min(9, as_mm), as_dd, up_to_end_of_year=False)
                    for m_src in range(1, 10):
                        val = p2.get(m_src, Decimal("0.00"))
                        month_map[m_src + 3] = val
                        cur_period_dep += val
            else:
                # Standard Jan-Dec (or multi-year boundary): process row up to min(bl_yy, as_yy)
                start_m = bf_mm if (std_yy == bf_yy and bf_mm <= 12) else 1
                p_cur = _prorate_year_row_months(r, start_m, as_yy, as_mm, as_dd, up_to_end_of_year=(end_yy < as_yy))
                for m_src, val in p_cur.items():
                    month_map[m_src] = val
                    cur_period_dep += val
            break

    bf_acc_dep = min(cost, bf_acc_dep)
    bl_acc_dep = min(cost, bf_acc_dep + cur_period_dep)
    bf_value = max(Decimal("0.00"), cost - bf_acc_dep)
    bl_value = max(Decimal("0.00"), cost - bl_acc_dep)

    return {
        "cost": float(cost),
        "bf_acc_dep": float(bf_acc_dep),
        "bf_value": float(bf_value),
        "cur_period_dep": float(cur_period_dep),
        "bl_acc_dep": float(bl_acc_dep),
        "bl_value": float(bl_value),
        "months": [float(month_map[i]) for i in range(1, 13)],
    }


def load_report_filters_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    companies = [{"code": k, "name": v} for k, v in load_company_names(db).items()]
    branches = [{"code": k, "name": v} for k, v in load_branch_names(db, cmp_c).items() if k != "99"]
    departments = [{"code": k, "name": v} for k, v in load_department_names(db, cmp_c).items()]
    grp_names = load_asset_group_names(db)
    asset_groups = [{"code": k, "name": v} for k, v in sorted(grp_names.items())]

    comp_row = db.execute(text("""
        SELECT TRIM(COALESCE("TNMORG", '')) AS th, TRIM(COALESCE("ENMORG", '')) AS en
        FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp AND ("DIVORG" IS NULL OR TRIM("DIVORG") = '')
        LIMIT 1
    """), {"cmp": cmp_c}).mappings().fetchone()

    return {
        "company_code": cmp_c,
        "company_name_th": str(comp_row["th"] or "") if comp_row else "",
        "company_name_en": str(comp_row["en"] or "") if comp_row else "",
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "asset_groups": asset_groups,
    }


def load_disposal_and_transfer_maps(db: Session, cmp: str) -> Dict[str, Any]:
    rows = db.execute(text("""
        SELECT TRIM("BRNAS2") AS brn, TRIM("ABBAS2") AS abb, TRIM("RCDAS2") AS rcd,
               TRIM("RNOAS2") AS rno, COALESCE("RSQAS2", 0) AS rsq, COALESCE("RDVAS2", 0) AS rdv,
               COALESCE("RDTAS2", 0) AS rdt, TRIM("RDCAS2") AS rdc, COALESCE("RDNAS2", 0) AS rdn,
               TRIM("ASBAS2") AS asb, TRIM("ASTAS2") AS ast, COALESCE("SERAS2", 0) AS ser,
               TRIM("BARAS2") AS bar, TRIM(COALESCE("AMPAS2", '')) AS amp,
               TRIM(COALESCE("AGPAS2", '')) AS agp, TRIM(COALESCE("ASGAS2", '')) AS asg,
               TRIM(COALESCE("ATPAS2", '')) AS atp, TRIM(COALESCE("ARNAS2", '')) AS arn
        FROM iszdta."BIKAS2"
        WHERE "CMPAS2" = :cmp AND COALESCE(NULLIF(TRIM("STSAS2"), ''), 'A') != 'I'
        ORDER BY "RDVAS2" ASC, "RSQAS2" ASC
    """), {"cmp": cmp}).mappings().fetchall()

    disposals: Dict[Tuple[str, str, int], List[Dict[str, Any]]] = {}
    transfers_out: Dict[Tuple[str, str, int], Dict[str, Any]] = {}
    transfers_in: Dict[Tuple[str, str, int], Dict[str, Any]] = {}
    purchases: Dict[Tuple[str, str, int], Dict[str, Any]] = {}
    by_rno: Dict[str, List[Dict[str, Any]]] = {}
    by_bar: Dict[str, Dict[str, Any]] = {}

    for r in rows:
        d = dict(r)
        key = (d["asb"], d["ast"], int(d["ser"]))
        rcd = d["rcd"]
        rsq = int(d["rsq"])
        by_rno.setdefault(f"{rcd}:{d['rno']}", []).append(d)
        if rcd == "603":
            purchases[key] = d
            if d["bar"]:
                by_bar[d["bar"]] = d
        elif rcd in ("604", "605", "609"):
            disposals.setdefault(key, []).append(d)
        elif rcd == "607":
            if rsq % 10 == 0 or d["amp"] == "IS":
                transfers_out[key] = d
                if d["bar"] and d["bar"] not in by_bar:
                    by_bar[d["bar"]] = d
            else:
                transfers_in[key] = d

    return {
        "disposals": disposals,
        "transfers_out": transfers_out,
        "transfers_in": transfers_in,
        "purchases": purchases,
        "by_rno": by_rno,
        "by_bar": by_bar,
    }
