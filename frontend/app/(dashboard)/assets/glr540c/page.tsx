"use client"

import { AssetReportView, AssetReportColumn } from "../components/AssetReportView"

const COLUMNS: AssetReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "130px", align: "center", className: "font-mono font-bold text-slate-800 dark:text-slate-200" },
  { header: "วันที่", key: "date", width: "90px", align: "center" },
  { header: "รหัสทรัพย์สิน", key: "asset_code", width: "130px" },
  { header: "ชื่อทรัพย์สิน", key: "asset_name" },
  { header: "ประเภทเคลื่อนไหว", key: "movement_type", width: "130px", align: "center", format: "badge" },
  { header: "สถานที่เดิม", key: "from_location", width: "140px" },
  { header: "สถานที่ปลายทาง", key: "to_location", width: "140px" },
  { header: "ราคาทุน", key: "cost", width: "120px", align: "right", format: "currency" },
  { header: "มูลค่าสุทธิ (NBV)", key: "book_value", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "80px", align: "center", format: "status" },
]

export default function GLR540CPage() {
  return (
    <AssetReportView
      programCode="GLR540C"
      programTitle="รายงานประเภทเคลื่อนไหวทรัพย์สิน (GLR540 Asset Movement Analysis)"
      as400Source="ISZLIB/GLSRC (GLR540)"
      endpoint="/api/v1/assets/reports/movements"
      columns={COLUMNS}
      showCompanySelector={true}
      showGroupSelector={false}
      amountKey="cost"
      sortKey="doc_no"
    />
  )
}
