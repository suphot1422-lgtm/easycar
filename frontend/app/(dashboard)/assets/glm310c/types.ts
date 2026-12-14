export interface Glm310VoucherItem {
  doc_no: number
  branch_code: string
  branch_name: string
  doc_date: string
  raw_date: number
  description: string
  line_count: number
  total_cost: number
  to_branches: string
  status: string
}

export interface Glm310DraftLine {
  from_barcode: string
  asset_name: string
  cost: number
  acc_dep: number
  nbv: number
  to_branch: string
  to_dept: string
  to_barcode?: string
}

export function getMonthDateRangeAS400(): { dateFrom: string; dateTo: string; period: string } {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return {
    dateFrom: `01/${mm}/${yy}`,
    dateTo: `${dd}/${mm}/${yy}`,
    period: `${mm}/${yy}`,
  }
}
