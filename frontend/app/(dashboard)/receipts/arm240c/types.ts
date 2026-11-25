export const PAGE_SIZE = 10

export type Arm240ListTab = "cheques" | "documents"
export type Arm240FormMode = "create" | "edit" | "view"

export interface Arm240CompanyOption {
  code: string
  name: string
}

export interface Arm240BranchOption {
  company_code: string
  code: string
  name: string
}

export interface Arm240CodeOption {
  code: string
  name: string
}

export interface Arm240Lookups {
  companies: Arm240CompanyOption[]
  branches: Arm240BranchOption[]
  departments: Arm240CodeOption[]
  banks: Arm240CodeOption[]
  doc_code: string
  doc_name: string
  payin_types: Arm240CodeOption[]
}

export interface Arm240CustomerItem {
  customer_code: string
  customer_code_formatted: string
  customer_group: string
  customer_group_label: string
  customer_name: string
  eng_name: string
  address1: string
  address2: string
  address: string
}

export interface Arm240ChequeRow {
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: string
  seq_no: number
  cheque_date: string
  cheque_due_date: string
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  department_code: string
  department_name: string
  pay_in_type: "L" | "U"
  pay_in_type_label: string
  cheque_no: string
  bank_code: string
  bank_name: string
  amount: number
  balance: number
  status_code: "PENDING" | "EXCHANGED" | "DEPOSITED" | "CANCELLED"
  status_label: string
  can_exchange: boolean
  linked_dn_no: string
}

export interface Arm240DocumentRow {
  company_code: string
  branch_code: string
  dn_no: string
  seq_no: number
  return_date: string
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  department_code: string
  department_name: string
  pay_in_type: "L" | "U"
  pay_in_type_label: string
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_due_date: string
  amount: number
  balance: number
  raw_status: "A" | "I"
  status_label: string
  is_active: boolean
}

export interface Arm240CompanyHeader {
  company_name_th: string
  company_name_en: string
  address1: string
  address2: string
}

export interface Arm240DocumentDetail {
  company_code: string
  branch_code: string
  dn_no: string
  seq_no: number
  activity: "A" | "I"
  status_label: string
  is_active: boolean
  return_date: string
  customer_code: string
  customer_code_formatted: string
  customer_name: string
  customer_eng_name: string
  customer_address1: string
  customer_address2: string
  department_code: string
  department_name: string
  pay_in_type: "L" | "U"
  pay_in_type_label: string
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_due_date: string
  amount: number
  company_header: Arm240CompanyHeader
}

export interface Arm240FormState {
  company_code: string
  branch_code: string
  dn_no: string
  activity: "A" | "I"
  return_date: string
  customer_code: string
  customer_name: string
  customer_eng_name: string
  customer_address1: string
  customer_address2: string
  department_code: string
  department_name: string
  pay_in_type: "L" | "U"
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_due_date: string
  amount: number
  link_original_cheque: boolean
  ref_cheque: Arm240ChequeRow | null
}

export function getFirstDayOfMonthDMY(): string {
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

export function formatDocNo6(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "-"
  const s = String(val).trim()
  if (!s || s === "0") return "-"
  return /^\d+$/.test(s) ? s.padStart(6, "0") : s
}

export async function safeJson(res: Response): Promise<Record<string, any>> {
  return (await res.json().catch(() => ({}))) as Record<string, any>
}

export function extractApiError(
  data: Record<string, any>,
  fallback = "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ"
): { message: string; field: string } {
  const detail = data?.detail
  if (detail && typeof detail === "object") {
    return {
      message: String(detail.message || fallback),
      field: String(detail.field || ""),
    }
  }
  if (typeof detail === "string" && detail.trim()) {
    return { message: detail, field: "" }
  }
  if (typeof data?.message === "string" && data.message.trim()) {
    return { message: data.message, field: "" }
  }
  return { message: fallback, field: "" }
}
