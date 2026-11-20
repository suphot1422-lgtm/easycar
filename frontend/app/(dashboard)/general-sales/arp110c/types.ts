export interface Arp110Status {
  month: string
  fiscal_year: number
  month_num: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  total_source_count: number
  pending_count: number
  posted_source_count: number
  pending_amount: number
  total_sales_amount: number
  total_return_amount: number
  processed_count: number
  processed_detail_count: number
  processed_sales_amount: number
  processed_return_amount: number
  processed_amount: number
  status_code: "READY" | "UP_TO_DATE" | "EMPTY"
  status_text: string
}

export interface Arp110SourceItem {
  doc_type: string
  doc_type_label: string
  is_return: boolean
  doc_no: string
  seq_no: number
  doc_date_formatted: string
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  chassis_no: string
  warehouse: string
  qty1: number
  qty2: number
  unit_price: number
  total_amount: number
  is_posted: boolean
}

export interface Arp110SummaryItem {
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  chassis_no: string
  sales_qty1: number
  sales_qty2: number
  sales_amount: number
  return_qty1: number
  return_qty2: number
  return_amount: number
  net_amount: number
}

export interface LookupOption {
  code: string
  name: string
}

export const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
]

export function getCurrentMonthYy(): string {
  const now = new Date()
  return `${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
}

export function buildMonthOptions(): { value: string; label: string }[] {
  const now = new Date()
  const curYear = now.getFullYear()
  const opts: { value: string; label: string }[] = []
  for (let y = curYear; y >= curYear - 1; y--) {
    const yy = String(y).slice(-2)
    const beYear = y + 543
    for (let m = 12; m >= 1; m--) {
      if (y === curYear && m > now.getMonth() + 1) continue
      const mm = String(m).padStart(2, "0")
      opts.push({
        value: `${mm}/${yy}`,
        label: `${THAI_MONTHS[m - 1]} ${beYear} (${mm}/${yy})`,
      })
    }
  }
  return opts
}
