export interface CompanyOpt {
  code: string
  name: string
}

export interface BranchOpt {
  company_code: string
  code: string
  name: string
  abbr?: string
}

export interface BankOpt {
  code: string
  name: string
  gl_account: string
}

export interface DeptOpt {
  code: string
  name: string
}

export interface ServiceOptions {
  companies: CompanyOpt[]
  branches: BranchOpt[]
  banks: BankOpt[]
  departments: DeptOpt[]
}

export function fmtMoney(v: unknown): string {
  const n = Number(v) || 0
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function getTodayCeDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear() % 100).padStart(2, "0")
  return `${dd}/${mm}/${yy}`
}

export function getMonthStartCeDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear() % 100).padStart(2, "0")
  return `01/${mm}/${yy}`
}

export function getCurrentMmYyyy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  return `${mm}/${now.getFullYear()}`
}

export function isValidDmy(raw: string): boolean {
  const t = (raw || "").trim()
  if (!t) return false
  let dd = 0
  let mm = 0
  let yr = 0
  if (/^\d{2}\/\d{2}\/\d{2}$/.test(t) || /^\d{2}\/\d{2}\/\d{4}$/.test(t)) {
    const parts = t.split("/")
    dd = Number(parts[0])
    mm = Number(parts[1])
    yr = Number(parts[2])
  } else if (/^\d{6}$/.test(t)) {
    dd = Number(t.slice(0, 2))
    mm = Number(t.slice(2, 4))
    yr = Number(t.slice(4, 6))
  } else if (/^\d{8}$/.test(t)) {
    dd = Number(t.slice(0, 2))
    mm = Number(t.slice(2, 4))
    yr = Number(t.slice(4, 8))
  } else {
    return false
  }
  const ceYear = yr >= 2400 ? yr - 543 : yr >= 1900 ? yr : yr >= 43 ? 2000 + (yr - 43) : 2000 + yr
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return false
  const dt = new Date(ceYear, mm - 1, dd)
  return dt.getFullYear() === ceYear && dt.getMonth() === mm - 1 && dt.getDate() === dd
}

export function ebcdicSortCompare(a: string, b: string): number {
  const sa = (a || "").trim()
  const sb = (b || "").trim()
  const rank = (v: string) => (v === "" ? 0 : /^[0-9]/.test(v) ? 2 : 1)
  const ra = rank(sa)
  const rb = rank(sb)
  if (ra !== rb) return ra - rb
  if (/^[0-9]+$/.test(sa) && /^[0-9]+$/.test(sb)) {
    return sa.padStart(10, "0").localeCompare(sb.padStart(10, "0"))
  }
  return sa.localeCompare(sb)
}

export function getStatusLabel(status?: string): string {
  const st = (status || "").trim().toUpperCase()
  if (st === "A") return "ปกติ"
  if (st === "I") return "ยกเลิก"
  return st || "-"
}

export function getStatusBadgeClass(status?: string): string {
  const st = (status || "").trim().toUpperCase()
  if (st === "A") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
  }
  if (st === "I") {
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
  }
  return "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
}
