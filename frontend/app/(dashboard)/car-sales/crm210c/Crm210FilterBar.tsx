"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Search } from "lucide-react"
import { LookupOption } from "./types"

interface Crm210FilterBarProps {
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  companyCode: string
  branchCode: string
  departmentCode: string
  dateFrom: string
  dateTo: string
  statusFilter: string
  actionModeFilter: string
  search: string
  onCompanyChange: (v: string) => void
  onBranchChange: (v: string) => void
  onDepartmentChange: (v: string) => void
  onDateFromChange: (v: string) => void
  onDateToChange: (v: string) => void
  onStatusChange: (v: string) => void
  onActionModeChange: (v: string) => void
  onSearchChange: (v: string) => void
}

export function Crm210FilterBar({
  companies,
  branches,
  departments,
  companyCode,
  branchCode,
  departmentCode,
  dateFrom,
  dateTo,
  statusFilter,
  actionModeFilter,
  search,
  onCompanyChange,
  onBranchChange,
  onDepartmentChange,
  onDateFromChange,
  onDateToChange,
  onStatusChange,
  onActionModeChange,
  onSearchChange,
}: Crm210FilterBarProps) {
  return (
    <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 space-y-2 shadow-xs">
      {/* Row 1: บริษัท · สาขา · แผนก */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            บริษัท
          </label>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100 min-w-[190px]"
          >
            <option value="ALL">ทั้งหมด</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            สาขา
          </label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100 min-w-[170px]"
          >
            <option value="ALL">ทั้งหมด</option>
            {branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            แผนก
          </label>
          <select
            value={departmentCode}
            onChange={(e) => onDepartmentChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100 min-w-[170px]"
          >
            <option value="ALL">ทั้งหมด</option>
            {departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 2: ช่วงวันที่ · สถานะเอกสาร: · การจัดการ: · ค้นหาสด */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            ช่วงวันที่
          </label>
          <div className="w-[125px]">
            <AS400DatePicker value={dateFrom} onChange={onDateFromChange} className="h-7 text-xs" />
          </div>
          <span className="text-slate-400">ถึง</span>
          <div className="w-[125px]">
            <AS400DatePicker value={dateTo} onChange={onDateToChange} className="h-7 text-xs" />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            สถานะเอกสาร:
          </label>
          <select
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="I">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            การจัดการ:
          </label>
          <select
            value={actionModeFilter}
            onChange={(e) => onActionModeChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="EDITABLE">แก้ไขได้</option>
            <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหา เลขที่ใบขอซื้อ / ลูกค้า / แบบรถ / เลขตัวถัง..."
              className="h-7 pl-8 text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
