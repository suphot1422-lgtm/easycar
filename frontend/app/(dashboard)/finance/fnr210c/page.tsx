"use client"

import { SetupReportView, SetupReportCol } from "../components/SetupReportView"

const COLUMNS: SetupReportCol[] = [
  { key: "company_code", header: "บริษัท", align: "center", widthClass: "w-16", mono: true },
  { key: "company_name", header: "ชื่อบริษัท", widthClass: "w-48" },
  { key: "prefix_formatted", header: "รหัสหน่วยงาน", align: "center", widthClass: "w-24", mono: true },
  { key: "prefix_name_th", header: "ชื่อหน่วยงาน (ไทย)", widthClass: "w-36" },
  { key: "report_code", header: "รหัสรายงาน", align: "center", widthClass: "w-20", mono: true },
  { key: "report_name_th", header: "ชื่อรายงาน (ไทย)" },
  { key: "report_name_en", header: "ชื่อรายงาน (อังกฤษ)", widthClass: "w-44", mono: true },
  { key: "need_calc", header: "ต้องการคำนวณ", align: "center", widthClass: "w-24", mono: true },
  { key: "status", header: "สถานะ", align: "center", widthClass: "w-16", mono: true },
]

export default function FNR210CPage() {
  return (
    <SetupReportView
      title="รายงานรูปแบบรายงานที่ต้องการคำนวณ"
      subtitle="แสดงรายการบริษัท หน่วยงาน และรูปแบบรายงานที่เลือกสำหรับประมวลผลงบการเงิน"
      endpoint="/api/v1/finance/reports/fnr210"
      exportName="รายงานรูปแบบรายงานที่ต้องการคำนวณ"
      columns={COLUMNS}
      showReportFilter={false}
      showCompanyFilter={true}
    />
  )
}
