"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "ประเภท", key: "doc_code", width: "70px", align: "center", format: "badge" },
  { header: "เลขที่ใบสำคัญ", key: "doc_no", width: "110px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date_formatted", width: "100px", align: "center" },
  { header: "Batch", key: "batch_no", width: "80px", align: "center" },
  { header: "Prefix", key: "prefix_code", width: "80px", align: "center", format: "badge" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "150px", align: "left" },
  { header: "ชื่อบัญชี / คำอธิบายรายการ", key: "narration", align: "left" },
  { header: "Dr/Cr", key: "debit_credit", width: "65px", align: "center", format: "debit_credit" },
  { header: "จำนวนเงิน", key: "amount", width: "140px", align: "right", format: "currency" },
  { header: "ผู้บันทึก", key: "user_id", width: "90px", align: "center" },
]

export default function GLR210Page() {
  return (
    <GLReportView
      programCode="GLR210"
      programTitle="รายงานตรวจสอบรายการรายวันประจำวัน (Listing Daily G/L Transaction For Auditing)"
      as400Source="ISZLIB/GLSRC (GLR210PT / GSKGT1)"
      endpoint="/api/v1/gl/daily-transactions"
      columns={columns}
      sortKey="doc_no"
      amountKey="amount"
    />
  )
}
