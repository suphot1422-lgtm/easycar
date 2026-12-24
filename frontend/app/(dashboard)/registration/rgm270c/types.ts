export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface RegOptions {
  companies: LookupOption[]
  branches: BranchOption[]
  banks: LookupOption[]
}

export interface ClearedChequeItem {
  yar: number
  company_code: string
  company_name?: string
  branch_code: string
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
  customer_code: string
  customer_name: string
  chassis_no: string
  amount: number
  gl_doc_no: string
  status_label: string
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
}

export interface ChequeGlLine {
  gl_doc_no: string
  seq: number
  doc_date: string
  prefix: string
  account_code: string
  account_name: string
  dcr: string
  debit: number
  credit: number
  narrative: string
}

export interface ChequeDetailResponse {
  cheque: ClearedChequeItem
  gl_lines: ChequeGlLine[]
}

export function fmtMoney(val: unknown): string {
  const n = Number(val)
  if (!Number.isFinite(n)) return "0.00"
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}
