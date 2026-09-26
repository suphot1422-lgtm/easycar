"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRM130CPage() {
  return (
    <CarSalesReportView
      reportCode="CRM130C"
      reportTitle="บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์ (Car Accessories & Free Gifts)"
      as400Source="ISZLIB/CARSRC — BIKAM4"
      endpoint="/api/v1/car/accessories"
      columns={[
        { header: "เลขที่ขอซื้อ", key: "order_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono text-slate-700 dark:text-slate-300" },
        { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
        { header: "รายการของแถม / อุปกรณ์ตกแต่ง", key: "detail", format: "text", className: "font-medium" },
        { header: "มูลค่าของแถม (บาท)", key: "amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
        { header: "ยอดคงเหลือ", key: "balance", width: "w-32", align: "right", format: "currency" },
      ]}
      amountKey="amount"
      sortKey="order_no"
    />
  )
}
