"use client"

import { Input } from "@/components/ui/input"
import { Search } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { LookupOption } from "./types"

interface Crm250FilterBarProps {
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  departmentCode: string
  setDepartmentCode: (v: string) => void
  docType: string
  setDocType: (v: string) => void
  fromDate: string
  setFromDate: (v: string) => void
  toDate: string
  setToDate: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  actionMode: string
  setActionMode: (v: string) => void
  search: string
  setSearch: (v: string) => void
}

export function Crm250FilterBar({
  companies,
  branches,
  departments,
  companyCode,
  setCompanyCode,
  branchCode,
  setBranchCode,
  departmentCode,
  setDepartmentCode,
  docType,
  setDocType,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  statusFilter,
  setStatusFilter,
  actionMode,
  setActionMode,
  search,
  setSearch,
}: Crm250FilterBarProps) {
  const selectCls =
    "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"

  return (
    <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 space-y-2 shadow-sm">
      {/* Row 1: Company, Branch, Department, Doc Type */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท</span>
          <select
            value={companyCode}
            onChange={(e) => {
              setCompanyCode(e.target.value)
              setBranchCode("ALL")
            }}
            className={selectCls}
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
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา</span>
          <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className={selectCls}>
            <option value="ALL">ทั้งหมด</option>
            {branches
              .filter((b) => companyCode === "ALL" || b.company_code === companyCode)
              .map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">แผนก</span>
          <select value={departmentCode} onChange={(e) => setDepartmentCode(e.target.value)} className={selectCls}>
            <option value="ALL">ทั้งหมด</option>
            {departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภท</span>
          <select value={docType} onChange={(e) => setDocType(e.target.value)} className={selectCls}>
            <option value="ALL">ทั้งหมด</option>
            <option value="503">503 — ใบสั่งซื้ออุปกรณ์ตกแต่ง</option>
            <option value="502">502 — ใบสั่งติดตั้งอุปกรณ์ตกแต่ง</option>
            <option value="504">504 — ของแถม TIS</option>
          </select>
        </div>
      </div>

      {/* Row 2: Date Range, Dual Filter (สถานะเอกสาร + การจัดการ), Live Search */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ช่วงวันที่</span>
          <div className="w-[118px]">
            <AS400DatePicker value={fromDate} onChange={setFromDate} className="h-7 text-xs" />
          </div>
          <span className="text-slate-400">ถึง</span>
          <div className="w-[118px]">
            <AS400DatePicker value={toDate} onChange={setToDate} className="h-7 text-xs" />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สถานะเอกสาร:</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectCls}>
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="I">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">การจัดการ:</span>
          <select value={actionMode} onChange={(e) => setActionMode(e.target.value)} className={selectCls}>
            <option value="ALL">ทั้งหมด</option>
            <option value="EDITABLE">แก้ไขได้</option>
            <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขที่เอกสาร / ใบจอง / ร้านค้า / คัสซี / ลูกค้า..."
            className="h-7 pl-8 text-xs"
          />
        </div>
      </div>
    </div>
  )
}
