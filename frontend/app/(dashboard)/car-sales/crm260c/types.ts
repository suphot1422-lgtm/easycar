export interface LookupOption {
  code: string
  name: string
}

export interface Crm260OrderSummary {
  year: number
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  order_date: number
  order_date_formatted: string
  department_code: string
  department_name: string
  vendor_code: string
  vendor_code_formatted: string
  vendor_name: string
  chassis_no: string
  model_name: string
  status: string
  status_name: string
  app_code: string
  rej_code: string
  rej_name: string
  prt_code: string
  currency_code: string
  line_count: number
  total_amount: number
  is_approvable: boolean
  is_unapprovable: boolean
}

export interface Crm260LineItem {
  seq: number
  item_code: string
  item_name: string
  color_code: string
  unit1: string
  unit2: string
  qty1: number
  qty2: number
  qty_rem1: number
  qty_rem2: number
  unit_price1: number
  unit_price2: number
  line_amount: number
  warehouse_code: string
  status: string
  app_code: string
  rej_code: string
  prt_code: string
  inv_qty1: number | null
  inv_qty2: number | null
  stock_ok: boolean
}

export interface Crm260OrderDetail {
  year: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  order_no: number
  order_date: number
  order_date_formatted: string
  department_code: string
  department_name: string
  vendor_code: string
  vendor_code_formatted: string
  vendor_name: string
  vendor_address1: string
  vendor_address2: string
  chassis_no: string
  model_code: string
  model_name: string
  currency_code: string
  currency_rate: number
  status: string
  app_code: string
  rej_code: string
  rej_name: string
  prt_code: string
  note1: string
  is_approvable: boolean
  is_unapprovable: boolean
  subtotal: number
  total_amount: number
  items: Crm260LineItem[]
}
