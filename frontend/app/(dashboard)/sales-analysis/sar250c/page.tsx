"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสตัวแทน/ฝ่ายขาย", key: "salesman_code", width: "130px", align: "center" },
  { header: "ชื่อตัวแทนจำหน่าย / ฝ่ายขาย", key: "salesman_name" },
  { header: "จำนวนบิล", key: "deal_count", width: "100px", align: "center", format: "number" },
  { header: "จำนวนคัน", key: "total_units", width: "100px", align: "center", format: "number" },
  { header: "ยอดขายเฉลี่ยต่อบิล", key: "avg_deal_size", width: "150px", align: "right", format: "currency" },
  { header: "ยอดขายรวม", key: "total_revenue", width: "160px", align: "right", format: "currency" },
  { header: "สัดส่วน (%)", key: "contribution_pct", width: "100px", align: "center", format: "percent" },
]

export default function SAR250CPage() {
  return (
    <SalReportView
      programCode="SAR250C"
      programTitle="รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย"
      as400Source="ISZLIB/SALSRC/SAR250"
      endpoint="/api/v1/sal/reports/by-dealer"
      columns={COLUMNS}
      amountKey="total_revenue"
      sortKey="salesman_code"
    />
  )
}
