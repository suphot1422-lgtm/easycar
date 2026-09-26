"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR281CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR281C"
      reportTitle="รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย (Advance Receipts After Approval)"
      as400Source="ISZLIB/CARSRC — BIKRT4"
      endpoint="/api/v1/car/deposits"
      columns={[
        { header: "เลขที่ใบรับเงิน", key: "deposit_doc_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "วันที่รับเงิน", key: "deposit_date", width: "w-24", align: "center", format: "date" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium" },
        { header: "ประเภทชำระ", key: "payment_type", width: "w-24", align: "center", format: "badge" },
        { header: "จำนวนเงินล่วงหน้า (บาท)", key: "deposit_amount", width: "w-40", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
        { header: "หมายเหตุ", key: "narration", format: "text", className: "truncate max-w-[200px]" },
      ]}
      amountKey="deposit_amount"
      sortKey="deposit_doc_no"
    />
  )
}
