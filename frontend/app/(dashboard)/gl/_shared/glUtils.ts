export const GL_API_BASE = "/api/v1/gl"

export const ERROR_INPUT_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export interface CompanyOption {
  code: string
  name: string
  thai_name?: string
  eng_name?: string
}

export async function fetchGlCompanies(): Promise<CompanyOption[]> {
  try {
    const res = await fetch(`${GL_API_BASE}/org-chart/companies`)
    if (!res.ok) return []
    const json = await res.json()
    const items = Array.isArray(json?.items) ? json.items : []
    return items
      .map((item: Record<string, unknown>) => {
        const code = String(item.code ?? item.company_code ?? "").trim()
        const thaiName = String(item.thai_name ?? "").trim()
        const engName = String(item.eng_name ?? "").trim()
        const name = String(item.name ?? thaiName ?? engName ?? code).trim()
        return {
          code,
          name: name || code,
          thai_name: thaiName || undefined,
          eng_name: engName || undefined,
        }
      })
      .filter((c: CompanyOption) => Boolean(c.code))
  } catch {
    return []
  }
}

export async function fetchGlYears(companyCode: string): Promise<string[]> {
  const fallbackYear = String(new Date().getFullYear()).slice(-2)
  try {
    const qs = companyCode
      ? `?company_code=${encodeURIComponent(companyCode)}`
      : ""
    const res = await fetch(`${GL_API_BASE}/lookups/years${qs}`)
    if (!res.ok) return [fallbackYear]
    const json = await res.json()
    const raw = Array.isArray(json?.years)
      ? json.years
      : Array.isArray(json?.items)
        ? json.items
        : []
    const years = raw
      .map((y: unknown) => String(y ?? "").trim())
      .filter(Boolean)
    return years.length > 0 ? years : [fallbackYear]
  } catch {
    return [fallbackYear]
  }
}

export function compactGlAccountCode(code: string): string {
  return String(code ?? "")
    .replace(/[-\s]/g, "")
    .trim()
    .toUpperCase()
}

export function formatGlAccountCode(code: string): string {
  const clean = compactGlAccountCode(code)
  if (!clean) return ""
  if (clean.length <= 1) return clean
  if (clean.length === 2) return `${clean.slice(0, 1)}-${clean.slice(1, 2)}`
  if (clean.length <= 4) {
    return `${clean.slice(0, 1)}-${clean.slice(1, 2)}-${clean.slice(2)}`
  }
  return `${clean.slice(0, 1)}-${clean.slice(1, 2)}-${clean.slice(2, 4)}-${clean.slice(4)}`
}

export function formatGlPrefix(pfx: string): string {
  const clean = String(pfx ?? "")
    .replace(/[-\s]/g, "")
    .trim()
    .toUpperCase()
  if (!clean) return ""
  if (clean.length <= 2) return clean
  if (clean.length <= 4) return `${clean.slice(0, 2)}-${clean.slice(2)}`
  return `${clean.slice(0, 2)}-${clean.slice(2, 4)}-${clean.slice(4, 6)}`
}

export function extractApiError(
  errOrData: unknown,
  fallback = "เกิดข้อผิดพลาดในการดำเนินการ กรุณาลองใหม่อีกครั้ง"
): string {
  if (!errOrData) return fallback
  if (typeof errOrData === "string") {
    const trimmed = errOrData.trim()
    return trimmed || fallback
  }
  if (errOrData instanceof Error) {
    return errOrData.message?.trim() || fallback
  }
  if (typeof errOrData === "object") {
    const obj = errOrData as Record<string, unknown>
    if (typeof obj.detail === "string" && obj.detail.trim()) {
      return obj.detail.trim()
    }
    if (Array.isArray(obj.detail) && obj.detail.length > 0) {
      const first = obj.detail[0] as Record<string, unknown> | string
      if (typeof first === "string" && first.trim()) return first.trim()
      if (first && typeof first === "object" && typeof first.msg === "string") {
        return first.msg.trim()
      }
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      return obj.message.trim()
    }
    if (typeof obj.error === "string" && obj.error.trim()) {
      return obj.error.trim()
    }
  }
  return fallback
}
