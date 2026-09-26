"use client"

import {
  RedPlatesReportView,
  RedPlateReportColumn,
} from "../components/RedPlatesReportView"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "105px", align: "center" },
  { header: "ป้ายทะเบียน/อ้างอิง", key: "plate_ref", width: "140px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "105px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "105px", align: "center", format: "date" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "เลขทะเบียน", key: "plate_no", width: "110px", align: "center" },
  { header: "ยอดเงินมัดจำ", key: "amount", width: "130px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือ", key: "balance_amount", width: "130px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "125px", align: "center", format: "badge" },
]

export default function RPR320CPage() {
  return (
    <RedPlatesReportView
      programCode="RPR320C"
      programTitle="รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง"
      as400Source="ISZLIB/REDSRC/RPR320"
      endpoint="/api/v1/red-plates/reports/history"
      columns={COLUMNS}
      amountKey="amount"
      sortKey="doc_no"
    />
  )
}
