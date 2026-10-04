"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "เลขที่คำสั่งซื้อ", key: "order_no", width: "120px", align: "left", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
  { header: "วันที่คำสั่งซื้อ", key: "order_date_formatted", width: "100px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "110px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[220px]" },
  { header: "รหัสสินค้า", key: "product_code", width: "120px", align: "left", className: "font-mono text-slate-700" },
  { header: "จำนวนสั่ง", key: "total_order_qty", width: "90px", align: "right", className: "font-mono font-medium" },
  { header: "ยอดคงค้าง", key: "total_balance_qty", width: "90px", align: "right", className: "font-mono font-bold text-amber-700" },
  { header: "ยอดเงินรวม", key: "total_amount", width: "130px", align: "right", format: "currency" },
  { header: "สถานะ", key: "is_approved", width: "100px", align: "center", format: "badge" },
]

export default function BLR210CPage() {
  return (
    <GeneralSalesReportView
      reportCode="BLR210C"
      reportTitle="รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง (Outstanding Customer Orders Report)"
      as400Source="ISZLIB/CUSSRC: BIKOM1 / BIKOT1"
      endpoint="/api/v1/general-sales/reports/outstanding-orders"
      columns={columns}
      amountKey="total_amount"
      sortKey="order_no"
      dateKey="order_date_formatted"
    />
  )
}
