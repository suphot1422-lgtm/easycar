"use client"

import {
  ArReportView,
  ArReportColumn,
} from "../components/ArReportView"

const COLUMNS: ArReportColumn[] = [
  { header: "รหัสลูกหนี้", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกหนี้", key: "customer_name" },
  { header: "จำนวนใบ", key: "invoice_count", width: "85px", align: "center" },
  { header: "ยังไม่ถึงกำหนด", key: "not_yet_due", width: "130px", align: "right", format: "currency" },
  { header: "เกินกำหนด 1-30 วัน", key: "overdue_1_30", width: "135px", align: "right", format: "currency" },
  { header: "เกินกำหนด 31-60 วัน", key: "overdue_31_60", width: "135px", align: "right", format: "currency" },
  { header: "เกินกำหนด 61-90 วัน", key: "overdue_61_90", width: "135px", align: "right", format: "currency" },
  { header: "เกินกำหนด > 90 วัน", key: "overdue_over_90", width: "135px", align: "right", format: "currency" },
  { header: "รวมหนี้คงค้าง", key: "total_balance", width: "140px", align: "right", format: "currency" },
]

export default function ARR330CPage() {
  return (
    <ArReportView
      programCode="ARR330C"
      programTitle="รายงานวิเคราะห์อายุลูกหนี้"
      as400Source="ISZLIB/ARSRC/ARR330"
      endpoint="/api/v1/ar/reports/aging-summary"
      columns={COLUMNS}
      amountKey="total_balance"
      sortKey="customer_code"
    />
  )
}
