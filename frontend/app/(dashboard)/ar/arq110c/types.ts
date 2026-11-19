export type Arq110Tab =
  | "F1"
  | "F2"
  | "F3"
  | "F4"
  | "F5"
  | "F6"
  | "F7"
  | "F8"
  | "F9"
  | "F11"

export interface FKeyDef {
  key: Arq110Tab
  label: string
  shortLabel: string
  desc: string
}

export const FKEY_DEFS: FKeyDef[] = [
  { key: "F1", label: "รายชื่อลูกหนี้", shortLabel: "รายชื่อลูกหนี้", desc: "ค้นหาและเลือกรหัสลูกหนี้ทั้งหมด" },
  { key: "F2", label: "ใบสั่งขายค้างส่ง", shortLabel: "ใบสั่งขายค้างส่ง", desc: "ตรวจสอบใบสั่งขายที่ยังมีรายการค้างส่ง" },
  { key: "F3", label: "เคลื่อนไหวใบสั่งขาย", shortLabel: "เคลื่อนไหวใบสั่งขาย", desc: "ประวัติใบสั่งขายและการส่งมอบ/ออกใบกำกับ" },
  { key: "F4", label: "ใบสั่งขายตามเลขตัวถัง", shortLabel: "ตามเลขตัวถัง/แบบรถ", desc: "ตรวจสอบใบสั่งขายแยกตามเลขตัวถังหรือแบบรถ" },
  { key: "F5", label: "ข้อมูลหลักลูกหนี้", shortLabel: "ข้อมูลหลักลูกหนี้", desc: "รายละเอียดที่อยู่ เขต ประเภท และเลขผู้เสียภาษี" },
  { key: "F6", label: "หนี้คงค้างรายเอกสาร", shortLabel: "หนี้คงค้าง", desc: "รายการเอกสารตั้งหนี้และยอดค้างชำระรายใบ" },
  { key: "F7", label: "สเตทเมนท์ลูกหนี้", shortLabel: "สเตทเมนท์", desc: "ความเคลื่อนไหวตั้งหนี้และการตัดชำระแต่ละเอกสาร" },
  { key: "F8", label: "สรุปยอดบัญชีลูกหนี้", shortLabel: "สรุปยอดลูกหนี้", desc: "ยอดยกมา เคลื่อนไหวประจำเดือน เช็ค และสะสมรายปี" },
  { key: "F9", label: "วิเคราะห์อายุหนี้", shortLabel: "วิเคราะห์อายุหนี้", desc: "ตารางวิเคราะห์อายุหนี้ใบกำกับและเช็ครับตามงวดวัน" },
  { key: "F11", label: "เช็ครับตามวันครบกำหนด", shortLabel: "เช็ครับครบกำหนด", desc: "รายการเช็ครับเรียงตามวันที่ครบกำหนดเช็ค" },
]

export const PAGE_SIZE = 10

// Read-only styling: Section 1 header/detail fields MUST use crisp dark text (NOT red)
export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor] cursor-default"

// Section 2 table rows: locked/settled/cancelled rows use bold red text
export const ROW_LOCKED_CLS = "text-red-700 dark:text-red-400 font-bold"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export interface CodeOption {
  code: string
  name: string
  company_code?: string
  abb?: string
}

export interface FrameOption {
  frame_no: string
  style_desc: string
  customer_code: string
  customer_name: string
  status?: string
}

export interface Arq110Metadata {
  companies: CodeOption[]
  branches: CodeOption[]
  departments: CodeOption[]
  customer_types: CodeOption[]
  doc_codes: CodeOption[]
  frames: FrameOption[]
}

export interface Arq110CustomerRow {
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  eng_name: string
  address: string
  address1: string
  address2: string
  customer_type: string
  customer_type_name: string
  detailer_code: string
  detailer_name: string
  contact_person: string
  status: string
  doc_count: number
  open_balance: number
}

export interface Arq110CoOutstandingRow {
  year: number
  company_code: string
  branch_code: string
  department_code: string
  acct_type: string
  order_no: string
  seq: number
  order_date: string
  status: string
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  frame_no: string
  product_code: string
  product_name: string
  qty_1: number
  qty_2: number
  bal_1: number
  bal_2: number
  unit_price: number
  amount: number
  is_approved: boolean
  is_locked: boolean
}

export interface Arq110CoStatementRow {
  row_type: "ORDER" | "DELIVERY"
  acct_type: string
  doc_code: string
  doc_code_label: string
  doc_no: string
  order_no: string
  doc_date: string
  status: string
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  frame_no: string
  style_desc: string
  product_code: string
  product_name: string
  qty_1: number
  qty_2: number
  bal_1: number
  bal_2: number
  is_locked: boolean
}

