export interface LookupOption {
  code: string
  name: string
  extra?: string
}

export interface CurrencyOption {
  code: string
  name: string
  rate: number
}

export interface ChassisLookupItem {
  frame_no: string
  model_code: string
  job_description: string
  customer_code: string
  customer_name: string
}

export interface Arm140VehicleInfo {
  request_no: number
  brand: string
  model_code: string
  model_name: string
  chassis_no: string
  color_name: string
  customer_name: string
  contract_no: string
}

export interface CustomerMasterItem {
  customer_code: string
  customer_name: string
  eng_name?: string
  address1?: string
  address2?: string
  credit_days?: number
}

export interface EmployeeLookupItem {
  customer_code: string
  emp_no: number
  name: string
  address1: string
  address2: string
  tax_id: string
  company_code: string
}

export interface FixedAssetLookupItem {
  asset_code: string
  asb_code: string
  ast_code: string
  asset_serial: number
  barcode: string
  description1: string
  description2: string
  start_date_formatted: string
  end_date_formatted: string
  cost_amount: number
  accum_depr: number
  net_book_value: number
  salvage_value: number
  department_code: string
}

export interface VehicleRequestLookupItem {
  request_no: number
  order_date_formatted: string
  customer_code: string
  customer_name: string
  chassis_no: string
  model_code: string
  contract_no: string
  note1: string
  note2: string
}

export interface ProductStockLookupItem {
  product_code: string
  product_name: string
  unit1_name: string
  unit2_name: string
  conv_factor: number
  stock_control: string
  unit_price: number
  unit_price2: number
  default_warehouse: string
  stock_qty1: number
  stock_qty2: number
}

export interface Arm140LineItem {
  id: string
  seq_no: number
  product_code: string
  product_name: string
  sub_description: string
  line_desc1: string
  line_desc2: string
  line_desc3: string
  color_code: string
  serial_no: string
  engine_no?: string
  is_asset: boolean
  asset_serial: number
  asset_barcode: string
  asset_cost: number
  asset_accum_depr: number
  unit1_name: string
  unit2_name: string
  conv_factor: number
  stock_control: string
  stock_qty1: number
  warehouse: string
  shipped_qty: number
  shipped_qty2: number
  unit_price: number
  unit_price2: number
  discount_pct: number
  carton_from: number
  carton_to: number
  package_qty: number
  net_weight: number
  gross_weight: number
  pack_qty1: number
  pack_qty2: number
}

export interface Arm140InvoiceRecord {
  doc_no: string
  doc_no_numeric: number
  doc_type: string
  company_code: string
  branch_code: string
  department_code: string
  invoice_date: number
  invoice_date_formatted: string
  ship_date_formatted: string
  due_date_formatted: string
  customer_code: string
  customer_name: string
  ref_customer_code: string
  status: string
  payment_status: "UNPAID" | "PARTIAL" | "PAID" | "CANCELLED" | string
  subtotal: number
  vat_amount: number
  total_amount: number
  balance_amount: number
  credit_days: number
  vehicle_request_no: number
  printed: boolean
  can_edit?: boolean
  can_cancel?: boolean
  lock_reason?: string
  line_count: number
  remark: string
}

export interface GlJournalLine {
  seq_no: number
  account_code: string
  account_name: string
  prefix_code?: string
  dcr: "D" | "C" | string
  amount: number
  narration: string
  status?: string
}

export interface TaxRegisterInfo {
  tax_doc_code: string
  tax_doc_no: string
  tax_date_formatted: string
  base_amount: number
  vat_amount: number
  is_posted: boolean
}

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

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

export function deliveryMethodThai(code: string): string {
  switch ((code || "L").toUpperCase()) {
    case "S":
      return "ขนส่งทางเรือ"
    case "A":
      return "ขนส่งทางอากาศ"
    default:
      return "ขนส่งทางบก"
  }
}

export function createEmptyArm140Line(seqNo: number, defaultWarehouse = "SLS"): Arm140LineItem {
  return {
    id: `ln-${Date.now()}-${seqNo}-${Math.random().toString(36).slice(2, 6)}`,
    seq_no: seqNo,
    product_code: "",
    product_name: "",
    sub_description: "",
    line_desc1: "",
    line_desc2: "",
    line_desc3: "",
    color_code: "",
    serial_no: "",
    engine_no: "",
    is_asset: false,
    asset_serial: 0,
    asset_barcode: "",
    asset_cost: 0,
    asset_accum_depr: 0,
    unit1_name: "ชิ้น",
    unit2_name: "",
    conv_factor: 0,
    stock_control: "N",
    stock_qty1: 0,
    warehouse: defaultWarehouse || "SLS",
    shipped_qty: 1,
    shipped_qty2: 0,
    unit_price: 0,
    unit_price2: 0,
    discount_pct: 0,
    carton_from: 0,
    carton_to: 0,
    package_qty: 0,
    net_weight: 0,
    gross_weight: 0,
    pack_qty1: 0,
    pack_qty2: 0,
  }
}
