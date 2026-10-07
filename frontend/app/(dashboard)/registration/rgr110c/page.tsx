"use client"

import { RegistrationReportView, RegistrationReportColumn } from "../components/RegistrationReportView"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "ลำดับ", key: "record_no", width: "70px", align: "center" },
  { header: "รหัสค่าใช้จ่าย", key: "code_no", width: "100px", align: "center" },
  { header: "รหัสสินค้า/รุ่น", key: "product_code", width: "120px", align: "center" },
  { header: "ชื่อรายการค่าธรรมเนียม", key: "thai_name" },
  { header: "ค่าจดทะเบียน (ต้นทุน)", key: "expense_reg", width: "140px", align: "right", format: "currency" },
  { header: "ค่าใช้จ่ายอื่นๆ", key: "expense_other", width: "130px", align: "right", format: "currency" },
  { header: "ค่าบริการ/รายได้", key: "income_reg", width: "140px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "120px", align: "center", format: "badge" },
]

export default function RGR110CPage() {
  return (
    <RegistrationReportView
      programCode="RGR110C"
      programTitle="รายงาน รหัสเริ่มต้นของระบบทะเบียน"
      as400Source="ISZLIB/REGSRC/RGR110"
      endpoint="/api/v1/registration/rates"
      columns={COLUMNS}
      sortKey="code_no"
    />
  )
}
