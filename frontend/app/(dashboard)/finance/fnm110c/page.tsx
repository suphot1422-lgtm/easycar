"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "ลำดับบรรทัด", key: "line_no", width: "100px", align: "center" },
  { header: "ข้อความ/ชื่อรายการบนงบการเงิน", key: "line_desc" },
  { header: "ประเภทบรรทัด", key: "is_header", width: "130px", align: "center", format: "badge" },
  { header: "ยอดรวม", key: "is_summary", width: "100px", align: "center", format: "badge" },
  { header: "สูตรคำนวณ", key: "formula", width: "120px", align: "center" },
]

export default function FNM110CPage() {
  return (
    <FnReportView
      programCode="FNM110C"
      programTitle="บันทึกข้อความหน้ารูปแบบรายงาน (Maintain Financial Report Line Descriptions)"
      as400Source="ISZLIB/GLSRC (FNM110 / GSKR11)"
      endpoint="/api/v1/finance/setup/lines"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="line_no"
    />
  )
}
