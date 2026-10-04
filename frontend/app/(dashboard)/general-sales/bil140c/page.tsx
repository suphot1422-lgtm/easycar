"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "เลขที่ใบส่งสินค้า/กำกับ", key: "doc_no", width: "160px", align: "left", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
  { header: "วันที่ส่ง", key: "doc_date_formatted", width: "95px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date_formatted", width: "95px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "110px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[220px]" },
  { header: "ประเภทเอกสาร", key: "doc_name", width: "160px", align: "left" },
  { header: "ยอดเงินรวม", key: "total_amount", width: "130px", align: "right", format: "currency" },
  { header: "ยอดคงค้าง", key: "balance_amount", width: "130px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "70px", align: "center", className: "font-mono" },
]

const filterOptions = [
  {
    label: "การจัดเรียง",
    key: "sort_by",
    options: [
      { label: "เรียงตาม: วันที่ใบส่งสินค้า (Date)", value: "DATE" },
      { label: "เรียงตาม: วันที่ถึงกำหนดส่ง (Due Date)", value: "DUE_DATE" },
      { label: "เรียงตาม: รหัสลูกค้า (Customer)", value: "CUSTOMER" },
    ],
  },
  {
    label: "ประเภทเอกสาร",
    key: "doc_type",
    options: [
      { label: "ประเภท: ทั้งหมด (All Types)", value: "ALL" },
      { label: "ใบส่งสินค้า (115)", value: "115" },
      { label: "ใบกำกับภาษีศูนย์บริการ (125)", value: "125" },
      { label: "ใบกำกับภาษี/ส่งของ (175)", value: "175" },
    ],
  },
]

export default function BIL140CPage() {
  return (
    <GeneralSalesReportView
      reportCode="BIL140C"
      reportTitle="รายงาน ตรวจสอบใบส่งสินค้าประจำวัน ภายใต้ลูกหนี้ (Daily Invoice/Delivery Report)"
      as400Source="ISZLIB/DAYSRC: BIKAM1"
      endpoint="/api/v1/general-sales/invoices"
      columns={columns}
      filterOptions={filterOptions}
      defaultFilters={{ sort_by: "DATE", doc_type: "ALL" }}
      amountKey="total_amount"
      sortKey="doc_no"
      dateKey="doc_date_formatted"
    />
  )
}
