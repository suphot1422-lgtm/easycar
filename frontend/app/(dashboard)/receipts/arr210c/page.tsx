"use client"

import { ReceiptsReportView, ReceiptReportColumn, ReceiptFilterOption } from "../components/ReceiptsReportView"

const COLUMNS: ReceiptReportColumn[] = [
  { header: "เลขที่ใบวางบิล", key: "billing_no", width: "120px", align: "center" },
  { header: "รหัสเอกสาร", key: "doc_code", width: "80px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ใบกำกับภาษีอ้างอิง", key: "ref_invoice_no", width: "140px", align: "center" },
  { header: "วันที่วางบิล", key: "billing_date", width: "100px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "100px", align: "center", format: "date" },
  { header: "แผนก", key: "department_name", width: "140px", align: "center" },
  { header: "จำนวนเงิน (บาท)", key: "amount", width: "130px", align: "right", format: "currency" },
]

const FILTER_OPTIONS: ReceiptFilterOption[] = [
  {
    label: "แผนก",
    key: "department",
    options: [
      { label: "ทั้งหมด (All Departments)", value: "ALL" },
      { label: "01 — รถยนต์ (Vehicles)", value: "01" },
      { label: "02 — อะไหล่ (Parts)", value: "02" },
      { label: "03 — บริการรถเล็ก (Service)", value: "03" },
    ],
  },
  {
    label: "ภาษา",
    key: "report_type",
    options: [
      { label: "1 — ไทย (Thai)", value: "1" },
      { label: "2 — อังกฤษ (English)", value: "2" },
      { label: "3 — ทั้งสองภาษา (Both)", value: "3" },
    ],
  },
]

export default function ARR210CPage() {
  return (
    <ReceiptsReportView
      programCode="ARR210C"
      programTitle="รายงานตรวจสอบใบวางบิลประจำวัน"
      as400Source="ISZLIB/ARSRC/ARR210"
      endpoint="/api/v1/receipts/reports/daily-billing"
      columns={COLUMNS}
      filterOptions={FILTER_OPTIONS}
      defaultFilters={{ report_type: "1" }}
      amountKey="amount"
      sortKey="customer_code"
    />
  )
}
