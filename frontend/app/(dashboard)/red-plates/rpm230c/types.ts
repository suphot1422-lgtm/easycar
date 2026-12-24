export type YearMode = "ge19" | "le18"
export type YearModeFilter = "ALL" | "ge19" | "le18"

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

export interface ProvinceOption {
  code: string
  name: string
  eng_name?: string
}

export interface Rpm230LookupOptions {
  companies: CompanyOption[]
  branches: BranchOption[]
  departments: DepartmentOption[]
  provinces?: ProvinceOption[]
}

export interface ReturnListItem {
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
  adv_doc_yar: number
  adv_doc_no: number
  adv_doc_no_fmt: string
  adv_doc_date: string
  adv_doc_date_ymd: number
  year_mode: YearMode
  item_count: number
  customer_summary: string
  plate_summary: string
  chassis_preview: string
  total_amount: number
  has_credit_note: boolean
  status_flag: string
  status_text?: string
  status_label: string
  vat_posted?: boolean
  lock_reason?: string | null
  is_editable: boolean
  is_cancellable: boolean
  can_reprint: boolean
}

export interface ReturnListSummary {
  total_count: number
  ge19_count: number
  le18_count: number
  total_amount: number
}

export interface PendingAdvanceItem {
  yar: number
  company_code: string
  branch_code: string
  dcd: string
  adv_no: number
  adv_no_fmt: string
  seq: number
  adv_date: string
  adv_date_ymd: number
  adv_rec_yar: number
  adv_rec_dcd: string
  adv_rec_no: number
  adv_rec_no_fmt: string
  adv_rec_seq: number
  adv_rec_date: string
  adv_rec_date_ymd: number
  year_mode: YearMode
  customer_code: string
  customer_name: string
  order_year: number
  order_no: number
  order_no_fmt: string
  engine_no: string
  chassis_no: string
  product_code: string
  product_name: string
  tax_inv_no: string
  tax_inv_date: string
  plate_prefix: string
  plate_no: number | string
  province_code: string
  province_name: string
  red_plate: string
  amount: number
  is_existing_in_voucher?: boolean
}

export interface PendingAdvanceVoucher {
  yar: number
  company_code: string
  branch_code: string
  adv_no: number
  adv_no_fmt: string
  adv_date: string
  item_count: number
  total_amount: number
}

export interface ReturnDetailItem {
  seq: number
  adv_doc_yar?: number
  adv_doc_no?: number
  adv_doc_no_fmt?: string
  adv_doc_seq?: number
  adv_rec_yar?: number
  adv_rec_dcd?: string
  adv_rec_no?: number
  adv_rec_no_fmt?: string
  adv_rec_date?: string
  customer_code: string
  customer_name: string
  order_year?: number
  order_no?: number | string
  order_no_fmt?: string
  engine_no: string
  chassis_no: string
  product_code?: string
  product_name?: string
  tax_inv_no?: string
  tax_inv_date?: string
  plate_prefix?: string
  plate_no?: number | string
  province_code?: string
  province_name?: string
  red_plate: string
  amount: number
}

export interface ReturnGlLine {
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

export interface ReturnVatLine {
  seq?: number
  doc_no?: string
  customer_code?: string
  chassis_no?: string
  adv_rec_no?: string
  adv_rec_date?: string
  base_amount?: number
  vat_amount?: number
  vat_rate?: number
  description?: string
  vat_posted?: boolean
  vat_status_label?: string
}

export interface ReturnDetail {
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
  adv_doc_yar: number
  adv_doc_no: number
  adv_doc_no_fmt: string
  adv_doc_date: string
  adv_doc_date_ymd: number
  year_mode: YearMode
  has_credit_note: boolean
  item_count: number
  total_amount: number
  vat_base_amount: number
  vat_amount: number
  status_flag: string
  status_text?: string
  status_label: string
  vat_posted?: boolean
  is_editable: boolean
  is_cancellable: boolean
  lock_reason?: string | null
  items: ReturnDetailItem[]
  gl_lines: ReturnGlLine[]
  vat_lines?: ReturnVatLine[]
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

export interface Rpr230pItem {
  seq: number
  product_name: string
  cust_order: string
  engine_no: string
  chassis_no: string
  customer_name: string
  tax_inv_no: string
  tax_inv_date: string
  adv_rec_no: string
  adv_rec_date: string
  red_plate: string
  amount: number
}

export interface Rpr230pData {
  form_type: string
  report_title: string
  as_date: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_no: number
  doc_no_fmt: string
  adv_doc_no: number | string
  adv_doc_no_fmt: string
  print_date: string
  print_time: string
  clearing_items: Rpr230pItem[]
  clearing_total: number
  balance_items: Rpr230pItem[]
  balance_total: number
  thai_baht_text: string
}

export interface Rpm231pItem {
  seq: number
  frame_no: string
  engine_no: string
  chassis_no: string
  serial_no: string
  description: string
  qty: number
  unit_price: number
  amount_ex_vat: number
  ref_invoice: string
}

export interface Rpm231pTotals {
  orig_invoice_amount: number
  correct_amount: number
  diff_amount: number
  vat_rate: number
  vat_amount: number
  grand_total: number
  thai_baht_text: string
}

export interface Rpm231pData {
  form_type: string
  title: string
  title_th: string
  doc_no: number
  doc_no_fmt: string
  doc_no_display: string
  doc_date: string
  warehouse: string
  company_name_th: string
  company_address_th: string
  company_tax_id: string
  branch_label: string
  customer_code: string
  customer_name: string
  customer_address: string
  customer_tax_id: string
  items: Rpm231pItem[]
  totals: Rpm231pTotals
  reason: string
}

export interface PrintReturnData {
  rpr230p: Rpr230pData
  rpm231p: Rpm231pData | null
}

export interface EntryDraftState {
  yar?: number
  company_code: string
  branch_code: string
  department: string
  doc_date: string
  doc_no: number
  doc_no_fmt: string
  year_mode: YearMode
  adv_year: string
  adv_no: string
}

export const ERR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function pendingAdvanceKey(it: {
  yar: number
  company_code: string
  branch_code: string
  dcd: string
  adv_no: number
  seq: number
}): string {
  return `${it.yar}-${it.company_code}-${it.branch_code}-${it.dcd}-${it.adv_no}-${it.seq}`
}
