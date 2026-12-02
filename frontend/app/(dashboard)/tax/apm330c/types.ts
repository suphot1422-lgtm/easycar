export interface Apm330Option {
  code: string
  name: string
}

export interface Apm330MonthSummary {
  month: string
  yymm: number
  count: number
}

export interface Apm330Meta {
  success: boolean
  company_code: string
  default_branch: string
  default_month: string
  companies: Apm330Option[]
  branches: Apm330Option[]
  available_months: Apm330MonthSummary[]
}

export interface Apm330Record {
  row_key: string
  yar: number
  company_code: string
  branch_code: string
  tax_date_raw: number
  tax_date: string
  rcd: string
  rsq: number
  tax_invoice_no: string
  item_name: string
  vendor_code: string
  vendor_name: string
  vendor_missing: boolean
  branch_no: number
  branch_no_display: string
  base_amount: number
  vat_amount: number
  total_amount: number
  vat_pct: number
  is_filed: boolean
}

export interface Apm330Vendor {
  vendor_code: string
  vendor_name: string
  branch_no: number
  branch_no_display: string
  tax_id: string
  status: string
}

export interface Apm330ValidateResult {
  success: boolean
  changed: boolean
  old_tax_invoice_no: string
  old_vendor_code: string
  new_tax_invoice_no: string
  new_vendor_code: string
  vendor_name: string
  branch_no: number
  branch_no_display: string
}
