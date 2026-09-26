"use client"

import {
  RegistrationReportView,
  RegistrationReportColumn,
} from "../components/RegistrationReportView"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่ทดรอง", key: "advance_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "รุ่นรถ", key: "model_code", width: "100px", align: "center" },
  { header: "เลขที่ใบสั่งขาย", key: "order_no", width: "110px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "95px", align: "center", format: "date" },
  { header: "ค่าใช้จ่ายทะเบียน", key: "expense_amount", width: "120px", align: "right", format: "currency" },
  { header: "เงินทดรองจ่าย", key: "advance_amount", width: "120px", align: "right", format: "currency" },
  { header: "คงเหลือค้างคืน", key: "balance_amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "120px", align: "center", format: "badge" },
]

export default function RGR310CPage() {
  return (
    <RegistrationReportView
      programCode="RGR310C"
      programTitle="รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย"
      as400Source="ISZLIB/REGSRC/RGR310"
      endpoint="/api/v1/registration/reports/pending-refunds"
      columns={COLUMNS}
      amountKey="advance_amount"
      sortKey="customer_code"
    />
  )
}
