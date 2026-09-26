"use client"

import {
  RedPlatesReportView,
  RedPlateReportColumn,
} from "../components/RedPlatesReportView"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "หมวดอักษร", key: "plate_prefix", width: "90px", align: "center" },
  { header: "เลขทะเบียน", key: "plate_no", width: "100px", align: "center" },
  { header: "ป้ายทะเบียนเต็ม", key: "full_plate_number", width: "130px", align: "center" },
  { header: "จังหวัด", key: "province_code", width: "90px", align: "center" },
  { header: "เงินมัดจำ", key: "deposit_amount", width: "130px", align: "right", format: "currency" },
  { header: "ค่าธรรมเนียม", key: "fee_amount", width: "120px", align: "right", format: "currency" },
  { header: "รวมมูลค่า", key: "total_value", width: "130px", align: "right", format: "currency" },
  { header: "วันที่จัดซื้อ", key: "purchase_date", width: "110px", align: "center", format: "date" },
  { header: "เล่มที่", key: "book_no", width: "120px", align: "center" },
  { header: "สถานะ", key: "status", width: "140px", align: "center", format: "badge" },
]

export default function RPR310CPage() {
  return (
    <RedPlatesReportView
      programCode="RPR310C"
      programTitle="รายงาน ทะเบียนป้ายแดงคงเหลือ"
      as400Source="ISZLIB/REDSRC/RPR310"
      endpoint="/api/v1/red-plates/reports/available"
      columns={COLUMNS}
      amountKey="deposit_amount"
      sortKey="plate_no"
    />
  )
}
