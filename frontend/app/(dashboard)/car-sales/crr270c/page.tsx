"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR270CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR270C"
      reportTitle="รายงานค่าคอมมิสชั่น ตามพนักงานขาย (Sales Commission by Salesperson)"
      as400Source="ISZLIB/CARSRC — BIKOM5"
      endpoint="/api/v1/car/commissions"
      columns={[
        { header: "รหัสพนักงานขาย", key: "salesman_code", width: "w-36", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "จำนวนใบขอซื้อ", key: "total_orders", width: "w-32", align: "center", format: "badge" },
        { header: "ยอดขายรวม (บาท)", key: "total_sales_amount", width: "w-44", align: "right", format: "currency", className: "font-mono" },
        { header: "ค่าคอมมิสชั่นโดยประมาณ (บาท)", key: "estimated_commission", width: "w-48", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400 font-mono" },
      ]}
      amountKey="total_sales_amount"
      sortKey="salesman_code"
    />
  )
}
