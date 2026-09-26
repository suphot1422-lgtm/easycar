"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขที่ใบลดหนี้/เอกสาร", key: "doc_no", width: "160px", align: "center" },
  { header: "วันที่ลดหนี้/คืน", key: "return_date", width: "110px", align: "center", format: "date" },
  { header: "รหัสสินค้า", key: "product_code", width: "100px", align: "center" },
  { header: "ชื่อสินค้า/รายการ", key: "product_name" },
  { header: "จำนวน", key: "return_qty", width: "70px", align: "center", format: "number" },
  { header: "มูลค่าลดหนี้/คืน", key: "return_amount", width: "140px", align: "right", format: "currency" },
  { header: "สาเหตุ / สถานะ", key: "reason", width: "130px", align: "center", format: "status" },
]

export default function SAR220CPage() {
  return (
    <SalReportView
      programCode="SAR220C"
      programTitle="รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า"
      as400Source="ISZLIB/SALSRC/SAR220"
      endpoint="/api/v1/sal/reports/returns"
      columns={COLUMNS}
      amountKey="return_amount"
      sortKey="customer_code"
    />
  )
}
