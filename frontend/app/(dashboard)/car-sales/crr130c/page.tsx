"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR130CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR130C"
      reportTitle="รายงาน สถานะลูกค้า แยกตามประเภท (Customer Status by Type)"
      as400Source="ISZLIB/CARSRC — BIKCM1"
      endpoint="/api/v1/car/customers"
      columns={[
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "ประเภทลูกค้า", key: "customer_type", width: "w-28", align: "center", format: "badge" },
        { header: "ชื่อลูกค้า", key: "customer_name_thai", format: "text", className: "font-medium" },
        { header: "เลขประจำตัวผู้เสียภาษี", key: "tax_id", width: "w-36", format: "text", className: "font-mono" },
        { header: "เบอร์โทรศัพท์", key: "telephone", width: "w-32", format: "text", className: "font-mono" },
        { header: "สถานะ", key: "status", width: "w-20", align: "center", format: "badge" },
      ]}
      filterOptions={[
        {
          label: "ประเภทลูกค้า",
          key: "customer_type",
          options: [
            { label: "ประเภท: ทั้งหมด", value: "ALL" },
            { label: "1 — บุคคลทั่วไป", value: "1" },
            { label: "2 — นิติบุคคล", value: "2" },
          ],
        },
      ]}
      sortKey="customer_code"
    />
  )
}
