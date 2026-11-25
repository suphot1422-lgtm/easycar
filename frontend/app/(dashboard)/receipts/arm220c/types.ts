export const PAGE_SIZE = 10

export interface Arm220ChequeKey {
  year_2d: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: string
  seq_no: number
}

export interface Arm220ChequeItem extends Arm220ChequeKey {
  company_name: string
  branch_name: string
  dept_code: string
  customer_code: string
  customer_name: string
  cheque_no: string
  cheque_date_num: number
  cheque_date: string
  clear_date_num: number
  clear_date: string
  receipt_date_num: number
  receipt_date: string
  due_date: string
  bank_code: string
  bank_name: string
  deposit_bank_code: string
  payin_type: string
  payin_label: string
  note_type: string
  note_type_label: string
  cheque_status: string
  cheque_status_label: string
  doc_status: string
  amount: number
  gl_voucher_no: number
  gl_year: number
  gl_period: number
}

export interface Arm220Counts {
  pending_count: number
  pending_amount: number
  deposited_count: number
  deposited_amount: number
  cancelled_count: number
}

export interface Arm220GlEntry {
  year_2d: number
  company_code: string
  branch_code: string
  period_no: number
  doc_code: string
  voucher_no: number
  seq_no: number
  post_date: string
  prefix_code: string
  account_code: string
  account_name: string
  debit_credit: string
  debit_amount: number
  credit_amount: number
  cheque_no: string
  customer_code: string
  ref_doc_code: string
  ref_doc_no: string
  narrative: string
}

export interface Arm220Lookups {
  companies: { code: string; name: string }[]
  branches: { company_code: string; code: string; name: string }[]
  banks: { code: string; name: string; account_code: string; is_pnd: boolean }[]
  payin_types: { code: string; label: string }[]
  cheque_statuses: { code: string; label: string }[]
}

export interface Arm220CustomerItem {
  customer_code: string
  customer_code_formatted: string
  customer_group: string
  customer_group_label: string
  customer_name: string
  address?: string
  tel?: string
}

export interface Arm220GlPreviewLine {
  voucher_no: number
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  debit_credit: string
  debit_amount: number
  credit_amount: number
  cheque_no: string
  customer_code: string
  narrative: string
}

export interface Arm220GlPreviewResponse {
  clear_date: string
  voucher_nos: { company_code: string; branch_code: string; voucher_no: number }[]
  gl_lines: Arm220GlPreviewLine[]
  debit_total: number
  credit_total: number
  is_balanced: boolean
}

export interface Arm220PrintPayload {
  title: string
  company_name: string
  branch_name: string
  clear_date: string
  voucher_nos: string
  cheques: {
    cheque_no: string
    doc_no: string
    customer_code: string
    customer_name: string
    orig_cheque_date: string
    clear_date: string
    bank_code: string
    bank_name: string
    payin_label: string
    amount: number
  }[]
  gl_lines: Arm220GlPreviewLine[]
  total_amount: number
}

export function getTodayDateStr(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getMonthStartDateStr(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function getChequeRowKey(item: Arm220ChequeKey): string {
  return `${item.year_2d}-${item.company_code}-${item.branch_code}-${item.doc_code}-${item.doc_no}-${item.seq_no}`
}

export function formatDocNo6(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "" || Number(value) === 0) return "-"
  const str = String(value).trim()
  if (/^\d{1,5}$/.test(str)) return str.padStart(6, "0")
  return str
}

export function extractApiError(errJson: any, fallback: string): { message: string; field: string | null } {
  const detail = errJson?.detail
  if (detail && typeof detail === "object") {
    return {
      message: detail.message || fallback,
      field: detail.field || null,
    }
  }
  if (typeof detail === "string" && detail.trim()) {
    return { message: detail, field: null }
  }
  return { message: errJson?.message || fallback, field: null }
}
