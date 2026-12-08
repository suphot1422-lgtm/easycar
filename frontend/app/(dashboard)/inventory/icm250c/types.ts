export interface LookupOption {
  code: string
  name: string
  company_code?: string
  full_code?: string
  from_whs?: string
}

export interface StockVehicleLookupItem {
  company_code: string
  from_whs: string
  frame_no: string
  engine_no: string
  in_biksty: boolean
  item_code: string
  item_name: string
  unit_name: string
  itc_code: string
  color_code: string
  color_name: string
  qty1: number
  qty2: number
  cost1: number
  cost2: number
  unit_cost: number
  freight_amount: number
  ref_po_no?: number
  ref_po_no_formatted?: string
  ref_po_date?: number
  ref_po_date_formatted?: string
  is_approved_order: boolean
  in_transit_gd2: boolean
}

export interface Icm250DocumentRecord {
  status: "A" | "I" | string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_no: number
  doc_no_formatted: string
  doc_date: number
  doc_date_formatted: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  dest_branch: string
  dest_branch_name: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  item_count: number
  total_qty: number
  total_cost: number
  total_freight: number
  description: string
  remarks_1: string
  remarks_2: string
  is_printed: boolean
  is_received_at_dest: boolean
  is_editable: boolean
  is_cancellable: boolean
  lock_reason: string
}

export interface Icm250LineForm {
  id: string
  seq_no: number
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  unit_name: string
  color_code: string
  color_name: string
  from_whs: string
  to_whs: string
  dest_branch: string
  qty: number
  unit_cost: number
  freight_amount: number
  description: string
  remarks_1: string
  remarks_2: string
  ref_po_no_formatted?: string
  ref_po_date_formatted?: string
}

export interface Icm250GlEntry {
  seq_no: number
  prefix: string
  prefix_code?: string
  account_code: string
  account_name?: string
  dcr: string
  amount: number
  debit?: number
  credit?: number
  narration: string
  status: string
}

export interface Icm250PrintData {
  status: string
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
  print_day: number
  print_month_year_thai: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  dest_branch: string
  dest_branch_name: string
  ref_doc_no: string
  ref_doc_date_formatted: string
  description: string
  remarks_1: string
  remarks_2: string
  is_printed: boolean
  total_qty: number
  total_goods_cost: number
  total_freight_amount: number
  grand_total_amount: number
  items: Array<{
    seq_no: number
    frame_no: string
    engine_no: string
    item_code: string
    item_name: string
    unit_name: string
    color_code: string
    color_name: string
    qty: number
    unit_cost: number
    freight_amount: number
  }>
  signatures: Array<{ role: string; label: string }>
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
  "โอนไปสาขาเพื่อรอส่งมอบลูกค้า",
  "โอนสต็อกรถยนต์จัดแสดงโชว์รูม",
  "ตรวจสภาพรถและอุปกรณ์เรียบร้อย",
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

export function branchToFromWhs(branchCode: string): string {
  const b = (branchCode || "00").trim().padStart(2, "0").slice(-2)
  return `W${b}`
}

export function createEmptyIcm250Line(seqNo: number, fromWhs = "W00", destBranch = ""): Icm250LineForm {
  return {
    id: `ln-${Date.now()}-${seqNo}-${Math.random().toString(36).slice(2, 6)}`,
    seq_no: seqNo,
    frame_no: "",
    engine_no: "",
    item_code: "",
    item_name: "",
    unit_name: "คัน",
    color_code: "",
    color_name: "",
    from_whs: fromWhs,
    to_whs: "GD2",
    dest_branch: destBranch,
    qty: 0,
    unit_cost: 0,
    freight_amount: 0,
    description: "",
    remarks_1: "",
    remarks_2: "",
  }
}
