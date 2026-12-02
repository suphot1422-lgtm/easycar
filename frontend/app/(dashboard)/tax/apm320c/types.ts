export type Apm320Mode = "SELECT" | "DISPLAY" | "CORRECT"

export type LookupKind = "company" | "branch" | "department"

export interface CodeOption {
  code: string
  name: string
}

export interface VatOption {
  code: string
  rate: number
  label: string
}

export interface PeriodOption {
  value: number
  label: string
}

export interface Apm320Meta {
  success: boolean
  default_month: string
  default_company: string
  default_branch: string
  companies: CodeOption[]
  branches: CodeOption[]
  departments: CodeOption[]
  vat_options: VatOption[]
  periods: PeriodOption[]
}

export interface Apm320Record {
  row_key: string
  company_code: string
  branch_code: string
  dept_code: string
  rcd: string
  tax_date: string
  tax_date_raw: number
  doc_date: string
  doc_date_raw: number
  tax_invoice_no: string
  rsq: number
  description: string
  vendor_code: string
  vendor_name: string
  tax_id: string
  base_amount: number
  vat_amount: number
  vat_pct: number
  total_amount: number
  ref_doc_code: string
  ref_doc_no: number
  ref_voucher_no: string
  gen_no: number
  vat_period: string
  filing_period: number
  vup: string
  bill_inv_no: string
  bill_doc_code: string
  bill_doc_no: number
}
