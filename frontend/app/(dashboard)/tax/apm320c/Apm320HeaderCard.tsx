"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Eye,
  RotateCcw,
  Search,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { Apm320Meta, Apm320Mode, LookupKind } from "./types"

interface Apm320HeaderCardProps {
  meta: Apm320Meta | null
  mode: Apm320Mode
  onModeChange: (nextMode: Apm320Mode) => void
  companyCode: string
  onCompanyChange: (val: string) => void
  branchCode: string
  onBranchChange: (val: string) => void
  deptCode: string
  onDeptChange: (val: string) => void
  startDate: string
  onStartDateChange: (val: string) => void
  month: string
  onMonthChange: (val: string) => void
  vatPctOpt: string
  onVatPctOptChange: (val: string) => void
  period: number
  onPeriodChange: (val: number) => void
  search: string
  onSearchChange: (val: string) => void
  onOpenLookup: (kind: LookupKind) => void
  formError: string
  errorField: string
  successMessage: string
}

const ERR_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Apm320HeaderCard({
  meta,
  mode,
  onModeChange,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  deptCode,
  onDeptChange,
  startDate,
  onStartDateChange,
  month,
  onMonthChange,
  vatPctOpt,
  onVatPctOptChange,
  period,
  onPeriodChange,
  search,
  onSearchChange,
  onOpenLookup,
  formError,
  errorField,
  successMessage,
}: Apm320HeaderCardProps) {
  const companies = meta?.companies?.length
    ? meta.companies
    : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]
  const branches = meta?.branches?.length
    ? meta.branches
    : [{ code: "00", name: "สำนักงานใหญ่" }]
  const departments = meta?.departments ?? []
  const vatOptions = meta?.vat_options ?? [
    { code: "2", rate: 7, label: "7%" },
    { code: "1", rate: 0, label: "0%" },
    { code: "3", rate: 10, label: "10%" },
  ]
  const periods = meta?.periods ?? [
    { value: 0, label: "0 — ปกติ" },
    { value: 1, label: "1 — ยื่นเพิ่มเติม 1" },
    { value: 2, label: "2 — ยื่นเพิ่มเติม 2" },
    { value: 3, label: "3 — ยื่นเพิ่มเติม 3" },
    { value: 4, label: "4 — ยื่นเพิ่มเติม 4" },
    { value: 5, label: "5 — ยื่นเพิ่มเติม 5" },
    { value: 6, label: "6 — ยื่นเพิ่มเติม 6" },
    { value: 7, label: "7 — ยื่นเพิ่มเติม 7" },
    { value: 8, label: "8 — ยื่นเพิ่มเติม 8" },
    { value: 9, label: "9 — ยื่นเพิ่มเติม 9" },
  ]

  return (
    <div className="shrink-0 bg-card border-b border-border px-3.5 py-2 space-y-2">
      {/* แถบโหมดการทำงานตามหน้าจอหลัก */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900 p-0.5 gap-1">
          <button
            type="button"
            onClick={() => onModeChange("SELECT")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
              mode === "SELECT"
                ? "bg-rose-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
            )}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>เลือกใบกำกับเพื่อยื่น</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange("DISPLAY")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
              mode === "DISPLAY"
                ? "bg-slate-800 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
            )}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>แสดงที่เลือกยื่นแล้ว (F1)</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange("CORRECT")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
              mode === "CORRECT"
                ? "bg-amber-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
            )}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ถอนรายการที่ยื่นแล้ว (F5)</span>
          </button>
        </div>
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · แผนก (SCRN01) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            บริษัท <span className="text-rose-500">*</span>
          </label>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              errorField === "company_code" && ERR_CLASS
            )}
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenLookup("company")}
            className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
            title="ค้นหาบริษัท"
          >
            <Search className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            สาขา <span className="text-rose-500">*</span>
          </label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              errorField === "branch_code" && ERR_CLASS
            )}
          >
            {branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenLookup("branch")}
            className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
            title="ค้นหาสาขา"
          >
            <Search className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            แผนก
          </label>
          <select
            value={deptCode}
            onChange={(e) => onDeptChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              errorField === "dept_code" && ERR_CLASS
            )}
          >
            <option value="ALL">ทุกแผนก</option>
            {departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenLookup("department")}
            className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
            title="ค้นหาแผนก (F2)"
          >
            <Search className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            วันเริ่ม
          </label>
          <AS400DatePicker
            value={startDate}
            onChange={onStartDateChange}
            placeholder="วว/ดด/ปป"
            className="w-28"
            inputClassName="h-7 text-xs font-mono"
          />
          {startDate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onStartDateChange("")}
              className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800"
              title="ล้างวันเริ่ม"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* แถวที่ 2: เดือนภาษี · อัตราภาษี · งวดยื่น · ค้นหาในตาราง */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            เดือนภาษี <span className="text-rose-500">*</span>
          </label>
          <Input
            value={month}
            maxLength={5}
            onChange={(e) => onMonthChange(e.target.value)}
            onFocus={(e) => e.target.select()}
            className={cn(
              "h-7 w-20 text-xs font-mono text-center font-bold bg-white dark:bg-slate-900",
              errorField === "month" && ERR_CLASS
            )}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            อัตราภาษี
          </label>
          <select
            value={vatPctOpt}
            disabled={mode !== "SELECT"}
            onChange={(e) => onVatPctOptChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              mode !== "SELECT" &&
                "bg-slate-50 dark:bg-slate-800/60 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]",
              errorField === "vat_pct_opt" && ERR_CLASS
            )}
          >
            {vatOptions.map((v) => (
              <option key={v.code} value={v.code}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            งวดยื่น
          </label>
          <select
            value={period}
            onChange={(e) => onPeriodChange(Number(e.target.value))}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              errorField === "period" && ERR_CLASS
            )}
          >
            {periods.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาเลขที่ใบกำกับ / ผู้จำหน่าย / รายละเอียด / ใบสำคัญ..."
            className="h-7 pl-7 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
          />
        </div>
      </div>

      {/* แถบแจ้งเตือนข้อผิดพลาดสีแดงอ่อนภายในหน้าจอ */}
      {formError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* แถบแจ้งเตือนความสำเร็จสีเขียวอ่อน */}
      {successMessage && (
        <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
    </div>
  )
}
