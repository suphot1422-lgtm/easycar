"use client"

import React from "react"
import { Search, X } from "lucide-react"
import { LookupOption } from "../_shared/report-utils"

interface Icr260FilterBarProps {
  companies: LookupOption[]
  warehouses: LookupOption[]
  selectTypes: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  monthYear: string
  onMonthYearChange: (v: string) => void
  selectType: string
  onSelectTypeChange: (v: string) => void
  lot: string
  onLotChange: (v: string) => void
  warehouseFrom: string
  onWarehouseFromChange: (v: string) => void
  warehouseTo: string
  onWarehouseToChange: (v: string) => void
  itemCode: string
  onItemCodeChange: (v: string) => void
  frameNo: string
  onFrameNoChange: (v: string) => void
  searchQuery: string
  onSearchChange: (v: string) => void
}

const SELECT_CLS =
  "h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
const INPUT_CLS =
  "h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

export function Icr260FilterBar({
  companies,
  warehouses,
  selectTypes,
  companyCode,
  onCompanyChange,
  monthYear,
  onMonthYearChange,
  selectType,
  onSelectTypeChange,
  lot,
  onLotChange,
  warehouseFrom,
  onWarehouseFromChange,
  warehouseTo,
  onWarehouseToChange,
  itemCode,
  onItemCodeChange,
  frameNo,
  onFrameNoChange,
  searchQuery,
  onSearchChange,
}: Icr260FilterBarProps) {
  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/50 border-b border-border px-4 py-2 space-y-1.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0 w-10">บริษัท</span>
          <select value={companyCode} onChange={(e) => onCompanyChange(e.target.value)} className={SELECT_CLS}>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">เดือน/ปี</span>
          <input
            type="text"
            value={monthYear}
            onChange={(e) => onMonthYearChange(e.target.value)}
            placeholder="ดด/ปป (ล่าสุด)"
            className={`${INPUT_CLS} font-mono`}
          />
        </div>
        <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">รูปแบบ</span>
          <select value={selectType} onChange={(e) => onSelectTypeChange(e.target.value)} className={SELECT_CLS}>
            {selectTypes.map((st) => (
              <option key={st.code} value={st.code}>{st.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">แสดง Lot/ตัวถัง</span>
          <select value={lot} onChange={(e) => onLotChange(e.target.value)} className={SELECT_CLS}>
            <option value="N">ไม่แสดง</option>
            <option value="Y">แสดงเลขตัวถัง/Lot</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0 w-10">คลัง</span>
          <select value={warehouseFrom} onChange={(e) => onWarehouseFromChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">ถึงคลัง</span>
          <select value={warehouseTo} onChange={(e) => onWarehouseToChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทั้งหมด</option>
            {warehouses.map((w) => (
              <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">รหัสสินค้า</span>
          <input
            type="text"
            value={itemCode}
            onChange={(e) => onItemCodeChange(e.target.value)}
            placeholder="กรองรหัสสินค้า..."
            className={`${INPUT_CLS} font-mono`}
          />
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">เลขตัวถัง</span>
          <input
            type="text"
            value={frameNo}
            onChange={(e) => onFrameNoChange(e.target.value)}
            placeholder="กรองเลขตัวถัง..."
            className={`${INPUT_CLS} font-mono`}
          />
        </div>
        <div className="md:col-span-4 relative flex items-center min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, สี, คลัง..."
            className={`${INPUT_CLS} pl-7 pr-6`}
          />
          {searchQuery && (
            <button type="button" onClick={() => onSearchChange("")} className="absolute right-1.5 text-slate-400 hover:text-slate-600" aria-label="ล้างคำค้นหา">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
