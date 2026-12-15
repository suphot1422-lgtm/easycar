export interface Glp120RuleRow {
  status?: string
  status_text?: string
  level_no?: number
  item_type?: string
  from_item?: string
  to_item?: string
  account1_code?: string
  account1_name?: string
  account2_code?: string
  account2_name?: string
}

export interface Glp120PreviewResponse {
  company_code: string
  month_year: string
  has_stock_data: boolean
  stock_row_count: number
  total_stock_amount: number
  rule_count: number
  warning_message?: string
  rules: Glp120RuleRow[]
}
