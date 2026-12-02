export type Apm300Mode = "NEW" | "EDIT"

export interface CodeNameOption {
  code: string
  name: string
}

export interface Apm300Meta {
  today_dmy: string
  current_year: number
  lock_date_ymd: number
  lock_date_dmy: string
  companies: CodeNameOption[]
  branches: CodeNameOption[]
  departments: CodeNameOption[]
}

export interface VendorSummary {
  vendor_code: string
  vendor_name: string
  branch_no: string
  pending_count: number
  total_amount: number
  total_balance: number
}

export interface VendorInfo {
  vendor_code: string
  vendor_name: string
  branch_no: string
}

export interface DeliveryItem {
  row_key: string
  year: number
  company_code: string
  branch_code: string
  department_code: string
  record_code: string
  delivery_no: string
  seq: number
  delivery_date: string
  delivery_date_ymd: number
  due_date: string
  amount: number
  balance_amount: number
  vat_amount: number
  ref_doc_code: string
  ref_voucher_no: number
  status: string
  linked_invoice_no: string
  linked_doc_no: number
}

export interface GlPreviewLine {
  seq: number
  dcr: string
  side_label: string
  account_code: string
  account_name: string
  amount: number
  debit: number
  credit: number
  narration: string
}

export interface ConvertPreviewData {
  company_code: string
  branch_code: string
  post_branch_code: string
  post_department_code: string
  vendor_code: string
  to_vendor: VendorInfo
  invoice_no: string
  invoice_date: string
  process_date: string
  next_doc_no: number
  amount: number
  vat_amount: number
  actual_vat: number
  vat_diff: number
  total_amount: number
  new_pv1_base_amount: number
  narration: string
  gl_preview: GlPreviewLine[]
  selected_items: DeliveryItem[]
}


export interface Apm300DocumentItem {
  year: number
  company_code: string
  branch_code: string
  department_code: string
  department_name: string
  doc_no: number
  doc_no_formatted: string
  process_date: string
  invoice_no: string
  invoice_date: string
  vendor_code: string
  vendor_name: string
  vendor_branch_no: string
  amount_before_vat: number
  vat_amount: number
  amount_after_vat: number
  status: string
  status_label: string
  is_vat_filed: boolean
  vat_period: number
  is_restorable: boolean
}

export interface Apm300SourceDelivery {
  year: number
  company_code: string
  branch_code: string
  department_code: string
  delivery_no: string
  seq: number
  delivery_date: string
  amount: number
  vat_amount: number
  ref_voucher_no: number
}

export interface Apm300DocumentDetail {
  document: Apm300DocumentItem
  source_deliveries: Apm300SourceDelivery[]
  gl_lines: (GlPreviewLine & { status?: string })[]
}
