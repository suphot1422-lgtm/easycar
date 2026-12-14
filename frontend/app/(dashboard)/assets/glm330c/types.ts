export interface Glm330VoucherItem {
  doc_no: number
  branch_code: string
  branch_name: string
  doc_date: string
  raw_date: number
  customer_code: string
  customer_name: string
  description: string
  line_count: number
  total_price: number
  total_vat: number
  total_cost: number
  status: string
}

export interface Glm330DraftLine {
  barcode: string
  asset_name: string
  cost: number
  acc_dep: number
  nbv: number
  sale_price: number
}

export interface CustomerCandidate {
  code: string
  name: string
  address1: string
  address2: string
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
