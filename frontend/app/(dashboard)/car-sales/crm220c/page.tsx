"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRM220CPage() {
  return (
    <CarSalesReportView
      reportCode="CRM220C"
      reportTitle="บันทึก/แก้ไข เงินรับแทนล่วงหน้าและมัดจำ (Advance Receipts & Deposits)"
      as400Source="ISZLIB/CARSRC — BIKRT4"
      endpoint="/api/v1/car/deposits"
      columns={[
        { header: "เลขที่ใบรับเงิน", key: "deposit_doc_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "วันที่รับเงิน", key: "deposit_date", width: "w-24", align: "center", format: "date" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
        { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium" },
        { header: "ประเภท", key: "payment_type", width: "w-20", align: "center", format: "badge" },
        { header: "ธนาคาร", key: "bank_code", width: "w-24", align: "center", format: "badge" },
        { header: "เลขที่เช็ค/อ้างอิง", key: "cheque_no", width: "w-32", format: "text", className: "font-mono" },
        { header: "วันครบกำหนด", key: "due_date", width: "w-24", align: "center", format: "date" },
        { header: "จำนวนเงิน (บาท)", key: "deposit_amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
        { header: "หมายเหตุ", key: "narration", format: "text", className: "text-muted-foreground truncate max-w-[180px]" },
      ]}
      amountKey="deposit_amount"
      sortKey="deposit_doc_no"
    />
  )
}
