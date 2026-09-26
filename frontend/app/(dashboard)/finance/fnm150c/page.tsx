"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "รหัสแผนก/สาขา", key: "dept_code", width: "130px", align: "center", format: "badge" },
  { header: "ชื่อแผนก/หน่วยงาน", key: "dept_name" },
  { header: "% ปันส่วน", key: "percent", width: "120px", align: "right", format: "percent" },
  { header: "สถานะ", key: "status", width: "100px", align: "center", format: "status" },
]

export default function FNM150CPage() {
  return (
    <FnReportView
      programCode="FNM150C"
      programTitle="บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย (Maintain Revenue & Expense Allocation %)"
      as400Source="ISZLIB/GLSRC (FNM150C)"
      endpoint="/api/v1/finance/setup/allocations"
      columns={COLUMNS}
      showReportSelector={false}
      showPeriodSelector={false}
      showCompanySelector={true}
      sortKey="dept_code"
    />
  )
}
