"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "Prefix กลุ่มแผนก", key: "prefix_code", width: "120px", align: "center", format: "badge" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "150px", align: "left" },
  { header: "ชื่อบัญชี", key: "account_name", align: "left" },
  { header: "ประเภท", key: "account_type", width: "70px", align: "center", format: "badge" },
  { header: "ยอดยกมา (B/F)", key: "brought_forward", width: "160px", align: "right", format: "currency" },
  { header: "ยอดประจำงวด", key: "period_movement", width: "160px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือยกไป", key: "balance_amount", width: "170px", align: "right", format: "currency" },
]

export default function GLR350Page() {
  return (
    <GLReportView
      programCode="GLR350"
      programTitle="รายงานงบทดลองตามกลุ่มแผนก (Trial Balance By Company Prefix Group)"
      as400Source="ISZLIB/GLSRC (GLR350PT / GSKTYY)"
      endpoint="/api/v1/gl/trial-balance"
      columns={columns}
      sortKey="prefix_code"
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="balance_amount"
    />
  )
}
