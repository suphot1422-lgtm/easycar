"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR130CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR130C"
      reportTitle="รายงาน สถานะลูกค้า แยกตามประเภท (Customer Status by Type Report)"
      as400Source="ISZLIB/CARSRC — BIKMAS, BIKECI"
      endpoint="/api/v1/car/customers"
      columns={[
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "ประเภทลูกค้า", key: "customer_type", width: "w-28", align: "center", format: "badge" },
        { header: "ชื่อลูกค้า (ไทย)", key: "customer_name_thai", format: "text", className: "font-medium" },
        { header: "เลขบัตรประชาชน/ผู้เสียภาษี", key: "tax_id", width: "w-40", format: "text", className: "font-mono" },
        { header: "วันเกิด", key: "birth_date", width: "w-28", align: "center", format: "text", className: "font-mono" },
        { header: "เบอร์โทรศัพท์", key: "telephone", width: "w-32", format: "text", className: "font-mono" },
        { header: "อาชีพ", key: "occupation", width: "w-32", format: "text" },
        { header: "เงินเดือน/รายได้", key: "salary", width: "w-32", align: "right", format: "currency" },
        { header: "สถานะ", key: "status", width: "w-24", align: "center", format: "badge" },
      ]}
      filterOptions={[
        {
          label: "ประเภทลูกค้า",
          key: "customer_type",
          options: [
            { label: "ประเภท: ทั้งหมด", value: "ALL" },
            { label: "บุคคลทั่วไป", value: "บุคคลทั่วไป" },
            { label: "นิติบุคคล", value: "นิติบุคคล" },
          ],
        },
        {
          label: "สถานะ",
          key: "status",
          options: [
            { label: "สถานะ: ทั้งหมด", value: "ALL" },
            { label: "A — ปกติ (Active)", value: "A" },
            { label: "I — ยกเลิก (Inactive)", value: "I" },
          ],
        },
      ]}
      sortKey="customer_code"
    />
  )
}
