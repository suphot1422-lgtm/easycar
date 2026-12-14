export interface LookupItem {
  code: string
  name: string
  [key: string]: any
}

export interface AssetTypeItem {
  group_code: string
  type_code: string
  name: string
  next_serial: number
}

export interface DepTypeItem {
  code: string
  name: string
}

export interface ScheduleYearRow {
  ypsas1: number
  stdas1: number
  endas1: number
  start_date_fmt: string
  end_date_fmt: string
  months: number[]
  tatas1: number
  is_calsal?: boolean
}

export interface Glm190FormData {
  doc_no: string
  doc_date: string
  status: string
  branch: string
  branch_name: string
  dept_code: string
  dept_name: string
  account_code: string
  account_name: string
  group_code: string
  type_code: string
  type_name: string
  serial_no: number
  dep_type: string
  dep_type_name: string
  vendor_no: string
  vendor_name: string
  start_date: string
  years: number
  end_date: string
  cost: number
  salvage_value: number
  acc_dep: number
  acc_dep_date: string
  desc1: string
  desc2: string
  barcode: string
  is_edit: boolean
}

export interface Glm190Record {
  asset_code: string
  company_code: string
  company_name: string
  branch_code: string
  dept_code: string
  dept_name: string
  doc_no: string
  doc_date: string
  group_code: string
  group_name: string
  type_code: string
  serial_no: number
  asset_name: string
  cost: number
  prior_dep: number
  current_year_dep: number
  acc_dep: number
  acc_dep_date: string
  net_book_value: number
  salvage_value: number
  start_date: string
  end_date: string
  years: number
  dep_type: string
  vendor_no: string
  vendor_name: string
  barcode: string
  desc1: string
  desc2: string
  status: string
}

export function formatAssetCode(grp: string, typ: string, ser: number): string {
  return `${grp || ""}-${typ || ""}-${String(ser || 0).padStart(4, "0")}`
}

export function getDefaultTodayAS400(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}
