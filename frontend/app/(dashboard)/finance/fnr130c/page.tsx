"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "ลำดับบรรทัด", key: "line_no", width: "100px", align: "center" },
  { header: "จากบรรทัด", key: "start_line", width: "130px", align: "center" },
  { header: "ถึงบรรทัด", key: "end_line", width: "130px", align: "center" },
  { header: "เครื่องหมาย", key: "operation", width: "120px", align: "center", format: "badge" },
  { header: "คำอธิบายสูตรยอดรวม", key: "desc" },
]

export default function FNR130CPage() {
  return (
    <FnReportView
      programCode="FNR130C"
      programTitle="รายงานบรรทัดรายงานยอดรวม (Report Subtotal Formulas)"
      as400Source="ISZLIB/GLSRC (FNR130 / GSKRM3)"
      endpoint="/api/v1/finance/setup/formulas"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="line_no"
    />
  )
}
