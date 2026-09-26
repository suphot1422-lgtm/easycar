"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "บริษัท (Company)", key: "company_code", width: "90px", align: "center" },
  { header: "รหัสสาขา (Division)", key: "division_code", width: "90px", align: "center" },
  { header: "รหัสฝ่าย/แผนก (Dept)", key: "department_code", width: "90px", align: "center" },
  { header: "รหัสแผนกย่อย (Section)", key: "section_code", width: "90px", align: "center" },
  { header: "รหัส Prefix", key: "prefix_code", width: "100px", align: "center", format: "badge" },
  { header: "ชื่อหน่วยงาน (ภาษาไทย)", key: "thai_name", align: "left" },
  { header: "ชื่อหน่วยงาน (ภาษาอังกฤษ)", key: "eng_name", align: "left" },
]

export default function GLR120Page() {
  return (
    <GLReportView
      programCode="GLR120"
      programTitle="รายงานแผนผังองค์กรและแผนก (Listing Organization Chart Master Run Book)"
      as400Source="ISZLIB/GLSRC (GLR120PT / GSKORG)"
      endpoint="/api/v1/gl/org-chart"
      columns={columns}
      sortKey="company_code"
      showCompanySelector={true}
    />
  )
}
