"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "รหัสรูปแบบ", key: "report_code", width: "100px", align: "center", format: "badge" },
  { header: "ชื่อรูปแบบรายงานทางการเงิน", key: "report_name" },
  { header: "รหัส Layout เริ่มต้น", key: "layout_code", width: "130px", align: "center", format: "badge" },
  { header: "สถานะการคำนวณ", key: "status", width: "120px", align: "center", format: "status" },
]

export default function FNM210CPage() {
  return (
    <FnReportView
      programCode="FNM210C"
      programTitle="กำหนดรูปแบบรายงานที่ต้องการคำนวณ (Select Financial Reports For Calculation)"
      as400Source="ISZLIB/GLSRC (FNM210)"
      endpoint="/api/v1/finance/setup/reports"
      columns={COLUMNS}
      showReportSelector={false}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="report_code"
    />
  )
}
