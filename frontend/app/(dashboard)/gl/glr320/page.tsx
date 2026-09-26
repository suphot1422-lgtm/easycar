"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "ประเภท", key: "doc_code", width: "70px", align: "center", format: "badge" },
  { header: "เลขที่เอกสาร", key: "doc_no", width: "110px", align: "center" },
  { header: "ลำดับ", key: "seq_no", width: "60px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date_formatted", width: "95px", align: "center" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "150px", align: "left" },
  { header: "ชื่อบัญชี / คำอธิบาย", key: "account_name", align: "left" },
  { header: "คำอธิบายรายการ (Narration)", key: "narration", align: "left" },
  { header: "Dr/Cr", key: "debit_credit", width: "65px", align: "center", format: "debit_credit" },
  { header: "จำนวนเงิน", key: "amount", width: "140px", align: "right", format: "currency" },
]

export default function GLR320Page() {
  return (
    <GLReportView
      programCode="GLR320"
      programTitle="รายงานสมุดรายวันทั่วไปตามเลขที่เอกสาร (Listing Monthly G/L By Document Code & No.)"
      as400Source="ISZLIB/GLSRC (GLR320PT / GSKGMM)"
      endpoint="/api/v1/gl/journals"
      columns={columns}
      sortKey="doc_no"
      amountKey="amount"
    />
  )
}
