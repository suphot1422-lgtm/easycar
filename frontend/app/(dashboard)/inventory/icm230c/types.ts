export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code?: string
  full_code?: string
}

export interface WorkshopVehicleLookupItem {
  frame_no: string
  engine_no: string
  current_whs: string
  current_whs_name: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  qty: number
  unit_cost: number
  stock_line_count: number
  is_locked_stock: boolean
  ref_doc: string
  ref_date: string
  expected_to_whs: string
}

export interface Icm230DocumentSummary {
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  doc_no_display: string
  status: "A" | "I" | string
  doc_date: number
  doc_date_formatted: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  qty: number
  total_amount: number
  transfer_amount: number
  ref_doc: string
  ref_date_formatted: string
  remarks_1: string
  remarks_2: string
  description: string
  line_count: number
  is_editable: boolean
  is_cancellable: boolean
  action_mode: "EDITABLE" | "LOCKED" | string
  lock_reason: string
}

export interface Icm230LineItem {
  seq_no: number
  status: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  unit_name: string
  item_class: string
  color_code: string
  color_name: string
  from_whs: string
  to_whs: string
  qty: number
  qty2: number
  cost1: number
  cost2: number
  unit_cost: number
  total_amount: number
}

export interface Icm230GlLine {
  seq_no: number
  status?: string
  account_code: string
  account_name?: string
  prefix_code: string
  dcr: "D" | "C" | string
  amount: number
  debit?: number
  credit?: number
  narration: string
}

export interface Icm230DocumentDetail {
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_name: string
  doc_no: number
  doc_no_display: string
  status: "A" | "I" | string
  period: string
  doc_date: number
  doc_date_formatted: string
  frame_no: string
  engine_no: string
  color_code: string
  color_name: string
  from_whs: string
  from_whs_name: string
  print_from_whs_name: string
  to_whs: string
  to_whs_name: string
  transfer_amount: number
  ref_doc: string
  ref_date_formatted: string
  remarks_1: string
  remarks_2: string
  description: string
  printed: boolean
  user_id: string
  is_editable: boolean
  is_cancellable: boolean
  lock_reason: string
  total_qty: number
  total_amount: number
  items: Icm230LineItem[]
  gl_entries: Icm230GlLine[]
}

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export const COMMON_REMARKS_CHIPS = [
  "สมุดรับประกันและเครื่องมือ",
  "ครบชุด",
  "ต่อเติมกระบะเรียบร้อย",
  "พร้อมส่งมอบลูกค้า",
]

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

export function derivePeriodFromDmy(dmy: string): string {
  const parts = (dmy || "").split("/")
  if (parts.length === 3 && parts[1] && parts[2]) {
    return `${parts[1].padStart(2, "0")}/${parts[2].slice(-2).padStart(2, "0")}`
  }
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
}

export function defaultToWhsForBranch(branchCode: string): string {
  const b = (branchCode || "00").trim().padStart(2, "0")
  const n = parseInt(b, 10)
  if (!isNaN(n) && n >= 0 && n <= 13) return `W${b}`
  return "W00"
}

const THAI_MONTHS_LONG = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
]

export function formatThaiLongDate(dmy: string): string {
  const parts = (dmy || "").trim().split("/")
  if (parts.length !== 3) return dmy || "-"
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  const yy = parseInt(parts[2], 10)
  if (isNaN(dd) || isNaN(mm) || isNaN(yy) || mm < 1 || mm > 12) return dmy
  const yyyy = yy < 100 ? (yy >= 50 ? 1900 + yy : 2000 + yy) : yy
  const beYear = yyyy < 2400 ? yyyy + 543 : yyyy
  return `${dd} ${THAI_MONTHS_LONG[mm - 1]} พ.ศ. ${beYear}`
}
