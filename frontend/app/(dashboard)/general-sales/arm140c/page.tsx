"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "เลขที่ใบกำกับภาษี/ส่งของ", key: "doc_no", width: "160px", align: "left", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
  { header: "วันที่", key: "doc_date_formatted", width: "90px", align: "center", format: "date" },
  { header: "กำหนดชำระ", key: "due_date_formatted", width: "90px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "110px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[220px]" },
  { header: "ประเภทเอกสาร", key: "doc_name", width: "160px", align: "left" },
  { header: "ยอดเงินรวม", key: "total_amount", width: "120px", align: "right", format: "currency" },
  { header: "ยอดคงค้าง", key: "balance_amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "70px", align: "center", className: "font-mono" },
]

const filterOptions = [
  {
    label: "ประเภทเอกสาร",
    key: "doc_type",
    options: [
      { label: "แสดง: ทั้งหมด (All Invoices)", value: "ALL" },
      { label: "ใบกำกับภาษีศูนย์บริการ (125)", value: "125" },
      { label: "ใบกำกับภาษี/ส่งของ (175)", value: "175" },
      { label: "ใบส่งสินค้า (115)", value: "115" },
    ],
  },
]

export default function ARM140CPage() {
  return (
    <GeneralSalesReportView
      reportCode="ARM140C"
      reportTitle="เปิดใบส่งสินค้า/ใบกำกับภาษี ไม่อ้างถึงใบคำสั่งซื้อจากลูกค้า (Direct Invoices)"
      as400Source="ISZLIB/CUSSRC: BIKAM1"
      endpoint="/api/v1/general-sales/invoices"
      columns={columns}
      filterOptions={filterOptions}
      defaultFilters={{ doc_type: "ALL" }}
      amountKey="total_amount"
      sortKey="doc_no"
    />
  )
}
