export const PAGE_SIZE = 10

export interface CompanyOption {
  code: string
  name: string
}

export interface BranchOption {
  company_code: string
  code: string
  name: string
  default_warehouse: string
}

export interface WarehouseOption {
  code: string
  name: string
}

export interface PendingVehicleItem {
  company_code: string
  from_warehouse: string
  to_warehouse: string
  item_code: string
  item_name: string
  unit_name: string
  item_category: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  qty: number
  qty2: number
  unit_cost: number
  ref_po_no: number
  ref_po_no_formatted: string
  ref_po_date: number
  ref_po_date_formatted: string
  vendor_code: string
  will_create_rustproof_po: boolean
}

export interface Icm270DocumentSummary {
  status: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  doc_no_formatted: string
  doc_date: number
  doc_date_formatted: string
  from_warehouse: string
  from_warehouse_name: string
  to_warehouse: string
  to_warehouse_name: string
  chassis_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  ref_doc_no: string
  ref_doc_date: number
  ref_doc_date_formatted: string
  equipment_1: string
  equipment_2: string
  description: string
  printed: boolean
  total_qty: number
  total_amount: number
  line_count: number
  supports_rustproof: boolean
  can_edit: boolean
  can_cancel: boolean
  guard_reason: string
}

export interface Icm270DetailLine {
  status: string
  seq_no: number
  doc_date: number
  item_code: string
  item_name: string
  unit_name: string
  item_category: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  to_warehouse: string
  qty: number
  qty2: number
  unit_cost: number
  will_create_rustproof_po: boolean
}

export interface RustproofPoInfo {
  po_doc_code: string
  po_no: number
  po_no_formatted: string
  item_code: string
  vendor_code: string
  unit_cost: number
  status: string
  chassis_no: string
}

export interface GlEntryLine {
  status: string
  seq_no: number
  account_code: string
  account_name?: string
  dcr: string
  amount: number
  debit?: number
  credit?: number
  narration: string
  prefix_code: string
}

export interface Icm270DocumentDetail {
  status: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_no: number
  doc_no_formatted: string
  gl_period: string
  doc_date: number
  doc_date_formatted: string
  doc_day: number
  doc_thai_month_year: string
  from_warehouse: string
  from_warehouse_name: string
  to_warehouse: string
  to_warehouse_name: string
  transport_amount: number
  ref_doc_no: string
  ref_doc_date: number
  ref_doc_date_formatted: string
  equipment_1: string
  equipment_2: string
  description: string
  printed: boolean
  created_by: string
  total_qty: number
  total_amount: number
  can_edit: boolean
  can_cancel: boolean
  guard_reason: string
  supports_rustproof: boolean
  rustproof_pos: RustproofPoInfo[]
  items: Icm270DetailLine[]
  gl_entries: GlEntryLine[]
}

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export const DEFAULT_EQUIPMENT_TEXT = "สมุดรับประกันและเครื่องมือ ครบชุด"

export const COMMON_EQUIPMENT_CHIPS: string[] = [
  "สมุดรับประกันและเครื่องมือ ครบชุด",
  "สมุดรับประกัน ยางอะไหล่ เครื่องมือ ครบชุด",
  "อุปกรณ์ติดรถครบตามมาตรฐาน ตรวจรับเรียบร้อย",
]

export function combineEquipmentFields(eq1?: string | null, eq2?: string | null): string {
  return [eq1?.trim() || "", eq2?.trim() || ""].filter(Boolean).join(" ")
}

export function splitEquipmentFields(fullText: string): [string, string] {
  const clean = (fullText || "").trim().slice(0, 60)
  if (clean.length <= 30) return [clean, ""]
  const lastSpace = clean.lastIndexOf(" ", 30)
  if (lastSpace > 0 && clean.length - lastSpace - 1 <= 30) {
    return [clean.slice(0, lastSpace).trim(), clean.slice(lastSpace + 1).trim().slice(0, 30)]
  }
  return [clean.slice(0, 30), clean.slice(30, 60)]
}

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
