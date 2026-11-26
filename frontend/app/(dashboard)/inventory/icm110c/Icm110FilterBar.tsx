"use client"

import React from "react"
import { AlertCircle, Check, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { DOC_TYPE_TITLES, LookupOption } from "./types"

interface Icm110FilterBarProps {
  companies: LookupOption[]
  branches: LookupOption[]
  warehouses: LookupOption[]
  filterCompany: string
  onFilterCompanyChange: (v: string) => void
  filterBranch: string
  onFilterBranchChange: (v: string) => void
  filterPeriod: string
  onFilterPeriodChange: (v: string) => void
  filterDocCode: string
  onFilterDocCodeChange: (v: string) => void
  filterWarehouse: string
  onFilterWarehouseChange: (v: string) => void
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  statusFilter: "ALL" | "A" | "I"
  onStatusFilterChange: (v: "ALL" | "A" | "I") => void
  manageFilter: "ALL" | "EDITABLE" | "LOCKED"
  onManageFilterChange: (v: "ALL" | "EDITABLE" | "LOCKED") => void
  searchQuery: string
  onSearchQueryChange: (v: string) => void
  onShowAllDates: () => void
  onResetFilters: () => void
  listError: string
  listSuccess: string
  onDismissSuccess: () => void
}

const LBL = "font-medium text-muted-foreground shrink-0 whitespace-nowrap"
const SEL = "flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0"

export function Icm110FilterBar(p: Icm110FilterBarProps) {
  return (
    <div className="rounded-md border bg-card px-3 py-2 shadow-xs space-y-2 text-xs shrink-0">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-x-3 gap-y-2 items-center">
        <div className="lg:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>บริษัท</span>
          <select
            value={p.filterCompany}
            onChange={(e) => p.onFilterCompanyChange(e.target.value)}
            className={SEL}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
            <option value="ALL">ทุกบริษัท</option>
          </select>
        </div>

        <div className="lg:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>สาขา</span>
          <select
            value={p.filterBranch}
            onChange={(e) => p.onFilterBranchChange(e.target.value)}
            className={SEL}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
            <option value="ALL">ทุกสาขา</option>
          </select>
        </div>

        <div className="lg:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>งวดบัญชี</span>
          <Input
            maxLength={5}
            value={p.filterPeriod}
            onChange={(e) => p.onFilterPeriodChange(e.target.value)}
            className="h-7 flex-1 text-center text-xs font-mono"
          />
        </div>

        <div className="lg:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>ประเภทเอกสาร</span>
          <select
            value={p.filterDocCode}
            onChange={(e) => p.onFilterDocCodeChange(e.target.value)}
            className={`${SEL} font-semibold`}
          >
            <option value="ALL">ทั้งหมด</option>
            {Object.entries(DOC_TYPE_TITLES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>คลังสินค้า</span>
          <select
            value={p.filterWarehouse}
            onChange={(e) => p.onFilterWarehouseChange(e.target.value)}
            className={SEL}
          >
            <option value="ALL">ทุกคลัง</option>
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-border">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={LBL}>ช่วงวันที่</span>
          <div className="w-28">
            <AS400DatePicker value={p.dateFrom} onChange={p.onDateFromChange} className="h-7 text-xs" />
          </div>
          <span className="text-muted-foreground">ถึง</span>
          <div className="w-28">
            <AS400DatePicker value={p.dateTo} onChange={p.onDateToChange} className="h-7 text-xs" />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">สถานะเอกสาร:</span>
          <select
            value={p.statusFilter}
            onChange={(e) => p.onStatusFilterChange(e.target.value as "ALL" | "A" | "I")}
            className="h-7 rounded border border-input bg-background px-2 text-xs font-semibold"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="I">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">การจัดการ:</span>
          <select
            value={p.manageFilter}
            onChange={(e) => p.onManageFilterChange(e.target.value as "ALL" | "EDITABLE" | "LOCKED")}
            className="h-7 rounded border border-input bg-background px-2 text-xs font-semibold"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="EDITABLE">แก้ไขได้</option>
            <option value="LOCKED">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              maxLength={30}
              value={p.searchQuery}
              onChange={(e) => p.onSearchQueryChange(e.target.value)}
              placeholder="ค้นหาเลขที่เอกสาร รหัสสินค้า เลขคัสซี หรือคำอธิบาย"
              className="h-7 pl-8 text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={p.onShowAllDates}
            className="h-7 px-2.5 text-xs shrink-0"
          >
            แสดงทุกช่วงวันที่
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={p.onResetFilters}
            className="h-7 px-2.5 text-xs shrink-0"
          >
            ล้างตัวกรอง
          </Button>
        </div>
      </div>

      {p.listError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.listError}</span>
        </div>
      )}

      {p.listSuccess && !p.listError && (
        <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            {p.listSuccess}
          </span>
          <button type="button" onClick={p.onDismissSuccess} className="text-[11px] underline">
            ซ่อนข้อความ
          </button>
        </div>
      )}
    </div>
  )
}
