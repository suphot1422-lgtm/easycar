export interface LookupOption {
  code: string
  name: string
  company_code?: string
  department_code?: string
}

export interface PartyLookupItem {
  code: string
  customer_type: "1" | "2" | string
  name: string
  addr1: string
  addr2: string
  tax_id: string
  branch_label: string
  credit_days: number
  department_code?: string
}

export interface ProductLookupItem {
  product_code: string
  name: string
  name_2?: string
  unit_major: string
  unit_minor: string
  pack_size: number
  unit_price_major: number
  unit_price_minor: number
  unit_price_major_inc_vat?: number
  unit_price_minor_inc_vat?: number
  unit_cost_major: number
  unit_cost_minor: number
  lot_flag: string
  stock_flag: string
  default_warehouse: string
  on_hand_major: number
  on_hand_minor: number
  default_color: string
}

export interface ChassisLookupItem {
  chassis_no: string
  engine_no: string
  model_name: string
  customer_code: string
  customer_name: string
  product_code: string
  color_code: string
  invoice_no: string
  net_amount: number
  salesman_code?: string
  department_code?: string
  branch_code?: string
  has_settled_invoice?: boolean
}

export interface OpenInvoiceLookupItem {
  invoice_year: number
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  invoice_doc_code: string
  invoice_no: string
  invoice_seq: number
  invoice_date: string
  due_date: string
  invoice_amount: number
  open_balance: number
  allocated_amount: number
  chassis_no: string
}

export interface Arm150LineItem {
  seq: number
  status: "A" | "I"
  product_code: string
  description: string
  color_code: string
  color_name?: string
  chassis_no?: string
  engine_no?: string
  unit_major: string
  unit_minor: string
  pack_size: number
  qty_major: number
  qty_minor: number
  unit_price_major: number
  unit_price_minor: number
  discount_pct: number
  amount: number
  ref_invoice_no: string
  ref_invoice_date: string
  ref_invoice_amount: number
  line_branch: string
  line_department: string
  lot_no: number
}

export interface Arm150SettlementLine {
  seq: number
  status?: string
  invoice_year: number
  invoice_doc_code: string
  invoice_no: string
  invoice_seq: number
  invoice_date: string
  due_date: string
  department_code: string
  invoice_amount: number
  open_balance: number
  after_balance?: number
  allocated_amount: number
  narration: string
}

export interface Arm150VatEntry {
  sts: string
  rno: string
  rdv_ymd: number
  base_amt: number
  vat_amt: number
  vpc: number
  acc_code: string
  acc_name: string
}

export interface Arm150GlEntry {
  seq: number
  sts: string
  dcr: "D" | "C" | string
  amt: number
  pfx?: string
  acc_code: string
  acc_name: string
  narration: string
  linked: string
}

export interface Arm150DocumentSummary {
  year: number
  company_code: string
  branch_code: string
  department_code: string
  doc_code: string
  doc_group: string
  doc_action: string
  doc_type_desc: string
  doc_no: string
  doc_date: string
  idt_ymd: number
  status: "A" | "I" | string
  customer_code: string
  customer_name: string
  refer_customer_code: string
  warehouse_code: string
  chassis_no: string
  ref_invoice_no: string
  ref_invoice_date: string
  reason_1: string
  line_count: number
  before_vat: number
  vat_amount: number
  total_amount: number
  allocated_amount: number
  printed: boolean
  can_edit: boolean
  can_cancel: boolean
  lock_reason: string
}

export interface Arm150DocumentDetail extends Arm150DocumentSummary {
  accfa: "N" | "Y" | "3" | string
  company_name: string
  branch_name: string
  gl_period: string
  due_date: string
  customer_type: "1" | "2" | string
  customer_addr1: string
  customer_addr2: string
  customer_tax_id: string
  customer_branch_label: string
  credit_days: number
  refer_customer_name: string
  refer_customer_addr1: string
  refer_customer_addr2: string
  refer_customer_tax_id: string
  refer_customer_branch_label: string
  salesman_code: string
  salesman_name: string
  department_name: string
  warehouse_name: string
  engine_no: string
  model_name: string
  vat_flag: "Y" | "N" | string
  vat_rate: number
  vat_calc_type: "E" | "I" | string
  reason_2: string
  reason_3: string
  original_invoice_total: number
  correct_value: number
  unallocated_amount: number
  items: Arm150LineItem[]
  settlements: Arm150SettlementLine[]
  vat_entry: Arm150VatEntry | null
  gl_entries: Arm150GlEntry[]
}

export type Arm150TabKey = "ITEMS" | "SETTLEMENTS" | "ACCOUNTING"

export type Arm150LookupKind =
  | "COMPANY"
  | "BRANCH"
  | "FILTER_DEPARTMENT"
  | "CUSTOMER"
  | "REFER_CUSTOMER"
  | "SALESMAN"
  | "DEPARTMENT"
  | "WAREHOUSE"
  | "CHASSIS_CODE"
  | "CHASSIS_NAME"
  | "PRODUCT_CODE"
  | "PRODUCT_NAME"
  | "COLOR_CODE"
  | "COLOR_NAME"
  | "REF_INVOICE"
  | "RETRIEVE_DOC"

export const HEADER_LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-100 disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const LOCKED_INPUT_CLS =
  "bg-slate-100/90 dark:bg-slate-800/80 text-red-700 dark:text-red-400 font-bold border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-100 [&:disabled]:opacity-100 [&:disabled]:text-red-700 dark:[&:disabled]:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERROR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getCurrentMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function deriveGlPeriodFromDmy(dmy: string): string {
  const clean = (dmy || "").trim().replace(/-/g, "/")
  const parts = clean.split("/")
  if (parts.length === 3 && parts[1] && parts[2]) {
    const mm = parts[1].padStart(2, "0").slice(-2)
    const yy = parts[2].padStart(2, "0").slice(-2)
    return `${mm}/${yy}`
  }
  const now = new Date()
  return `${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function createEmptyLineItem(seq: number, branchCode = "00", departmentCode = "00"): Arm150LineItem {
  return {
    seq,
    status: "A",
    product_code: "",
    description: "",
    color_code: "",
    color_name: "",
    chassis_no: "",
    engine_no: "",
    unit_major: "",
    unit_minor: "",
    pack_size: 1,
    qty_major: 1,
    qty_minor: 0,
    unit_price_major: 0,
    unit_price_minor: 0,
    discount_pct: 0,
    amount: 0,
    ref_invoice_no: "",
    ref_invoice_date: "",
    ref_invoice_amount: 0,
    line_branch: branchCode,
    line_department: departmentCode,
    lot_no: 0,
  }
}

export function ebcdicCodeCompare(a: string, b: string): number {
  const rank = (ch: string) => {
    if (ch >= "A" && ch <= "Z") return 100 + ch.charCodeAt(0)
    if (ch >= "a" && ch <= "z") return 60 + ch.charCodeAt(0)
    if (ch >= "0" && ch <= "9") return 300 + ch.charCodeAt(0)
    return ch.charCodeAt(0)
  }
  const sa = (a || "").trim()
  const sb = (b || "").trim()
  const len = Math.min(sa.length, sb.length)
  for (let i = 0; i < len; i++) {
    const diff = rank(sa[i]) - rank(sb[i])
    if (diff !== 0) return diff
  }
  return sa.length - sb.length
}
