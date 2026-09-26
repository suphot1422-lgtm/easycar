"use client"

import {
  ArReportView,
  ArReportColumn,
} from "../components/ArReportView"

const COLUMNS: ArReportColumn[] = [
  { header: "รหัสลูกหนี้", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกหนี้", key: "customer_name" },
  { header: "เลขที่เอกสาร", key: "doc_no", width: "150px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "105px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "105px", align: "center", format: "date" },
  { header: "ระยะเวลาเกิน", key: "days_overdue", width: "110px", align: "center" },
  { header: "ช่วงอายุหนี้", key: "bucket_name", width: "140px", align: "center", format: "badge" },
  { header: "ยอดเงิน", key: "amount", width: "130px", align: "right", format: "currency" },
  { header: "หนี้คงค้าง", key: "balance_amount", width: "135px", align: "right", format: "currency" },
]

export default function ARR340CPage() {
  return (
    <ArReportView
      programCode="ARR340C"
      programTitle="รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้"
      as400Source="ISZLIB/ARSRC/ARR340"
      endpoint="/api/v1/ar/reports/aging-details"
      columns={COLUMNS}
      amountKey="balance_amount"
      sortKey="customer_code"
    />
  )
}
