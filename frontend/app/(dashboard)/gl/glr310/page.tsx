"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "160px", align: "left" },
  { header: "ชื่อบัญชี", key: "account_name", align: "left" },
  { header: "ประเภท", key: "doc_code", width: "70px", align: "center", format: "badge" },
  { header: "เลขที่เอกสาร", key: "doc_no", width: "110px", align: "center" },
  { header: "วันที่", key: "doc_date_formatted", width: "95px", align: "center" },
  { header: "คำอธิบายรายการ (Narration)", key: "narration", align: "left" },
  { header: "Dr/Cr", key: "debit_credit", width: "65px", align: "center", format: "debit_credit" },
  { header: "จำนวนเงิน", key: "amount", width: "140px", align: "right", format: "currency" },
]

export default function GLR310Page() {
  return (
    <GLReportView
      programCode="GLR310"
      programTitle="รายงานสมุดรายวันทั่วไปตามรหัสบัญชี (Listing Monthly G/L By Account Code & Prefix)"
      as400Source="ISZLIB/GLSRC (GLR310PT / GSKGMM)"
      endpoint="/api/v1/gl/journals"
      columns={columns}
      sortKey="account_code"
      amountKey="amount"
    />
  )
}
