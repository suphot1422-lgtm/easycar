"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "เลขที่คำสั่งซื้อ", key: "order_no", width: "120px", align: "left", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
  { header: "วันที่คำสั่งซื้อ", key: "order_date_formatted", width: "100px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "110px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[220px]" },
  { header: "จำนวนสั่ง", key: "total_order_qty", width: "90px", align: "right", className: "font-mono font-medium" },
  { header: "ยอดเงินรวม", key: "total_amount", width: "130px", align: "right", format: "currency" },
  { header: "สถานะการอนุมัติ", key: "is_approved", width: "120px", align: "center", format: "badge" },
]

const filterOptions = [
  {
    label: "สถานะการอนุมัติ",
    key: "status",
    options: [
      { label: "แสดง: อนุมัติแล้ว (Approved)", value: "APPROVED" },
      { label: "แสดง: รออนุมัติ (Pending)", value: "PENDING" },
      { label: "แสดง: ทั้งหมด (All)", value: "ALL" },
    ],
  },
]

export default function BIL130CPage() {
  return (
    <GeneralSalesReportView
      reportCode="BIL130C"
      reportTitle="รายงาน ตรวจสอบการอนุมัติใบคำสั่งซื้อจากลูกค้า (Daily SO Approval Report)"
      as400Source="ISZLIB/DAYSRC: BIKOM1 / BIKOT1"
      endpoint="/api/v1/general-sales/orders"
      columns={columns}
      filterOptions={filterOptions}
      defaultFilters={{ status: "APPROVED" }}
      amountKey="total_amount"
      sortKey="order_no"
      dateKey="order_date_formatted"
    />
  )
}
