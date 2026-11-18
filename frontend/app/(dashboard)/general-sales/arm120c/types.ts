export const PAGE_SIZE = 10

export const INPUT_ERROR_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export type ActionTargetMode = "approve" | "reprint" | "cancel" | "inquiry"
export type FilterActionMode = "ALL" | "APPROVE" | "REPRINT" | "CANCEL" | "INQUIRY"
export type LookupModalType =
  | "COMPANY"
  | "BRANCH"
  | "DEPARTMENT"
  | "CUSTOMER"
  | "REJECT_REASON"
  | null

export interface CodeOptionItem {
  code: string
  name: string
  en_name?: string
  company_code?: string
  branch_code?: string
  full_code?: string
  val1?: number
  val2?: number
}

export interface ApproverOption {
  code: string
  name: string
}

export interface RejectReasonOption {
  code: string
  name: string
}

export interface CustomerLookupItem {
  customer_code: string
  customer_code_formatted?: string
  customer_name: string
  address1?: string
  address2?: string
  address?: string
  salesman_code?: string
  currency_code?: string
  route_code?: string
  delivery_method?: string
  credit_days?: number
}

export interface SalesOrderListItem {
  status: string | null
  status_text?: string
  fiscal_year?: number
  company_code: string
  branch_code: string
  doc_code?: string
  order_no: number
  order_no_formatted?: string
  order_date: number
  order_date_formatted: string
  etd_date_formatted?: string
  department_code: string | null
  department_name?: string
  salesman_code?: string
  salesman_name?: string
  customer_code: string
  customer_name: string
  warehouse?: string
  total_order_qty: number
  total_order_qty2?: number
  total_balance_qty: number
  total_balance_qty2?: number
  before_vat?: number
  vat_amount?: number
  total_amount: number
  is_approved: boolean
  is_rejected?: boolean
  is_cancelled: boolean
  can_approve?: boolean
  can_cancel?: boolean
  can_reprint?: boolean
  so_status_label?: string
  reject_reason?: string | null
  print_flag?: string
}

export interface SalesOrderItemDetail {
  seq_no: number
  product_code: string
  product_name: string
  name_th2?: string
  name_en?: string
  unit1?: string
  unit2?: string
  cvt_qty?: number
  color_code?: string
  color_name?: string
  warehouse?: string
  order_qty: number
  qty2?: number
  prod_qty1?: number
  prod_qty2?: number
  balance_qty: number
  balance_qty2?: number
  unit_price: number
  price2?: number
  discount_pct?: number
  discount_amount?: number
  prod_extra_amount?: number
  total_amount: number
  ref_note1?: string
  status?: string
  is_locked?: boolean
  stock_control?: string
  stock_found?: boolean
  stock_qty1?: number
  stock_qty2?: number
  is_stock_shortage?: boolean
}

export interface SalesOrderDetailPayload {
  header: Record<string, any>
  items: SalesOrderItemDetail[]
  deliveries?: any[]
  currency_subtotal?: number
  discount_total?: number
  before_vat?: number
  vat_pct?: number
  vat_amount?: number
  total_amount: number
  total_order_qty?: number
  total_order_qty2?: number
  total_prod_qty1?: number
  total_prod_qty2?: number
  can_edit?: boolean
  can_approve?: boolean
  can_cancel?: boolean
  can_reprint?: boolean
  has_stock_shortage?: boolean
}

export const DEFAULT_COMPANIES: CodeOptionItem[] = [
  { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
]

export const DEFAULT_BRANCHES: CodeOptionItem[] = [
  { code: "00", name: "สำนักงานใหญ่" },
]

export const DEFAULT_DEPARTMENTS: CodeOptionItem[] = [
  { code: "00", name: "ส่วนกลาง" },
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
]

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

export function isCompleteOrEmptyDate(val: string): boolean {
  const t = (val || "").trim()
  if (!t) return true
  return /^\d{2}\/\d{2}\/\d{2}(\d{2})?$/.test(t)
}

export function formatOrderNo6(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === "") return "000000"
  const num = String(val).replace(/\D/g, "")
  return num ? num.padStart(6, "0") : String(val)
}

export function formatCustomerCodeWithHyphen(code: string | undefined | null): string {
  const clean = (code || "").replace(/-/g, "").trim()
  if (clean.length >= 2) return `${clean.slice(0, 1)}-${clean.slice(1)}`
  return clean
}

export function formatPaymentTypeLabel(pty?: string | null, crt?: number | null): string {
  const p = (pty || "").trim().toUpperCase()
  if (p === "S") return "ชำระเงินสด"
  return `ชำระเงินเชื่อ (${crt ?? 0} วัน)`
}

export function formatShipMethodLabel(spr?: string | null): string {
  const s = (spr || "").trim().toUpperCase()
  if (s === "L") return "ทางบก"
  if (s === "S") return "ทางเรือ"
  if (s === "A") return "ทางอากาศ"
  return s || "-"
}

export function formatVatModeLabel(psh?: string | null, pct?: number | null): string {
  const f = (psh || "Y").trim().toUpperCase()
  const rate = pct ?? (f === "N" ? 0 : 7)
  if (f === "N") return "ไม่คิดภาษีมูลค่าเพิ่ม"
  if (f === "I") return `รวมภาษีในราคา (${rate}%)`
  return `แยกภาษี (${rate}%)`
}

export function fmtPrice2Or3(val: number | string | undefined | null): string {
  const n = Number(val || 0)
  const hasThird = Math.round(n * 1000) % 10 !== 0
  return n.toLocaleString("en-US", {
    minimumFractionDigits: hasThird ? 3 : 2,
    maximumFractionDigits: hasThird ? 3 : 2,
  })
}