export interface Arq110FixInfoData {
  found: boolean
  has_prev: boolean
  has_next: boolean
  prev_code?: string
  next_code?: string
  customer: {
    customer_code: string
    customer_code_fmt: string
    customer_name: string
    eng_name: string
    status: string
    address1: string
    address2: string
    region_code: string
    region_name: string
    area_code: string
    area_name: string
    sub_area_code: string
    sub_area_name: string
    amphur_code: string
    amphur_name: string
    customer_type: string
    customer_type_name: string
    detailer_code: string
    detailer_name: string
    contact_person: string
    tax_id: string
    branch_code_tax: string
    start_date: string
  } | null
}

export interface Arq110OutstandingRow {
  year: number
  company_code: string
  branch_code: string
  department_code: string
  acct_type: string
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  doc_code: string
  doc_code_abb: string
  doc_code_name: string
  doc_no: string
  seq: number
  doc_date: string
  due_date: string
  bank_code: string
  cheque_no: string
  frame_no: string
  flag: string
  status: string
  doc_amount: number
  balance_amount: number
  is_locked: boolean
}

export interface Arq110StatementRow {
  row_type: "INVOICE" | "SETTLEMENT"
  acct_type: string
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  doc_code: string
  doc_code_abb: string
  doc_no: string
  doc_date: string
  bank_code: string
  cheque_no: string
  due_date: string
  amount: number
  balance_amount: number | null
  status: string
  is_cheque: boolean
  is_locked: boolean
}

export interface Arq110SummaryData {
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  english_name: string
  status: string
  account_code: string
  credit_term: number
  credit_limit: number
  balance_forward: number
  mtd_sales_invoice: number
  mtd_receipt: number
  mtd_cash_sales: number
  mtd_debit_note: number
  mtd_credit_note: number
  mtd_adjustment: number
  mtd_discount: number
  mtd_interest: number
  ending_balance: number
  post_date_cheque_bal: number
  unclear_cheque_bal: number
  cheque_return_bal: number
  advance_debit_note: number
  advance_credit_note: number
  advance_payment_bal: number
  ytd_sales_order: number
  ytd_receipt: number
  live_open_docs: number
  live_invoice_balance: number
  live_cheque_balance: number
  has_prev: boolean
  has_next: boolean
  position: number
  total_customers: number
}

export interface Arq110AgingSide {
  not_yet_due: number[]
  over_due: number[]
  not_yet_due_total: number
  over_due_total: number
  total: number
  doc_count: number
}

export interface Arq110AgingData {
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  as_of_date: string
  period_days: number
  buckets: string[]
  sales_invoice: Arq110AgingSide
  cheque: Arq110AgingSide
  grand_not_yet_due: number
  grand_over_due: number
  grand_total: number
}

export interface Arq110ChequeRow {
  acct_type: string
  cheque_due_date: string
  process_flag: string
  cheque_status: string
  cheque_status_label: string
  pay_type: string
  bank_code: string
  bank_name: string
  cheque_no: string
  doc_code: string
  doc_code_abb: string
  doc_no: string
  doc_date: string
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  amount: number
  balance_amount: number
  status: string
  is_locked: boolean
}

export interface Arq110Filters {
  companyCode: string
  branchCode: string
  deptCode: string
  docCode: string
  dateFrom: string
  dateTo: string
  asOfDate: string
  periodDays: number
  docNo: string
  customerCode: string
  customerName: string
  frameNo: string
  customerType: string
  coStatus: string
  arStatus: string
  chequeStatus: string
  keyword: string
}

export interface NavSnapshot {
  tab: Arq110Tab | null
  filters: Arq110Filters
  page: number
  label: string
}

export function getArApiBase(): string {
  if (typeof window !== "undefined") {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return "/api/v1"
    }
  }
  const envUrl = process.env.NEXT_PUBLIC_API_URL
  if (!envUrl) return "http://localhost:8000/api/v1"
  return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`
}

export function fmtMoney(val: number | null | undefined): string {
  const n = Number(val ?? 0)
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtInt(val: number | null | undefined): string {
  return Number(val ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })
}

export function getCurrentMonthStartDmy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function getTodayDmy(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function toIsoFromDmy(dmy: string): string {
  const p = (dmy || "").trim().split("/")
  if (p.length !== 3) return ""
  const dd = p[0].padStart(2, "0")
  const mm = p[1].padStart(2, "0")
  const yy = p[2].length === 2 ? `20${p[2]}` : p[2]
  return `${yy}-${mm}-${dd}`
}

export function toDmyFromIso(iso: string): string {
  const p = (iso || "").trim().split("-")
  if (p.length !== 3) return ""
  return `${p[2]}/${p[1]}/${p[0].slice(-2)}`
}
