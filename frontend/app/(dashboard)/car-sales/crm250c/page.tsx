"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRM250CPage() {
  return (
    <CarSalesReportView
      reportCode="CRM250C"
      reportTitle="บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง (Accessory Installation Orders)"
      as400Source="ISZLIB/CARSRC — BIKAM4"
      endpoint="/api/v1/car/accessories"
      columns={[
        { header: "เลขที่ใบสั่งซื้อ", key: "order_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "วันที่ติดตั้ง", key: "install_date", width: "w-24", align: "center", format: "date" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
        { header: "รายการอุปกรณ์ตกแต่ง", key: "detail", format: "text", className: "font-medium" },
        { header: "มูลค่า (บาท)", key: "amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
      ]}
      amountKey="amount"
      sortKey="order_no"
    />
  )
}
