export interface Rgm210Options {
  companies: { code: string; name: string }[]
  branches: { company_code: string; code: string; name: string }[]
  departments: { code: string; name: string }[]
  banks: { code: string; name: string }[]
  reg_types: { code: string; name: string }[]
  places: { code: string; name: string }[]
  lock_date: string
}

export interface ChequePrintData {
  payee_name: string
  cheque_day: string
  cheque_month_year_be: string
  amount: number
  thai_baht: string
  bank_code?: string
  bank_name: string
  cheque_no: string
}

export interface AdvanceVoucherRow {
  yar: number
  company_code: string
  branch_code: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  reg_type: string
  reg_type_label: string
  vehicle_count: number
  std_reg_total: number
  std_oth_total: number
  reg_total: number
  oth_total: number
  total_amount: number
  actual_total: number
  variance_total: number
  can_edit_cancel: boolean
  is_cancelled: boolean
  is_cleared: boolean
  status_text?: string
  status_label: string
  chassis_preview: string
  customer_preview: string
}

export interface AdvanceVehicleDetail {
  seq: number
  ref_year: number
  ref_dcd: string
  ref_ord: number
  ref_seq: number
  ref_date: string
  ref_date_num?: number
  cust_order_no: number
  model_name: string
  tax_inv_no: number
  tax_inv_date: string
  customer_code: string
  customer_name: string
  engine_no: string
  chassis_no: string
  std_reg_amt: number
  std_oth_amt: number
  reg_amt: number
  oth_amt: number
  total_amt: number
  actual_amt: number
  variance_amt: number
  has_variance_flag: boolean
}

export interface AdvanceVoucherDetail {
  yar: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department?: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  reg_type: string
  reg_type_label: string
  can_edit_cancel: boolean
  is_cancelled: boolean
  status_text?: string
  status_label: string
  items: AdvanceVehicleDetail[]
  totals: {
    vehicle_count: number
    std_reg_total: number
    std_oth_total: number
    reg_total: number
    oth_total: number
    grand_total: number
    actual_total: number
    variance_total: number
    thai_baht: string
  }
  cheque: {
    cheque_date: string
    pay_in_type: string
    bank_code: string
    bank_name?: string
    cheque_no: string
    amount: number
    is_posted?: boolean
  } | null
  cheque_print?: ChequePrintData | null
}

export interface EligibleVehicleRow {
  ref_year: number
  ref_cmp: string
  ref_brn: string
  ref_dcd: string
  ref_ord: number
  ref_seq: number
  ref_date: string
  ref_date_num?: number
  order_ref: string
  engine_no: string
  chassis_no: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  std_reg_amt: number
  std_oth_amt: number
  std_total: number
  actual_amt: number
  reg_amt: number
  oth_amt: number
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
