export interface LookupItem {
  code: string
  name: string
}

export interface CarOrderItem {
  status: string
  order_year: number
  order_no: number
  order_date: number
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  net_amount: number
  tax_amount: number
  down_payment: number
  sale_type: string
  finance_code: string
  finance_name: string
  salesman_code: number
  salesman_name: string
  app_flag: string
  is_approved: boolean
  approved_date: number
  approved_date_formatted: string
  approved_by: string
  approval_no: number
  reject_code: string
  print_status: string
  is_printed: boolean
  note1: string
  note2: string
}

export interface Chk04Result {
  valid: boolean
  errors: string[]
  warnings: string[]
  checks: {
    stock_ok: boolean
    stock_qty: number
    price_ok: boolean
    std_price: number
    order_price: number
    down_payment_ok: boolean
    down_payment_pct: number
    ar_balance_ok: boolean
    ar_balance: number
    date_ok: boolean
  }
}

export type Crm230ActionFlow =
  | "approve_step1"
  | "approve_step2"
  | "reprint"
  | "cancel"
  | "inquiry"

export interface CarOrderDetail extends CarOrderItem {
  customer_address1: string
  customer_address2: string
  customer_phone: string
  customer_tax_id: string
  warehouse: string
  warehouse_name: string
  sale_price?: number
  unit_price: number
  discount_pct: number
  discount_amount: number
  finance_amount: number
  terms_months: number
  interest_rate: number
  monthly_payment: number
  credit_days: number
  commission1: number
  commission2: number
  next_approval_no: number
  default_note1: string
  default_note2: string
  other_expenses: number
  red_plate_deposit: number
  reg_fee: number
  booking_deposit: number
  insurance_fee: number
  delivery_date: number
  delivery_date_formatted: string
  note3: string
  accessories: Array<{
    seq_no: number
    item_code: string
    item_name: string
    qty1: number
    qty2: number
    unit_price1: number
    unit_price2: number
    total_amount: number
    is_free: boolean
    warehouse: string
    status: string
  }>
  bikexp_items: Array<{
    seq_no: number
    code: string
    name: string
    amount: number
    payer_name: string
    receiver_name: string
    dc_flag: string
  }>
  deposits: Array<{
    doc_no: number
    doc_date_formatted: string
    amount: number
    pay_type: string
    bank_code: string
    cheque_no: string
    narration: string
  }>
  gl_entries: Array<{
    seq_no: number
    account_code: string
    account_name: string
    dc_flag: string
    amount: number
    narration: string
  }>
  chk04: Chk04Result
}
