"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "ลำดับบรรทัด", key: "line_no", width: "100px", align: "center" },
  { header: "เริ่มจากบรรทัด (From)", key: "start_line", width: "140px", align: "center" },
  { header: "ถึงบรรทัด (To)", key: "end_line", width: "140px", align: "center" },
  { header: "เครื่องหมายคำนวณ", key: "operation", width: "130px", align: "center", format: "badge" },
  { header: "คำอธิบายสูตรยอดรวม", key: "desc" },
]

export default function FNM130CPage() {
  return (
    <FnReportView
      programCode="FNM130C"
      programTitle="บันทึกบรรทัดรายงานยอดรวม (Maintain Subtotal & Summary Formulas)"
      as400Source="ISZLIB/GLSRC (FNM130 / GSKRM3)"
      endpoint="/api/v1/finance/setup/formulas"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="line_no"
    />
  )
}
