"use client"

import { AssetReportView, AssetReportColumn } from "../components/AssetReportView"

const COLUMNS: AssetReportColumn[] = [
  { header: "รหัสทรัพย์สิน", key: "asset_code", width: "130px" },
  { header: "ชื่อทรัพย์สิน / รายการ", key: "asset_name" },
  { header: "หมวด", key: "group_name", width: "180px" },
  { header: "สาขา", key: "branch_code", width: "70px", align: "center" },
  { header: "แผนก", key: "dept_code", width: "70px", align: "center" },
  { header: "บาร์โค้ด", key: "barcode", width: "160px", className: "font-mono text-[11px]" },
  { header: "วันที่ได้มา", key: "start_date", width: "90px", align: "center" },
  { header: "ราคาทุน (Baht)", key: "cost", width: "130px", align: "right", format: "currency" },
  { header: "ค่าเสื่อมสะสม", key: "accumulated_depreciation", width: "130px", align: "right", format: "currency" },
  { header: "มูลค่าสุทธิ (NBV)", key: "net_book_value", width: "130px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "90px", align: "center", format: "status" },
]

export default function GLR530CPage() {
  return (
    <AssetReportView
      programCode="GLR530C"
      programTitle="ทะเบียนทรัพย์สิน (Fixed Asset Register - GLR530)"
      as400Source="ISZLIB/GLSRC (GLR530)"
      endpoint="/api/v1/assets/reports/register"
      columns={COLUMNS}
      showCompanySelector={true}
      showGroupSelector={true}
      amountKey="cost"
      sortKey="asset_code"
    />
  )
}
