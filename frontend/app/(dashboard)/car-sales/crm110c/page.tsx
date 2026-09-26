"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRM110CPage() {
  return (
    <CarSalesReportView
      reportCode="CRM110C"
      reportTitle="บันทึก/แก้ไข ประวัติลูกค้า (Customer Profile for Car Sales)"
      as400Source="ISZLIB/CARSRC — BIKCM1"
      endpoint="/api/v1/car/customers"
      columns={[
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "ประเภท", key: "customer_type", width: "w-28", align: "center", format: "badge" },
        { header: "ชื่อลูกค้า (ไทย)", key: "customer_name_thai", format: "text", className: "font-medium" },
        { header: "ชื่อภาษาอังกฤษ", key: "customer_name_eng", format: "text", className: "text-muted-foreground font-mono" },
        { header: "เลขประจำตัวผู้เสียภาษี", key: "tax_id", width: "w-36", format: "text", className: "font-mono" },
        { header: "เบอร์โทรศัพท์", key: "telephone", width: "w-32", format: "text", className: "font-mono" },
        { header: "ที่อยู่", key: "address_line1", format: "text", className: "truncate max-w-[200px]" },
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
