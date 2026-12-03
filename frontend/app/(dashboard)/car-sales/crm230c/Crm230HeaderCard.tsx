"use client"

import { AlertCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { CarOrderDetail } from "./types"

interface Crm230HeaderCardProps {
  detail: CarOrderDetail
  formError: string | null
}

export function Crm230HeaderCard({ detail, formError }: Crm230HeaderCardProps) {
  const saleTypeLabel = detail.sale_type === "F" ? "เช่าซื้อ / ไฟแนนซ์" : "เงินสด"
  const approvalBadge = detail.is_approved ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold">
      อนุมัติแล้ว (เลขที่ {detail.approval_no})
    </span>
  ) : detail.reject_code ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-semibold">
      ไม่อนุมัติ ({detail.reject_code})
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold">
      รออนุมัติ
    </span>
  )

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 space-y-2 shrink-0 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <h2 className="text-xs font-bold text-slate-700 dark:text-slate-200">
          1. ข้อมูลใบสั่งจองและรถยนต์
        </h2>
        <div className="flex items-center gap-2 text-xs">
          {approvalBadge}
          {detail.status === "C" || detail.status === "I" ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
              เอกสารยกเลิก
            </span>
          ) : null}
        </div>
      </div>

      {/* แถวที่ 1 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">เลขที่ใบสั่งจอง</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100">
            {detail.order_no}
          </div>
        </div>
        <div className="md:col-span-2 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">วันที่จอง</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-800 dark:text-slate-200">
            {detail.order_date_formatted}
          </div>
        </div>
        <div className="md:col-span-4 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">ลูกค้า</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 truncate">
            {detail.customer_code} - {detail.customer_name}
          </div>
        </div>
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">พนักงานขาย</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 truncate">
            {detail.salesman_code ? `${detail.salesman_code} - ${detail.salesman_name}` : "-"}
          </div>
        </div>
      </div>

      {/* แถวที่ 2 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">แบบรถ</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100 truncate">
            {detail.model_code} {detail.model_name ? `- ${detail.model_name}` : ""}
          </div>
        </div>
        <div className="md:col-span-2 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">สี</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 truncate">
            {detail.color_code} {detail.color_name ? `- ${detail.color_name}` : ""}
          </div>
        </div>
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">เลขตัวถัง</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100 truncate">
            {detail.chassis_no || "-"}
          </div>
        </div>
        <div className="md:col-span-2 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">เลขเครื่อง</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-800 dark:text-slate-200 truncate">
            {detail.engine_no || "-"}
          </div>
        </div>
        <div className="md:col-span-2 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">คลัง</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 truncate">
            {detail.warehouse || "-"}
          </div>
        </div>
      </div>

      {/* แถวที่ 3 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">ประเภทการขาย</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100">
            {saleTypeLabel}
          </div>
        </div>
        <div className="md:col-span-4 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">ไฟแนนซ์</span>
          <div className="h-7 flex-1 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 truncate">
            {detail.finance_code ? `${detail.finance_code} - ${detail.finance_name}` : "-"}
          </div>
        </div>
        <div className="md:col-span-2 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">เงินดาวน์</span>
          <div className="h-7 flex-1 px-2 flex items-center justify-end rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100">
            {formatCurrency(detail.down_payment)}
          </div>
        </div>
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="text-slate-500 whitespace-nowrap shrink-0">ยอดสุทธิ</span>
          <div className="h-7 flex-1 px-2 flex items-center justify-end rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 font-mono font-bold text-emerald-800 dark:text-emerald-300">
            {formatCurrency(detail.net_amount)}
          </div>
        </div>
      </div>

      {formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
