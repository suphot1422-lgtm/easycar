"use client"

import React from "react"
import { Search, X } from "lucide-react"
import { LookupOption } from "../_shared/report-utils"

interface Icr220FilterBarProps {
  companies: LookupOption[]
  warehouses: LookupOption[]
  selectTypes: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  period: string
  onPeriodChange: (v: string) => void
  selectType: string
  onSelectTypeChange: (v: string) => void
  lot: string
  onLotChange: (v: string) => void
  warehouseFilter: string
  onWarehouseChange: (v: string) => void
  itemCode: string
  onItemCodeChange: (v: string) => void
  searchQuery: string
  onSearchChange: (v: string) => void
}

const SELECT_CLS =
  "h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
const INPUT_CLS =
  "h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

export function Icr220FilterBar({
  companies,
  warehouses,
  selectTypes,
  companyCode,
  onCompanyChange,
  period,
  onPeriodChange,
  selectType,
  onSelectTypeChange,
  lot,
  onLotChange,
  warehouseFilter,
  onWarehouseChange,
  itemCode,
  onItemCodeChange,
  searchQuery,
  onSearchChange,
}: Icr220FilterBarProps) {
  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-1.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
        <div className="md:col-span-4 flex items-center gap-2">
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
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">งวดเดือน</label>
          <input
            type="text"
            maxLength={5}
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            className={`${INPUT_CLS} font-mono text-center`}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">รูปแบบ</label>
          <select value={selectType} onChange={(e) => onSelectTypeChange(e.target.value)} className={SELECT_CLS}>
            {selectTypes.map((st) => (
              <option key={st.code} value={st.code}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">การแยกล็อต</label>
          <select value={lot} onChange={(e) => onLotChange(e.target.value)} className={SELECT_CLS}>
            <option value="N">ไม่แยกล็อต</option>
            <option value="Y">แยกล็อต</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
        <div className="md:col-span-4 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คลังสินค้า</label>
          <select value={warehouseFilter} onChange={(e) => onWarehouseChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทุกคลังสินค้า</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">รหัสสินค้า</label>
          <input
            type="text"
            maxLength={20}
            value={itemCode}
            onChange={(e) => onItemCodeChange(e.target.value)}
            className={`${INPUT_CLS} font-mono`}
          />
        </div>

        <div className="md:col-span-5 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, เลขตัวถัง, คลังสินค้า..."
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
