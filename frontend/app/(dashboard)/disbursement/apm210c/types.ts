export interface CashPaymentListItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  pv_type: string
  payment_no: number
  payment_date: string
  ref_invoice_no: string
  vendor_code: string
  payee_name: string
  bank_code: string
  cheque_no: string
  department: string
  payment_type: string
  total_amount: number
  net_amount: number
  narrative: string
}

export interface PendingInvoiceItem {
  doc_year: number
  doc_code: string
  doc_no: string
  seq_no: number
  doc_date: string
  due_date: string
  department: string
  original_amount: number
  balance_amount: number
  currency_code: string
  currency_rate: number
}

export interface SelectedInvoiceLine {
  doc_year: number
  doc_code: string
  invoice_no: string
  seq_no: number
  department: string
  invoice_date?: string
  due_date?: string
  invoice_balance: number
  pay_amount: number
  discount_amount: number
  wht1_amount: number
  wht2_amount: number
  currency_code: string
  currency_rate: number
  is_advance: boolean
}

export interface VatLinkData {
  action_type: string
  record_type: string
  branch_code: string
  department: string
  tax_invoice_no: string
  tax_invoice_date: string
  vendor_code: string
  account_code: string
  serial_no: string
  currency_code: string
  currency_rate: number
  currency_amount: number
  amount_bht: number
  vat_flag: string
  vat_amount: number
  vat_type: string
}

export interface GlEntryLine {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  cheque_no: string
  debit_amount: number
  credit_amount: number
  status: string
  narrative: string
  link_flag: string
  is_auto?: boolean
  vat_link?: VatLinkData | null
}

export interface LookupOption {
  code: string
  name: string
  company_code?: string
  addr1?: string
  addr2?: string
  rate?: number
}

export interface Apm210Lookups {
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  banks: LookupOption[]
  currencies: LookupOption[]
  vat_types: LookupOption[]
  vat_rate: number
  cutoff_date: string
  cutoff_yymmdd: number
  accounts: LookupOption[]
  vendors: LookupOption[]
}

export interface FormHeaderState {
  pv_type: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  period: string
  payment_no: number
  cash_receipt_no: string
  payment_date: string
  vendor_code: string
  payee_name: string
  vendor_addr1: string
  vendor_addr2: string
  payment_type: string
  amount: number
  bank_code: string
  bank_name: string
  payin_type: string
  cheque_no: string
  cheque_date: string
  department: string
  narrative: string
  is_edit: boolean
}

export const formatDocNo = (no: number | string) => {
  const n = Number(no || 0)
  return n > 0 ? String(n).padStart(6, "0") : "อัตโนมัติ"
}

export const formatMoney = (val: number | string) => {
  const n = Number(val || 0)
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export const getDefaultDateFrom = () => {
  const t = new Date()
  const m = String(t.getMonth() + 1).padStart(2, "0")
  const y = String(t.getFullYear()).slice(-2)
  return `01/${m}/${y}`
}

export const getDefaultDateTo = () => {
  const t = new Date()
  const d = String(t.getDate()).padStart(2, "0")
  const m = String(t.getMonth() + 1).padStart(2, "0")
  const y = String(t.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

export const getDefaultPeriod = () => {
  const t = new Date()
  const m = String(t.getMonth() + 1).padStart(2, "0")
  const y = String(t.getFullYear()).slice(-2)
  return `${m}${y}`
}

