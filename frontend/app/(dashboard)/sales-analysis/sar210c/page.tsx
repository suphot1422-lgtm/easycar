"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "จำนวนบิล", key: "deal_count", width: "90px", align: "center", format: "number" },
  { header: "จำนวนคัน", key: "total_qty", width: "90px", align: "center", format: "number" },
  { header: "ยอดขายเดือนนี้ (M.T.D.)", key: "mtd_amount", width: "160px", align: "right", format: "currency" },
  { header: "ยอดขายสะสมทั้งปี (Y.T.D.)", key: "ytd_amount", width: "170px", align: "right", format: "currency" },
  { header: "สัดส่วน (%)", key: "contribution_pct", width: "100px", align: "center", format: "percent" },
]

export default function SAR210CPage() {
  return (
    <SalReportView
      programCode="SAR210C"
      programTitle="รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า"
      as400Source="ISZLIB/SALSRC/SAR210"
      endpoint="/api/v1/sal/reports/by-customer"
      columns={COLUMNS}
      amountKey="ytd_amount"
      sortKey="customer_code"
    />
  )
}
