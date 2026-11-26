"use client"

import React from "react"
import { AlertCircle, Check, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { BranchOption, CompanyOption, WarehouseOption } from "./types"

interface Icm270FilterBarProps {
  companies: CompanyOption[]
  branches: BranchOption[]
  warehouses: WarehouseOption[]
  filterCompany: string
  onFilterCompanyChange: (v: string) => void
  filterBranch: string
  onFilterBranchChange: (v: string) => void
  filterToWarehouse: string
  onFilterToWarehouseChange: (v: string) => void
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  statusFilter: "ALL" | "A" | "I"
  onStatusFilterChange: (v: "ALL" | "A" | "I") => void
  actionFilter: "ALL" | "CAN_EDIT" | "VIEW_ONLY"
  onActionFilterChange: (v: "ALL" | "CAN_EDIT" | "VIEW_ONLY") => void
  searchQuery: string
  onSearchQueryChange: (v: string) => void
  onShowAllDates: () => void
  onResetDefaults: () => void
  listError: string
  listSuccess: string
  onDismissSuccess: () => void
}

export function Icm270FilterBar(p: Icm270FilterBarProps) {
  const targetWarehouses = p.warehouses.filter((w) => w.code !== "GD1" && w.code !== "W99")

  return (
    <div className="shrink-0 rounded-md border bg-card px-3 py-2 shadow-xs space-y-2 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="font-medium text-muted-foreground shrink-0">บริษัท</span>
          <select
            value={p.filterCompany}
            onChange={(e) => p.onFilterCompanyChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0"
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
            <option value="ALL">ทุกบริษัท</option>
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className="font-medium text-muted-foreground shrink-0">สาขา</span>
          <select
            value={p.filterBranch}
            onChange={(e) => p.onFilterBranchChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0"
          >
            <option value="ALL">ทุกสาขา</option>
            {p.branches.map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2">
          <span className="font-medium text-muted-foreground shrink-0">คลังปลายทาง</span>
          <select
            value={p.filterToWarehouse}
            onChange={(e) => p.onFilterToWarehouseChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0"
          >
            <option value="ALL">ทุกคลัง</option>
            {targetWarehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 flex items-center gap-1.5">
          <span className="font-medium text-muted-foreground shrink-0">ช่วงวันที่</span>
          <div className="w-28">
            <AS400DatePicker value={p.dateFrom} onChange={p.onDateFromChange} className="h-7 text-xs" />
          </div>
          <span className="text-muted-foreground shrink-0">ถึง</span>
          <div className="w-28">
            <AS400DatePicker value={p.dateTo} onChange={p.onDateToChange} className="h-7 text-xs" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-border">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-medium text-muted-foreground">สถานะเอกสาร:</span>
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
          <span className="font-medium text-muted-foreground">การจัดการ:</span>
          <select
            value={p.actionFilter}
            onChange={(e) => p.onActionFilterChange(e.target.value as "ALL" | "CAN_EDIT" | "VIEW_ONLY")}
            className="h-7 rounded border border-input bg-background px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="CAN_EDIT">แก้ไข/ยกเลิกได้</option>
            <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              maxLength={30}
              value={p.searchQuery}
              onChange={(e) => p.onSearchQueryChange(e.target.value)}
              aria-label="ค้นหาเลขที่เอกสาร เลขคัสซี เลขเครื่อง รุ่นรถ หรืออ้างอิง"
              className="h-7 pl-8 text-xs"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={p.onShowAllDates} className="h-7 px-2.5 text-xs shrink-0">
            แสดงทุกช่วงวันที่
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={p.onResetDefaults} className="h-7 px-2.5 text-xs shrink-0">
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
