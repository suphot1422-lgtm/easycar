export interface CodeItem {
  code: string
  name: string
}

export interface IncomeTypeItem {
  code: string
  name: string
  tax_rate: number
}

export interface LookupsData {
  departments: CodeItem[]
  banks: CodeItem[]
  income_types: IncomeTypeItem[]
  vendor_types: CodeItem[]
  customer_types: CodeItem[]
  workplaces: CodeItem[]
  regions: CodeItem[]
  areas: CodeItem[]
  sub_areas: CodeItem[]
  amphurs: CodeItem[]
  detailers: CodeItem[]
  currencies: CodeItem[]
  contact_persons: CodeItem[]
}

export interface DepartmentAccountRow {
  account_type: string
  department_name: string
  credit_term: number
  credit_limit: number
  status: string
}

export interface CustomerRow {
  cust_no: string
  status: string
  cust_name_th: string
  cust_name_en: string
  addr1: string
  addr2: string
  addr3: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  cust_type: string
  cust_type_name: string
  detail_code: string
  salesman_code: string
  contact_person: string
  currency: string
  ship_to: string
  shipped_per: string
  start_date: number
  workplace: string
  branch_no: string
  tax_id: string
  ps_code: string
  tel: string
  income_type: string
  income_type_name: string
  wht_rate: number
  ar_accounts_count: number
}

export interface ListResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export const EMPTY_SSM120_LOOKUPS: LookupsData = {
  departments: [],
  banks: [],
  income_types: [],
  vendor_types: [],
  customer_types: [],
  workplaces: [],
  regions: [],
  areas: [],
  sub_areas: [],
  amphurs: [],
  detailers: [],
  currencies: [],
  contact_persons: [],
}
