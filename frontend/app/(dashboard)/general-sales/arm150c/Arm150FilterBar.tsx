"use client"

import React from "react"
import { AlertCircle, Check, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import { ERROR_INPUT_CLS, LookupOption } from "./types"

interface Arm150FilterBarProps {
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  filterCompany: string
  onFilterCompanyChange: (v: string) => void
  filterBranch: string
  onFilterBranchChange: (v: string) => void
  filterGlPeriod: string
  onFilterGlPeriodChange: (v: string) => void
  filterDepartment: string
  onFilterDepartmentChange: (v: string) => void
  filterDocType: string
  onFilterDocTypeChange: (v: string) => void
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  statusFilter: "ALL" | "A" | "I"
  onStatusFilterChange: (v: "ALL" | "A" | "I") => void
  lockFilter: string
  onLockFilterChange: (v: string) => void
  searchQuery: string
  onSearchQueryChange: (v: string) => void
  onSearch: () => void
  onShowAllDates: () => void
  onResetDefaults: () => void
  onOpenLookup: (kind: "COMPANY" | "BRANCH" | "FILTER_DEPARTMENT") => void
  listError: string
  listSuccess: string
  onDismissSuccess: () => void
  listErrorFields?: Record<string, boolean>
}

export function Arm150FilterBar(p: Arm150FilterBarProps) {
  const errFields = p.listErrorFields || {}

  return (
    <div className="rounded-md border bg-card p-3 shadow-xs space-y-2 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5">
          <span className="w-10 text-right font-medium text-muted-foreground shrink-0">บริษัท</span>
          <select
            value={p.filterCompany}
            onChange={(e) => p.onFilterCompanyChange(e.target.value)}
            className={cn(
              "flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0",
              errFields.company && ERROR_INPUT_CLS
            )}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
            <option value="ALL">ทุกบริษัท</option>
          </select>
          <button
            type="button"
            onClick={() => p.onOpenLookup("COMPANY")}
            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0"
          >
            F2
          </button>
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5">
          <span className="w-10 text-right font-medium text-muted-foreground shrink-0">สาขา</span>
          <select
            value={p.filterBranch}
            onChange={(e) => p.onFilterBranchChange(e.target.value)}
            className={cn(
              "flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0",
              errFields.branch && ERROR_INPUT_CLS
            )}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
            <option value="ALL">ทุกสาขา</option>
          </select>
          <button
            type="button"
            onClick={() => p.onOpenLookup("BRANCH")}
            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0"
          >
            F2
          </button>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5">
          <span className="font-medium text-muted-foreground shrink-0">งวดบัญชี</span>
          <Input
            maxLength={5}
            value={p.filterGlPeriod}
            onChange={(e) => p.onFilterGlPeriodChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && p.onSearch()}
            placeholder="ดด/ปป"
            className={cn(
              "h-7 flex-1 text-center text-xs font-mono",
              errFields.glPeriod && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5">
          <span className="font-medium text-muted-foreground shrink-0">แผนก</span>
          <select
            value={p.filterDepartment}
            onChange={(e) => p.onFilterDepartmentChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0"
          >
            <option value="ALL">ทุกแผนก</option>
            {p.departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => p.onOpenLookup("FILTER_DEPARTMENT")}
            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0"
          >
            F2
          </button>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5">
          <span className="font-medium text-muted-foreground shrink-0">ประเภท</span>
          <select
            value={p.filterDocType}
            onChange={(e) => p.onFilterDocTypeChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs font-semibold min-w-0"
          >
            <option value="ALL">ทุกประเภทเอกสาร</option>
            <option value="15">ทุกใบลดหนี้</option>
            <option value="151">151 — ใบลดหนี้ (ปรับราคา)</option>
            <option value="153">153 — ใบลดหนี้ (รับคืนสินค้า)</option>
            <option value="154">154 — ใบลดหนี้ (รับคืนและลดหนี้)</option>
            <option value="13">ทุกใบเพิ่มหนี้</option>
            <option value="131">131 — ใบเพิ่มหนี้ (ปรับราคา)</option>
            <option value="133">133 — ใบเพิ่มหนี้ (เบิกเพิ่มสินค้า)</option>
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-border">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-medium text-muted-foreground">ช่วงวันที่</span>
          <div className="w-28">
            <AS400DatePicker value={p.dateFrom} onChange={p.onDateFromChange} className="h-7 text-xs" />
          </div>
          <span className="text-muted-foreground">ถึง</span>
          <div className="w-28">
            <AS400DatePicker value={p.dateTo} onChange={p.onDateToChange} className="h-7 text-xs" />
          </div>
        </div>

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
            value={p.lockFilter}
            onChange={(e) => p.onLockFilterChange(e.target.value)}
            className="h-7 rounded border border-input bg-background px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="EDITABLE">แก้ไข/ยกเลิก</option>
            <option value="LOCKED">ดูข้อมูล / พิมพ์ซ้ำ</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[260px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              maxLength={30}
              value={p.searchQuery}
              onChange={(e) => p.onSearchQueryChange(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && p.onSearch()}
              placeholder="เลขที่เอกสาร, ใบกำกับอ้างอิง, รหัสลูกหนี้, ตัวถัง หรือหมายเหตุ..."
              className="h-7 pl-8 text-xs"
            />
          </div>
          <Button
            type="button"
            size="sm"
            onClick={p.onSearch}
            className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
          >
            ค้นหา
          </Button>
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
            onClick={p.onResetDefaults}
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
