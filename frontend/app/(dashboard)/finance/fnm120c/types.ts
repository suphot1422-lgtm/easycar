export interface ReportLineSummary {
  report_code: string
  layout_code: string
  line_no: number
  thai_name: string
  eng_name: string
  val_type: string
  fm1?: string
  fm2?: string
  status: string
}

export interface AccountMappingItem {
  report_code: string
  layout_code: string
  line_no: number
  seq_no: number
  line_desc: string
  line_eng: string
  start_acc: string
  end_acc: string
  sag: string
  sas: string
  sat: string
  sar: string
  eag: string
  eas: string
  eat: string
  ear: string
  start_acc_name: string
  end_acc_name: string
  action_code: string
  to_col: string
  val_type: string
  org_code: string
  org_formatted: string
  org_name: string
  status: string
}

export const ACTION_OPTIONS = [
  { value: "A", label: "A — บวก (+)" },
  { value: "S", label: "S — ลบ (-)" },
  { value: "M", label: "M — คูณ (×)" },
  { value: "D", label: "D — หาร (÷)" },
]

export const TO_COL_OPTIONS = [
  { value: "1", label: "1 — คอลัมน์ที่ 1 (หลัก)" },
  { value: "2", label: "2 — คอลัมน์ที่ 2" },
  { value: "3", label: "3 — คอลัมน์ที่ 3" },
  { value: "4", label: "4 — คอลัมน์ที่ 4" },
  { value: "5", label: "5 — คอลัมน์ที่ 5" },
]

export const VAL_RM2_OPTIONS = [
  { value: "C", label: "C — ยอดประจำงวดปัจจุบัน" },
  { value: "Y", label: "Y — ยอดสะสมถึงงวดปัจจุบัน" },
  { value: "B", label: "B — ยอดยกมาต้นปี" },
  { value: "L", label: "L — ยอดงวดก่อนหน้า" },
  { value: "P", label: "P — ยอดงบประมาณ" },
  { value: "F", label: "F — ยอดยกไป" },
]
