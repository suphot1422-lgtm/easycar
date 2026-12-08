export interface LookupOption {
  code: string
  name: string
  name_en?: string
}

export interface CheckTypeOption {
  code: string
  name: string
}

export interface Icr120Options {
  companies: LookupOption[]
  warehouses: LookupOption[]
  check_types: CheckTypeOption[]
}

export interface ReconciliationItem {
  check_type: string
  check_label: string
  left_label: string
  right_label: string
  company_code: string
  item_code: string
  item_name: string
  item_name_en: string
  color_code: string
  color_name: string
  color_name_en: string
  frame_no: string
  warehouse: string
  warehouse_name: string
  cvt_qty: number
  unit1: string
  unit2: string
  unit1_en: string
  unit2_en: string
  left_qty1: number
  left_qty2: number
  left_cost: number
  right_qty1: number
  right_qty2: number
  right_cost: number
  diff_qty1: number
  diff_qty2: number
  diff_cost: number
  audit_status: "VARIANCE" | "BALANCED"
  flag: string
  master_qty: number
  master_cost: number
  movement_qty: number
  movement_cost: number
  diff_qty: number
}

export const CHECK_COLUMN_LABELS: Record<
  string,
  { title: string; leftTitle: string; rightTitle: string }
> = {
  "1": {
    title: "คงเหลือหลัก เทียบ เคลื่อนไหวหลัก",
    leftTitle: "เคลื่อนไหวหลัก",
    rightTitle: "คงเหลือหลัก",
  },
  "2": {
    title: "คงเหลือล็อต เทียบ เคลื่อนไหวล็อต",
    leftTitle: "เคลื่อนไหวล็อต",
    rightTitle: "คงเหลือล็อต",
  },
  "3": {
    title: "คงเหลือหลัก เทียบ คงเหลือล็อต",
    leftTitle: "คงเหลือล็อต",
    rightTitle: "คงเหลือหลัก",
  },
  "4": {
    title: "เคลื่อนไหวหลัก เทียบ เคลื่อนไหวล็อต",
    leftTitle: "เคลื่อนไหวล็อต",
    rightTitle: "เคลื่อนไหวหลัก",
  },
  ALL: {
    title: "เปรียบเทียบทั้งหมด (ทั้ง 4 คู่แฟ้ม)",
    leftTitle: "แฟ้มต้นทาง",
    rightTitle: "แฟ้มหลัก",
  },
}
