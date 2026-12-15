"use client"

import React from "react"
import { BarChart3, CheckCircle2, AlertTriangle, X } from "lucide-react"
import { GLQ_MODE_CONFIG, GLQMode, GlqRow, GlqSummaryMeta } from "./types"
import { formatSignedAmount, formatYearThaiLabel } from "./glq110Utils"

interface Glq110AnalyticsPanelProps {
  mode: GLQMode
  year: string
  period: number
  total: number
  docCode: string
  accountCode: string
  prefixCode: string
  summaryMeta: GlqSummaryMeta
  items: GlqRow[]
  onClose: () => void
}

export function Glq110AnalyticsPanel({
  mode,
  year,
  period,
  total,
  docCode,
  accountCode,
  prefixCode,
  summaryMeta,
  items,
  onClose,
}: Glq110AnalyticsPanelProps) {
  const f2Diff = (summaryMeta.totalDebit || 0) - (summaryMeta.totalCredit || 0)
  const f2Balanced = Math.abs(f2Diff) < 0.01

  const f1PostingCount = items.filter((r) => r.is_posting_account).length
  const f1HeaderCount = items.length - f1PostingCount

  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2.5 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
            สรุปภาพรวม — {GLQ_MODE_CONFIG[mode].thaiTitle} (ปีบัญชี{" "}
            {formatYearThaiLabel(year)} งวดที่ {String(period).padStart(2, "0")})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          ซ่อนสรุป
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="px-3 py-2 rounded-lg bg-card border border-border">
          <div className="text-[11px] text-slate-500">จำนวนรายการทั้งหมด</div>
          <div className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
            {total.toLocaleString()} รายการ
          </div>
        </div>

        {mode === "F1" && (
          <>
            <div className="px-3 py-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                บัญชีรายละเอียด (หน้านี้)
              </div>
              <div className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                {f1PostingCount.toLocaleString()} บัญชี
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-slate-100/70 dark:bg-slate-800/60 border border-border">
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                บัญชีหัวข้อ / รวมยอด (หน้านี้)
              </div>
              <div className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                {f1HeaderCount.toLocaleString()} บัญชี
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
              <div className="text-[11px] text-sky-700 dark:text-sky-300">
                คำแนะนำการใช้งาน
              </div>
              <div className="text-[11px] font-medium text-sky-800 dark:text-sky-200 mt-0.5">
                ดับเบิลคลิกแถวเพื่อดูบัตรบัญชี 12 งวด
              </div>
            </div>
          </>
        )}

        {mode === "F2" && (
          <>
            <div className="px-3 py-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                รวมยอดเดบิต ({summaryMeta.distinctVouchers || 0} ใบสำคัญ)
              </div>
              <div className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                {formatSignedAmount(summaryMeta.totalDebit)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
              <div className="text-[11px] text-rose-700 dark:text-rose-300">
                รวมยอดเครดิต {docCode ? `(เอกสาร ${docCode})` : "(ทุกเอกสาร)"}
              </div>
              <div className="text-sm font-bold font-mono text-rose-700 dark:text-rose-400 mt-0.5">
                {formatSignedAmount(summaryMeta.totalCredit)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
              <div className="text-[11px] text-sky-700 dark:text-sky-300">
                สถานะดุลบัญชี
              </div>
              <div className="text-xs font-bold mt-1 flex items-center gap-1.5">
                {f2Balanced ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="text-emerald-700 dark:text-emerald-400">
                      สมดุล (เดบิต = เครดิต)
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="text-amber-700 dark:text-amber-400 font-mono">
                      ผลต่าง {formatSignedAmount(f2Diff)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {mode === "F3" && (
          <>
            <div className="px-3 py-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <div className="text-[11px] text-amber-800 dark:text-amber-300">
                ยอดยกมา ({summaryMeta.formattedAccountCode || accountCode || "-"})
              </div>
              <div className="text-sm font-bold font-mono text-amber-800 dark:text-amber-300 mt-0.5">
                {formatSignedAmount(summaryMeta.balanceForward)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                เคลื่อนไหวในงวด (เดบิต / เครดิต)
              </div>
              <div className="text-xs font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                เดบิต {formatSignedAmount(summaryMeta.totalDebit)} | เครดิต{" "}
                {formatSignedAmount(summaryMeta.totalCredit)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
              <div className="text-[11px] text-sky-700 dark:text-sky-300">
                ยอดคงเหลือ
              </div>
              <div className="text-sm font-bold font-mono text-sky-700 dark:text-sky-300 mt-0.5">
                {formatSignedAmount(summaryMeta.balanceLeft)}
              </div>
            </div>
          </>
        )}

        {(mode === "F4" || mode === "F5") && (
          <>
            <div className="px-3 py-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                ยอดประจำงวด {mode === "F4" && prefixCode ? `(หน่วยงาน ${prefixCode})` : ""}
              </div>
              <div className="text-xs font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                เดบิต {formatSignedAmount(summaryMeta.totalCurrentDebit)} | เครดิต{" "}
                {formatSignedAmount(summaryMeta.totalCurrentCredit)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
              <div className="text-[11px] text-sky-700 dark:text-sky-300">
                ยอดสะสมต้นปี (เดบิต)
              </div>
              <div className="text-sm font-bold font-mono text-sky-700 dark:text-sky-300 mt-0.5">
                {formatSignedAmount(summaryMeta.totalYtdDebit)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
              <div className="text-[11px] text-rose-700 dark:text-rose-300">
                ยอดสะสมต้นปี (เครดิต)
              </div>
              <div className="text-sm font-bold font-mono text-rose-700 dark:text-rose-300 mt-0.5">
                {formatSignedAmount(summaryMeta.totalYtdCredit)}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
