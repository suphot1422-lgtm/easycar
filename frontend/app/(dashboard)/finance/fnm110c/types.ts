export interface ReportHeaderItem {
  report_code: string
  layout_code: string
  thai_name: string
  eng_name: string
  ref_report?: string
  base_line?: number
  sub_flag: string
  copy_from: string
  status: string
}

export interface ProductDescItem {
  report_code: string
  desc1: string
  desc2: string
  desc3: string
  desc4: string
  desc5: string
  status: string
}

export interface ReportLineItem {
  report_code: string
  line_no: number
  layout_code: string
  thai_name: string
  line_desc?: string
  eng_name: string
  ref_line: number
  val_type: string
  print_level: string
  underline: string
  amt_sign: string
  fm1: string
  fm2: string
  status: string
  is_header?: boolean
  is_summary?: boolean
}

export const LAYOUT_OPTIONS = [
  { value: "01", label: "01 — เปรียบเทียบเดือนนี้กับเดือนก่อน" },
  { value: "02", label: "02 — เปรียบเทียบกับงบประมาณ (รายเดือนและสะสม)" },
  { value: "03", label: "03 — งบกำไรขาดทุนเทียบ % ยอดขายและงบประมาณ" },
  { value: "04", label: "04 — เปรียบเทียบเดือนนี้/เดือนก่อน และสะสมเทียบปีก่อน" },
  { value: "05", label: "05 — งบกำไรขาดทุนเทียบปีก่อน งบประมาณ และ %" },
  { value: "06", label: "06 — งบกำไรขาดทุนจำแนกตามกลุ่มสินค้า 5 กลุ่ม" },
  { value: "07", label: "07 — งบสะสมเทียบต้นงวด เดือนก่อน และงบประมาณ" },
  { value: "08", label: "08 — งบสะสม 5 กลุ่มเทียบปีก่อนและงบประมาณ" },
  { value: "09", label: "09 — งบรายเดือนเทียบปีก่อนและงบประมาณ" },
]

export const SUB_FLAG_OPTIONS = [
  { value: "N", label: "N — ไม่เป็นงบย่อย (ปกติ)" },
  { value: "1", label: "1 — งบย่อยลำดับที่ 1" },
  { value: "2", label: "2 — งบย่อยลำดับที่ 2" },
  { value: "3", label: "3 — งบย่อยลำดับที่ 3" },
]

export const VAL_TYPE_OPTIONS = [
  { value: "1", label: "1 — แสดงยอดเงิน (คำนวณ)" },
  { value: "0", label: "0 — หัวข้อ (ไม่แสดงยอดเงิน)" },
  { value: "H", label: "H — หัวข้อ (รูปแบบเดิม)" },
  { value: "D", label: "D — รายการรายละเอียด (รูปแบบเดิม)" },
  { value: "S", label: "S — บรรทัดยอดรวม (รูปแบบเดิม)" },
]

export const PRINT_LEVEL_OPTIONS = [
  { value: "1", label: "1 — ระดับ 1 (ชิดซ้าย)" },
  { value: "2", label: "2 — ระดับ 2 (ย่อหน้า 1 ชั้น)" },
  { value: "3", label: "3 — ระดับ 3 (ย่อหน้า 2 ชั้น)" },
  { value: "4", label: "4 — ระดับ 4 (ย่อหน้า 3 ชั้น)" },
  { value: "5", label: "5 — ระดับ 5 (ย่อหน้า 4 ชั้น)" },
  { value: "Y", label: "Y — พิมพ์ปกติ" },
  { value: "N", label: "N — ไม่ย่อหน้า" },
]

export const UNDERLINE_OPTIONS = [
  { value: "N", label: "N — ไม่ขีดเส้นใต้" },
  { value: "1", label: "1 — ขีดเส้นใต้ 1 เส้น" },
  { value: "2", label: "2 — ขีดเส้นใต้ 2 เส้น" },
]

export const AMT_SIGN_OPTIONS = [
  { value: "1", label: "1 — ค่าลบแสดงในวงเล็บ (1,234.56)" },
  { value: "2", label: "2 — ค่าลบแสดงเครื่องหมายลบ -1,234.56" },
  { value: "Y", label: "Y — แสดงจำนวนเงินปกติ" },
  { value: "N", label: "N — ไม่แสดงจำนวนเงิน" },
]
