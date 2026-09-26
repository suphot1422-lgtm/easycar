"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "รหัสบัญชี (Account Code)", key: "full_account_code", width: "160px", align: "left" },
  { header: "หมวด", key: "acc_grp", width: "60px", align: "center" },
  { header: "หมวดย่อย", key: "acc_subgrp", width: "70px", align: "center" },
  { header: "ประเภท", key: "acc_type_code", width: "65px", align: "center" },
  { header: "ลำดับ", key: "acc_running", width: "65px", align: "center" },
  { header: "ชื่อบัญชีภาษาไทย", key: "thai_name", align: "left" },
  { header: "ชื่อบัญชีภาษาอังกฤษ", key: "eng_name", align: "left" },
  { header: "ประเภท", key: "account_type", width: "80px", align: "center", format: "badge" },
]

export default function GLR130Page() {
  return (
    <GLReportView
      programCode="GLR130"
      programTitle="รายงานผังบัญชีแยกประเภท (Listing Account Code Master File Run Book)"
      as400Source="ISZLIB/GLSRC (GLR130PT / GSKAC1)"
      endpoint="/api/v1/gl/accounts"
      columns={columns}
      sortKey="full_account_code"
      showCompanySelector={true}
    />
  )
}
