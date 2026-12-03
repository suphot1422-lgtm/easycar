export interface CompanyOption {
  code: string
  name: string
}

export interface BranchOption {
  company_code: string
  code: string
  full_code: string
  name: string
}

export interface DepartmentOption {
  code: string
  name: string
}

export interface Crm200Options {
  companies: CompanyOption[]
  branches: BranchOption[]
  departments: DepartmentOption[]
}

export interface CouponItem {
  order_no: number
  order_date: string
  order_date_raw: number | null
  order_year: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department_code: string
  department_name?: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  chassis_no: string
  engine_no: string
  coupon_code: string
  coupon_name: string
  qty: number
  unit_price: number
  amount: number
  is_cut: boolean
  doc_status?: string
  coupon_no: string
  cut_date: string
  cut_date_raw: number | null
  seq_no: number
  doc_code: string
  invoice_no?: string
  invoice_date?: string
}

export interface OrderCouponDetail extends CouponItem {
  found: boolean
  coupons: CouponItem[]
  total_coupon_amount: number
}
