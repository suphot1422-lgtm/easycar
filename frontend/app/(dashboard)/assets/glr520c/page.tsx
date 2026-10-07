"use client"

import { AssetReportView, AssetReportColumn } from "../components/AssetReportView"

const COLUMNS: AssetReportColumn[] = [
  { header: "หมวด", key: "group_code", width: "70px", align: "center" },
  { header: "ชื่อหมวดทรัพย์สิน", key: "group_name", width: "200px" },
  { header: "แผนก", key: "dept_code", width: "70px", align: "center" },
  { header: "ชื่อแผนก", key: "dept_name", width: "180px" },
  { header: "จำนวน", key: "count", width: "80px", align: "right" },
  { header: "ราคาทุนรวม (Baht)", key: "cost", width: "130px", align: "right", format: "currency" },
  { header: "ค่าเสื่อมยกมา", key: "prior_depreciation", width: "130px", align: "right", format: "currency" },
  { header: "ค่าเสื่อมงวดนี้", key: "current_depreciation", width: "130px", align: "right", format: "currency" },
  { header: "รวมค่าเสื่อมสะสม", key: "total_depreciation", width: "130px", align: "right", format: "currency" },
  { header: "มูลค่าสุทธิ (NBV)", key: "net_book_value", width: "130px", align: "right", format: "currency" },
]

export default function GLR520CPage() {
  return (
    <AssetReportView
      programCode="GLR520C"
      programTitle="รายงาน สรุปค่าเสื่อมสะสมตามหมวดและแผนก (GLR520 Summary Asset Depreciation Status)"
      as400Source="ISZLIB/GLSRC (GLR520)"
      endpoint="/api/v1/assets/reports/depreciation-summary"
      columns={COLUMNS}
      showCompanySelector={true}
      showGroupSelector={false}
      amountKey="cost"
      sortKey="group_code"
    />
  )
}
