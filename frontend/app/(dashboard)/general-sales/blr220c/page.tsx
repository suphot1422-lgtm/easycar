"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "เลขที่ใบส่งของ", key: "delivery_no", width: "120px", align: "left", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
  { header: "วันที่ส่ง", key: "delivery_date_formatted", width: "95px", align: "center", format: "date" },
  { header: "เลขที่สั่งซื้อ", key: "order_no", width: "110px", align: "left", className: "font-mono font-medium text-slate-800" },
  { header: "วันที่สั่งซื้อ", key: "order_date_formatted", width: "95px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "100px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[200px]" },
  { header: "รหัสสินค้า", key: "product_code", width: "110px", align: "left", className: "font-mono text-slate-700" },
  { header: "จำนวนส่ง", key: "shipped_qty", width: "80px", align: "right", className: "font-mono font-medium" },
  { header: "ราคา/หน่วย", key: "unit_price", width: "110px", align: "right", format: "currency" },
  { header: "มูลค่ารวม", key: "total_amount", width: "120px", align: "right", format: "currency" },
  { header: "คลัง", key: "warehouse", width: "70px", align: "center", className: "font-mono" },
]

export default function BLR220CPage() {
  return (
    <GeneralSalesReportView
      reportCode="BLR220C"
      reportTitle="รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า (Delivery Status by SO)"
      as400Source="ISZLIB/CUSSRC: BIKOM2 / BIKOM1"
      endpoint="/api/v1/general-sales/reports/delivery-by-order"
      columns={columns}
      amountKey="total_amount"
      sortKey="delivery_no"
      dateKey="delivery_date_formatted"
    />
  )
}
