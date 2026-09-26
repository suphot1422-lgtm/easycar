"use client"

import {
  RedPlatesReportView,
  RedPlateReportColumn,
} from "../components/RedPlatesReportView"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "105px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "105px", align: "center", format: "date" },
  { header: "ประเภทรายการ", key: "trans_type_name", width: "160px", align: "center", format: "badge" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "จำนวนเงิน", key: "amount", width: "125px", align: "right", format: "currency" },
  { header: "วิธีชำระ", key: "payment_type", width: "90px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "90px", align: "center" },
  { header: "สถานะ", key: "status", width: "120px", align: "center", format: "badge" },
]

export default function RPR350CPage() {
  return (
    <RedPlatesReportView
      programCode="RPR350C"
      programTitle="รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง"
      as400Source="ISZLIB/REDSRC/RPR350"
      endpoint="/api/v1/red-plates/reports/movements"
      columns={COLUMNS}
      amountKey="amount"
      sortKey="doc_no"
    />
  )
}
