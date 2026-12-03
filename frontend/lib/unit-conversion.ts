/**
 * Shared AS/400 Dual-Unit Conversion & EDTCDE Formatting Helpers
 * Rule: 1 Level-1 (Major) = CVTPM1 * Level-2 (Minor)
 *  - Quantities / CVTPM1: 0 decimals (integer)
 *  - Level-1 Price / Cost / Totals: 2 decimals (2D)
 *  - Level-2 Price / Cost: 3 decimals (3D)
 */

export function effectiveCvt(cvt: number | null | undefined): number {
  const n = Math.round(Number(cvt) || 1)
  return n >= 1 ? n : 1
}

export function calcLevel2FromLevel1(
  level1: number | null | undefined,
  cvt: number | null | undefined,
  syncWhenOne = false
): number {
  const v1 = Number(level1) || 0
  const factor = effectiveCvt(cvt)
  if (factor <= 1) {
    return syncWhenOne ? Math.round(v1 * 1000) / 1000 : 0
  }
  return Math.round((v1 / factor) * 1000) / 1000
}

export function calcLevel1FromLevel2(
  level2: number | null | undefined,
  cvt: number | null | undefined
): number {
  const v2 = Number(level2) || 0
  const factor = effectiveCvt(cvt)
  if (factor <= 1) return Math.round(v2 * 100) / 100
  return Math.round(v2 * factor * 100) / 100
}

export function normalizeDualQty(
  qty1: number | null | undefined,
  qty2: number | null | undefined,
  cvt: number | null | undefined
): { qty1: number; qty2: number } {
  let q1 = Math.max(0, Math.round(Number(qty1) || 0))
  let q2 = Math.max(0, Math.round(Number(qty2) || 0))
  const factor = effectiveCvt(cvt)
  if (factor <= 1) {
    return { qty1: q1, qty2: 0 }
  }
  if (q2 >= factor) {
    q1 += Math.floor(q2 / factor)
    q2 = q2 % factor
  }
  return { qty1: q1, qty2: q2 }
}

export function formatDecimal(
  val: number | null | undefined,
  decimals: 0 | 2 | 3 = 2
): string {
  const n = Number(val)
  const safe = Number.isFinite(n) ? n : 0
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}
