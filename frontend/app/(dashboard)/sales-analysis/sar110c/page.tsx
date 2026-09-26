"use client"

import {
  SalReportView,
  SalReportColumn,
  SalSortTab,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "130px", align: "center" },
  { header: "วันที่ขาย", key: "sale_date", width: "95px", align: "center", format: "date" },
  { header: "เลขคัสซี/ตัวถัง", key: "serial_no", width: "180px", align: "center" },
  { header: "รหัสสินค้า", key: "product_code", width: "95px", align: "center" },
  { header: "ชื่อสินค้า/รุ่น", key: "product_name" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "จำนวน", key: "qty", width: "65px", align: "center", format: "number" },
  { header: "ยอดก่อนภาษี", key: "net_amount", width: "125px", align: "right", format: "currency" },
  { header: "ภาษีมูลค่าเพิ่ม", key: "vat_amount", width: "115px", align: "right", format: "currency" },
  { header: "ยอดขายรวม", key: "sales_amount", width: "135px", align: "right", format: "currency" },
]

const SORT_TABS: SalSortTab[] = [
  { id: "product", label: "เรียงตามรหัสสินค้า" },
  { id: "date", label: "เรียงตามวันส่งสินค้า" },
  { id: "frame", label: "เรียงตามรหัสงาน/คัสซี" },
]

export default function SAR110CPage() {
  return (
    <SalReportView
      programCode="SAR110C"
      programTitle="รายงานการขายสินค้ารายวัน"
      as400Source="ISZLIB/SALSRC/SAR110"
      endpoint="/api/v1/sal/reports/daily-sales"
      columns={COLUMNS}
      sortTabs={SORT_TABS}
      defaultSortTab="product"
      amountKey="sales_amount"
      sortKey="product_code"
    />
  )
}
