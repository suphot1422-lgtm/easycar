"use client"

import { Input } from "@/components/ui/input"
import { AlertCircle, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { CarOrderDetail, LookupItem } from "./types"
import { Crm230ItemsAndExpenses } from "./Crm230ItemsAndExpenses"

interface Crm230Screen4ApprovalViewProps {
  detail: CarOrderDetail
  approvalDate: string
  appFlag: "Y" | "N"
  setAppFlag: (v: "Y" | "N") => void
  rejCode: string
  setRejCode: (v: string) => void
  rejName: string
  note1: string
  setNote1: (v: string) => void
  note2: string
  setNote2: (v: string) => void
  note3: string
  setNote3: (v: string) => void
  rejectReasons: LookupItem[]
  onOpenRejectLookup: () => void
  formError: string | null
  errorField: string | null
  clearError: () => void
}

export function Crm230Screen4ApprovalView({
  detail,
  approvalDate,
  appFlag,
  setAppFlag,
  rejCode,
  setRejCode,
  rejName,
  note1,
  setNote1,
  note2,
  setNote2,
  note3,
  setNote3,
  rejectReasons,
  onOpenRejectLookup,
  formError,
  errorField,
  clearError,
}: Crm230Screen4ApprovalViewProps) {
  const matchedRej = rejectReasons.find((r) => r.code === rejCode.trim())
  const displayRejName = rejName || matchedRej?.name || ""
  const displayAppNo =
    detail.approval_no > 0 ? detail.approval_no : detail.next_approval_no

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {/* Compact 2-row header matching Image 3 */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-1.5 space-y-1 shadow-xs text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24">รหัสลูกค้า</span>
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {detail.customer_code} — {detail.customer_name}
            </span>
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0 justify-end">
            <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขที่ใบคำขอซื้อรถ</span>
            <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{detail.order_no}</span>
          </div>
        </div>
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
      </div>

      {/* Both tables visible together (NO tabs) */}
      <Crm230ItemsAndExpenses
        accessories={detail.accessories}
        expenses={detail.bikexp_items}
      />

      {/* Exact 3-field Approval Form Box (SCRN04 — Image 3) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 space-y-2 shadow-xs text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 whitespace-nowrap">
              ผลการอนุมัติ *
            </label>
            <select
              value={appFlag}
              onChange={(e) => {
                const v = e.target.value as "Y" | "N"
                setAppFlag(v)
                if (v === "Y") setRejCode("")
                clearError()
              }}
              className={cn(
                "h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-semibold",
                errorField === "app_flag" && "!bg-rose-50 !border-rose-400 text-rose-700"
              )}
            >
              <option value="Y">Y — อนุมัติ</option>
              <option value="N">N — ไม่อนุมัติ</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 whitespace-nowrap">
              เลขที่ใบอนุมัติ
            </label>
            <div className="h-7 flex-1 min-w-0 px-2 flex items-center rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 font-mono font-bold text-emerald-800 dark:text-emerald-300">
              {displayAppNo > 0 ? displayAppNo : "-"}
            </div>
          </div>

          {appFlag === "N" && (
            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <label className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 whitespace-nowrap">
                เหตุผลไม่อนุมัติ *
              </label>
              <div className="relative w-24 shrink-0">
                <Input
                  value={rejCode}
                  onChange={(e) => {
                    setRejCode(e.target.value)
                    clearError()
                  }}
                  placeholder="รหัส"
                  className={cn(
                    "h-7 pr-7 text-xs font-mono",
                    errorField === "rej_code" && "!bg-rose-50 !border-rose-400 text-rose-700"
                  )}
                />
                <button
                  type="button"
                  onClick={onOpenRejectLookup}
                  title="ค้นหารหัสเหตุผล"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-emerald-600"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="h-7 flex-1 min-w-0 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 truncate">
                {displayRejName || "-"}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
          <div className="md:col-span-1 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            รายละเอียด
          </div>
          <div className="md:col-span-11 grid grid-cols-1 md:grid-cols-3 gap-2">
            <Input
              value={note1}
              onChange={(e) => setNote1(e.target.value)}
              maxLength={30}
              placeholder="รายละเอียดบรรทัดที่ 1"
              className="h-7 text-xs"
            />
            <Input
              value={note2}
              onChange={(e) => setNote2(e.target.value)}
              maxLength={30}
              placeholder="รายละเอียดบรรทัดที่ 2"
              className="h-7 text-xs"
            />
            <Input
              value={note3}
              onChange={(e) => setNote3(e.target.value)}
              maxLength={30}
              placeholder="รายละเอียดบรรทัดที่ 3"
              className="h-7 text-xs"
            />
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>
    </div>
  )
}
