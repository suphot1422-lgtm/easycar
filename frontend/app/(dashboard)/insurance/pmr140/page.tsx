"use client"

import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/utils"
import { InsuranceReportShell } from "../_shared/InsuranceReportShell"

export default function PMR140Page() {
  return (
    <InsuranceReportShell
      title="รายงานเคลื่อนไหวต่อประกัน"
      subtitle="รายงานยอดตั้งหนี้ การรับชำระ และยอดคงเหลือค่าต่อประกันภัยรายลูกค้า"
      endpoint="/api/v1/insurance/pmr140"
      defaultCompany="88"
      filterMode="dateRange"
      columns={[
        { header: "รหัสลูกค้า", key: "customer_code", align: "center" },
        { header: "ชื่อลูกค้า", key: "customer_name" },
        { header: "แผนก", key: "dept_code", align: "center" },
        { header: "วันที่เอกสาร", key: "doc_date", align: "center" },
        { header: "เลขที่เอกสาร", key: "doc_ref", align: "center" },
        { header: "เลขตัวถัง", key: "chassis_no" },
        { header: "ยอดตั้งหนี้", key: "debit_amount", align: "right", format: "currency" },
        { header: "รับชำระแล้ว", key: "paid_amount", align: "right", format: "currency" },
        { header: "คงเหลือ", key: "balance_amount", align: "right", format: "currency" },
        {
          header: "สถานะ",
          key: "pay_status",
          align: "center",
          render: (r) => (
            <Badge className={`text-[10px] ${r.pay_status === "ชำระครบ" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
              {r.pay_status}
            </Badge>
          ),
        },
      ]}
      summaryRender={(j) => (
        <span className="ml-2 font-mono text-xs">
          ตั้งหนี้ <strong className="text-slate-800">{formatCurrency(Number(j.total_debit || 0))}</strong> ·
          รับแล้ว <strong className="text-emerald-700">{formatCurrency(Number(j.total_paid || 0))}</strong> ·
          คงเหลือ <strong className="text-rose-700">{formatCurrency(Number(j.total_balance || 0))}</strong> บาท
        </span>
      )}
    />
  )
}
