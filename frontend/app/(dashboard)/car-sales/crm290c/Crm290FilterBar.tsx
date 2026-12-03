"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Search, X, AlertCircle, CheckCircle2, Unlock } from "lucide-react"
import { MasterOption } from "./types"

interface Crm290FilterBarProps {
  companies: MasterOption[]
  branches: MasterOption[]
  companyCode: string
  branchCode: string
  dateFrom: string
  dateTo: string
  docStatus: string
  actionMode: string
  searchQuery: string
  lockDateFormatted: string
  bannerError: string | null
  bannerSuccess: string | null
  onCompanyChange: (val: string) => void
  onBranchChange: (val: string) => void
  onDateFromChange: (val: string) => void
  onDateToChange: (val: string) => void
  onClearDates: () => void
  onDocStatusChange: (val: string) => void
  onActionModeChange: (val: string) => void
  onSearchChange: (val: string) => void
  onDismissBanner: () => void
}

export function Crm290FilterBar({
  companies,
  branches,
  companyCode,
  branchCode,
  dateFrom,
  dateTo,
  docStatus,
  actionMode,
  searchQuery,
  lockDateFormatted,
  bannerError,
  bannerSuccess,
  onCompanyChange,
  onBranchChange,
  onDateFromChange,
  onDateToChange,
  onClearDates,
  onDocStatusChange,
  onActionModeChange,
  onSearchChange,
  onDismissBanner,
}: Crm290FilterBarProps) {
  const filteredBranches = branches.filter(
    (b) => companyCode === "ALL" || !b.company_code || b.company_code === companyCode
  )

  return (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3.5 py-2 shrink-0 space-y-2">
      {/* Title Row (Clean Thai UI, Zero Buttons on Top Header) */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-rose-600 text-white flex items-center justify-center shrink-0">
            <Unlock className="w-3.5 h-3.5" />
          </div>
          <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            บันทึกการปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข
          </h1>
        </div>
        {lockDateFormatted && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            วันปิดงวดระบบ: <strong className="font-mono text-slate-700 dark:text-slate-200">{lockDateFormatted}</strong>
          </span>
        )}
      </div>

      {/* Row 1: Company / Branch / Date Range */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <label className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">บริษัท:</label>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทั้งหมด</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">สาขา:</label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทั้งหมด</option>
            {filteredBranches.map((b) => (
              <option key={b.full_code || b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">ช่วงวันที่:</span>
          <div className="w-28">
            <AS400DatePicker value={dateFrom} onChange={onDateFromChange} />
          </div>
          <span className="text-slate-400">-</span>
          <div className="w-28">
            <AS400DatePicker value={dateTo} onChange={onDateToChange} />
          </div>
          {(dateFrom || dateTo) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearDates}
              className="h-7 px-1.5 text-slate-400 hover:text-rose-600"
              title="ล้างช่วงวันที่"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Row 2: Dual Filter (สถานะเอกสาร + การจัดการ) + Live Search */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <label className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">สถานะเอกสาร:</label>
          <select
            value={docStatus}
            onChange={(e) => onDocStatusChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="C">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">การจัดการ:</label>
          <select
            value={actionMode}
            onChange={(e) => onActionModeChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="RELEASE">ปล่อยอนุมัติได้</option>
            <option value="APPROVE">อนุมัติพิเศษได้</option>
            <option value="VIEW">ดูข้อมูล / พิมพ์ซ้ำ</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาเลขที่ใบจอง / เลขที่อนุมัติ / ลูกค้า / รุ่นรถ / เลขคัสซี..."
            className="pl-8 pr-7 text-xs h-7 bg-white dark:bg-slate-800/60 border-slate-300 dark:border-slate-700"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Soft-Red Alert Banner / Success Banner */}
      {bannerError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button onClick={onDismissBanner} className="text-rose-500 hover:text-rose-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {bannerSuccess && (
        <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button onClick={onDismissBanner} className="text-emerald-500 hover:text-emerald-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
