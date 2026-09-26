"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "ลำดับบรรทัด", key: "line_no", width: "100px", align: "center" },
  { header: "รหัสบัญชีเริ่มต้น (From)", key: "start_acc", width: "160px" },
  { header: "รหัสบัญชีสิ้นสุด (To)", key: "end_acc", width: "160px" },
  { header: "คำอธิบายกลุ่มบัญชี", key: "desc" },
]

export default function FNM120CPage() {
  return (
    <FnReportView
      programCode="FNM120C"
      programTitle="บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (Maintain Account Ranges Under Report Lines)"
      as400Source="ISZLIB/GLSRC (FNM120 / GSKRM2)"
      endpoint="/api/v1/finance/setup/accounts"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={false}
      showCompanySelector={false}
      sortKey="line_no"
    />
  )
}
