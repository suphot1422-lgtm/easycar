"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสภาค", key: "region_code", width: "95px", align: "center" },
  { header: "ภาค", key: "region_name" },
  { header: "รหัสเขต", key: "area_code", width: "95px", align: "center" },
  { header: "จำนวนลูกค้า", key: "customer_count", width: "110px", align: "center", format: "number" },
  { header: "จำนวนบิล", key: "deal_count", width: "100px", align: "center", format: "number" },
  { header: "จำนวนคัน", key: "total_qty", width: "100px", align: "center", format: "number" },
  { header: "ยอดขายรวม", key: "total_amount", width: "160px", align: "right", format: "currency" },
  { header: "สัดส่วน (%)", key: "contribution_pct", width: "100px", align: "center", format: "percent" },
]

export default function SAR240CPage() {
  return (
    <SalReportView
      programCode="SAR240C"
      programTitle="รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่"
      as400Source="ISZLIB/SALSRC/SAR240"
      endpoint="/api/v1/sal/reports/by-area"
      columns={COLUMNS}
      amountKey="total_amount"
      sortKey="region_code"
    />
  )
}
