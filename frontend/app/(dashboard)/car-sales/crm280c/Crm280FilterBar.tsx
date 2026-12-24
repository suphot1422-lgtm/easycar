"use client"

import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { BranchOption, CompanyOption } from "./types"

interface Crm280FilterBarProps {
  companies: CompanyOption[]
  branches: BranchOption[]
  companyFilter: string
  branchFilter: string
  paymentTypeFilter: string
  statusFilter: string
  actionFilter: string
  fromDate: string
  toDate: string
  searchTerm: string
  onCompanyChange: (val: string) => void
  onBranchChange: (val: string) => void
  onPaymentTypeChange: (val: string) => void
  onStatusChange: (val: string) => void
  onActionFilterChange: (val: string) => void
  onFromDateChange: (val: string) => void
  onToDateChange: (val: string) => void
  onSearchChange: (val: string) => void
}

export function Crm280FilterBar({
  companies,
  branches,
  companyFilter,
  branchFilter,
  paymentTypeFilter,
  statusFilter,
  actionFilter,
  fromDate,
  toDate,
  searchTerm,
  onCompanyChange,
  onBranchChange,
  onPaymentTypeChange,
  onStatusChange,
  onActionFilterChange,
  onFromDateChange,
  onToDateChange,
  onSearchChange,
}: Crm280FilterBarProps) {
  const filteredBranches = companyFilter === "ALL"
    ? branches
    : branches.filter((b) => b.company_code === companyFilter)

  return (
    <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5">
      {/* แถวที่ 1: บริษัท · สาขา · วิธีรับเงิน */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท</span>
          <select
            value={companyFilter}
            onChange={(e) => onCompanyChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs min-w-[190px]"
          >
            <option value="ALL">ทั้งหมด</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา</span>
          <select
            value={branchFilter}
            onChange={(e) => onBranchChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs min-w-[160px]"
          >
            <option value="ALL">ทั้งหมด</option>
            {filteredBranches.map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วิธีรับเงิน</span>
          <select
            value={paymentTypeFilter}
            onChange={(e) => onPaymentTypeChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="1">1 — สด</option>
            <option value="2">2 — โอน</option>
            <option value="3">3 — เช็ค</option>
            <option value="4">4 — บัตรเครดิต</option>
          </select>
        </div>
      </div>

      {/* แถวที่ 2: ช่วงวันที่ · สถานะเอกสาร · การจัดการ · ค้นหาสด */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ช่วงวันที่</span>
          <AS400DatePicker
            value={fromDate}
            onChange={onFromDateChange}
            inputClassName="h-7 w-24 text-xs"
            placeholder="วว/ดด/ปป"
          />
          <span className="text-slate-400">ถึง</span>
          <AS400DatePicker
            value={toDate}
            onChange={onToDateChange}
            inputClassName="h-7 w-24 text-xs"
            placeholder="วว/ดด/ปป"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สถานะเอกสาร:</span>
          <select
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="C">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">การจัดการ:</span>
          <select
            value={actionFilter}
            onChange={(e) => onActionFilterChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="EDITABLE">แก้ไขได้</option>
            <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาเลขที่เอกสาร / คู่ค้า / เลขตัวถัง / เลขเช็ค / หมายเหตุ..."
            className="h-7 pl-8 pr-7 text-xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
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
