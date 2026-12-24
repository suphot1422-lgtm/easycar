export interface CompanyOption {
  code: string
  name: string
}

export interface BranchOption {
  company_code: string
  code: string
  name: string
}

export interface BankOption {
  code: string
  name: string
  gl_account: number
}

export interface OtherReceiptItem {
  doc_no: number
  doc_year: number
  receipt_date: string
  receipt_date_raw: number
  company_code: string
  branch_code: string
  customer_code: string
  customer_name: string
  booking_order_no?: number | null
  order_year_code?: string
  chassis_no?: string
  model_code?: string
  model_name?: string
  amount: number
  payment_type: string
  payment_type_name: string
  bank_code?: string
  bank_name?: string
  cheque_no?: string
  cheque_date?: string
  clearing_type?: string
  clearing_type_name?: string
  pay_category?: string
  narration?: string
  status: string
  status_name: string
  is_editable: boolean
  is_cancellable: boolean
}

export interface GlEntryItem {
  seq: number
  account_code: string
  dcr: string
  amount: number
  narration: string
  cheque_no: string
}

export interface OtherReceiptDetail extends OtherReceiptItem {
  company_name?: string
  branch_name?: string
  customer_address1?: string
  customer_address2?: string
  engine_no?: string
  color_name?: string
  is_locked_ym1?: boolean
  gl_entries?: GlEntryItem[]
}

export interface OtherReceiptFormState {
  doc_no?: number
  doc_year?: number
  status: string
  company_code: string
  branch_code: string
  receipt_date: string
  pay_category: string
  order_year: number
  order_no: number
  customer_type: string
  customer_code: string
  customer_name: string
  customer_address: string
  chassis_no: string
  model_name: string
  payment_type: string
  amount: number
  clearing_type: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  service_type_desc?: string
  credit_account_code?: string
  narration: string
  is_editable: boolean
  is_cancellable: boolean
  is_locked_ym1?: boolean
  gl_entries?: GlEntryItem[]
}

export interface CustomerLookupItem {
  code: string
  name: string
  address1: string
  address2: string
  credit_days?: number
}

export interface EmployeeLookupItem {
  code: string
  name: string
  address1: string
  address2: string
  branch_code: string
}

export interface BookingOrderLookupItem {
  order_year: number
  order_no: number
  order_date: string
  customer_code: string
  customer_name: string
  customer_address: string
  chassis_no: string
  frame_no: string
  model_code: string
  model_name: string
}

export const PAY_CATEGORY_OPTIONS = [
  { value: "1", label: "1 — ล้างรถ" },
  { value: "2", label: "2 — แคมเปญ" },
  { value: "3", label: "3 — จดทะเบียน" },
]

export const SERVICE_TYPE_DEFAULTS: Record<string, string> = {
  "1": "ค่าล้างรถ",
  "2": "ค่าแคมเปญ",
  "3": "ค่าจดทะเบียน",
}

export const PAYMENT_METHOD_OPTIONS = [
  { value: "1", label: "1 — สด" },
  { value: "2", label: "2 — โอน" },
  { value: "3", label: "3 — เช็ค" },
  { value: "4", label: "4 — บัตรเครดิต" },
]

export const COMMON_REMARKS = [
  "รับเงินดาวน์",
  "รับเงินค่าทะเบียน",
  "รับเงินมัดจำ",
  "รับเงินค่าอุปกรณ์ตกแต่ง",
  "รับเงินค่าเบี้ยประกันภัย",
  "รับเงินค่าส่วนต่าง",
]

export const BRANCH_CASH_BANK: Record<string, string> = {
  "99": "SBH",
  "00": "SUR",
  "01": "SB1",
  "02": "SB2",
  "03": "SB3",
  "04": "SB4",
  "05": "SB5",
  "06": "SB6",
  "07": "SB7",
  "08": "SB8",
  "09": "SK9",
}

export function getTodayDDMMYY(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getFirstOfMonthDDMMYY(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}
