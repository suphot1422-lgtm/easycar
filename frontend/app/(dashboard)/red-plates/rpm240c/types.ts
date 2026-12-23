export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface RedPlateOptions {
  companies: LookupOption[]
  branches: BranchOption[]
  banks: LookupOption[]
}

export interface PendingChequeItem {
  yar: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: string
  doc_no_num: number
  seq_no: number
  doc_date: string
  cheque_date: string
  cheque_date_num: number
  bank_code: string
  bank_name: string
  cheque_no: string
  nty_code: string
  customer_code: string
  customer_name: string
  chassis_no: string
  amount: number
  status_label: string
}

export interface ClearedChequeItem {
  yar: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: string
  doc_no_num: number
  seq_no: number
  doc_date: string
  cheque_date: string
  cheque_date_num: number
  clear_date: string
  clear_date_num: number
  bank_code: string
  bank_name: string
  cheque_no: string
  nty_code: string
  customer_code: string
  customer_name: string
  chassis_no: string
  amount: number
  gl_doc_no: string
  gl_doc_no_num: number
  gl_doc_date: string
  gl_doc_date_ymd: number
  gl_yar: number
  gl_prd: number
  status_flag?: string
  status_text?: string
  status_label: string
  is_cancellable?: boolean
}

export interface ClearedGlLine {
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

export interface ClearedChequeDetail {
  yar: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_no: string
  doc_no_num: number
  seq_no: number
  doc_date: string
  cheque_date: string
  clear_date: string
  bank_code: string
  bank_name: string
  cheque_no: string
  nty_code: string
  pay_in_type: string
  customer_code: string
  customer_name: string
  chassis_no: string
  amount: number
  gl_doc_no: string
  gl_doc_no_num: number
  gl_doc_date: string
  gl_doc_date_ymd: number
  gl_yar: number
  gl_prd: number
  status_flag: string
  status_text: string
  is_cancellable: boolean
  gl_lines: ClearedGlLine[]
}

export interface ClearChequeItemResult {
  doc_no: string
  cheque_no: string
  gl_doc_no: string
  amount: number
}

export interface ClearChequeResponse {
  success: boolean
  cleared_count: number
  gl_doc_nos: string[]
  cleared_items: ClearChequeItemResult[]
  total_amount: number
  message: string
}

export interface CancelClearResponse {
  success: boolean
  cancelled_count: number
  total_amount: number
  message: string
}

export type Rpm240Screen = "list" | "clear" | "cancel"
export type Rpm240Tab = "clear" | "cleared" | "cancel"

export function isValidDmyDate(value: string): boolean {
  const clean = value.trim()
  const match = clean.match(/^(\d{2})\/(\d{2})\/(\d{2})$/)
  if (!match) return false
  const dd = parseInt(match[1], 10)
  const mm = parseInt(match[2], 10)
  const yy = parseInt(match[3], 10)
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return false
  const fullYear = yy >= 50 ? 1900 + yy : 2000 + yy
  const dt = new Date(fullYear, mm - 1, dd)
  return dt.getFullYear() === fullYear && dt.getMonth() === mm - 1 && dt.getDate() === dd
}

export function isValidMonthOrDmy(value: string): boolean {
  const clean = value.trim()
  if (!clean) return true
  if (/^\d{2}\/\d{2}$/.test(clean)) {
    const mm = parseInt(clean.slice(0, 2), 10)
    return mm >= 1 && mm <= 12
  }
  return isValidDmyDate(clean)
}

export function getPendingKey(it: PendingChequeItem): string {
  return `${it.yar}|${it.company_code}|${it.branch_code}|${it.doc_code}|${it.doc_no_num}|${it.seq_no}|${it.cheque_no}`
}

export function getClearedKey(it: ClearedChequeItem): string {
  return `${it.yar}|${it.company_code}|${it.branch_code}|${it.doc_code}|${it.doc_no_num}|${it.seq_no}|${it.cheque_no}|${it.gl_doc_no_num}`
}
