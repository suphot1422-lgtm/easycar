"use client"

import React from "react"
import { Search, X } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { BranchOption, LookupOption } from "./types"

interface Icr130FilterBarProps {
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
  docCodes: LookupOption[]
  companyCode: string
  onCompanyChange: (val: string) => void
  branchCode: string
  onBranchChange: (val: string) => void
  dateFrom: string
  onDateFromChange: (val: string) => void
  dateTo: string
  onDateToChange: (val: string) => void
  onClearDates: () => void
  sortBy: "1" | "2"
  onSortByChange: (val: "1" | "2") => void
  fromWhFrom: string
  onFromWhFromChange: (val: string) => void
  fromWhTo: string
  onFromWhToChange: (val: string) => void
  toWhFrom: string
  onToWhFromChange: (val: string) => void
  toWhTo: string
  onToWhToChange: (val: string) => void
  docCode: string
  onDocCodeChange: (val: string) => void
  searchQuery: string
  onSearchChange: (val: string) => void
}

const SELECT_CLS =
  "h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

export function Icr130FilterBar({
  companies,
  branches,
  warehouses,
  docCodes,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  onClearDates,
  sortBy,
  onSortByChange,
  fromWhFrom,
  onFromWhFromChange,
  fromWhTo,
  onFromWhToChange,
  toWhFrom,
  onToWhFromChange,
  toWhTo,
  onToWhToChange,
  docCode,
  onDocCodeChange,
  searchQuery,
  onSearchChange,
}: Icr130FilterBarProps) {
  const filteredBranches = branches.filter(
    (b) => companyCode === "ALL" || !b.company_code || b.company_code === companyCode
  )

  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-1.5">
      {/* Row 1: บริษัท, สาขา, ช่วงวันที่, การจัดเรียง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">บริษัท</label>
          <select value={companyCode} onChange={(e) => onCompanyChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทุกบริษัท</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">สาขา</label>
          <select value={branchCode} onChange={(e) => onBranchChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทุกสาขา</option>
            {filteredBranches.map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ช่วงวันที่</label>
          <AS400DatePicker value={dateFrom} onChange={onDateFromChange} className="h-7 text-xs w-28" />
          <span className="text-slate-400 text-[11px] shrink-0">ถึง</span>
          <AS400DatePicker value={dateTo} onChange={onDateToChange} className="h-7 text-xs w-28" />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={onClearDates}
              className="h-7 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 hover:bg-slate-100 shrink-0"
              title="ล้างช่วงวันที่เพื่อแสดงข้อมูลย้อนหลังทั้งหมด"
            >
              ทุกวันที่
            </button>
          )}
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">จัดเรียง</label>
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as "1" | "2")}
            className={SELECT_CLS}
          >
            <option value="1">1 — ตามคลังสินค้า</option>
            <option value="2">2 — ตามเลขที่เอกสาร</option>
          </select>
        </div>
      </div>

      {/* Row 2: คลังต้นทาง, คลังปลายทาง, เอกสาร, ค้นหา */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คลังต้นทาง</label>
          <select value={fromWhFrom} onChange={(e) => onFromWhFromChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
          <span className="text-slate-400 text-[11px] shrink-0">-</span>
          <select value={fromWhTo} onChange={(e) => onFromWhToChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คลังปลายทาง</label>
          <select value={toWhFrom} onChange={(e) => onToWhFromChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
          <span className="text-slate-400 text-[11px] shrink-0">-</span>
          <select value={toWhTo} onChange={(e) => onToWhToChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เอกสาร</label>
          <select value={docCode} onChange={(e) => onDocCodeChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทุกประเภทเอกสาร</option>
            {docCodes.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, เลขตัวถัง, เลขที่..."
            className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-7 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="ล้างคำค้นหา"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
