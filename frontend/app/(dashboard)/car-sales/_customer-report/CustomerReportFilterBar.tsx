"use client"

import React from "react"
import { RefreshCw, Search } from "lucide-react"
import { BranchOption, CustomerReportMode, LookupOption } from "./types"

interface CustomerReportFilterBarProps {
  mode: CustomerReportMode
  companies: LookupOption[]
  branches: BranchOption[]
  statusTypes: LookupOption[]
  companyCode: string
  branchCode: string
  statusType: string
  custFrom: string
  custTo: string
  searchQuery: string
  loading: boolean
  onCompanyChange: (val: string) => void
  onBranchChange: (val: string) => void
  onStatusTypeChange: (val: string) => void
  onCustFromChange: (val: string) => void
  onCustToChange: (val: string) => void
  onSearchChange: (val: string) => void
  onRefresh: () => void
}

export function CustomerReportFilterBar({
  mode,
  companies,
  branches,
  statusTypes,
  companyCode,
  branchCode,
  statusType,
  custFrom,
  custTo,
  searchQuery,
  loading,
  onCompanyChange,
  onBranchChange,
  onStatusTypeChange,
  onCustFromChange,
  onCustToChange,
  onSearchChange,
  onRefresh,
}: CustomerReportFilterBarProps) {
  const isGuarantor = mode === "CRR120C"
  const isStatusReport = mode === "CRR130C"
  const personLabel = isGuarantor ? "รหัสผู้ค้ำประกัน" : "รหัสลูกค้า"

  const filteredBranches =
    companyCode === "ALL"
      ? branches
      : branches.filter((b) => !b.company_code || b.company_code === companyCode)

  return (
    <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
            บริษัท:
          </label>
          <select
            value={companyCode}
            onChange={(e) => {
              onCompanyChange(e.target.value)
              onBranchChange("ALL")
            }}
            className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทุกบริษัท</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
            สาขา:
          </label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทุกสาขา</option>
            {filteredBranches.map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        {isStatusReport && (
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
              ประเภทสถานะลูกค้า:
            </label>
            <select
              value={statusType}
              onChange={(e) => onStatusTypeChange(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทุกประเภทสถานะ</option>
              {statusTypes.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.code} — {st.name}
                </option>
              ))}
              <option value="__EMPTY__">ไม่ระบุสถานะ</option>
            </select>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
            {personLabel}:
          </label>
          <input
            type="text"
            value={custFrom}
            onChange={(e) => onCustFromChange(e.target.value)}
            placeholder="ตั้งแต่รหัส"
            className="h-7 w-28 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100"
          />
          <span className="text-slate-400">ถึง</span>
          <input
            type="text"
            value={custTo}
            onChange={(e) => onCustToChange(e.target.value)}
            placeholder="ถึงรหัส"
            className="h-7 w-28 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหาชื่อ, เลขบัตร, เบอร์โทร, ที่อยู่..."
              className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>ดึงข้อมูล (F5)</span>
          </button>
        </div>
      </div>
    </div>
  )
}
