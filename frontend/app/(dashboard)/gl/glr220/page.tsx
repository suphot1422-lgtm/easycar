"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "Batch No.", key: "batch_no", width: "90px", align: "center" },
  { header: "ประเภท", key: "doc_code", width: "70px", align: "center", format: "badge" },
  { header: "เลขที่ใบสำคัญ", key: "doc_no", width: "110px", align: "center" },
  { header: "ลำดับ", key: "seq_no", width: "60px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date_formatted", width: "100px", align: "center" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "150px", align: "left" },
  { header: "คำอธิบายรายการ (Narration)", key: "narration", align: "left" },
  { header: "Dr/Cr", key: "debit_credit", width: "65px", align: "center", format: "debit_credit" },
  { header: "จำนวนเงิน", key: "amount", width: "140px", align: "right", format: "currency" },
]

export default function GLR220Page() {
  return (
    <GLReportView
      programCode="GLR220"
      programTitle="รายงานรายการรายวันเรียงตาม Batch No. (Listing Daily G/L By Batch No.)"
      as400Source="ISZLIB/GLSRC (GLR220PT / GSKGT1)"
      endpoint="/api/v1/gl/daily-transactions"
      columns={columns}
      sortKey="batch_no"
      amountKey="amount"
    />
  )
}
