"use client"

import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search, Fuel, CalendarClock, RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"
import { Crm200Mode, Crm200Options, formatMMYYLabel } from "./types"

interface Crm200SelectorBarProps {
  options: Crm200Options | null
  companyCode: string
  branchCode: string
  departmentCode: string
  mode: Crm200Mode
  monthMmyy: string
  availableMonths: string[]
  search: string
  includeAllCp: boolean
  loading: boolean
  onCompanyChange: (val: string) => void
  onBranchChange: (val: string) => void
  onDepartmentChange: (val: string) => void
  onModeChange: (mode: Crm200Mode) => void
  onMonthChange: (mmyy: string) => void
  onSearchChange: (val: string) => void
  onIncludeAllCpChange: (checked: boolean) => void
  onRefresh: () => void
}

export function Crm200SelectorBar({
  options,
  companyCode,
  branchCode,
  departmentCode,
  mode,
  monthMmyy,
  availableMonths,
  search,
  includeAllCp,
  loading,
  onCompanyChange,
  onBranchChange,
  onDepartmentChange,
  onModeChange,
  onMonthChange,
  onSearchChange,
  onIncludeAllCpChange,
  onRefresh,
}: Crm200SelectorBarProps) {
  const branches = (options?.branches || []).filter((b) => b.company_code === companyCode)

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-2 shrink-0">
      {/* แถวที่ 1: บริษัท | สาขา | แผนก (ตรง SCRN01) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            บริษัท
          </label>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold truncate"
          >
            {(options?.companies || []).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            สาขา
          </label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium truncate"
          >
            <option value="">ทั้งหมด</option>
            {branches.map((b) => (
              <option key={b.full_code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            แผนก
          </label>
          <select
            value={departmentCode}
            onChange={(e) => onDepartmentChange(e.target.value)}
            className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium truncate"
          >
            <option value="">ทั้งหมด</option>
            {(options?.departments || []).map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={cn("w-3.5 h-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>
      </div>

      {/* แถวที่ 2: โหมดการทำงาน (Enter ตัดคูปองรอตัด / F5 แก้ไขคูปองเดือน MMYY) + ค้นหา */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center pt-1.5 border-t border-slate-100 dark:border-slate-800">
        <div className="md:col-span-8 flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onModeChange("pending")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold flex items-center gap-1.5 border transition-colors",
              mode === "pending"
                ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
            )}
          >
            <Fuel className="w-3.5 h-3.5" />
            ตัดคูปองรอตัด (Enter)
          </button>

          <div
            className={cn(
              "flex items-center gap-1.5 px-2 h-7 rounded border transition-colors",
              mode === "monthly"
                ? "bg-blue-600 text-white border-blue-700 shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
            )}
          >
            <button
              type="button"
              onClick={() => onModeChange("monthly")}
              className="text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              แก้ไขคูปองเดือน (F5)
            </button>
            <Input
              value={monthMmyy}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 4)
                onMonthChange(digits)
                if (digits.length === 4 && mode !== "monthly") onModeChange("monthly")
              }}
              placeholder="MMYY"
              maxLength={4}
              className="h-5 w-12 px-1 text-center font-mono text-[11px] font-bold bg-white text-slate-900 border-slate-300"
              title="ระบุเดือนและปี เช่น 0126 (ม.ค. 26)"
            />
            {availableMonths.length > 0 && (
              <select
                value={availableMonths.includes(monthMmyy) ? monthMmyy : ""}
                onChange={(e) => {
                  if (e.target.value) {
                    onMonthChange(e.target.value)
                    onModeChange("monthly")
                  }
                }}
                className="h-5 px-1 rounded text-[11px] font-mono bg-white text-slate-900 border border-slate-300"
              >
                <option value="">เลือกเดือน</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMMYYLabel(m)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {mode === "pending" && (
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 cursor-pointer select-none ml-1">
              <input
                type="checkbox"
                checked={includeAllCp}
                onChange={(e) => onIncludeAllCpChange(e.target.checked)}
                className="rounded border-slate-300"
              />
              แสดงคูปองทุกประเภท
            </label>
          )}
        </div>

        <div className="md:col-span-4 relative flex items-center min-w-0">
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              mode === "pending"
                ? "ค้นหาเลขที่ใบคำขอ / ชื่อลูกค้า / เลขเครื่อง..."
                : "ค้นหาเลขที่คูปอง / ชื่อลูกค้า / เลขเครื่อง..."
            }
            className="h-7 w-full pr-7 text-xs bg-white dark:bg-slate-800"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
        </div>
      </div>
    </div>
  )
}
