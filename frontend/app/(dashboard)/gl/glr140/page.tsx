"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "160px", align: "left" },
  { header: "ชื่อบัญชี", key: "account_name", align: "left" },
  { header: "Prefix", key: "prefix_code", width: "80px", align: "center", format: "badge" },
  { header: "งบประมาณประจำงวด", key: "period_movement", width: "160px", align: "right", format: "currency" },
  { header: "งบประมาณสะสมทั้งปี", key: "balance_amount", width: "160px", align: "right", format: "currency" },
]

export default function GLR140Page() {
  return (
    <GLReportView
      programCode="GLR140"
      programTitle="รายงานงบประมาณสำหรับงบทดลอง (Listing Budget Value For Trial Balance)"
      as400Source="ISZLIB/GLSRC (GLR140PT / GSKBYY)"
      endpoint="/api/v1/gl/trial-balance"
      columns={columns}
      sortKey="account_code"
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="balance_amount"
    />
  )
}
