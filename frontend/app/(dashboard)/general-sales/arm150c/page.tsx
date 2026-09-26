"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "เลขที่ใบลดหนี้/รับคืน", key: "doc_no", width: "160px", align: "left", className: "font-mono font-bold text-red-700 dark:text-red-400" },
  { header: "วันที่", key: "doc_date_formatted", width: "90px", align: "center", format: "date" },
  { header: "กำหนดชำระ", key: "due_date_formatted", width: "90px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "110px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[220px]" },
  { header: "ประเภทเอกสาร", key: "doc_name", width: "160px", align: "left" },
  { header: "ยอดเงินลดหนี้", key: "total_amount", width: "120px", align: "right", format: "currency" },
  { header: "ยอดคงค้าง", key: "balance_amount", width: "120px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "70px", align: "center", className: "font-mono" },
]

const filterOptions = [
  {
    label: "ประเภทเอกสาร",
    key: "doc_type",
    options: [
      { label: "แสดง: รายการรับคืน/ลดหนี้ (Credit Notes)", value: "RETURN" },
      { label: "แสดง: ทั้งหมด (All)", value: "ALL" },
    ],
  },
]

export default function ARM150CPage() {
  return (
    <GeneralSalesReportView
      reportCode="ARM150C"
      reportTitle="เปิดใบรับคืน/ส่งคืนสินค้า อ้างถึงเลขที่ใบกำกับภาษี (Credit Note / Return)"
      as400Source="ISZLIB/CUSSRC: BIKAM1"
      endpoint="/api/v1/general-sales/invoices"
      columns={columns}
      filterOptions={filterOptions}
      defaultFilters={{ doc_type: "RETURN" }}
      amountKey="total_amount"
      sortKey="doc_no"
    />
  )
}
