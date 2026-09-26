"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "Prefix Code", key: "prefix_code", width: "90px", align: "center", format: "badge" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "150px", align: "left" },
  { header: "ชื่อบัญชี (Account Name)", key: "account_name", align: "left" },
  { header: "ประเภท", key: "account_type", width: "70px", align: "center", format: "badge" },
  { header: "ยอดยกมา (B/F)", key: "brought_forward", width: "160px", align: "right", format: "currency" },
  { header: "เคลื่อนไหวในงวด", key: "period_movement", width: "160px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือสุทธิ", key: "balance_amount", width: "170px", align: "right", format: "currency" },
]

export default function GLR330Page() {
  return (
    <GLReportView
      programCode="GLR330"
      programTitle="รายงานงบทดลองแยกตามรหัสแผนกและรหัสบัญชี (Trial Balance By Prefix & Account Code)"
      as400Source="ISZLIB/GLSRC (GLR330PT / GSKTYY)"
      endpoint="/api/v1/gl/trial-balance"
      columns={columns}
      sortKey="prefix_code"
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="balance_amount"
    />
  )
}
