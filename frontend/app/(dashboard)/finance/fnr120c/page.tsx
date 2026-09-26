"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "ลำดับบรรทัด", key: "line_no", width: "100px", align: "center" },
  { header: "รหัสบัญชีเริ่มต้น", key: "start_acc", width: "160px" },
  { header: "รหัสบัญชีสิ้นสุด", key: "end_acc", width: "160px" },
  { header: "คำอธิบายกลุ่มบัญชี", key: "desc" },
]

export default function FNR120CPage() {
  return (
    <FnReportView
      programCode="FNR120C"
      programTitle="รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (Report Account Ranges Under Lines)"
      as400Source="ISZLIB/GLSRC (FNR120 / GSKRM2)"
      endpoint="/api/v1/finance/setup/accounts"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="line_no"
    />
  )
}
