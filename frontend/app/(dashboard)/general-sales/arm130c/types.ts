export interface LookupOption {
  code: string
  name: string
  extra?: string
  rate?: number
  company_code?: string
}

export interface CurrencyOption {
  code: string
  name: string
  rate: number
}

export interface CustomerMasterItem {
  customer_code: string
  customer_code_formatted?: string
  customer_group?: string
  customer_group_label?: string
  customer_name: string
  eng_name?: string
  address1?: string
  address2?: string
  credit_days?: number
  credit_limit?: number
  currency_code?: string
  route_code?: string
  delivery_method?: string
}

export interface PendingSalesOrderItem {
  fiscal_year?: number
  order_no: number
  seq_no: number
  order_date?: number
  order_date_formatted?: string
  product_code: string
  product_name: string
  color_code: string
  serial_no?: string
  engine_no?: string
  model_desc?: string
  unit1_name?: string
  unit2_name?: string
  conv_factor?: number
  stock_control?: string
  stock_flag?: string
  stock_qty1?: number
  stock_qty2?: number
  is_stock_shortage?: boolean
  order_qty: number
  order_qty2?: number
  balance_qty: number
  balance_qty2?: number
  unit_price: number
  unit_price2?: number
  discount_pct: number
  warehouse: string
  line_remark1?: string
  line_remark2?: string
  note: string
  note2?: string
  amount: number
}

export interface PendingSalesOrder {
  fiscal_year?: number
  so_doc_code?: string
  order_no: number
  order_date: number
  order_date_formatted: string
  etd_date_formatted: string
  eta_date_formatted?: string
  company_code: string
  branch_code: string
  customer_code: string
  customer_name: string
  customer_eng_name?: string
  address1?: string
  address2?: string
  credit_days: number
  payment_type: string
  department_code: string
  delivery_method: string
  ship_to_code?: string
  ship_to_customer?: string
  route_code?: string
  currency_code?: string
  exchange_rate?: number
  vat_flag?: string
  warehouse: string
  remark1?: string
  remark2?: string
  remark3?: string
  note: string
  note2?: string
  note3?: string
  is_approved: boolean
  items: PendingSalesOrderItem[]
}

export interface DeliveryLineItem {
  id: string
  order_no: number
  seq_no: number
  ref_order_date?: string
  product_code: string
  product_name: string
  color_code: string
  serial_no: string
  engine_no?: string
  serial_locked?: boolean
  unit1_name: string
  unit2_name: string
  conv_factor: number
  stock_flag: string
  stock_qty1: number
  stock_qty2: number
  warehouse: string
  order_qty: number
  order_qty2: number
  max_qty: number
  max_qty2: number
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
  line_remark1: string
  line_remark2: string
}

export interface InvoiceRecord {
  status: string
  doc_code: string
  doc_name: string
  doc_no: string
  doc_date: number
  doc_date_formatted: string
  due_date: number
  due_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  order_no?: number
  ref_order_no?: number
  warehouse?: string
  before_vat?: number
  vat_amount?: number
  total_amount: number
  balance_amount: number
  paid_amount: number
  currency_code: string
  credit_days: number
  can_edit?: boolean
  can_cancel?: boolean
  ar_status?: string
  inv_status_label?: string
  remarks: string
}

export interface GlJournalLine {
  seq_no: number
  account_code: string
  account_name: string
  prefix_code?: string
  dr_cr: "D" | "C" | string
  dcr?: string
  amount: number
  narration: string
  is_posted?: string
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

export function isCompleteOrEmptyDate(val: string): boolean {
  const v = (val || "").trim()
  return v === "" || /^\d{2}\/\d{2}\/\d{2,4}$/.test(v)
}

export function deriveGlPeriodFromDmy(dmy: string): string {
  const clean = (dmy || "").trim().replace(/-/g, "/")
  const parts = clean.split("/")
  if (parts.length === 3 && parts[1] && parts[2]) {
    const mm = parts[1].padStart(2, "0")
    const yy = parts[2].slice(-2).padStart(2, "0")
    return `${mm}/${yy}`
  }
  const now = new Date()
  return `${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function dmyToIsoFilter(dmy: string): string {
  const clean = (dmy || "").trim().replace(/-/g, "/")
  const parts = clean.split("/")
  if (parts.length !== 3) return ""
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  let yr = parseInt(parts[2], 10)
  if (isNaN(dd) || isNaN(mm) || isNaN(yr)) return ""
  if (yr < 100) yr = 2000 + yr
  else if (yr >= 2400) yr = yr - 543
  return `${yr}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`
}

export function formatCustomerHyphen(code?: string): string {
  const c = (code || "").trim()
  if (!c) return ""
  if (c.length >= 2 && !c.includes("-")) return `${c[0]}-${c.slice(1)}`
  return c
}

export function deliveryMethodThai(code?: string): string {
  const c = (code || "").trim().toUpperCase()
  if (c === "S") return "ทางเรือ"
  if (c === "A") return "ทางอากาศ"
  if (c === "P") return "ทางโทรศัพท์"
  if (c === "T") return "ทางโทรสาร"
  return "ทางบก"
}
