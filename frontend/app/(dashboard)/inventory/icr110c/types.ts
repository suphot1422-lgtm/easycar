export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code?: string
}

export interface DocTypeOption extends LookupOption {
  print_form: PrintFormType
}

export type PrintFormType = "ICM111P" | "ICM112P" | "ICM113P" | "ICM115P"

export interface Icr110VoucherItem {
  status: string | null
  company_code: string
  branch_code: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  doc_no_formatted?: string
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  ref_doc: string
  description?: string
  total_amount: number
  vat_amount: number
  from_wh: string
  from_wh_name: string
  from_wh_display?: string
  to_wh: string
  to_wh_name: string
  to_wh_display?: string
  movement_code: string
  movement_name?: string
  line_count: number
  total_qty: number
  items_summary: string
  serials_summary: string
  print_form?: PrintFormType
  supports_rustproof?: boolean
  is_printed?: boolean
}

export interface Icr110VoucherLine {
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  movement_code: string
  movement_name: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  serial_no: string
  engine_no: string
  qty: number
  qty2: number
  unit: string
  unit2?: string
  unit_cost: number
  total_amount: number
  transfer_amount?: number
  ref_doc_no?: string
  ref_doc_date_formatted?: string
  description: string
  remarks_1: string
  remarks_2: string
}

export interface Icr110VoucherHeader {
  status: string | null
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  doc_no_formatted?: string
  doc_date: number
  doc_date_formatted: string
  doc_day?: string
  doc_thai_month_year?: string
  period: string
  movement_code: string
  movement_name: string
  from_whs: string
  from_whs_name: string
  from_whs_display?: string
  to_whs: string
  to_whs_name: string
  to_whs_display?: string
  transfer_amount?: number
  ref_doc_no?: string
  ref_doc_date_formatted?: string
  description: string
  remarks_1: string
  remarks_2: string
  user_id: string
  is_printed?: boolean
  print_form?: PrintFormType
  supports_rustproof?: boolean
  total_items: number
  total_qty: number
  total_amount: number
}

export interface Icr110VoucherDetail {
  header: Icr110VoucherHeader
  items: Icr110VoucherLine[]
}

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

export const PRINT_FORM_LABELS: Record<PrintFormType, string> = {
  ICM111P: "ใบรับ/เบิก/ปรับปรุงสินค้า",
  ICM112P: "ใบโอนย้ายสินค้า",
  ICM113P: "ใบรับโอนรถยนต์",
  ICM115P: "ใบอนุมัติพ่นกันสนิมรถใหม่",
}
