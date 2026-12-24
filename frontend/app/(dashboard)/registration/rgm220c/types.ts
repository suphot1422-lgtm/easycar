export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface Rgm220Options {
  companies: LookupOption[]
  branches: BranchOption[]
  provinces: LookupOption[]
  departments: LookupOption[]
  banks: LookupOption[]
}

export interface ClearanceVoucherRow {
  yar: number
  company_code: string
  branch_code: string
  branch_name: string
  doc_no: string
  doc_no_num: number
  doc_date: string
  doc_date_num: number
  department_code: string
  reg_type: string
  reg_type_label: string
  place_code: string
  place_label: string
  unit_count: number
  customer_preview: string
  plate_preview: string
  chassis_preview: string
  total_reg_amt: number
  total_other_amt: number
  total_amount: number
  total_co_amt: number
  total_margin: number
  raw_status: string
  status_label: string
  is_editable: boolean
}

export interface ClearanceLineDetail {
  seq_no: number
  source_dcd: string
  source_ord: number
  source_seq: number
  source_date_num: number
  order_display: string
  tax_inv_no: string
  product_code: string
  product_name: string
  engine_no: string
  chassis_no: string
  customer_code: string
  customer_name: string
  province_code: string
  province_name: string
  plate_category: string
  plate_number: string
  plate_no: string
  receipt_book: string
  receipt_no: string
  receipt_date: string
  std_reg_amt: number
  std_other_amt: number
  reg_amt: number
  other_amt: number
  total_amt: number
  co_amt: number
  margin_amt: number
  red_plate_no: string
  status: string
}

export interface ClearanceGlLine {
  seq: number
  doc_date: string
  prefix: string
  account_code: string
  account_name: string
  debit: number
  credit: number
  narrative: string
}

export interface ClearanceVoucherDetail {
  header: {
    yar: number
    company_code: string
    branch_code: string
    branch_name: string
    doc_no: string
    doc_no_num: number
    doc_date: string
    department_code: string
    reg_type: string
    reg_type_label: string
    place_code: string
    place_label: string
    raw_status: string
    status_label: string
    is_editable: boolean
    total_reg_amt: number
    total_other_amt: number
    total_amount: number
    total_co_amt: number
    total_margin: number
    thai_baht?: string
  }
  lines: ClearanceLineDetail[]
  gl_lines: ClearanceGlLine[]
  cheque: {
    cheque_date: string
    bank_code: string
    bank_name?: string
    cheque_no: string
    pay_in_type: string
    amount: number
    is_posted?: boolean
  } | null
  cheque_print?: {
    payee_name: string
    cheque_day: string
    cheque_month_year_be: string
    amount: number
    thai_baht: string
    bank_code?: string
    bank_name: string
    cheque_no: string
  } | null
}

export interface PendingVehicleItem {
  source_yar: number
  source_cmp: string
  source_brn: string
  source_dcd: string
  source_ord: number
  source_seq: number
  source_date_num: number
  order_display: string
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  chassis_no: string
  engine_no: string
  co_amt: number
  std_reg_amt: number
  std_other_amt: number
  receipt_no_am5: string
  receipt_date_am5: string
}

export interface ClearanceEntryLine extends PendingVehicleItem {
  key: string
  selected: boolean
  province_code: string
  plate_category: string
  plate_number: string
  receipt_book: string
  receipt_no: string
  receipt_date: string
  reg_amt: number
  other_amt: number
}

export function fmtMoney(val: unknown): string {
  const n = Number(val)
  if (!Number.isFinite(n)) return "0.00"
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}
