"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "บริษัท", key: "company_code", width: "70px", align: "center" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "160px", align: "left" },
  { header: "ชื่อบัญชี (Account Name)", key: "account_name", align: "left" },
  { header: "ประเภท", key: "account_type", width: "70px", align: "center", format: "badge" },
  { header: "ยอดยกมา (B/F)", key: "brought_forward", width: "160px", align: "right", format: "currency" },
  { header: "เคลื่อนไหวในงวด", key: "period_movement", width: "160px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือสุทธิ", key: "balance_amount", width: "170px", align: "right", format: "currency" },
]

export default function GLR340Page() {
  return (
    <GLReportView
      programCode="GLR340"
      programTitle="รายงานงบทดลองตามบริษัทและรหัสบัญชี (Trial Balance By Company & Account Code)"
      as400Source="ISZLIB/GLSRC (GLR340PT / GSKTYY)"
      endpoint="/api/v1/gl/trial-balance"
      columns={columns}
      sortKey="account_code"
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="balance_amount"
    />
  )
}
