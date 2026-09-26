"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "รหัสรูปแบบ", key: "report_code", width: "100px", align: "center", format: "badge" },
  { header: "ชื่อรูปแบบรายงาน", key: "report_name" },
  { header: "รหัส Layout", key: "layout_code", width: "120px", align: "center", format: "badge" },
  { header: "สถานะ", key: "status", width: "100px", align: "center", format: "status" },
]

export default function FNR210CPage() {
  return (
    <FnReportView
      programCode="FNR210C"
      programTitle="รายงานรูปแบบรายงานที่ต้องการคำนวณ (Report Selected Financial Reports for Calculation)"
      as400Source="ISZLIB/GLSRC (FNR210 / FNR210P)"
      endpoint="/api/v1/finance/setup/reports"
      columns={COLUMNS}
      showReportSelector={false}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="report_code"
    />
  )
}
