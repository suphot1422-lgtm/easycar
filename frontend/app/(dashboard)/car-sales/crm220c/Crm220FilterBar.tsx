"use client"

import { Input } from "@/components/ui/input"
import { Search, X } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { InitLookups } from "./types"

interface Crm220FilterBarProps {
  lookups: InitLookups | null
  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  departmentCode: string
  setDepartmentCode: (v: string) => void
  fromDate: string
  setFromDate: (v: string) => void
  toDate: string
  setToDate: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  actionMode: string
  setActionMode: (v: string) => void
  voucherTypeFilter: string
  setVoucherTypeFilter: (v: string) => void
  search: string
  setSearch: (v: string) => void
}

export function Crm220FilterBar({
  lookups,
  companyCode,
  setCompanyCode,
  branchCode,
  setBranchCode,
  departmentCode,
  setDepartmentCode,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  statusFilter,
  setStatusFilter,
  actionMode,
  setActionMode,
  voucherTypeFilter,
  setVoucherTypeFilter,
  search,
  setSearch,
}: Crm220FilterBarProps) {
  const filteredBranches = (lookups?.branches || []).filter(
    (b) => companyCode === "ALL" || b.company_code === companyCode
  )

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-1.5 shrink-0 shadow-xs">
      {/* แถวที่ 1: บริษัท · สาขา · แผนก · ประเภทใบรับเงิน */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท:</span>
          <select
            value={companyCode}
            onChange={(e) => {
              setCompanyCode(e.target.value)
              setBranchCode("ALL")
            }}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            {(lookups?.companies || []).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา:</span>
          <select
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            {filteredBranches.map((b) => (
              <option key={b.full_code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">แผนก:</span>
          <select
            value={departmentCode}
            onChange={(e) => setDepartmentCode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs max-w-[200px]"
          >
            <option value="ALL">ทั้งหมด</option>
            {(lookups?.departments || []).map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภท:</span>
          <select
            value={voucherTypeFilter}
            onChange={(e) => setVoucherTypeFilter(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            {(lookups?.voucher_types || []).map((v) => (
              <option key={v.code} value={v.code}>
                {v.code} — {v.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 2: ช่วงวันที่ · สถานะเอกสาร · การจัดการ · ค้นหาสด */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ช่วงวันที่:</span>
          <div className="w-[120px]">
            <AS400DatePicker value={fromDate} onChange={setFromDate} className="h-7 text-xs" />
          </div>
          <span className="text-slate-400">ถึง</span>
          <div className="w-[120px]">
            <AS400DatePicker value={toDate} onChange={setToDate} className="h-7 text-xs" />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สถานะเอกสาร:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="I">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">การจัดการ:</span>
          <select
            value={actionMode}
            onChange={(e) => setActionMode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="EDITABLE">แก้ไขได้</option>
            <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขที่เอกสาร / ลูกค้า / เลขเช็ค / เลขคัสซี..."
            className="h-7 pl-8 pr-7 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
