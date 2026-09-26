"use client"

import {
  ArReportView,
  ArReportColumn,
} from "../components/ArReportView"

const COLUMNS: ArReportColumn[] = [
  { header: "รหัสลูกหนี้", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกหนี้", key: "customer_name" },
  { header: "แผนก", key: "dept_code", width: "70px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "100px", align: "center", format: "date" },
  { header: "รหัสเอกสาร", key: "doc_code", width: "80px", align: "center" },
  { header: "เลขที่เอกสาร", key: "doc_no", width: "140px", align: "center" },
  { header: "วันครบกำหนด", key: "due_date", width: "100px", align: "center", format: "date" },
  { header: "เดบิต (ตั้งหนี้)", key: "dr_amount", width: "125px", align: "right", format: "currency" },
  { header: "เครดิต (รับชำระ)", key: "cr_amount", width: "125px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือ", key: "balance_amount", width: "130px", align: "right", format: "currency" },
  { header: "คำอธิบายรายการ", key: "narration", width: "160px" },
]

export default function ARR350CPage() {
  return (
    <ArReportView
      programCode="ARR350C"
      programTitle="รายงานความเคลื่อนไหวลูกหนี้"
      as400Source="ISZLIB/ARSRC/ARR350"
      endpoint="/api/v1/ar/reports/movements"
      columns={COLUMNS}
      amountKey="balance_amount"
      sortKey="customer_code"
    />
  )
}
