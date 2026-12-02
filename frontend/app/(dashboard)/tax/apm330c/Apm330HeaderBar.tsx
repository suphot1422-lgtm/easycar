"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  AlertCircle,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Pencil,
  Search,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { Apm330Meta } from "./types"

interface Apm330HeaderBarProps {
  meta: Apm330Meta | null
  companyCode: string
  onCompanyChange: (val: string) => void
  branchCode: string
  onBranchChange: (val: string) => void
  monthInput: string
  onMonthInputChange: (val: string) => void
  onMonthStep: (delta: number) => void
  onSelectAvailableMonth: (val: string) => void
  search: string
  onSearchChange: (val: string) => void
  criteriaError: string
  errorField: string
}

const ERR_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Apm330HeaderBar({
  meta,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  monthInput,
  onMonthInputChange,
  onMonthStep,
  onSelectAvailableMonth,
  search,
  onSearchChange,
  criteriaError,
  errorField,
}: Apm330HeaderBarProps) {
  const companies = meta?.companies?.length
    ? meta.companies
    : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]
  const branches = meta?.branches?.length
    ? meta.branches
    : [{ code: "00", name: "สำนักงานใหญ่" }]
  const availableMonths = meta?.available_months || []

  return (
    <>
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <Pencil className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              แก้ไขใบกำกับภาษี
            </h1>
            <p className="text-[11px] text-slate-500">
              ดับเบิลคลิกที่รายการหรือกด F5 เพื่อแก้ไขเลขที่ใบกำกับภาษีและรหัสผู้ขาย
            </p>
          </div>
        </div>
      </div>

      <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              บริษัท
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
          </div>

          <div className="flex items-center gap-2">
            <GitBranch className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              สาขา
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
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              เดือนภาษี
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onMonthStep(-1)}
              className="h-7 w-7 p-0 border-slate-300 dark:border-slate-700"
              title="เดือนก่อนหน้า"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Input
              value={monthInput}
              onChange={(e) => onMonthInputChange(e.target.value)}
              onFocus={(e) => e.target.select()}
              maxLength={5}
              className={cn(
                "h-7 w-16 px-1.5 text-center font-mono font-bold text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700",
                errorField === "month" && ERR_CLASS
              )}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onMonthStep(1)}
              className="h-7 w-7 p-0 border-slate-300 dark:border-slate-700"
              title="เดือนถัดไป"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            {availableMonths.length > 0 && (
              <select
                value={availableMonths.some((m) => m.month === monthInput) ? monthInput : ""}
                onChange={(e) => {
                  if (e.target.value) onSelectAvailableMonth(e.target.value)
                }}
                className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-700 dark:text-slate-200"
                title="เลือกเดือนที่มีข้อมูล"
              >
                <option value="" disabled>
                  เลือกงวดที่มีข้อมูล
                </option>
                {availableMonths.map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.month} ({m.count} รายการ)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="relative flex-1 min-w-52">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหาเลขที่ใบกำกับ / ชื่อรายการ / ผู้ขาย..."
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
            />
          </div>
        </div>

        {criteriaError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{criteriaError}</span>
          </div>
        )}
      </div>
    </>
  )
}
