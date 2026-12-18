"use client"

import { SetupReportView, SetupReportCol } from "../components/SetupReportView"

const COLUMNS: SetupReportCol[] = [
  { key: "line_no", header: "บรรทัด", align: "center", widthClass: "w-16", mono: true },
  { key: "eng_name", header: "ข้อความ (อังกฤษ)", widthClass: "w-44", mono: true },
  { key: "thai_name", header: "ข้อความ (ไทย)" },
  { key: "ref_line", header: "อ้างอิง", align: "center", widthClass: "w-16", mono: true },
  { key: "val_type", header: "แสดงยอด", align: "center", widthClass: "w-16", mono: true },
  { key: "print_level", header: "ย่อหน้า", align: "center", widthClass: "w-16", mono: true },
  { key: "underline", header: "เส้นใต้", align: "center", widthClass: "w-16", mono: true },
  { key: "amt_sign", header: "ยอดลบ", align: "center", widthClass: "w-16", mono: true },
  { key: "fm1", header: "สูตร 1", align: "center", widthClass: "w-14", mono: true },
  { key: "fm2", header: "สูตร 2", align: "center", widthClass: "w-14", mono: true },
]

export default function FNR110CPage() {
  return (
    <SetupReportView
      title="รายงานข้อความหน้ารูปแบบรายงาน"
      subtitle="แสดงรายละเอียดบรรทัดข้อความและรูปแบบการพิมพ์ของรายงานการเงิน"
      endpoint="/api/v1/finance/setup/reports/fnr110"
      exportName="รายงานข้อความหน้ารูปแบบรายงาน"
      columns={COLUMNS}
      showReportFilter={true}
    />
  )
}
