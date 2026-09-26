"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "รหัสบัญชี (Account Code)", key: "full_account_code", width: "160px", align: "left" },
  { header: "ชื่อบัญชี (Account Name)", key: "display_name", align: "left" },
  { header: "ชื่อภาษาอังกฤษ", key: "eng_name", align: "left" },
  { header: "ประเภทบัญชี", key: "account_type", width: "100px", align: "center", format: "badge" },
  { header: "บริษัท", key: "company_code", width: "70px", align: "center" },
  { header: "สถานะ", key: "status_type", width: "70px", align: "center", format: "badge" },
]

export default function GLR110Page() {
  return (
    <GLReportView
      programCode="GLR110"
      programTitle="รายงานรหัสตารางบัญชี (Listing Coding Table File Run Book)"
      as400Source="ISZLIB/GLSRC (GLR110PT)"
      endpoint="/api/v1/gl/accounts"
      columns={columns}
      sortKey="full_account_code"
      showCompanySelector={true}
    />
  )
}
