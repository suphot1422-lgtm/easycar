export type Arm230SettlementMode =
  | "NORMAL"
  | "F1_ADV_OVER"
  | "F2_CN_BAL"
  | "F3_CN_DISC"

export interface Arm230CompanyOption {
  code: string
  name: string
}

export interface Arm230BranchOption {
  company_code: string
  code: string
  name: string
}

export interface Arm230DeptOption {
  code: string
  name: string
}

export interface Arm230DocTypeOption {
  code: string
  name: string
}

export interface Arm230Lookups {
  companies: Arm230CompanyOption[]
  branches: Arm230BranchOption[]
  departments: Arm230DeptOption[]
  banks: Arm230DeptOption[]
  advance_doc_types: Arm230DocTypeOption[]
  invoice_doc_types: Arm230DocTypeOption[]
}

export interface Arm230CustomerItem {
  customer_code: string
  customer_code_formatted: string
  customer_group: string
  customer_group_label: string
  customer_name: string
  address1?: string
  address2?: string
  address?: string
}

export interface Arm230AdvanceItem {
  year_2d: number
  company_code: string
  branch_code: string
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  dept_code: string
  dept_name: string
  doc_code: string
  doc_name: string
  advance_no: string
  advance_dno_int: number
  seq_no: number
  receipt_date_num: number
  receipt_date: string
  amount: number
  settled_amount?: number
  balance: number
  currency_code: string
  currency_rate: number
  chq_type: string
  chq_type_name: string
  bank_code: string
  cheque_no: string
  cheque_date: string
  pay_in_type: string
  orig_receipt_no?: string
  process_flag?: string
  raw_status?: string
  status_code?: "OPEN" | "PARTIAL" | "SETTLED" | "CANCELLED"
  status_label?: string
  allocation_count?: number
  last_settled_date?: string
}

export interface Arm230InvoiceItem {
  year_2d: number
  company_code: string
  branch_code: string
  customer_code: string
  dept_code: string
  dept_name: string
  doc_code: string
  doc_name: string
  invoice_no: string
  seq_no: number
  invoice_date_num: number
  invoice_date: string
  due_date: string
  currency_code: string
  currency_rate: number
  amount: number
  balance: number
  existing_am2_count?: number
  selected: boolean
  apply_amount: number
}

export interface Arm230AllocationHistory {
  year_2d: number
  apply_doc_code: string
  apply_doc_name: string
  apply_doc_no: number
  seq_no: number
  invoice_doc_code: string
  invoice_doc_name: string
  invoice_no: string
  invoice_seq: number
  invoice_date: string
  applied_date: string
  dept_code: string
  dept_name: string
  applied_amount: number
  bank_code: string
  cheque_no: string
  status: string
  remark: string
}

export interface Arm230Detail {
  year_2d: number
  company_code: string
  branch_code: string
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  address1: string
  address2: string
  dept_code: string
  dept_name: string
  doc_code: string
  doc_name: string
  advance_no: string
  advance_dno_int: number
  seq_no: number
  receipt_date: string
  amount: number
  settled_amount: number
  balance: number
  chq_type: string
  chq_type_name: string
  bank_code: string
  cheque_no: string
  cheque_date: string
  pay_in_type: string
  status_code: "OPEN" | "PARTIAL" | "SETTLED" | "CANCELLED"
  status_label: string
  company_header: {
    company_name_th: string
    company_name_en: string
    company_address: string
  }
  allocations: Arm230AllocationHistory[]
}

export interface Arm230FormHeader {
  company_code: string
  branch_code: string
  product_car: "Y" | "N"
  sales_type: "ALL" | "CREDIT" | "CASH"
  customer_code: string
  customer_name: string
  address1: string
  address2: string
  settle_date: string
  remark: string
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

export async function parseJsonSafe(res: Response): Promise<Record<string, any>> {
  return res.json().catch(() => ({}))
}
