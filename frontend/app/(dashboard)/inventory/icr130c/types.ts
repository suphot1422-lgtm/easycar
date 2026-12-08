export interface LookupOption {
  code: string
  name: string
  name_en?: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface Icr130Options {
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
  doc_codes: LookupOption[]
}

export interface DailyMovementItem {
  status: string
  company_code: string
  branch_code: string
  branch_name: string
  doc_date: number
  doc_date_formatted: string
  form_flag: string
  mov_type: string
  mov_name: string
  mov_name_en: string
  doc_code: string
  doc_name: string
  doc_name_en: string
  doc_no: number
  seq_no: number
  item_code: string
  item_name: string
  item_name_en: string
  color_code: string
  color_name: string
  color_name_en: string
  cvt_qty: number
  unit: string
  unit2: string
  unit_en: string
  unit2_en: string
  frame_no: string
  engine_no: string
  from_whs: string
  from_wh_name: string
  to_whs: string
  to_wh_name: string
  qty: number
  qty2: number
  cost: number
  total_amount: number
  description: string
}

export function getCurrentMonthStartDmy(): string {
  const now = new Date()
  return `01/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function getTodayDmy(): string {
  const now = new Date()
  return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}
