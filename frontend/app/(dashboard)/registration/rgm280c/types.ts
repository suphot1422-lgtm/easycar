export interface Rgm280Options {
  companies: { code: string; name: string }[]
  branches: { company_code: string; code: string; name: string }[]
  reg_types: { code: string; name: string }[]
  lock_date: string
}

export interface Rgm280VoucherRow {
  yar: number
  company_code: string
  branch_code: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  reg_type: string
  reg_type_label: string
  vehicle_count: number
  reg_total: number
  oth_total: number
  total_amount: number
  actual_total?: number
  variance_total?: number
  can_edit_cancel: boolean
  is_cancelled: boolean
  is_cleared: boolean
  status_text?: string
  status_label: string
  chassis_preview: string
  customer_preview: string
}

export interface Rgm280VoucherDetail {
  yar: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  reg_type: string
  reg_type_label: string
  can_edit_cancel: boolean
  is_cancelled: boolean
  status_text?: string
  status_label: string
  items: {
    seq: number
    cust_order_no: number
    model_name: string
    customer_code: string
    customer_name: string
    engine_no: string
    chassis_no: string
    reg_amt: number
    oth_amt: number
    total_amt: number
    actual_amt?: number
    variance_amt?: number
    has_variance_flag?: boolean
  }[]
  totals: {
    vehicle_count: number
    reg_total: number
    oth_total: number
    grand_total: number
    actual_total?: number
    variance_total?: number
  }
}

export function fmtMoney(val: number | undefined | null): string {
  return Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function getMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}
