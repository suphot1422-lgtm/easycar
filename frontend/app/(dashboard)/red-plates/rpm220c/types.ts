export interface CompanyOption {
  code: string
  name: string
  eng_name?: string
}

export interface BranchOption {
  company_code: string
  code: string
  name: string
  eng_name?: string
}

export interface DepartmentOption {
  code: string
  name: string
  eng_name?: string
}

export interface BankOption {
  code: string
  name: string
  eng_name?: string
  abb?: string
}

export interface Rpm220LookupOptions {
  companies: CompanyOption[]
  branches: BranchOption[]
  departments: DepartmentOption[]
  banks: BankOption[]
}

export interface AdvanceListItem {
  yar: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  doc_date_ymd: number
  department: string
  department_name: string
  item_count: number
  plate_summary: string
  customer_summary: string
  total_amount: number
  status_flag: string
  status_text?: string
  status_label: string
  process_label?: string
  is_editable: boolean
  is_cancellable: boolean
  has_cheque: boolean
  cheque_no: string
  cheque_date: string
  bank_code: string
  bank_name: string
  pay_in_type: string
  cheque_editable: boolean
  cheque_status_label: string
  can_reprint: boolean
}

export interface AdvanceListSummary {
  total_count: number
  editable_count: number
  cleared_count: number
  cheque_issued_count: number
  total_amount: number
}

export interface PendingDepositItem {
  yar: number
  company_code: string
  branch_code: string
  dcd: string
  doc_no: number
  doc_no_fmt: string
  seq: number
  receipt_date: string
  receipt_date_ymd: number
  order_year: number
  order_no: number
  order_no_fmt: string
  engine_no: string
  chassis_no: string
  product_code: string
  product_name: string
  customer_code: string
  customer_name: string
  plate_prefix: string
  plate_no: number | string
  full_plate: string
  deposit_amount: number
  balance_amount: number
  pay_amount?: number
  is_existing_in_voucher?: boolean
}

export interface AdvanceDetailItem {
  seq: number
  adv_rec_yar: number
  adv_rec_dcd: string
  adv_rec_no: number
  adv_rec_no_fmt: string
  adv_rec_seq: number
  adv_rec_date: string
  adv_rec_date_ymd: number
  product_code: string
  product_name: string
  order_no: number | string
  order_no_fmt: string
  engine_no: string
  chassis_no: string
  customer_code: string
  customer_name: string
  tax_inv_no: string
  tax_inv_date: string
  red_plate: string
  amount: number
  ym4_balance?: number
  ym4_deposit_amount?: number
  prt_flag: string
}

export interface AdvanceChequeInfo {
  cheque_date: string
  cheque_date_ymd: number
  pay_in_type: "L" | "U" | string
  bank_code: string
  bank_name: string
  cheque_no: string
  amount: number
  prt_flag: string
  prc_flag: string
  is_editable: boolean
}

export interface AdvanceGlLine {
  seq: number
  prefix: string
  acct_code: string
  acct_name: string
  dcr: "D" | "C" | string
  debit_amount: number
  credit_amount: number
  narration: string
  status: string
}

export interface AdvanceDetail {
  yar: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  doc_date_ymd: number
  department: string
  department_name: string
  item_count: number
  total_amount: number
  status_flag: string
  status_text?: string
  status_label: string
  is_editable: boolean
  is_cancellable: boolean
  lock_reason?: string | null
  items: AdvanceDetailItem[]
  cheque: AdvanceChequeInfo | null
  gl_lines: AdvanceGlLine[]
}

export interface NextDocPreview {
  doc_no: number
  doc_no_fmt: string
  period_mm: number
  period_yy: number
  doc_date: string
  doc_date_ymd: number
  lock_date: string
  lock_date_ymd: number
  is_locked: boolean
  is_future: boolean
  error_message?: string | null
}

export interface PrintAdvanceItem {
  seq: number
  adv_rec_no: string
  adv_rec_date: string
  product_name: string
  cust_order: string
  engine_no: string
  chassis_no: string
  customer_name: string
  tax_inv_no: string
  tax_inv_date: string
  red_plate: string
  amount: number
}

export interface PrintChequeData {
  has_cheque: boolean
  cheque_date: string
  thai_cheque_date: string
  pay_in_type: string
  bank_code: string
  bank_name: string
  cheque_no: string
  payee_name: string
  raw_payee_name: string
  amount: number
  amount_masked: string
  thai_baht_text: string
  is_ac_payee_only: boolean
  is_editable: boolean
}

export interface PrintAdvanceData {
  form_type: string
  report_title: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_no: number
  doc_no_fmt: string
  voucher_no_display: string
  doc_date: string
  print_date: string
  print_time: string
  items: PrintAdvanceItem[]
  total_amount: number
  thai_baht_text: string
  cheque: PrintChequeData | null
}

export interface EntryDraftState {
  yar?: number
  company_code: string
  branch_code: string
  department: string
  doc_date: string
  doc_no: number
  doc_no_fmt: string
}

export const ERR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function pendingDepositKey(it: {
  yar: number
  company_code: string
  branch_code: string
  dcd: string
  doc_no: number
  seq: number
}): string {
  return `${it.yar}-${it.company_code}-${it.branch_code}-${it.dcd}-${it.doc_no}-${it.seq}`
}
