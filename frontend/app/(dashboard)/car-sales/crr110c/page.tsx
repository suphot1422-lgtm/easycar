"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR110CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR110C"
      reportTitle="รายงาน รายละเอียดประวัติลูกค้า (Customer Detail Report)"
      as400Source="ISZLIB/CARSRC — BIKCM1"
      endpoint="/api/v1/car/customers"
      columns={[
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "ประเภท", key: "customer_type", width: "w-28", align: "center", format: "badge" },
        { header: "ชื่อลูกค้า (ไทย)", key: "customer_name_thai", format: "text", className: "font-medium" },
        { header: "เลขประจำตัวผู้เสียภาษี", key: "tax_id", width: "w-36", format: "text", className: "font-mono" },
        { header: "เบอร์โทรศัพท์", key: "telephone", width: "w-32", format: "text", className: "font-mono" },
        { header: "ที่อยู่", key: "address_line1", format: "text", className: "truncate max-w-[240px]" },
      ]}
      sortKey="customer_code"
    />
  )
}
