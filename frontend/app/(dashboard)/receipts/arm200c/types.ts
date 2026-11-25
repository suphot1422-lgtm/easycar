export type Arm200FormMode = "create" | "edit" | "append" | "view"

export interface Arm200CompanyOption {
  code: string
  name: string
}

export interface Arm200BranchOption {
  company_code: string
  code: string
  name: string
}

export interface Arm200DeptOption {
  code: string
  name: string
}

export interface Arm200Lookups {
  companies: Arm200CompanyOption[]
  branches: Arm200BranchOption[]
  departments: Arm200DeptOption[]
}

export interface Arm200CustomerItem {
  customer_code: string
  customer_code_formatted: string
  customer_group: string
  customer_group_label: string
  customer_name: string
  address1?: string
  address2?: string
  address?: string
  credit_days?: number
}

export interface Arm200BillingNoteSummary {
  year_2d: number
  company_code: string
  branch_code: string
  doc_code: string
  billing_no: number
  billing_no_formatted: string
  display_no: string
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  billing_date: string
  billing_date_num: number
  department: string
  departments: string
  items_count: number
  ref_invoices: string
  total_amount: number
  status: "A" | "I"
  payment_status: "ACTIVE" | "PAID" | "CANCELLED"
  is_printed: boolean
  is_editable: boolean
  is_cancellable: boolean
}

export interface Arm200BillingLine {
  line_no?: number
  seq_no?: number
  fiscal_year: number
  ref_doc_code: string
  invoice_no: string
  ref_seq: number
  invoice_date_num: number
  invoice_date: string
  dept_code: string
  currency_code: string
  credit_days: number
  invoice_amount: number
  balance_amount: number
  bill_amount: number
  paid_diff_amount: number
  reg_no: string
  whrep_no: string
  po_no: string
  ref_po_no?: string
  custm_ref: string
  selected: boolean
}

export interface Arm200BillingNoteDetail {
  year_2d: number
  company_code: string
  branch_code: string
  doc_code: string
  billing_no: number
  billing_no_formatted: string
  display_no: string
  billing_date: string
  billing_date_num: number
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  address1: string
  address2: string
  company_header: {
    company_name_th: string
    company_name_en: string
    company_address: string
  }
  customer_print: {
    customer_name: string
    address1: string
    address2: string
    cust_ref: string
  }
  status: "A" | "I"
  payment_status: "ACTIVE" | "PAID" | "CANCELLED"
  is_printed: boolean
  is_editable: boolean
  is_cancellable: boolean
  items_count: number
  total_amount: number
  items: Arm200BillingLine[]
}

export interface Arm200FormHeader {
  year_2d: number
  company_code: string
  branch_code: string
  billing_no: number
  display_no: string
  billing_date: string
  customer_code: string
  customer_name: string
  address1: string
  address2: string
  enable_transfer_customer: boolean
  to_customer_code: string
  to_customer_name: string
  status: "A" | "I"
  payment_status: "ACTIVE" | "PAID" | "CANCELLED"
  is_editable: boolean
  is_cancellable: boolean
}

export const PAGE_SIZE = 10

export function getMonthStartDateDMY(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function getTodayDateDMY(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function formatDocNo6(no: number | string | null | undefined): string {
  if (no === null || no === undefined || no === "" || Number(no) <= 0) return "-"
  return String(no).trim().padStart(6, "0")
}

export function formatCustomerCode(code: string): string {
  const c = (code || "").replace(/-/g, "").trim()
  if (c.length >= 2) return `${c[0]}-${c.slice(1)}`
  return c
}
