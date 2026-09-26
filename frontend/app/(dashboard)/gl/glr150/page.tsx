"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "160px", align: "left" },
  { header: "ชื่อบัญชี (Account Name)", key: "account_name", align: "left" },
  { header: "Prefix", key: "prefix_code", width: "80px", align: "center", format: "badge" },
  { header: "ประเภท", key: "account_type", width: "80px", align: "center", format: "badge" },
  { header: "ยอดยกมาต้นปี (Brought Forward)", key: "brought_forward", width: "180px", align: "right", format: "currency" },
  { header: "เคลื่อนไหวสะสม", key: "period_movement", width: "160px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือสุทธิ", key: "balance_amount", width: "180px", align: "right", format: "currency" },
]

export default function GLR150Page() {
  return (
    <GLReportView
      programCode="GLR150"
      programTitle="รายงานยอดยกมาในงบทดลอง (Listing Balance Forward In Trial Balance)"
      as400Source="ISZLIB/GLSRC (GLR150PT / GSKTYY)"
      endpoint="/api/v1/gl/trial-balance"
      columns={columns}
      sortKey="account_code"
      showCompanySelector={true}
      amountKey="brought_forward"
    />
  )
}
