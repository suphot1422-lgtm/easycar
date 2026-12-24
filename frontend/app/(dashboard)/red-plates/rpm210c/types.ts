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

export interface ProvinceOption {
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

export interface Rpm210LookupOptions {
  companies: CompanyOption[]
  branches: BranchOption[]
  provinces: ProvinceOption[]
  departments: DepartmentOption[]
  banks: BankOption[]
}

export interface ReceiptListItem {
  yar: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department?: string
  doc_no: number
  doc_no_fmt: string
  receipt_date: string
  receipt_date_ymd: number
  order_year: number
  order_no: number
  order_no_fmt: string
  customer_code: string
  customer_name: string
  chassis_no: string
  payment_method: string
  payment_method_label: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  pay_in_type: string
  amount: number
  balance_amount: number
  remark: string
  status_flag: "A" | "I" | string
  status_text?: string
  status_label: string
  plates_summary: string
  plate_count: number
  is_editable: boolean
  is_cancellable: boolean
  can_reprint: boolean
}

export interface ReceiptListSummary {
  total_count: number
  active_count: number
  cancelled_count: number
  editable_count: number
  total_amount: number
  active_amount: number
}

export interface ReceiptPlateLine {
  seq?: number
  department: string
  department_name?: string
  province_code: string
  province_name?: string
  plate_prefix: string
  plate_no: number | string
  full_plate: string
  amount: number
}

export interface ReceiptGlLine {
  seq: number
  prefix: string
  acct_code: string
  acct_name: string
  cheque_no: string
  dcr: "D" | "C" | string
  debit_amount: number
  credit_amount: number
  narration: string
  status: "A" | "I" | string
  tax_link: string
}

export interface ReceiptDetail extends ReceiptListItem {
  period_mm: number
  period_yy: number
  order_date: string
  customer_short_name: string
  customer_address: string
  customer_present_address: string
  customer_reg_address: string
  customer_phone: string
  customer_tax_id: string
  salesman_code: number | string
  salesman_name: string
  engine_no: string
  product_code: string
  product_name: string
  brand_name: string
  color_name: string
  cancel_date?: string
  lock_reason?: string
  plates: ReceiptPlateLine[]
  gl_lines: ReceiptGlLine[]
  tax_link_item?: TaxLinkDraft | null
}

export interface OrderLookupResult {
  order_year: number
  order_no: number
  order_no_fmt: string
  order_date: string
  customer_code: string
  customer_name: string
  customer_short_name: string
  customer_address: string
  customer_phone: string
  customer_tax_id: string
  salesman_code: number | string
  salesman_name: string
  chassis_no: string
  engine_no: string
  product_code: string
  product_name: string
  brand_name: string
  color_code?: string
  color_name: string
  default_remark: string
  has_existing_deposit: boolean
  existing_doc_no?: number | string | null
}

export interface HeaderDraftState {
  company_code: string
  branch_code: string
  period_mm: string
  period_yy: string
  doc_no: number
  doc_no_fmt: string
  receipt_date: string
  order_year: string
  order_no: string
  order_date: string
  customer_code: string
  customer_name: string
  customer_short_name: string
  customer_address: string
  customer_phone: string
  customer_tax_id: string
  salesman_code: string
  salesman_name: string
  chassis_no: string
  engine_no: string
  product_name: string
  brand_name: string
  color_name: string
  payment_method: "1" | "2" | "3" | "4"
  amount_str: string
  bank_code: string
  bank_name: string
  pay_in_type: "L" | "U" | ""
  cheque_no: string
  cheque_date: string
  remark: string
}

export interface PrintReceiptData {
  form_type: "RPM211PT" | "RPM212PT"
  is_reprint: boolean
  reprint_label: string
  print_date: string
  print_time: string
  company_name: string
  branch_code: string
  branch_tax_title: string
  tax_branch_label?: string
  title: string
  receipt_prefix: string
  receipt_no: string
  doc_no: number
  doc_no_fmt: string
  receipt_date: string
  order_no: number | string
  order_no_fmt: string
  customer_code: string
  customer_name: string
  customer_tax_id: string
  present_address: string
  present_phone: string
  reg_address: string
  reg_phone: string
  brand_name: string
  product_name: string
  engine_no: string
  color_name: string
  chassis_no: string
  reg_car: string
  lines: { description: string; amount: number }[]
  subtotal_ex_vat: number
  vat_amount: number
  total_amount: number
  thai_baht_text: string
  payment_method: string
  payment_method_label: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  remark: string
}

export interface TaxLinkDraft {
  enabled?: boolean
  link_type: "1" | "2"
  record_code: string
  tax_inv_no: string
  tax_inv_date: string
  vendor_or_cust: string
  division: string
  department: string
  acct_code: string
  acct_name: string
  currency_code: string
  currency_rate: number
  amount: number
  vat_flag: "Y" | "N"
  vat_type: string
  vat_amount: number
  description: string
  chassis_no: string
}

export interface PrintCancelData {
  form_type: "CRM222P"
  report_title: string
  company_name: string
  branch_code: string
  branch_name: string
  print_date: string
  print_time: string
  doc_no: number
  doc_no_fmt: string
  cancel_date: string
  receipt_date: string
  customer_code: string
  customer_name: string
  order_no: number | string
  order_no_fmt?: string
  order_date: string
  bank_code: string
  bank_name: string
  bank_account_no?: string
  receipt_type_code?: string
  receipt_type_name: string
  remark: string
  items: {
    seq: number
    plate_no: string
    province_name: string
    description: string
    amount: number
  }[]
  total_amount: number
  thai_baht_text: string
  signatures: string[]
}

export type PrintPayload = PrintReceiptData | PrintCancelData

export const PAYMENT_METHODS: { code: "1" | "2" | "3" | "4"; label: string }[] = [
  { code: "1", label: "1 — เงินสด" },
  { code: "2", label: "2 — เงินโอน" },
  { code: "3", label: "3 — เช็ค" },
  { code: "4", label: "4 — บัตรเครดิต" },
]

export const ERR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
