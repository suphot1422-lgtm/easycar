"use client"

import { AssetReportView, AssetReportColumn } from "../components/AssetReportView"

const COLUMNS: AssetReportColumn[] = [
  { header: "รหัสทรัพย์สิน", key: "asset_code", width: "120px" },
  { header: "ชื่อทรัพย์สิน", key: "asset_name", width: "160px" },
  { header: "ราคาทุน", key: "cost", width: "110px", align: "right", format: "currency" },
  { header: "ม.ค. (01)", key: "m01", width: "85px", align: "right", format: "currency" },
  { header: "ก.พ. (02)", key: "m02", width: "85px", align: "right", format: "currency" },
  { header: "มี.ค. (03)", key: "m03", width: "85px", align: "right", format: "currency" },
  { header: "เม.ย. (04)", key: "m04", width: "85px", align: "right", format: "currency" },
  { header: "พ.ค. (05)", key: "m05", width: "85px", align: "right", format: "currency" },
  { header: "มิ.ย. (06)", key: "m06", width: "85px", align: "right", format: "currency" },
  { header: "ก.ค. (07)", key: "m07", width: "85px", align: "right", format: "currency" },
  { header: "ส.ค. (08)", key: "m08", width: "85px", align: "right", format: "currency" },
  { header: "ก.ย. (09)", key: "m09", width: "85px", align: "right", format: "currency" },
  { header: "ต.ค. (10)", key: "m10", width: "85px", align: "right", format: "currency" },
  { header: "พ.ย. (11)", key: "m11", width: "85px", align: "right", format: "currency" },
  { header: "ธ.ค. (12)", key: "m12", width: "85px", align: "right", format: "currency" },
  { header: "รวมค่าเสื่อม", key: "total_depreciation", width: "110px", align: "right", format: "currency" },
]

export default function GLR510CPage() {
  return (
    <AssetReportView
      programCode="GLR510C"
      programTitle="รายละเอียดค่าเสื่อมสะสมรายเดือน 12 งวด (GLR510 Detail Depreciation Schedule)"
      as400Source="ISZLIB/GLSRC (GLR510)"
      endpoint="/api/v1/assets/reports/depreciation-detail"
      columns={COLUMNS}
      showCompanySelector={true}
      showGroupSelector={true}
      amountKey="cost"
      sortKey="asset_code"
    />
  )
}
