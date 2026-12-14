export type CustomerReportMode = "CRR110C" | "CRR120C" | "CRR130C"

export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface CustomerReportOptions {
  companies: LookupOption[]
  branches: BranchOption[]
  status_types: LookupOption[]
}

export interface CustomerReportItem {
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  customer_code: string
  customer_no: number
  customer_name: string
  sex_code: string
  sex_label: string
  marital_code: string
  marital_label: string
  birth_date: string
  address_1: string
  address_2: string
  zip_code: string
  phone: string
  salary: number
  other_income: number
  expense: number
  couple_work: string
  couple_work_label: string
  couple_income: number
  id_card_1_name: string
  id_card_1_no: string
  id_card_2_name: string
  id_card_2_no: string
  record_status: string
  status_type_code: string
  status_type_name: string
}

export interface StatusGroupSummary {
  code: string
  name: string
  count: number
}

export interface CustomerReportSummary {
  total_records: number
  total_salary: number
  total_other_income: number
  total_expense: number
  total_couple_income: number
  status_groups: StatusGroupSummary[]
}
