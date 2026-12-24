export interface CompanyOption {
  code: string
  name: string
}

export interface BranchOption {
  company_code: string
  code: string
  full_code: string
  name: string
}

export interface DepartmentOption {
  code: string
  name: string
}

export interface Crm200Options {
  companies: CompanyOption[]
  branches: BranchOption[]
  departments: DepartmentOption[]
}

export interface PendingCutRow {
  order_year: number
  company_code: string
  branch_code: string
  department_code: string
  doc_code: string
  order_no: number
  seq_no: number
  order_date: string
  customer_code: string
  customer_name: string
  engine_no: string
  coupon_code: string
  coupon_name: string
  amount: number
  coupon_no: string
  pay_date: string
}

export interface MonthlyCouponRow {
  order_year: number
  company_code: string
  branch_code: string
  department_code: string
  doc_code: string
  order_no: number
  coupon_no: string
  pay_date: string
  customer_code: string
  customer_name: string
  engine_no: string
  coupon_code: string
  amount: number
  edited_coupon_no: string
  edited_pay_date: string
}

export type Crm200Mode = "pending" | "monthly"

export function getTodayDDMMYY(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getCurrentMMYY(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${mm}${yy}`
}

export function formatMMYYLabel(mmyy: string): string {
  const s = (mmyy || "").replace(/\D/g, "")
  if (s.length !== 4) return mmyy
  return `${s.slice(0, 2)}/${s.slice(2, 4)}`
}
