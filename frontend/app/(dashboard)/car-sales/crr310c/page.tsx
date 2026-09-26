"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR310CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR310C"
      reportTitle="รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน (Daily Service Invoices)"
      as400Source="ISZLIB/CARSRC — BIKAM4"
      endpoint="/api/v1/car/service-invoices"
      columns={[
        { header: "เลขที่ใบแจ้งหนี้", key: "invoice_no", width: "w-32", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "วันที่ใบแจ้งหนี้", key: "invoice_date", width: "w-24", align: "center", format: "date" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium" },
        { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
        { header: "จำนวนเงินรวม (บาท)", key: "total_amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
        { header: "ยอดคงค้าง", key: "balance_amount", width: "w-32", align: "right", format: "currency" },
      ]}
      amountKey="total_amount"
      sortKey="invoice_no"
    />
  )
}
