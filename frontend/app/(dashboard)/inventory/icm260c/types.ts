export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code: string
  target_whs: string
}

export interface PendingGd2ItemLine {
  seq_no: number
  item_code: string
  item_name: string
  unit_name: string
  item_cat: string
  color_code: string
  color_name: string
  frame_no: string
  engine_no: string
  from_whs: string
  to_whs: string
  qty1: number
  qty2: number
  cost1: number
  cost2: number
  total_cost: number
}

export interface PendingGd2Vehicle {
  company_code: string
  frame_no: string
  engine_no: string
  color_code: string
  color_name: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  ref_doc_no: string
  ref_doc_date: number
  ref_doc_date_formatted: string
  freight_amount: number
  reserve_status: string
  total_qty: number
  total_cost: number
  items: PendingGd2ItemLine[]
}

export interface Icm260VoucherRecord {
  status: "A" | "I" | string
  status_text: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  doc_no_formatted: string
  doc_date: number
  doc_date_formatted: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  transit_whs: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  ref_doc_no: string
  ref_doc_date_formatted: string
  description: string
  is_printed: boolean
  line_count: number
  qty: number
  total_amount: number
  freight_amount: number
  is_editable: boolean
  is_cancellable: boolean
}

export interface Icm260GlLine {
  seq_no: number
  account_code: string
  account_name: string
  prefix_code?: string
  dcr: "D" | "C" | string
  amount: number
  narration: string
  status?: string
}

export interface Icm260VoucherDetail {
  status: string
  status_text: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  doc_no_formatted: string
  period: string
  doc_date: number
  doc_date_formatted: string
  doc_date_thai: string
  frame_no: string
  engine_no: string
  color_code: string
  color_name: string
  transit_whs: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  ref_doc_no: string
  ref_doc_date: number
  ref_doc_date_formatted: string
  freight_amount: number
  remarks_1: string
  remarks_2: string
  description: string
  is_printed: boolean
  can_edit: boolean
  can_cancel: boolean
  lock_reason: string
  total_qty: number
  total_cost: number
  items: PendingGd2ItemLine[]
  gl_entries: Icm260GlLine[]
  signatures: Array<{ role: string }>
}

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function getTodayDmy(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getCurrentMonthStartDmy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function deriveGlPeriodFromDmy(dmy: string): string {
  const parts = (dmy || "").split("/")
  if (parts.length === 3 && parts[1] && parts[2]) {
    return `${parts[1].padStart(2, "0")}/${parts[2].slice(-2).padStart(2, "0")}`
  }
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
}

export function branchToWhs(brn: string): string {
  const b = (brn || "00").trim().padStart(2, "0")
  return `W${b.slice(-2)}`
}

export function as400SortCompare(a: string, b: string): number {
  const rank = (ch: string) => {
    if (!ch || ch === " ") return 0
    if (/[^A-Za-z0-9\u0E00-\u0E7F]/.test(ch)) return 1
    if (/[A-Za-z\u0E00-\u0E7F]/.test(ch)) return 2
    if (/[0-9]/.test(ch)) return 3
    return 4
  }
  const sa = (a || "").toUpperCase()
  const sb = (b || "").toUpperCase()
  const len = Math.max(sa.length, sb.length)
  for (let i = 0; i < len; i++) {
    const ca = sa[i] || ""
    const cb = sb[i] || ""
    if (ca === cb) continue
    const ra = rank(ca)
    const rb = rank(cb)
    if (ra !== rb) return ra - rb
    return ca.localeCompare(cb, "th")
  }
  return 0
}
