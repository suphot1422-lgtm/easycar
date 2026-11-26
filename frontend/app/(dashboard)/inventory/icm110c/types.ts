export interface LookupOption {
  code: string
  name: string
  abbr?: string
  company_code?: string
  soh?: string
}

export interface DocTypeOption {
  code: string
  name: string
  movements: string[]
}

export interface ProductLookupItem {
  item_code: string
  item_name: string
  unit: string
  unit2: string
  conv_factor: number
  stock_control: string
  lot_control: string
  standard_cost: number
  standard_cost2: number
  retail_price: number
  on_hand_qty: number
  on_hand_qty2: number
  total_cost: number
}

export interface SerialLookupItem {
  serial_no: string
  frame_no: string
  engine_no: string
  model_name: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  whs_name: string
  on_hand_qty: number
  on_hand_qty2: number
  total_cost: number
  unit_cost: number
}

export interface Icm110VoucherSummary {
  status: "A" | "I" | string
  company_code: string
  branch_code: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  doc_no_formatted: string
  doc_date: number
  doc_date_formatted: string
  period: string
  movement_code: string
  movement_name: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  item_count: number
  total_qty: number
  total_amount: number
  description: string
  remarks_1: string
  remarks_2: string
  user_id: string
  is_printed: boolean
  is_locked_period: boolean
  can_edit: boolean
  can_cancel: boolean
}

export interface Icm110LineItem {
  id: string
  seq_no?: number
  status: "A" | "I"
  orig_status?: "A" | "I"
  movement_code: string
  movement_name: string
  from_whs: string
  to_whs: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  serial_no: string
  engine_no: string
  serial_no_to: string
  engine_no_to: string
  unit: string
  unit2: string
  conv_factor: number
  qty: number
  qty2: number
  unit_cost: number
  unit_cost2: number
  total_amount: number
  on_hand_qty: number
  on_hand_qty2: number
}

export interface Icm110HeaderInfo {
  status: "A" | "I"
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department_code: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  doc_no_formatted: string
  doc_date: number
  doc_date_formatted: string
  period: string
  description: string
  remarks_1: string
  remarks_2: string
  transport_cost: number
  ref_doc_no: string
  ref_doc_date_formatted: string
  is_printed: boolean
  user_id: string
  is_locked_period: boolean
  can_edit: boolean
  can_cancel: boolean
}

export const PAGE_SIZE = 10

export const DOC_TYPE_TITLES: Record<string, string> = {
  "211": "211 — เอกสารรับสินค้า",
  "212": "212 — เอกสารจ่ายสินค้า",
  "213": "213 — เอกสารการผลิต",
  "214": "214 — เอกสารปรับปรุงต้นทุน",
  "221": "221 — โอนสินค้าระหว่างคลัง",
  "222": "222 — โอนสินค้าระหว่างสไตร์",
}

export const DCD_MOV_SOH: Record<string, Record<string, "+" | "-">> = {
  "211": { "11": "+", "12": "+", "14": "+", "15": "+", "19": "+" },
  "212": { "21": "-", "22": "-", "24": "-", "25": "-", "26": "-", "27": "-", "28": "-", "29": "-" },
  "213": { "13": "+", "23": "-" },
  "214": { "31": "+", "32": "-" },
  "221": { "01": "-" },
  "222": { "03": "-" },
}

export const DEFAULT_MOV_BY_DOC: Record<string, string> = {
  "211": "11",
  "212": "29",
  "213": "13",
  "214": "31",
  "221": "01",
  "222": "03",
}

export const QUICK_DESCRIPTION_CHIPS = [
  "เบิกซ่อมบำรุงรถยนต์",
  "เบิกติดตั้งอุปกรณ์ตกแต่ง",
  "รับคืนจากการผลิต",
  "ปรับปรุงยอดนับสต็อก",
  "โอนเปลี่ยนคลังจัดเก็บ",
  "โอนเปลี่ยนเลขตัวถัง",
]

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function getTodayDmy(): string {
  const d = new Date()
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
}

export function getMonthStartDmy(): string {
  const d = new Date()
  return `01/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
}

export function derivePeriodFromDmy(dmy: string): string {
  const pts = (dmy || "").split("/")
  if (pts.length === 3 && pts[1] && pts[2]) {
    return `${pts[1].padStart(2, "0")}/${pts[2].slice(-2).padStart(2, "0")}`
  }
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
}

export function createEmptyLine(docCode: string): Icm110LineItem {
  return {
    id: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    status: "A",
    orig_status: "A",
    movement_code: DEFAULT_MOV_BY_DOC[docCode] || "11",
    movement_name: "",
    from_whs: "",
    to_whs: "",
    item_code: "",
    item_name: "",
    color_code: "",
    color_name: "",
    serial_no: "",
    engine_no: "",
    serial_no_to: "",
    engine_no_to: "",
    unit: "ชิ้น",
    unit2: "",
    conv_factor: 1,
    qty: 1,
    qty2: 0,
    unit_cost: 0,
    unit_cost2: 0,
    total_amount: 0,
    on_hand_qty: 0,
    on_hand_qty2: 0,
  }
}
