"use client"

import { AssetReportView, AssetReportColumn } from "../components/AssetReportView"

const COLUMNS: AssetReportColumn[] = [
  { header: "รหัสทรัพย์สิน", key: "asset_code", width: "130px" },
  { header: "ชื่อทรัพย์สิน / รายการ", key: "asset_name" },
  { header: "วันที่ขาย", key: "sale_date", width: "95px", align: "center" },
  { header: "ราคาทุน", key: "cost", width: "120px", align: "right", format: "currency" },
  { header: "ค่าเสื่อมสะสม", key: "acc_dep", width: "120px", align: "right", format: "currency" },
  { header: "มูลค่าสุทธิ (NBV)", key: "book_value", width: "120px", align: "right", format: "currency" },
  { header: "ราคาที่ขายได้", key: "sale_price", width: "120px", align: "right", format: "currency" },
  { header: "กำไร / (ขาดทุน)", key: "gain_loss", width: "130px", align: "right", format: "currency" },
  { header: "ผลการจำหน่าย", key: "gain_loss_type", width: "130px", align: "center", format: "badge" },
]

export default function GLR560CPage() {
  return (
    <AssetReportView
      programCode="GLR560C"
      programTitle="รายงานผลกำไร/ขาดทุน การขายทรัพย์สิน (GLR560 Gain/Loss on Asset Sale)"
      as400Source="ISZLIB/GLSRC (GLR560)"
      endpoint="/api/v1/assets/reports/gain-loss"
      columns={COLUMNS}
      showCompanySelector={true}
      showGroupSelector={false}
      amountKey="sale_price"
      sortKey="asset_code"
    />
  )
}
