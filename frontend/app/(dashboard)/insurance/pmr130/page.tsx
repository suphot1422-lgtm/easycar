"use client"

import { formatCurrency } from "@/lib/utils"
import { InsuranceReportShell } from "../_shared/InsuranceReportShell"

export default function PMR130Page() {
  return (
    <InsuranceReportShell
      title="รายงานรับเงินต่อประกัน"
      subtitle="รายงานการรับเงินค่าต่อประกันภัยประจำวัน"
      endpoint="/api/v1/insurance/pmr130"
      defaultCompany="88"
      filterMode="dateRange"
      columns={[
        { header: "วันที่รับเงิน", key: "rec_date", align: "center" },
        { header: "เลขที่ใบเสร็จ", key: "doc_no", align: "center" },
        { header: "รหัสลูกค้า", key: "customer_code", align: "center" },
        { header: "ชื่อลูกค้า", key: "customer_name" },
        { header: "ธนาคาร", key: "bank_code", align: "center" },
        { header: "เลขที่เช็ค", key: "cheque_no", align: "center" },
        { header: "เอกสารอ้างอิง", key: "ref_doc", align: "center" },
        { header: "จำนวนเงิน (บาท)", key: "amount", align: "right", format: "currency" },
      ]}
      summaryRender={(j) => (
        <span className="ml-2 font-mono font-bold text-emerald-700">
          รวมรับทั้งสิ้น: {formatCurrency(Number(j.grand_total || 0))} บาท
        </span>
      )}
    />
  )
}
