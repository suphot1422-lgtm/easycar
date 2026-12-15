export interface Glp210PendingVoucher {
  company_code: string
  branch_code: string
  doc_code: string
  doc_name?: string
  doc_no: number
  doc_no_formatted?: string
  doc_date_formatted: string
  batch_no?: number | string
  line_count: number
  total_debit: number
  total_credit: number
  status?: string
  status_text?: string
}

export interface Glp210StatusResponse {
  lock_date_dmy: string
  lock_date_yymmdd?: number
  lock_status?: string
  pending_voucher_count: number
  pending_line_count: number
  pending_debit: number
  pending_credit: number
  vouchers: Glp210PendingVoucher[]
}
