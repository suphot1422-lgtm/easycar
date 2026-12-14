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
