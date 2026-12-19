"use client"

import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Search, X } from "lucide-react"
import { LookupOption } from "./types"

interface Crm260FilterBarProps {
  companies: LookupOption[]
  branches: LookupOption[]
  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  fromDate: string
  setFromDate: (v: string) => void
  toDate: string
  setToDate: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  actionFilter: string
  setActionFilter: (v: string) => void
  search: string
  setSearch: (v: string) => void
}

export function Crm260FilterBar({
  companies,
  branches,
  companyCode,
  setCompanyCode,
  branchCode,
  setBranchCode,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  statusFilter,
  setStatusFilter,
  actionFilter,
  setActionFilter,
  search,
  setSearch,
}: Crm260FilterBarProps) {
  return (
    <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 space-y-2 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            บริษัท
          </label>
          <select
            value={companyCode}
            onChange={(e) => setCompanyCode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
            ช่วงวันที่
          </label>
          <AS400DatePicker
            value={fromDate}
            onChange={setFromDate}
            className="h-7 w-[112px] text-xs"
          />
          <span className="text-slate-400">ถึง</span>
          <AS400DatePicker
            value={toDate}
            onChange={setToDate}
            className="h-7 w-[112px] text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            สถานะเอกสาร:
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="APPROVABLE">รออนุมัติ (อนุมัติได้)</option>
            <option value="APPROVED">อนุมัติแล้ว (ยกเลิกอนุมัติได้)</option>
            <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
          </select>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            ค้นหา
          </label>
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="เลขที่ใบสั่ง / ผู้จำหน่าย / เลขตัวถัง / แบบรถ..."
              className="h-7 pl-7 pr-7 text-xs"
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
    </div>
  )
}
