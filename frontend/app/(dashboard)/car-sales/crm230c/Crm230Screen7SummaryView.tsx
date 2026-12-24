"use client"

import { AlertCircle } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { CarOrderDetail } from "./types"
import { Crm230ItemsAndExpenses } from "./Crm230ItemsAndExpenses"

interface Crm230Screen7SummaryViewProps {
  mode: "reprint" | "cancel" | "inquiry"
  detail: CarOrderDetail
  approvalDate: string
  formError: string | null
}

export function Crm230Screen7SummaryView({
  mode,
  detail,
  approvalDate,
  formError,
}: Crm230Screen7SummaryViewProps) {
  const modeMeta =
    mode === "reprint"
      ? { label: "พิมพ์ใหม่", cls: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" }
      : mode === "cancel"
        ? { label: "ยกเลิกคำขอซื้อ / ปล่อยอนุมัติ", cls: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300" }
        : { label: "สอบถามข้อมูล", cls: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200" }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {/* 4-row vehicle & finance summary header (SCRN07 — Images 4 & 5) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-1.5 shadow-xs text-xs">
        {/* Row 1 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24">รหัสลูกค้า</span>
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {detail.customer_code} — {detail.customer_name}
            </span>
          </div>
          <div className="md:col-span-6 flex items-center gap-3 min-w-0 justify-end">
            <span>
              <span className="font-semibold text-slate-600 dark:text-slate-400 mr-1.5">เลขที่ใบคำขอซื้อรถ</span>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{detail.order_no}</span>
            </span>
            <span className={cn("px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap", modeMeta.cls)}>
              {modeMeta.label}
            </span>
          </div>
        </div>

        {/* Row 2 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24">รหัสพนักงานขาย</span>
            <span className="text-slate-800 dark:text-slate-200 truncate">
              {detail.salesman_code ? `${detail.salesman_code} — ${detail.salesman_name}` : "-"}
            </span>
          </div>
          <div className="md:col-span-6 flex items-center gap-4 min-w-0 justify-end">
            <span>
              <span className="font-semibold text-slate-600 dark:text-slate-400 mr-1.5">แผนก</span>
              <span className="font-mono">{detail.company_code}-{detail.department_code || "00"}</span>
            </span>
            <span>
              <span className="font-semibold text-slate-600 dark:text-slate-400 mr-1.5">วันที่</span>
              <span className="font-mono">{approvalDate || detail.order_date_formatted}</span>
            </span>
          </div>
        </div>

        {/* Row 3 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 items-center pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">รุ่นรถยนต์</span>
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{detail.model_code}</span>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">สีรถยนต์</span>
            <span className="truncate">{detail.color_name || detail.color_code || "-"}</span>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขตัวถัง</span>
            <span className="font-mono font-semibold truncate">{detail.chassis_no || "-"}</span>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขเครื่อง</span>
            <span className="font-mono truncate">{detail.engine_no || "-"}</span>
          </div>
        </div>

        {/* Row 4 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">ราคาสุทธิ</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(detail.net_amount)}
            </span>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">เงินดาวน์</span>
            <span className="font-mono">{formatCurrency(detail.down_payment)}</span>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">ผ่อน</span>
            <span className="font-mono truncate">
              {detail.terms_months > 0
                ? `${detail.terms_months} งวด @ ${formatCurrency(detail.monthly_payment)}`
                : "เงินสด"}
            </span>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0 justify-end">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขที่อนุมัติ</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {detail.is_approved && detail.approval_no > 0
                ? detail.approval_no
                : detail.reject_code
                  ? `ไม่อนุมัติ (${detail.reject_code})`
                  : "รออนุมัติ"}
            </span>
          </div>
        </div>

        {formError && (
          <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {/* Both tables visible together (NO tabs) */}
      <Crm230ItemsAndExpenses
        accessories={detail.accessories}
        expenses={detail.bikexp_items}
      />
    </div>
  )
}
