"use client"

import { ReceiptsReportView, ReceiptReportColumn, ReceiptFilterOption } from "../components/ReceiptsReportView"
import { formatCurrency } from "@/lib/utils"

const COLUMNS: ReceiptReportColumn[] = [
  { header: "เลขที่ใบรับเงิน", key: "receipt_no", width: "120px", align: "center" },
  { header: "วันที่รับเงิน", key: "receipt_date", width: "95px", align: "center", format: "date" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ใบกำกับภาษี", key: "invoice_no", width: "140px", align: "center" },
  { header: "ประเภทชำระ", key: "payment_type_name", width: "100px", align: "center", format: "badge" },
  { header: "ธนาคาร", key: "bank_code", width: "70px", align: "center" },
  { header: "เลขที่เช็ค", key: "cheque_no", width: "100px", align: "center" },
  { header: "จำนวนเงิน (บาท)", key: "amount", width: "130px", align: "right", format: "currency" },
]

const FILTER_OPTIONS: ReceiptFilterOption[] = [
  {
    label: "ประเภทชำระ",
    key: "payment_type",
    options: [
      { label: "ทั้งหมด (All Types)", value: "ALL" },
      { label: "C — เช็ค (Cheque)", value: "C" },
      { label: "L — เงินสด (Cash)", value: "L" },
      { label: "T — โอนเงิน (Transfer)", value: "T" },
    ],
  },
  {
    label: "ภาษา",
    key: "report_type",
    options: [
      { label: "1 — ไทย (Thai)", value: "1" },
      { label: "2 — อังกฤษ (English)", value: "2" },
      { label: "3 — ทั้งสองภาษา (Both)", value: "3" },
    ],
  },
]

export default function ARR230CPage() {
  return (
    <ReceiptsReportView
      programCode="ARR230C"
      programTitle="รายงานตรวจสอบใบรับเงินประจำวัน"
      as400Source="ISZLIB/ARSRC/ARR230"
      endpoint="/api/v1/receipts/reports/daily-receipts"
      columns={COLUMNS}
      filterOptions={FILTER_OPTIONS}
      defaultFilters={{ report_type: "1" }}
      amountKey="amount"
      sortKey="customer_code"
      extraTotalsRenderer={(items) => {
        const cash = items
          .filter((i) => i.payment_type === "L")
          .reduce((s, i) => s + (Number(i.amount) || 0), 0)
        const cheque = items
          .filter((i) => i.payment_type === "C")
          .reduce((s, i) => s + (Number(i.amount) || 0), 0)
        const transfer = items
          .filter((i) => i.payment_type === "T")
          .reduce((s, i) => s + (Number(i.amount) || 0), 0)

        return (
          <div className="flex items-center gap-3 border-l border-border/80 pl-3">
            <span className="text-[11px]">
              เงินสด: <strong className="font-mono text-slate-800">{formatCurrency(cash)}</strong>
            </span>
            <span className="text-[11px]">
              เช็ค: <strong className="font-mono text-slate-800">{formatCurrency(cheque)}</strong>
            </span>
            <span className="text-[11px]">
              โอนเงิน: <strong className="font-mono text-slate-800">{formatCurrency(transfer)}</strong>
            </span>
          </div>
        )
      }}
    />
  )
}
