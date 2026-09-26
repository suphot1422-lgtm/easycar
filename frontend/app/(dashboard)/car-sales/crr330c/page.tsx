"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR330CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR330C"
      reportTitle="รายงานของแถมจากศูนย์บริการ (Free Gifts from Service Center)"
      as400Source="ISZLIB/CARSRC — BIKAM4"
      endpoint="/api/v1/car/accessories"
      columns={[
        { header: "เลขที่ขอซื้อ", key: "order_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
        { header: "รายการของแถมจากศูนย์บริการ", key: "detail", format: "text", className: "font-medium" },
        { header: "มูลค่าของแถม (บาท)", key: "amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
      ]}
      amountKey="amount"
      sortKey="order_no"
    />
  )
}
