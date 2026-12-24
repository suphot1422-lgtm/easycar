export interface Rgm260Branch {
  company_code: string
  code: string
  name: string
}

export interface Rgm260Bank {
  code: string
  name: string
  gl_acct: string
}

export interface Rgm260ReceiptType {
  code: string
  name: string
  abb: string
  is_cpn: boolean
  gl_acct: string
}

export interface Rgm260Options {
  companies: { code: string; name: string }[]
  branches: Rgm260Branch[]
  departments: { code: string; name: string }[]
  banks: Rgm260Bank[]
  receipt_types: Rgm260ReceiptType[]
  lock_date: string
  cash_bank_by_branch: Record<string, string>
}

export interface Rgm260ReceiptRow {
  yar: number
  company_code: string
  branch_code: string
  department?: string
  doc_no: number
  doc_no_fmt: string
  receipt_date: string
  customer_code: string
  customer_name: string
  amount: number
  payment_method: string
  payment_method_label: string
  pay_in_type: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_due_date: string
  notes: string
  status_raw: string
  is_cancelled: boolean
  status_label: string
  status_text?: string
  can_edit?: boolean
  can_cancel?: boolean
}

export interface Rgm260AllocationDetail {
  seq: number
  department: string
  department_name: string
  ref_dcd: string
  ref_doc_no: number
  ref_seq: number
  ref_date: string
  is_advance: boolean
  receipt_type: string
  receipt_type_name: string
  is_cpn: boolean
  show_paren?: boolean
  amount: number
  net_amount: number
  vat_amount: number
  has_vat_split: boolean
}

export interface Rgm260GlLine {
  seq?: number
  prefix: string
  acct_code: string
  acct_name?: string
  dcr: "D" | "C" | string
  amount: number
  narration: string
  cheque_no: string
  sts?: "A" | "I" | string
  link?: string
}

export interface Rgm260WhtCert {
  form_type: string
  payee_name: string
  tax_id: string
  base_amount: number
  wht_amount: number
  cert_dcd: string
  cert_no: string
  cert_no_full?: string
  payee_addr1?: string
  payee_addr2?: string
  income_type?: string
  income_type_name?: string
  doc_date?: string
  thai_baht: string
  base_thai_baht?: string
  company_tax_id?: string
  company_addr?: string
  customer_name?: string
}

export interface Rgm260ReceiptDetail extends Rgm260ReceiptRow {
  company_name: string
  branch_name: string
  doc_prefix: string
  period_mmyy: string
  customer_type: string
  ref_transfer_no: string
  thai_baht: string
  crm221_total: number
  print_extras: {
    addr1: string
    addr2: string
    addr3: string
    reg_addr1?: string
    reg_addr2?: string
    reg_addr3?: string
    cust_branch_label?: string
    crm221_doc_title?: string
    crm221_tax_branch_note?: string
    hide_note?: boolean
    crm222_bank_ref?: string
    tax_id: string
    model_name: string
    chassis_no: string
    engine_no: string
    contract_no?: string
    reg_plate?: string
  }
  allocations: Rgm260AllocationDetail[]
  gl_lines: Rgm260GlLine[]
  wht_certs: Rgm260WhtCert[]
}

export interface OpenReceivableRow {
  ref_year: number
  company_code: string
  branch_code: string
  ref_dcd: string
  ref_doc_no: number
  order_no: number
  ref_seq: number
  ref_date: string
  customer_code: string
  customer_name: string
  department: string
  amount: number
  balance: number
  model_code: string
  model_name: string
  color: string
  engine_no: string
  chassis_no: string
  sale_type?: string
  down_payment_limit?: number
}

export interface AllocDraft {
  department: string
  ref_year: number
  ref_dcd: string
  ref_doc_no: number
  ref_seq: number
  ref_date: string
  receipt_type: string
  amount: string
  is_advance: boolean
  label: string
  balance_before?: number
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

export function getCurrentPeriodMmyy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}
