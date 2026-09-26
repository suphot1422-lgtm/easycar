"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "ลำดับบรรทัด", key: "line_no", width: "100px", align: "center" },
  { header: "ข้อความ/ชื่อรายการบนงบการเงิน", key: "line_desc" },
  { header: "ประเภทหัวข้อ", key: "is_header", width: "120px", align: "center", format: "badge" },
  { header: "บรรทัดยอดรวม", key: "is_summary", width: "120px", align: "center", format: "badge" },
  { header: "สูตรคำนวณ", key: "formula", width: "130px", align: "center" },
]

export default function FNR110CPage() {
  return (
    <FnReportView
      programCode="FNR110C"
      programTitle="รายงานข้อความหน้ารูปแบบรายงาน (Report Financial Report Formats & Lines)"
      as400Source="ISZLIB/GLSRC (FNR110 / GSKR11)"
      endpoint="/api/v1/finance/setup/lines"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="line_no"
    />
  )
}
