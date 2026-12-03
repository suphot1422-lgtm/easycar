"""Shared AS/400 dual-unit conversion & stock normalization helpers (matches ICM110C)."""
from typing import Tuple


def effective_cvt(cvt) -> int:
    try:
        n = int(round(float(cvt or 1)))
        return n if n >= 1 else 1
    except (TypeError, ValueError):
        return 1


def to_minor_qty(q1, q2, cvt) -> int:
    factor = effective_cvt(cvt)
    iq1 = int(round(float(q1 or 0)))
    iq2 = int(round(float(q2 or 0)))
    if factor <= 1:
        return iq1
    return iq1 * factor + iq2


def from_minor_qty(total_minor: int, cvt: int, allow_negative: bool = False) -> Tuple[int, int]:
    factor = effective_cvt(cvt)
    tot = int(total_minor or 0)
    if not allow_negative and tot <= 0:
        return 0, 0
    if factor <= 1:
        return tot, 0
    if tot >= 0:
        return tot // factor, tot % factor
    abs_tot = abs(tot)
    return -(abs_tot // factor), -(abs_tot % factor)


def add_dual_qty(cur_q1, cur_q2, delta_q1, delta_q2, cvt, allow_negative: bool = False) -> Tuple[int, int]:
    factor = effective_cvt(cvt)
    cur_m = to_minor_qty(cur_q1, cur_q2, factor)
    d_m = to_minor_qty(delta_q1, delta_q2, factor)
    return from_minor_qty(cur_m + d_m, factor, allow_negative=allow_negative)


def split_dual_cost(
    nq1: int,
    nq2: int,
    total_cost: float,
    cvt: int,
    fallback_uc1: float = 0.0,
) -> Tuple[float, float]:
    factor = effective_cvt(cvt)
    new_tot = to_minor_qty(nq1, nq2, factor)
    tot_cos = max(0.0, round(float(total_cost or 0.0), 2))
    if new_tot <= 0 or tot_cos <= 0:
        return 0.0, 0.0
    if nq2 <= 0 or factor <= 1:
        return tot_cos, 0.0
    eff_uc1 = round((tot_cos * factor) / new_tot, 2) if new_tot > 0 else round(float(fallback_uc1 or 0.0), 2)
    nc1 = min(tot_cos, round(nq1 * eff_uc1, 2))
    nc2 = round(tot_cos - nc1, 2)
    return nc1, nc2


def calc_level2_unit(val1: float, cvt) -> float:
    factor = effective_cvt(cvt)
    v1 = float(val1 or 0.0)
    if factor <= 1:
        return 0.0
    return round(v1 / factor, 3)
