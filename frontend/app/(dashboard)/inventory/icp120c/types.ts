export interface LookupOption {
  code: string
  name: string
}

export interface TransitBreakdown {
  warehouse: string
  label: string
  row_count: number
  qty1: number
  cost1: number
}

export interface Icp120Summary {
  total_rows: number
  total_qty1: number
  total_qty2: number
  total_cost1: number
  total_cost2: number
  transit_rows: number
  transit_cost: number
  transit_breakdown: TransitBreakdown[]
  already_closed: boolean
  im6_rows: number
  im5_rows: number
}

export interface Icp120StockRow {
  warehouse: string
  warehouse_name: string
  item_code: string
  item_name: string
  color_code: string
  serial_no: string
  qty1: number
  qty2: number
  cost1: number
  cost2: number
  is_transit: boolean
}

export interface ClosedPeriodRow {
  mmyy: number
  month: number
  year: number
  period_label: string
  next_period_label: string
  im6_rows: number
  im5_rows: number
  total_qty1: number
  total_qty2: number
  total_cost1: number
  total_cost2: number
}

export interface Icp120PreviewResponse {
  company_code: string
  month: number
  year: number
  mmyy: number
  period_label: string
  next_period_label: string
  summary: Icp120Summary
  filtered_total: number
  items: Icp120StockRow[]
  closed_items: Icp120StockRow[]
  closed_periods: ClosedPeriodRow[]
}
