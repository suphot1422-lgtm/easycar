"use client"

import { GLReportView, GLReportColumn } from "../components/GLReportView"

const columns: GLReportColumn[] = [
  { header: "ปี/งวด", key: "period", width: "60px", align: "center" },
  { header: "ประเภท", key: "doc_code", width: "70px", align: "center", format: "badge" },
  { header: "เลขที่เอกสาร", key: "doc_no", width: "110px", align: "center" },
  { header: "ลำดับ", key: "seq_no", width: "55px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date_formatted", width: "95px", align: "center" },
  { header: "Prefix", key: "prefix_code", width: "70px", align: "center", format: "badge" },
  { header: "รหัสบัญชี (Account Code)", key: "account_code", width: "150px", align: "left" },
  { header: "คำอธิบายรายการ (Narration)", key: "narration", align: "left" },
  { header: "Dr/Cr", key: "debit_credit", width: "65px", align: "center", format: "debit_credit" },
  { header: "จำนวนเงิน", key: "amount", width: "140px", align: "right", format: "currency" },
  { header: "เอกสารอ้างอิง", key: "ref_voucher", width: "100px", align: "center" },
]

export default function GLR410Page() {
  return (
    <GLReportView
      programCode="GLR410"
      programTitle="รายงานประวัติบัญชีแยกประเภทจาก Master (Listing General Ledger From G/L Master)"
      as400Source="ISZLIB/GLSRC (GLR410PT / GSKGT2)"
      endpoint="/api/v1/gl/historical-ledger"
      columns={columns}
      sortKey="doc_no"
      amountKey="amount"
    />
  )
}
