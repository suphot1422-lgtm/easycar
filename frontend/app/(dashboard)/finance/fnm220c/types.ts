export interface WorkingPaperRow {
  line_no: number
  year: number
  account_code: string
  account_name: string
  eng_name: string
  prefix_code: string
  prefix_formatted: string
  org_name: string
  stt_type: string
  bf_balance: number
  pf_balance: number
  cur_balance: number
  debit: number
  credit: number
}

export interface OffsetLeg {
  id: string
  account_code: string
  account_name: string
  prefix_code: string
  org_name: string
  amount: number
}

export interface WorkingPaperTotals {
  debit: number
  credit: number
}
