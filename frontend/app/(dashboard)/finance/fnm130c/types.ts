export interface TotalFormulaItem {
  report_code: string
  layout_code: string
  line_no: number
  seq_no: number
  line_desc: string
  line_eng: string
  start_rep: string
  start_line: number
  start_line_fmt: string
  end_rep: string
  end_line: number
  end_line_fmt: string
  from_col: string
  action_code: string
  to_col: string
  status: string
}

export const RM3_COL_OPTIONS = [
  { value: "1", label: "1 — คอลัมน์ที่ 1 (หลัก)" },
  { value: "2", label: "2 — คอลัมน์ที่ 2 (รอง)" },
]

export const RM3_ACTION_OPTIONS = [
  { value: "A", label: "A — บวก (+)" },
  { value: "S", label: "S — ลบ (-)" },
  { value: "M", label: "M — คูณ (×)" },
  { value: "D", label: "D — หาร (÷)" },
]
