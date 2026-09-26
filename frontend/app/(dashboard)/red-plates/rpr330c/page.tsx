"use client"

import {
  RedPlatesReportView,
  RedPlateReportColumn,
} from "../components/RedPlatesReportView"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่ทดรอง", key: "advance_no", width: "105px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "รุ่นรถ", key: "model_code", width: "100px", align: "center" },
  { header: "ใบสั่งขาย", key: "order_no", width: "110px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "105px", align: "center", format: "date" },
  { header: "ค่าใช้จ่ายมัดจำ", key: "expense_amount", width: "125px", align: "right", format: "currency" },
  { header: "เงินทดรองจ่าย", key: "advance_amount", width: "125px", align: "right", format: "currency" },
  { header: "ค้างคืนทดรอง", key: "balance_amount", width: "125px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "135px", align: "center", format: "badge" },
]

export default function RPR330CPage() {
  return (
    <RedPlatesReportView
      programCode="RPR330C"
      programTitle="รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย"
      as400Source="ISZLIB/REDSRC/RPR330"
      endpoint="/api/v1/red-plates/reports/pending-advances"
      columns={COLUMNS}
      amountKey="advance_amount"
      sortKey="customer_code"
    />
  )
}
