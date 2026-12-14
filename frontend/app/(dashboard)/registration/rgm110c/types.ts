export interface BranchHeaderItem {
  branch_code: string
  thai_name: string
  eng_name: string
  rate_count: number
  updated_date: string
}

export interface AvailableBranchOption {
  branch_code: string
  thai_name: string
  eng_name: string
}

export interface RegRateDetailItem {
  code_no: string
  branch_code: string
  product_code: string
  thai_name: string
  expense_reg: number
  expense_other: number
  income_reg: number
  updated_date: string
}

export interface ProductLookupItem {
  product_code: string
  thai_name: string
  eng_name: string
}
