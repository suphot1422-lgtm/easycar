"use client"

import { GeneralSalesReportView, ReportColumn } from "../components/GeneralSalesReportView"

const columns: ReportColumn[] = [
  { header: "รหัสงาน/เลขที่คำสั่งซื้อ", key: "job_no", width: "150px", align: "left", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
  { header: "วันที่", key: "job_date_formatted", width: "100px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "110px", align: "left", className: "font-mono text-slate-600" },
  { header: "ชื่อลูกค้า", key: "customer_name", className: "truncate max-w-[220px]" },
  { header: "รายได้รวม (Revenue)", key: "revenue_amount", width: "140px", align: "right", format: "currency" },
  { header: "ต้นทุน (Cost)", key: "estimated_cost", width: "130px", align: "right", format: "currency" },
  { header: "กำไรขั้นต้น (Profit)", key: "gross_profit", width: "130px", align: "right", format: "currency" },
  { header: "% กำไร", key: "profit_margin_pct", width: "90px", align: "right", className: "font-mono font-bold text-emerald-700" },
]

export default function BLR260CPage() {
  return (
    <GeneralSalesReportView
      reportCode="BLR260C"
      reportTitle="รายงานแสดงผลกำไรขาดทุนตามรหัสงาน (Profit & Loss by Job Report)"
      as400Source="ISZLIB/CUSSRC: BIKOM1 / BIKOT1 / BIKAM1"
      endpoint="/api/v1/general-sales/reports/profit-loss-by-job"
      columns={columns}
      amountKey="gross_profit"
      sortKey="job_no"
    />
  )
}
