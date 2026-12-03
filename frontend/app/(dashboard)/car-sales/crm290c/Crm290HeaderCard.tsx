"use client"

import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/utils"
import { OrderDetail } from "./types"

interface Crm290HeaderCardProps {
  detail: OrderDetail
}

export function Crm290HeaderCard({ detail }: Crm290HeaderCardProps) {
  return (
    <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-400">เลขที่ใบสั่งจอง:</span>
          <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-400">{detail.order_no}</span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600 dark:text-slate-400">วันที่จอง:</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {detail.order_date_formatted || "-"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {detail.is_approved ? (
            <Badge className="bg-emerald-600 text-white text-[11px]">
              อนุมัติแล้ว {detail.approval_no > 0 ? `#${detail.approval_no}` : ""} ({detail.approved_date_formatted || "-"})
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-[11px]">
              รออนุมัติ / ปล่อยแล้ว
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-2">
          <span className="text-slate-500 shrink-0">ลูกค้า:</span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
            {detail.customer_code} — {detail.customer_name}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 shrink-0">รุ่นรถ:</span>
          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
            {detail.model_code} ({detail.model_name})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 shrink-0">เลขคัสซี:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{detail.chassis_no || "-"}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 shrink-0">ประเภทขาย:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {detail.sale_type === "S" ? "เงินสด" : `จัดไฟแนนซ์ (${detail.finance_name || detail.finance_code || "-"})`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 shrink-0">ราคาสุทธิ:</span>
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(detail.net_amount)} บาท
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 shrink-0">เงินดาวน์:</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {formatCurrency(detail.down_payment)} บาท
          </span>
        </div>
      </div>
    </div>
  )
}
