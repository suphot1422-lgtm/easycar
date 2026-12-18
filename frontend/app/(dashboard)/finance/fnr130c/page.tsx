"use client"

import { SetupReportView, SetupReportCol } from "../components/SetupReportView"

const COLUMNS: SetupReportCol[] = [
  { key: "line_no", header: "บรรทัด", align: "center", widthClass: "w-16", mono: true },
  { key: "eng_name", header: "ข้อความ (อังกฤษ)", widthClass: "w-40", mono: true },
  { key: "thai_name", header: "ข้อความ (ไทย)" },
  { key: "seq_no", header: "ลำดับ", align: "center", widthClass: "w-14", mono: true },
  { key: "start_line_fmt", header: "บรรทัดเริ่มต้น", align: "center", widthClass: "w-24", mono: true },
  { key: "end_line_fmt", header: "บรรทัดสิ้นสุด", align: "center", widthClass: "w-24", mono: true },
  { key: "from_col", header: "จากคอลัมน์", align: "center", widthClass: "w-20", mono: true },
  { key: "action_code", header: "วิธีคำนวณ", align: "center", widthClass: "w-20", mono: true },
  { key: "to_col", header: "ไปคอลัมน์", align: "center", widthClass: "w-20", mono: true },
]

export default function FNR130CPage() {
  return (
    <SetupReportView
      title="รายงานบรรทัดรายงานยอดรวม"
      subtitle="แสดงสูตรคำนวณช่วงบรรทัดยอดรวมของรายงานการเงิน"
      endpoint="/api/v1/finance/setup/reports/fnr130"
      exportName="รายงานบรรทัดรายงานยอดรวม"
      columns={COLUMNS}
      showReportFilter={true}
    />
  )
}
