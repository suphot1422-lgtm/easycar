"use client"

import React from "react"
import { AlertCircle, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  BranchOption,
  DocTypeOption,
  LookupOption,
  PRINT_FORM_LABELS,
  PrintFormType,
} from "./types"

interface Icr110FilterBarProps {
  companies: LookupOption[]
  branches: BranchOption[]
  docTypes: DocTypeOption[]
  filterCompany: string
  onFilterCompanyChange: (v: string) => void
  filterBranch: string
  onFilterBranchChange: (v: string) => void
  filterDocCode: string
  onFilterDocCodeChange: (v: string) => void
  docNoFrom: string
  onDocNoFromChange: (v: string) => void
  docNoTo: string
  onDocNoToChange: (v: string) => void
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  statusFilter: "ALL" | "A" | "I"
  onStatusFilterChange: (v: "ALL" | "A" | "I") => void
  formFilter: "ALL" | PrintFormType
  onFormFilterChange: (v: "ALL" | PrintFormType) => void
  searchQuery: string
  onSearchQueryChange: (v: string) => void
  onShowAllDates: () => void
  onResetDefaults: () => void
  listError: string
}

export function Icr110FilterBar(p: Icr110FilterBarProps) {
  return (
    <div className="rounded-md border bg-card p-2.5 shadow-xs space-y-2 text-xs shrink-0">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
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

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className="font-medium text-muted-foreground shrink-0">สาขา</span>
          <select
            value={p.filterBranch}
            onChange={(e) => p.onFilterBranchChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs min-w-0"
          >
            <option value="ALL">ทุกสาขา</option>
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className="font-medium text-muted-foreground shrink-0">ประเภทเอกสาร</span>
          <select
            value={p.filterDocCode}
            onChange={(e) => p.onFilterDocCodeChange(e.target.value)}
            className="flex-1 h-7 rounded border border-input bg-background px-2 text-xs font-semibold min-w-0"
          >
            <option value="ALL">ทุกประเภทเอกสาร</option>
            {p.docTypes.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className="font-medium text-muted-foreground shrink-0">เลขที่</span>
          <Input
            maxLength={6}
            value={p.docNoFrom}
            onChange={(e) => p.onDocNoFromChange(e.target.value.replace(/\D/g, ""))}
            placeholder="ตั้งแต่"
            className="h-7 flex-1 min-w-0 text-xs font-mono text-center"
          />
          <span className="text-muted-foreground">–</span>
          <Input
            maxLength={6}
            value={p.docNoTo}
            onChange={(e) => p.onDocNoToChange(e.target.value.replace(/\D/g, ""))}
            placeholder="ถึง"
            className="h-7 flex-1 min-w-0 text-xs font-mono text-center"
          />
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
            value={p.formFilter}
            onChange={(e) => p.onFormFilterChange(e.target.value as "ALL" | PrintFormType)}
            className="h-7 rounded border border-input bg-background px-2 text-xs"
          >
            <option value="ALL">แบบฟอร์มทั้งหมด</option>
            {(Object.keys(PRINT_FORM_LABELS) as PrintFormType[]).map((k) => (
              <option key={k} value={k}>
                {PRINT_FORM_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              maxLength={40}
              value={p.searchQuery}
              onChange={(e) => p.onSearchQueryChange(e.target.value)}
              placeholder="ค้นหาเลขที่เอกสาร, เลขตัวถัง, รหัสสินค้า หรือหมายเหตุ..."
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
            onClick={p.onResetDefaults}
            className="h-7 px-2.5 text-xs shrink-0"
          >
            รีเซ็ตค่าเริ่มต้น
          </Button>
        </div>
      </div>

      {p.listError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.listError}</span>
        </div>
      )}
    </div>
  )
}
