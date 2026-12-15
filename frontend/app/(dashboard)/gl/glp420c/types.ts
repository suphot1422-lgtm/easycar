export interface Glp420AccountRow {
  status?: string
  status_text?: string
  account_code: string
  compact_account_code?: string
  full_account_code?: string
  account_name?: string
  prefix_code?: string
  ytd_amount: number
  debit_balance?: number
  credit_balance?: number
  closing_dcr?: string
  closing_amount?: number
}

export interface Glp420PreviewResponse {
  company_code: string
  year: string
  closing_date_formatted: string
  pl_account: string
  pl_account_name?: string
  pl_account_valid?: boolean
  retained_account: string
  retained_account_name?: string
  retained_account_valid?: boolean
  account_count: number
  existing_closing_count: number
  net_amount: number
  net_result_label?: string
  is_profit: boolean
  can_execute: boolean
  validation_errors: string[]
  total_debit: number
  total_credit: number
  items: Glp420AccountRow[]
}
