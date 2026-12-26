"use client"

import { formatCurrency } from "@/lib/utils"
import { InsuranceReportShell } from "../_shared/InsuranceReportShell"

export default function PMR150Page() {
  return (
    <InsuranceReportShell
      title="รายงานผลกำไรขาดทุนค่าบริการ"
      subtitle="เปรียบเทียบยอดรับเงินค่าต่อประกันภัย ยอดจ่ายบริษัทประกันภัย และกำไร/ขาดทุนสุทธิ"
      endpoint="/api/v1/insurance/pmr150"
      defaultCompany="88"
      filterMode="dateRange"
      columns={[
        { header: "เลขใบเสร็จ", key: "rec_no", align: "center" },
        { header: "วันที่รับ", key: "rec_date", align: "center" },
        { header: "ลูกค้า", key: "customer_name" },
        { header: "บริษัทประกัน", key: "insurer_name" },
        { header: "รับประกัน", key: "rc1_amt", align: "right", format: "currency" },
        { header: "รับ พ.ร.บ.", key: "rc2_amt", align: "right", format: "currency" },
        { header: "รวมรับ", key: "rec_total", align: "right", format: "currency", className: "font-bold text-blue-700" },
        { header: "จ่ายประกัน", key: "py1_amt", align: "right", format: "currency" },
        { header: "จ่าย พ.ร.บ.", key: "py2_amt", align: "right", format: "currency" },
        { header: "รวมจ่าย", key: "pay_total", align: "right", format: "currency", className: "font-bold text-amber-700" },
        {
          header: "กำไรสุทธิ",
          key: "net_total",
          align: "right",
          render: (r) => {
            const v = Number(r.net_total || 0)
            return (
              <span className={`font-mono font-bold ${v >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                {formatCurrency(v)}
              </span>
            )
          },
        },
      ]}
      summaryRender={(j) => (
        <span className="ml-2 font-mono text-xs">
          รวมรับ <strong className="text-blue-700">{formatCurrency(Number(j.total_rec || 0))}</strong> ·
          รวมจ่าย <strong className="text-amber-700">{formatCurrency(Number(j.total_pay || 0))}</strong> ·
          กำไรสุทธิ <strong className="text-emerald-700">{formatCurrency(Number(j.total_net || 0))}</strong> บาท
        </span>
      )}
    />
  )
}
