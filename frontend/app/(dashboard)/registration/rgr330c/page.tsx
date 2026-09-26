"use client"

import {
  RegistrationReportView,
  RegistrationReportColumn,
  RegistrationFilterOption,
} from "../components/RegistrationReportView"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขที่อ้างอิง", key: "ref_invoice_no", width: "130px", align: "center" },
  { header: "วันที่รับเงิน", key: "receipt_date", width: "95px", align: "center", format: "date" },
  { header: "วิธีชำระ", key: "payment_type_name", width: "90px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "70px", align: "center" },
  { header: "เลขที่เช็ค", key: "cheque_no", width: "100px", align: "center" },
  { header: "แผนก", key: "department", width: "60px", align: "center" },
  { header: "ยอดเงิน (บาท)", key: "amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "95px", align: "center", format: "badge" },
]

const FILTER_OPTIONS: RegistrationFilterOption[] = [
  {
    label: "วิธีชำระ",
    key: "payment_type",
    options: [
      { label: "ทั้งหมด", value: "ALL" },
      { label: "เงินสด (L)", value: "L" },
      { label: "เช็ค (C)", value: "C" },
      { label: "โอนเงิน (T)", value: "T" },
    ],
  },
]

export default function RGR330CPage() {
  return (
    <RegistrationReportView
      programCode="RGR330C"
      programTitle="รายงาน เคลื่อนไหวจดทะเบียน"
      as400Source="ISZLIB/REGSRC/RGR330"
      endpoint="/api/v1/registration/reports/movements"
      columns={COLUMNS}
      filterOptions={FILTER_OPTIONS}
      amountKey="amount"
      sortKey="customer_code"
    />
  )
}
