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

export interface DeptOption {
  code: string
  name: string
}

export interface BankOption {
  code: string
  name: string
  gl_acc?: string
}

export interface VoucherTypeOption {
  code: string
  name: string
  short_name?: string
  txt?: string
  rectp: string
}

export interface PaymentTypeOption {
  code: string
  name: string
}

export interface InitLookups {
  companies: CompanyOption[]
  branches: BranchOption[]
  departments: DeptOption[]
  banks: BankOption[]
  std_banks?: BankOption[]
  receipt_types: ReceiptTypeOption[]
  voucher_types: VoucherTypeOption[]
  payment_types: PaymentTypeOption[]
}

export interface ReceiptTypeOption {
  code: string
  name: string
  abb: string
  is_coupon: boolean
  gl_acc: string
}

export interface DepositListItem {
  status: "A" | "I"
  status_name: string
  doc_year: number
  company_code: string
  branch_code: string
  doc_no: number
  doc_date: number
  doc_date_formatted: string
  department_code: string
  department_name: string
  customer_code: string
  customer_name: string
  voucher_type: string
  voucher_type_name: string
  receipt_type: string
  receipt_type_name: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  bank_name: string
  cheque_no: string
  due_date: number
  due_date_formatted: string
  ref_no: string
  amount: number
  narration: string
  order_no: number
  chassis_no: string
  is_approved_locked: boolean
  is_editable: boolean
  is_cancellable: boolean
}

export interface DepositLineItem {
  seq: number
  dept_code: string
  dept_name?: string
  ref_year: number
  ref_doc_code: string
  ref_doc_no: number
  ref_seq: number
  receipt_type: string
  receipt_type_name?: string
  cps_flag?: string
  is_coupon?: boolean
  amount: number
  chassis_no?: string
}

export interface DepositGlEntry {
  seq: number
  prefix: string
  account_code: string
  account_name?: string
  debit_amount: number
  credit_amount: number
  cheque_no?: string
  status?: "A" | "I"
  narration?: string
}

export interface SalesTaxState {
  enabled: boolean
  tax_invoice_no: string
  tax_date: string
  tax_base_amount: number
  vat_rate: number
  vat_amount: number
  total_amount: number
  vat_flag: "Y" | "N"
  description: string
}

export interface WhtState {
  enabled: boolean
  wht_doc_no: string
  wht_date: string
  income_type: string
  wht_rate: number
  wht_base_amount: number
  wht_amount: number
  payer_name: string
}

export interface GlAccountLookup {
  account_code: string
  account_code_raw: string
  account_name: string
  account_type: string
}

export function createEmptySalesTax(defaultDate = ""): SalesTaxState {
  return {
    enabled: false,
    tax_invoice_no: "",
    tax_date: defaultDate,
    tax_base_amount: 0,
    vat_rate: 7,
    vat_amount: 0,
    total_amount: 0,
    vat_flag: "Y",
    description: "",
  }
}

export function createEmptyWht(defaultDate = ""): WhtState {
  return {
    enabled: false,
    wht_doc_no: "",
    wht_date: defaultDate,
    income_type: "06",
    wht_rate: 3,
    wht_base_amount: 0,
    wht_amount: 0,
    payer_name: "",
  }
}

export interface DepositDetail extends DepositListItem {
  company_name: string
  branch_name: string
  customer_address1: string
  customer_address2: string
  customer_tax_id: string
  customer_type: string
  cheque_in_type: string
  engine_no: string
  model_name: string
  color_name: string
  items: DepositLineItem[]
  gl_entries: DepositGlEntry[]
  period?: string
  sales_tax?: SalesTaxState
  wht?: WhtState
}

export interface CustomerLookup {
  customer_code: string
  customer_name: string
  address1: string
  address2: string
  phone: string
  tax_id: string
  customer_type: string
}

export interface ReceivableLookup {
  ref_year: number
  ref_company: string
  ref_branch: string
  ref_doc_code: string
  ref_doc_no: number
  order_no: string
  ref_seq: number
  ref_date: number
  ref_date_formatted: string
  dept_code: string
  dept_name: string
  original_amount: number
  balance_amount: number
  chassis_no: string
  model_name: string
  color_name: string
}

export interface ReceivableAllocationRow extends ReceivableLookup {
  key: string
  selected: boolean
  amount_paid: number
  receipt_type: string
  is_coupon: boolean
}

export function getDefaultDateRange(): { from: string; to: string } {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return {
    from: `01/${mm}/${yy}`,
    to: `${dd}/${mm}/${yy}`,
  }
}

export function getTodayDDMMYY(): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return `${dd}/${mm}/${yy}`
}
