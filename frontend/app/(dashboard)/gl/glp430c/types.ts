export interface Glp430AccountRow {
  account_code: string
  full_account_code?: string
  account_name?: string
  prefix_code?: string
  ending_balance: number
  debit_bf: number
  credit_bf: number
  account_type?: string
}

export interface Glp430PreviewResponse {
  company_code: string
  year: string
  next_year: string
  row_count: number
  existing_next_year_count: number
  total_debit_bf: number
  total_credit_bf: number
  items: Glp430AccountRow[]
}
