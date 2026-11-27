export type SaqFKeyType = "F3" | "F4" | "F5" | "F14" | "F6" | "F7" | "F11" | "F8" | "F13" | "F9" | "F10"

export interface LookupOption {
  code: string
  name: string
  company_code?: string
  branch_code?: string
}

export interface CustomerLookupItem {
  customer_code: string
  customer_code_formatted?: string
  customer_name: string
  eng_name?: string
  customer_group?: string
  customer_group_label?: string
  dtl?: string
  cps?: string
  credit_days?: number
  source?: string
  total_sales?: number
}

export interface ProductLookupItem {
  product_code: string
  product_name: string
  eng_name?: string
  item_class?: string
  conv_qty?: number
  unit1?: string
  unit2?: string
  chs_code?: string
}

export interface SerialLookupItem {
  serial_no: string
  product_code: string
  product_name: string
  customer_code: string
  customer_name: string
  sale_date_formatted: string
}

export interface NavSnapshot {
  tab: SaqFKeyType
  page: number
  criteriaCustomerCode: string
  criteriaCustomerName: string
  criteriaProductCode: string
  criteriaProductName: string
  criteriaFrame: string
  criteriaMonthYear: string
  filterDocNo: string
  filterCompany: string
  filterBranch: string
  filterDept: string
  filterDocCode: string
  filterDateFrom: string
  filterDateTo: string
  items: any[]
  summaryMeta: Record<string, any>
  selectedRowKey?: string
}

export interface TabConfig {
  key: SaqFKeyType
  label: string
  title: string
}

export const PRIMARY_FKEY_TABS: TabConfig[] = [
  { key: "F3", label: "รายละเอียดขายตามวันที่", title: "F3 — รายละเอียดการขายตามวันที่" },
  { key: "F4", label: "ขายตามเลขงาน/วันที่", title: "F4 — รายละเอียดการขายตามเลขงานและวันที่" },
  { key: "F5", label: "ยอดขายตามลูกค้า", title: "F5 — ยอดขายและรับคืนตามลูกค้า" },
  { key: "F14", label: "ขายตามรหัสสินค้า", title: "F14 — ยอดขายและรับคืนตามรหัสสินค้า" },
  { key: "F6", label: "สรุปยอดขายรายเดือน", title: "F6 — สรุปยอดขายและรับคืนรายเดือนตามเลขงาน" },
]

export const SECONDARY_FKEY_TABS: TabConfig[] = [
  { key: "F7", label: "สรุปยอดตามลูกค้า", title: "F7 — สรุปยอดขาย 12 เดือนตามลูกค้า" },
  { key: "F11", label: "สรุปยอดขายตามสินค้า", title: "F11 — สรุปยอดขายตามสินค้า 12 เดือน" },
  { key: "F8", label: "กำไร/ขาดทุนตามเลขงาน", title: "F8 — วิเคราะห์กำไร/ขาดทุนตามเลขที่งาน" },
  { key: "F13", label: "ต้นทุนสินค้า", title: "F13 — วิเคราะห์ต้นทุนสินค้า" },
  { key: "F9", label: "จัดอันดับลูกค้า", title: "F9 — จัดอันดับยอดขายลูกค้า (ปีนี้เทียบปีก่อน)" },
  { key: "F10", label: "จัดอันดับเลขงาน/รุ่น", title: "F10 — จัดอันดับยอดขายตามเลขที่งาน/รุ่น" },
]

export const ALL_FKEY_TABS: TabConfig[] = [...PRIMARY_FKEY_TABS, ...SECONDARY_FKEY_TABS]
