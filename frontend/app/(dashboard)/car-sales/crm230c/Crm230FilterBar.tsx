"use client"

import { Input } from "@/components/ui/input"
import { Search, RefreshCw } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { LookupItem } from "./types"

interface Crm230FilterBarProps {
  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  docStatus: string
  setDocStatus: (v: string) => void
  actionMode: string
  setActionMode: (v: string) => void
  dateFrom: string
  setDateFrom: (v: string) => void
  dateTo: string
  setDateTo: (v: string) => void
  searchQuery: string
  setSearchQuery: (v: string) => void
  companies: LookupItem[]
  branches: LookupItem[]
  onRefresh: () => void
  loading: boolean
}

export function Crm230FilterBar({
  companyCode,
  setCompanyCode,
  branchCode,
  setBranchCode,
  docStatus,
  setDocStatus,
  actionMode,
  setActionMode,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  searchQuery,
  setSearchQuery,
  companies,
  branches,
  onRefresh,
  loading,
}: Crm230FilterBarProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 space-y-2 shrink-0 shadow-xs">
      {/* แถวที่ 1: บริษัท · สาขา · ช่วงวันที่ */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท</label>
          <select
            value={companyCode}
            onChange={(e) => setCompanyCode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs min-w-[160px]"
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
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา</label>
          <select
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs min-w-[160px]"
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
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ช่วงวันที่</label>
          <div className="w-28">
            <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="h-7 text-xs" />
          </div>
          <span className="text-slate-400">ถึง</span>
          <div className="w-28">
            <AS400DatePicker value={dateTo} onChange={setDateTo} className="h-7 text-xs" />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: สถานะเอกสาร · การจัดการ · ค้นหาสด */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สถานะเอกสาร:</label>
          <select
            value={docStatus}
            onChange={(e) => setDocStatus(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="A">ปกติ</option>
            <option value="C">ยกเลิก</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">การจัดการ:</label>
          <select
            value={actionMode}
            onChange={(e) => setActionMode(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="PENDING">รออนุมัติ</option>
            <option value="APPROVED">อนุมัติแล้ว</option>
            <option value="REJECTED">ไม่อนุมัติ</option>
          </select>
        </div>

        <div className="flex-1 min-w-[240px] flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขที่ใบจอง / เลขที่อนุมัติ / ลูกค้า / เลขตัวถัง / แบบรถ..."
              className="h-7 pl-8 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>
    </div>
  )
}
