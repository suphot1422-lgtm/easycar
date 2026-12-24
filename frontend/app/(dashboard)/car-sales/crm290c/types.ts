export interface MasterOption {
  code: string
  name: string
  company_code?: string
  full_code?: string
}

export interface MasterOptionsResponse {
  companies: MasterOption[]
  branches: MasterOption[]
  reject_reasons: MasterOption[]
  lock_date_formatted: string
  lock_date_yymmdd: number | null
  current_period: string
}

export interface CarOrder {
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
  warehouse: string
  unit_price: number
  discount_pct: number
  discount_amount: number
  net_amount: number
  tax_amount: number
  down_payment: number
  sale_type: string
  finance_code: string
  finance_name: string
  terms_months: number
  interest_rate: number
  monthly_payment: number
  salesman_code: number
  salesman_name: string
  delivery_date: number
  delivery_date_formatted: string
  is_approved: boolean
  approved_date: number
  approved_date_formatted: string
  approval_no: number
  reject_code: string
  reject_reason: string
  approved_by: string
  note1: string
  note2: string
  note3: string
  can_approve: boolean
  can_release: boolean
  release_block_reason: string | null
  accessories_count: number
}

export interface OrderAccessory {
  seq_no: number
  item_code: string
  item_name: string
  qty1?: number
  qty2?: number
  unit_price1?: number
  unit_price2?: number
  quantity: number
  unit_price: number
  total_amount: number
  is_free: boolean
  warehouse: string
  status: string
}

export interface OrderDeposit {
  deposit_doc_no: string
  deposit_date_formatted: string
  deposit_amount: number
  balance_amount: number
  seq_no: number
}

export interface OrderExpense {
  code: string
  name: string
  amount: number
  dcr: string
}

export interface OrderBikexpItem {
  seq_no: number
  code: string
  name: string
  amount: number
  payer_name: string
  receiver_name: string
  dc_flag: string
}

export interface OrderDetail extends CarOrder {
  customer_address1: string
  customer_address2: string
  customer_phone: string
  warehouse_name: string
  sale_price?: number
  min_unit_price: number
  stock_control: string
  stock_available: number
  finance_amount: number
  note4: string
  commission1: number
  commission2: number
  next_approval_no: number
  default_note1: string
  default_note2: string
  accessories: OrderAccessory[]
  deposits: OrderDeposit[]
  expenses: OrderExpense[]
  bikexp_items: OrderBikexpItem[]
}

export const RELEASE_REMARK_CHIPS = [
  "ลูกค้าขอยกเลิกการซื้อ",
  "ขอเปลี่ยนเงื่อนไขสัญญา / ไฟแนนซ์",
  "ขอเปลี่ยนรุ่นรถ / สี / เลขคัสซี",
  "แก้ไขจำนวนเงินดาวน์และยอดผ่อน",
  "แก้ไขรายการของแถมและประกันภัย",
  "เอกสารสินเชื่อไม่ผ่านการอนุมัติ",
]

export const APPROVE_REMARK_CHIPS = [
  "อนุมัติการขายเงื่อนไขพิเศษ",
  "ผ่านการตรวจสอบสินเชื่อแล้ว",
  "ผู้บริหารอนุมัติปล่อยรถกรณีพิเศษ",
  "รับชำระเงินดาวน์ครบถ้วน",
  "เอกสารครบถ้วน สมบูรณ์",
  "ไฟแนนซ์ผ่านการอนุมัติแล้ว",
]

export function getDefaultMonthRange(): { dateFrom: string; dateTo: string } {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return {
    dateFrom: `01/${mm}/${yy}`,
    dateTo: `${dd}/${mm}/${yy}`,
  }
}
