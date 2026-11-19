import { parseAS400Date } from "@/components/ui/as400-date-picker"

export const PAGE_SIZE = 10

export type VatFlag = "Y" | "I" | "N"

export interface SalesOrder {
  status: string | null
  status_text?: string
  fiscal_year?: number
  order_no: number
  order_date: number
  order_date_formatted: string
  etd_date?: number
  etd_date_formatted?: string
  eta_date?: number
  eta_date_formatted?: string
  company_code: string
  branch_code: string
  department_code: string | null
  department_name?: string
  salesman_code?: string
  salesman_name?: string
  customer_code: string
  customer_name: string
  product_code: string | null
  product_name: string | null
  total_order_qty: number
  total_order_qty2?: number
  total_balance_qty: number
  total_balance_qty2?: number
  has_editable_line?: boolean
  has_shipped_line?: boolean
  before_vat?: number
  vat_amount?: number
  total_amount: number
  is_approved: boolean
  is_cancelled: boolean
  is_delivered?: boolean
  print_flag?: string
  can_edit?: boolean
  can_approve?: boolean
  can_cancel?: boolean
  so_status?: string
  so_status_label?: string
  item_count: number
  reference_note: string | null
  warehouse: string | null
  credit_days?: number
  payment_type?: string
  vat_flag?: string
}

export interface OrderLineItem {
  id: string
  seq_no: number
  is_existing?: boolean
  product_code: string
  product_name: string
  unit1: string
  unit2: string
  cvt_qty: number
  color_code: string
  color_name: string
  chassis_no?: string
  engine_no?: string
  warehouse: string
  order_qty: number
  qty2: number
  prod_qty1: number
  prod_qty2: number
  balance_qty: number
  balance_qty2: number
  unit_price: number
  unit_price_str: string
  price2: number
  price2_str: string
  discount_pct: number
  note: string
  status: string
  is_locked?: boolean
}

export interface OrderDeliveryRow {
  delivery_no: number
  delivery_date: number
  delivery_date_formatted: string
  product_code: string
  shipped_qty: number
  unit_price: number
  total_amount: number
  warehouse: string
  status: string
}

export interface CustomerLookupItem {
  customer_code: string
  customer_code_formatted?: string
  customer_group?: string
  customer_group_label?: string
  customer_name: string
  address1?: string
  address2?: string
  address: string
  salesman_code?: string
  currency_code?: string
  route_code?: string
  delivery_method?: string
  credit_days: number
  payment_type?: string
}

export interface ProductLookupItem {
  product_code: string
  product_name: string
  name_th2?: string
  name_en?: string
  unit: string
  unit2?: string
  cvt_qty?: number
  unit_price: number
  price2?: number
  discount_pct?: number
  warehouse: string
}

export interface CodeOptionItem {
  code: string
  name: string
  val1?: number
  val2?: number
  rate?: number
  company_code?: string
}

export interface FrameLookupItem {
  frame_no: string
  model_code: string
  job_description: string
  customer_code: string
  customer_name: string
}

export type CodeLookupType =
  | "BRANCH"
  | "DEPARTMENT"
  | "ACCOUNT_TYPE"
  | "SALESMAN"
  | "ROUTE"
  | "WAREHOUSE"
  | "COLOR"
  | "CURRENCY"
  | null

