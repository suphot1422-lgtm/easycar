export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code?: string
}

export interface ChassisStockItem {
  company_code: string
  warehouse: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  unit_name: string
  color_code: string
  color_name: string
  item_type: string
  qty: number
  qty2: number
  unit_cost: number
  unit_cost2: number
  reserve_status: string
  receipt_doc_no_formatted?: string
  receipt_date_formatted?: string
}

export interface Icm220Document {
  status: string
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
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  dest_whs: string
  dest_whs_name: string
  received_flag: string
  form_mode: string
  print_flag: string
  is_printed: boolean
  line_count: number
  qty: number
  unit_cost: number
  total_amount: number
  transfer_amount: number
  ref_doc: string
  ref_date: number
  ref_date_formatted: string
  remarks_1: string
  remarks_2: string
  description: string
  is_editable: boolean
  is_cancellable: boolean
  lock_reason: string
}

export interface Icm220LineItem {
  id: string
  seq_no: number
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  unit_name: string
  item_type: string
  color_code: string
  color_name: string
  from_whs: string
  to_whs: string
  qty: number
  qty2: number
  unit_cost: number
  unit_cost2: number
  transfer_amount: number
  description: string
  receipt_doc_no_formatted?: string
  receipt_date_formatted?: string
}

export interface Icm220GlLine {
  seq_no: number
  status?: string
  prefix_code?: string
  account_code: string
  account_name: string
  dcr: "D" | "C" | string
  amount: number
  narration: string
}

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export const REMARK_QUICK_CHIPS: string[] = [
  "โอนรถออกจากอู่ต่อเติม",
  "ติดตั้งตู้แห้ง / กระบะเหล็กเสร็จ",
  "ส่งมอบตรวจสภาพก่อนส่งลูกค้า",
  "ค่าดำเนินการต่อเติมตัวถัง",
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

export function createEmptyIcm220Line(
  seqNo: number,
  fromWhs = "W00",
  toWhs = "GD3"
): Icm220LineItem {
  return {
    id: `ln-${Date.now()}-${seqNo}-${Math.random().toString(36).slice(2, 6)}`,
    seq_no: seqNo * 10,
    frame_no: "",
    engine_no: "",
    item_code: "",
    item_name: "",
    unit_name: "คัน",
    item_type: "",
    color_code: "",
    color_name: "",
    from_whs: fromWhs,
    to_whs: toWhs,
    qty: 0,
    qty2: 0,
    unit_cost: 0,
    unit_cost2: 0,
    transfer_amount: 0,
    description: "",
  }
}
