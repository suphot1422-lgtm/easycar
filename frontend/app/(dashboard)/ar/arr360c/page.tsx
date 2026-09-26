"use client"

import {
  ArReportView,
  ArReportColumn,
} from "../components/ArReportView"

const COLUMNS: ArReportColumn[] = [
  { header: "รหัสลูกหนี้", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกหนี้", key: "customer_name" },
  { header: "จำนวนบิล", key: "invoice_count", width: "85px", align: "center" },
  { header: "ยอดยกมา", key: "bf_balance", width: "120px", align: "right", format: "currency" },
  { header: "ยอดตั้งหนี้", key: "mtd_invoices", width: "130px", align: "right", format: "currency" },
  { header: "ยอดรับชำระ", key: "mtd_receipts", width: "130px", align: "right", format: "currency" },
  { header: "ยอดคงค้างสุทธิ", key: "net_balance", width: "140px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "110px", align: "center", format: "status" },
]

export default function ARR360CPage() {
  return (
    <ArReportView
      programCode="ARR360C"
      programTitle="รายงานสรุปความเคลื่อนไหวลูกหนี้"
      as400Source="ISZLIB/ARSRC/ARR360"
      endpoint="/api/v1/ar/reports/summary-control"
      columns={COLUMNS}
      amountKey="net_balance"
      sortKey="customer_code"
    />
  )
}
