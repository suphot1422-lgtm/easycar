"use client"

import React from "react"
import { Search, X } from "lucide-react"
import { CheckTypeOption, LookupOption } from "./types"

interface Icr120FilterBarProps {
  companies: LookupOption[]
  warehouses: LookupOption[]
  checkTypes: CheckTypeOption[]
  companyCode: string
  onCompanyChange: (val: string) => void
  checkType: string
  onCheckTypeChange: (val: string) => void
  warehouseFilter: string
  onWarehouseChange: (val: string) => void
  statusFilter: string
  onStatusChange: (val: string) => void
  searchQuery: string
  onSearchChange: (val: string) => void
}

const SELECT_CLS =
  "h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

export function Icr120FilterBar({
  companies,
  warehouses,
  checkTypes,
  companyCode,
  onCompanyChange,
  checkType,
  onCheckTypeChange,
  warehouseFilter,
  onWarehouseChange,
  statusFilter,
  onStatusChange,
  searchQuery,
  onSearchChange,
}: Icr120FilterBarProps) {
  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-1.5">
      {/* Row 1: บริษัท, คู่แฟ้มเปรียบเทียบ */}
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

        <div className="md:col-span-8 flex items-center gap-2">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
            คู่แฟ้มเปรียบเทียบ
          </label>
          <select value={checkType} onChange={(e) => onCheckTypeChange(e.target.value)} className={SELECT_CLS}>
            {checkTypes.map((ct) => (
              <option key={ct.code} value={ct.code}>
                {ct.code === "ALL" ? ct.name : `${ct.code} — ${ct.name}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 2: คลังสินค้า, ผลการตรวจ, ค้นหา */}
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
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ผลการตรวจ</label>
          <select value={statusFilter} onChange={(e) => onStatusChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            <option value="VARIANCE">เฉพาะที่มีผลต่าง</option>
            <option value="BALANCED">เฉพาะที่ตรงกัน</option>
          </select>
        </div>

        <div className="md:col-span-5 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, สี, เลขตัวถัง, คลังสินค้า..."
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
