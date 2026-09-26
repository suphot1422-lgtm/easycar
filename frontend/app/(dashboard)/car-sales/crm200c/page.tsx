"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRM200CPage() {
  return (
    <CarSalesReportView
      reportCode="CRM200C"
      reportTitle="บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์ (Fuel Coupon Deduction)"
      as400Source="ISZLIB/CARSRC — BIKOM5"
      endpoint="/api/v1/car/orders"
      columns={[
        { header: "เลขที่ใบขอซื้อ", key: "order_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "วันที่ขอซื้อ", key: "order_date", width: "w-24", align: "center", format: "date" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium" },
        { header: "รุ่นรถ", key: "model_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
        { header: "ราคารถสุทธิ (บาท)", key: "net_amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
        { header: "สถานะ", key: "is_approved", width: "w-24", align: "center", format: "status" },
      ]}
      amountKey="net_amount"
      sortKey="order_no"
    />
  )
}
