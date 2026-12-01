export interface Arm210ReceiptListItem {
  fiscal_year: number
  company_code: string
  branch_code: string
  receipt_no: string
  receipt_no_num: number
  receipt_date: string
  customer_code: string
  customer_name: string
  dept_code: string
  receipt_category: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  payin_type: string
  ref_receipt_no: string
  ref_invoices: string
  items_count: number
  gross_amount: number
  wht_amount: number
  net_amount: number
  status: "A" | "D" | "I"
  status_label: string
  cheque_status: string
  transfer_gl: string
  gl_description: string
}

export interface Arm210HeaderState {
  company_code: string
  branch_code: string
  fiscal_year: number
  period_month: number
  period_year: number
  receipt_no: string
  receipt_no_num: number
  receipt_category: "C" | "S"
  ref_receipt_no: string
  receipt_date: string
  customer_group: "1" | "2"
  customer_code: string
  customer_name: string
  customer_address1: string
  customer_address2: string
  withholding_tax_flag: "Y" | "N"
  wht_income_type?: string
  wht_income_type_name?: string
  wht_rate?: number
  display_from_year: number
  payment_type: "1" | "2" | "3" | "4"
  payment_amount: number
  payin_type: "" | "L" | "U"
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  gl_description: string
  dept_code: string
  refer_sales_inv: "ALL" | "Y" | "N"
  is_advance: boolean
  status: string
  cheque_status: string
  is_editable: boolean
  is_cancellable: boolean
  lock_reason: string
}

export interface Arm210AllocationRow {
  company_code: string
  branch_code: string
  dept_code: string
  fiscal_year: number
  doc_code: string
  invoice_no: string
  seq_no: number
  invoice_date: string
  due_date?: string
  currency_code: string
  exchange_rate: number
  invoice_amount: number
  balance_amount: number
  amount_paid: number
  before_vat: number
  vat_amount: number
  discount_amount: number
  itp_flag: string
  serial_no: string
  is_overpay_allowed?: boolean
  has_vat?: boolean
  vat_flag?: "Y" | "N"
  vat_rate?: number
  wht_type_code?: string
  wht_type_name?: string
  wht_rate?: number
  wht_amount?: number
  selected: boolean
}

export interface Arm210GlLine {
  id: string
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  description: string
  cheque_no: string
  debit: number
  credit: number
  debit_str?: string
  credit_str?: string
  link_code: string
  status: string
}

export interface Arm210VatRow {
  id: string
  seq_no: number
  status: string
  link_mode: string
  doc_type_opt: string
  doc_code: string
  branch_code: string
  dept_code: string
  tax_inv_no: string
  tax_inv_date: string
  customer_code: string
  account_code: string
  account_name: string
  currency_code: string
  exchange_rate: number
  currency_amount: number
  amount: number
  vat_flag: string
  vat_type: string
  vat_rate: number
  vat_amount: number
  serial_no: string
}

export interface Arm210WhtRow {
  id: string
  seq_no: number
  status: string
  wht_mode: "A" | "B" | "R"
  branch_code: string
  dept_code: string
  pay_date: string
  account_code: string
  account_name: string
  payee_name: string
  address1: string
  address2: string
  tax_id: string
  cert_date: string
  income_type: string
  income_type_name: string
  wht_rate: number
  base_amount: number
  wht_amount: number
}

export interface Arm210Lookups {
  companies: { code: string; name: string }[]
  branches: { code: string; name: string }[]
  departments: { code: string; name: string }[]
  banks: { code: string; name: string; account_code: string }[]
  accounts: { code: string; formatted_code: string; name: string }[]
  wht_types: { code: string; name: string; rate: number }[]
  vat_types: { code: string; name: string; rate: number }[]
  cutoff: { cutoff_ddmmyy: number; cutoff_yymmdd: number; cutoff_formatted: string }
  default_banks: Record<string, string>
}

export interface Arm210BillingNoteItem {
  fiscal_year: number
  doc_code: string
  billing_no: string
  billing_date: string
  due_date: string
  total_amount: number
  invoice_nos: string[]
  items_count: number
}

export interface Arm210PrintData {
  company_name: string
  branch_name: string
  issuing_branch: string
  receipt_prefix: string
  receipt_no: string
  receipt_date: string
  doc_title: string
  item_description: string
  has_vat_line: boolean
  subtotal_amount: number
  vat_amount: number
  total_amount: number
  customer_code: string
  customer_name: string
  customer_tax_id: string
  customer_address1: string
  customer_address2: string
  owner_name: string
  order_no: string
  product_name: string
  chassis_no: string
  model_code: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  gl_description: string
  allocations: Arm210AllocationRow[]
  gl_lines: Arm210GlLine[]
  wht_records: Arm210WhtRow[]
}

export function getTodayDmy(): string {
  const now = new Date()
  const d = String(now.getDate()).padStart(2, "0")
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

export function getFirstOfMonthDmy(): string {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `01/${m}/${y}`
}

export function formatDocNo6(no: number | string | null | undefined): string {
  if (no === null || no === undefined || no === "" || no === "0" || Number(no) <= 0) return "-"
  const s = String(no).trim()
  return /^\d+$/.test(s) ? s.padStart(6, "0") : s
}

export function formatCustCode(code: string): string {
  const c = (code || "").replace(/-/g, "").trim()
  if (c.length >= 2) return `${c[0]}-${c.slice(1)}`
  return c
}
