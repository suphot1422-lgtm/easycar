"use client"

import React from "react"
import { Search, X } from "lucide-react"
import { BranchOption, LookupOption } from "../_shared/report-utils"

interface Icr240FilterBarProps {
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
  selectTypes: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  monthYear: string
  onMonthYearChange: (v: string) => void
  selectType: string
  onSelectTypeChange: (v: string) => void
  fromWhFrom: string
  onFromWhFromChange: (v: string) => void
  fromWhTo: string
  onFromWhToChange: (v: string) => void
  toWhFrom: string
  onToWhFromChange: (v: string) => void
  toWhTo: string
  onToWhToChange: (v: string) => void
  frameFrom: string
  onFrameFromChange: (v: string) => void
  frameTo: string
  onFrameToChange: (v: string) => void
  searchQuery: string
  onSearchChange: (v: string) => void
}

const SELECT_CLS =
  "h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
const INPUT_CLS =
  "h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

export function Icr240FilterBar({
  companies,
  branches,
  warehouses,
  selectTypes,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  monthYear,
  onMonthYearChange,
  selectType,
  onSelectTypeChange,
  fromWhFrom,
  onFromWhFromChange,
  fromWhTo,
  onFromWhToChange,
  toWhFrom,
  onToWhFromChange,
  toWhTo,
  onToWhToChange,
  frameFrom,
  onFrameFromChange,
  frameTo,
  onFrameToChange,
  searchQuery,
  onSearchChange,
}: Icr240FilterBarProps) {
  const filteredBranches = branches.filter(
    (b) => companyCode === "ALL" || !b.company_code || b.company_code === companyCode
  )

  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-1.5">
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

        <div className="md:col-span-3 flex items-center gap-2">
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

        <div className="md:col-span-2 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">งวดเดือน</label>
          <input
            type="text"
            maxLength={5}
            value={monthYear}
            onChange={(e) => onMonthYearChange(e.target.value)}
            className={`${INPUT_CLS} font-mono text-center`}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">รูปแบบ</label>
          <select value={selectType} onChange={(e) => onSelectTypeChange(e.target.value)} className={SELECT_CLS}>
            {selectTypes.map((st) => (
              <option key={st.code} value={st.code}>
                {st.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
        {selectType === "1" ? (
          <>
            <div className="md:col-span-4 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คลังต้นทาง</label>
              <select value={fromWhFrom} onChange={(e) => onFromWhFromChange(e.target.value)} className={SELECT_CLS}>
                <option value="ALL">ทั้งหมด</option>
                {warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
              <span className="text-slate-400 text-[11px]">-</span>
              <select value={fromWhTo} onChange={(e) => onFromWhToChange(e.target.value)} className={SELECT_CLS}>
                <option value="ALL">ทั้งหมด</option>
                {warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คลังปลายทาง</label>
              <select value={toWhFrom} onChange={(e) => onToWhFromChange(e.target.value)} className={SELECT_CLS}>
                <option value="ALL">ทั้งหมด</option>
                {warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
              <span className="text-slate-400 text-[11px]">-</span>
              <select value={toWhTo} onChange={(e) => onToWhToChange(e.target.value)} className={SELECT_CLS}>
                <option value="ALL">ทั้งหมด</option>
                {warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <div className="md:col-span-8 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขตัวถัง</label>
            <input type="text" maxLength={20} value={frameFrom} onChange={(e) => onFrameFromChange(e.target.value)} className={`${INPUT_CLS} font-mono`} />
            <span className="text-slate-400 text-[11px] shrink-0">ถึง</span>
            <input type="text" maxLength={20} value={frameTo} onChange={(e) => onFrameToChange(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
        )}

        <div className="md:col-span-4 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, คลัง, เลขตัวถัง..."
            className={`${INPUT_CLS} pl-8 pr-7`}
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