export const DEFAULT_COMPANIES: CodeOptionItem[] = [
  { code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" },
]

export const DEFAULT_BRANCHES: CodeOptionItem[] = [
  { code: "00", name: "สำนักงานใหญ่" },
]

export const DEFAULT_DEPARTMENTS: CodeOptionItem[] = [
  { code: "01", name: "รถยนต์" },
  { code: "02", name: "อะไหล่" },
  { code: "03", name: "บริการรถเล็ก" },
  { code: "04", name: "รถใหญ่" },
  { code: "05", name: "บริการรถใหญ่" },
  { code: "11", name: "ฝ่ายขาย" },
  { code: "12", name: "ฝ่ายการตลาด" },
  { code: "19", name: "ฝ่ายขายรถใหญ่" },
  { code: "61", name: "สนับสนุนงานขายรถใหญ่" },
  { code: "62", name: "สนับสนุนงานขายรถเล็ก" },
  { code: "00", name: "ส่วนกลาง" },
]

export const DEFAULT_ACCOUNT_TYPES: CodeOptionItem[] = [
  { code: "9900", name: "แผนกส่วนกลาง" },
  { code: "9901", name: "แผนกรถยนต์" },
  { code: "9902", name: "แผนกอะไหล่" },
  { code: "9903", name: "แผนกบริการ" },
  { code: "9905", name: "บริการรถใหญ่" },
  { code: "9911", name: "ส่วนกลาง-ฝ่ายขาย" },
  { code: "9912", name: "ส่วนกลาง-ฝ่ายการตลาด" },
  { code: "9919", name: "ฝ่ายขายรถใหญ่" },
  { code: "9961", name: "สนับสนุนงานขายรถใหญ่" },
  { code: "9962", name: "สนับสนุนงานขายรถเล็ก" },
]

export const DEFAULT_SALESMEN: CodeOptionItem[] = [
  { code: "1001", name: "ฝ่ายการตลาด" },
]

export const DEFAULT_ROUTES: CodeOptionItem[] = [
  { code: "01", name: "ระยอง" },
  { code: "02", name: "ชลบุรี" },
  { code: "03", name: "กรุงเทพฯ" },
]

export const DEFAULT_WAREHOUSES: CodeOptionItem[] = [
  { code: "W00", name: "ระยอง" },
  { code: "W01", name: "ปลวกแดง" },
  { code: "W02", name: "อ.เมือง" },
  { code: "MKS", name: "ฝ่ายการตลาด" },
  { code: "SLS", name: "ฝ่ายขายรถยนต์" },
  { code: "PTS", name: "ฝ่ายอะไหล่" },
  { code: "SVC", name: "ฝ่ายศูนย์บริการ" },
  { code: "GD1", name: "บจก.ยานสยามขนส่ง" },
]

export const DEFAULT_CURRENCIES: CodeOptionItem[] = [
  { code: "BHT", name: "บาท", val2: 1.0 },
]

export function formatOrderNo6(val: number | string | undefined | null): string {
  const s = String(val ?? "").trim()
  if (!s) return "000000"
  return s.padStart(6, "0")
}

export function isCompleteOrEmptyDate(val: string): boolean {
  const s = (val || "").trim()
  return s === "" || /^\d{2}\/\d{2}\/\d{2}$/.test(s)
}

export function getMonthYearFromDate(ddmmyy: string): string {
  const s = (ddmmyy || "").trim()
  if (/^\d{2}\/\d{2}\/\d{2}$/.test(s)) {
    const [, mm, yy] = s.split("/")
    return `${mm}/${yy}`
  }
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

export function formatCustomerCodeWithHyphen(code: string | undefined | null): string {
  const c = (code || "").trim()
  if (c.length === 7 && !c.includes("-")) {
    return `${c[0]}-${c.slice(1)}`
  }
  return c
}

export function normalizeCustomerCode(code: string | undefined | null): string {
  return (code || "").replace(/-/g, "").trim().toUpperCase()
}

export function formatPriceInput(val: number | undefined | null): string {
  if (val === undefined || val === null || isNaN(Number(val))) return "0.00"
  return Number(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function getTodayFormatted(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getFirstDayOfMonthFormatted(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function calculateDueDate(dateStr: string, days: number): string {
  if (!dateStr) return ""
  const parts = parseAS400Date(dateStr)
  if (!parts) return dateStr
  const d = new Date(parts.year, parts.month - 1, parts.day)
  d.setDate(d.getDate() + (Number(days) || 0))
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function normalizeLineUnitsAndPrices(line: OrderLineItem, lostPct: number): OrderLineItem {
  if (line.is_locked) return line
  let q1 = Math.max(0, Math.round(Number(line.order_qty) || 0))
  let q2 = Math.max(0, Math.round(Number(line.qty2) || 0))
  const cvt = Math.max(0, Math.round(Number(line.cvt_qty) || 0))
  if (cvt > 1 && q2 >= cvt) {
    q1 += Math.floor(q2 / cvt)
    q2 = q2 % cvt
  } else if (cvt <= 1) {
    q2 = 0
  }

  let up1 = Math.max(0, Number(line.unit_price) || 0)
  let up2 = Math.max(0, Number(line.price2) || 0)
  if (cvt > 1) {
    if (q1 > 0 && up1 === 0 && up2 > 0) {
      up1 = Math.round(up2 * cvt * 100) / 100
    } else if (q2 > 0 && up2 === 0 && up1 > 0) {
      up2 = Math.round((up1 / cvt) * 1000) / 1000
    }
  } else {
    up2 = 0
  }
  if (q1 === 0) up1 = 0
  if (q2 === 0) up2 = 0

  // Exact allowance formula: QP = INT((QO * LST) / 100) -> 0 when LST = 0
  const lst = Math.max(0, Math.min(99.99, Number(lostPct) || 0))
  const qp1 = Math.floor((q1 * lst) / 100)
  const qp2 = cvt > 1 ? Math.floor((q2 * lst) / 100) : 0

  return {
    ...line,
    order_qty: q1,
    qty2: q2,
    prod_qty1: qp1,
    prod_qty2: qp2,
    balance_qty: q1,
    balance_qty2: q2,
    unit_price: up1,
    unit_price_str: formatPriceInput(up1),
    price2: up2,
    price2_str: up2 > 0 && Math.round(up2 * 1000) % 10 !== 0
      ? up2.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
      : formatPriceInput(up2),
  }
}

export function makeEmptyLine(seq: number, defaultWhs = "MKS"): OrderLineItem {
  return {
    id: `line-${seq}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    seq_no: seq,
    is_existing: false,
    product_code: "",
    product_name: "",
    unit1: "",
    unit2: "",
    cvt_qty: 0,
    color_code: "",
    color_name: "",
    chassis_no: "",
    engine_no: "",
    warehouse: defaultWhs,
    order_qty: 1,
    qty2: 0,
    prod_qty1: 0,
    prod_qty2: 0,
    balance_qty: 1,
    balance_qty2: 0,
    unit_price: 0,
    unit_price_str: "0.00",
    price2: 0,
    price2_str: "0.00",
    discount_pct: 0,
    note: "",
    status: "A",
    is_locked: false,
  }
}
