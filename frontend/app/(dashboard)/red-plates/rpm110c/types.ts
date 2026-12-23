export interface CompanyOption {
  code: string
  name: string
}

export interface BranchOption {
  company_code: string
  code: string
  name: string
}

export interface DepartmentOption {
  code: string
  name: string
}

export interface ProvinceOption {
  code: string
  name: string
  eng_name?: string
}

export interface Rpm110LookupOptions {
  companies: CompanyOption[]
  branches: BranchOption[]
  provinces: ProvinceOption[]
  departments: DepartmentOption[]
}

export interface RedPlateItem {
  company_code: string
  branch_code: string
  branch_name?: string
  department: string
  department_name?: string
  warehouse?: string
  plate_prefix: string
  plate_no: string | number
  full_plate_number: string
  province_code: string
  province_name?: string
  deposit_amount: number
  other_amount: number
  fee_amount?: number
  total_value: number
  license_no: string
  book_no?: string
  license_date: string
  purchase_date?: string
  available_flag: "Y" | "N" | string
  is_available: boolean
  status_flag: "A" | "I" | string
  status_text?: string
  status_label?: string
  status?: string
  remark?: string
}

export interface RedPlateSummary {
  total_records: number
  active_count: number
  inactive_count: number
  available_count: number
  in_use_count: number
  total_deposit: number
  total_other: number
  total_value: number
}
