"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "รหัสหมวด", key: "code_id", width: "90px", align: "center", format: "badge" },
  { header: "รหัสย่อย", key: "code_no", width: "110px", align: "left" },
  { header: "คำอธิบายภาษาไทย", key: "thai_name", align: "left" },
  { header: "คำอธิบายภาษาอังกฤษ", key: "eng_name", align: "left" },
  { header: "ชื่อย่อ", key: "short_name", width: "120px", align: "left" },
  { header: "สถานะ", key: "status", width: "80px", align: "center", format: "status" },
]

export default function GLR110Page() {
  return (
    <GLReportView
      programCode="GLR110"
      programTitle="รายงานข้อมูลรหัสหลักของระบบ"
      endpoint="/api/v1/gl/codes"
      columns={columns}
      sortKey="code_id"
      showCompanySelector={false}
    />
  )
}
