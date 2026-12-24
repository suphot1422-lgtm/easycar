export interface Rgq110Item {
  branch_code: string
  branch_name: string
  doc_code: string
  payer_label: string
  doc_no: number
  doc_no_fmt: string
  doc_date: string
  doc_date_num: number
  tax_inv_no: number
  tax_inv_date: string
  ref_order_no?: string
  ref_order_date?: string
  customer_code: string
  customer_name: string
  customer_phone: string
  amount: number
  chassis_no: string
  chassis_last6: string
  engine_no: string
  clear_doc_no: string
  clear_date: string
  license_plate: string
  province_name: string
  dlt_receipt_no: string
  dlt_receipt_date: string
  red_plate: string
  actual_amount: number
  is_cleared: boolean
}

export interface Rgq110Summary {
  total_customer_paid: number
  total_company_paid: number
  cleared_count: number
  pending_count: number
  total_receipt_amt: number
  total_actual_amt: number
}

export function fmtMoney(val: number | undefined | null): string {
  return Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}
