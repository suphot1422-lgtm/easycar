export interface LookupOption {
  code: string
  name: string
  company_code?: string
}

export interface VendorLookupItem {
  code: string
  name: string
  addr1: string
  addr2: string
  contact: string
}

export interface BookingLookupItem {
  booking_year: number
  company_code: string
  branch_code: string
  booking_order_no: number
  booking_date: number
  booking_date_formatted: string
  department_code: string
  customer_code: string
  customer_name: string
  customer_addr1: string
  customer_addr2: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  pending_count: number
}

export interface Crm250OrderSummary {
  doc_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  doc_date: number
  doc_date_formatted: string
  status: string
  department_code: string
  department_name: string
  vendor_code: string
  vendor_name: string
  booking_order_no: number
  booking_date: number
  chassis_no: string
  customer_name: string
  vat_flag: string
  item_count: number
  is_approved: boolean
  is_received: boolean
  is_editable: boolean
  is_cancellable: boolean
  lock_reason: string
  doc_type_name: string
  subtotal: number
  vat_amount: number
  grand_total: number
}

export interface Crm250LineItem {
  selected: boolean
  seq?: number
  booking_seq: number
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  qty1: number
  qty2: number
  unit1: string
  unit2: string
  unit_cost1: number
  unit_cost2: number
  line_amount: number
  vat_flag: string
  chassis_no: string
  engine_no: string
  booking_date: number
  is_locked?: boolean
}

export interface Crm250OrderDetail {
  doc_year: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department_code: string
  department_name: string
  doc_code: string
  issue_type: string
  doc_type_name: string
  doc_type_eng: string
  doc_no: number
  doc_date: number
  doc_date_formatted: string
  status: string
  is_editable: boolean
  is_cancellable: boolean
  is_approved: boolean
  is_received: boolean
  vendor_code: string
  vendor_name: string
  vendor_addr1: string
  vendor_addr2: string
  warehouse_code: string
  credit_days: number
  vat_flag: string
  booking_year: number
  booking_order_no: number
  booking_date_formatted: string
  customer_code: string
  customer_name: string
  customer_addr1: string
  customer_addr2: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  salesman_name: string
  subtotal: number
  vat_amount: number
  grand_total: number
  items: Crm250LineItem[]
}

export function getFirstDayOfMonthDDMMYY(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function getTodayDDMMYY(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}
