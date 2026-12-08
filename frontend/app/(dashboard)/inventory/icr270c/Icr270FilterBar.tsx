"use client"

import React from "react"
import { Search, X } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Button } from "@/components/ui/button"
import { LookupOption } from "../_shared/report-utils"

interface Icr270FilterBarProps {
  companies: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  productFrom: string
  onProductFromChange: (v: string) => void
  productTo: string
  onProductToChange: (v: string) => void
  searchQuery: string
  onSearchChange: (v: string) => void
}

const SELECT_CLS =
  "h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
const INPUT_CLS =
  "h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

export function Icr270FilterBar({
  companies,
  companyCode,
  onCompanyChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  productFrom,
  onProductFromChange,
  productTo,
  onProductToChange,
  searchQuery,
  onSearchChange,
}: Icr270FilterBarProps) {
  return (
    <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/50 border-b border-border px-4 py-2 space-y-1.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
        <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0 w-10">บริษัท</span>
          <select value={companyCode} onChange={(e) => onCompanyChange(e.target.value)} className={SELECT_CLS}>
            <option value="ALL">ทุกบริษัท</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">รับเข้าตั้งแต่</span>
          <AS400DatePicker value={dateFrom} onChange={onDateFromChange} className="h-7 text-xs flex-1" />
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">ถึงวันที่</span>
          <AS400DatePicker value={dateTo} onChange={onDateToChange} className="h-7 text-xs flex-1" />
        </div>
        <div className="md:col-span-2 flex items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs px-2.5 w-full"
            onClick={() => {
              onDateFromChange("")
              onDateToChange("")
            }}
          >
            ทุกวันที่
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">รหัสสินค้า</span>
          <input
            type="text"
            value={productFrom}
            onChange={(e) => onProductFromChange(e.target.value)}
            placeholder="ตั้งแต่รหัสสินค้า..."
            className={`${INPUT_CLS} font-mono`}
          />
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 shrink-0">ถึงรหัส</span>
          <input
            type="text"
            value={productTo}
            onChange={(e) => onProductToChange(e.target.value)}
            placeholder="ถึงรหัสสินค้า..."
            className={`${INPUT_CLS} font-mono`}
          />
        </div>
        <div className="md:col-span-6 relative flex items-center min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, สี, เลขตัวถัง, เลขเครื่องยนต์..."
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
