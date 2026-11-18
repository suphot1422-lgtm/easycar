"use client"

import React from "react"
import { Search, ShoppingCart, AlertCircle, CheckCircle2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import {
  CodeOptionItem,
  FilterActionMode,
  INPUT_ERROR_CLASS,
  LookupModalType,
} from "./types"

interface Arm120FilterBarProps {
  totalOrdersCount: number
  totalAmountSum: number
  companies: CodeOptionItem[]
  branches: CodeOptionItem[]
  departments: CodeOptionItem[]
  fiscalYears: number[]
  filterCompany: string
  setFilterCompany: (v: string) => void
  onCompanyBlur: () => void
  filterBranch: string
  setFilterBranch: (v: string) => void
  onBranchBlur: () => void
  filterFiscalYear: string
  setFilterFiscalYear: (v: string) => void
  filterTxnMonth: string
  setFilterTxnMonth: (v: string) => void
  departmentFilter: string
  setDepartmentFilter: (v: string) => void
  onDepartmentBlur: () => void
  filterDocCode: string
  setFilterDocCode: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  approvalStatusFilter: string
  setApprovalStatusFilter: (v: string) => void
  dateFrom: string
  setDateFrom: (v: string) => void
  dateTo: string
  setDateTo: (v: string) => void
  searchQuery: string
  setSearchQuery: (v: string) => void
  filterAction: FilterActionMode
  setFilterAction: (v: FilterActionMode) => void
  onOpenLookup: (t: Exclude<LookupModalType, null>) => void
  listError: string | null
  listSuccess: string | null
  errorFields: Set<string>
  clearListFieldError: (key: string) => void
  onClearSuccess: () => void
}

export function Arm120FilterBar({
  totalOrdersCount,
  totalAmountSum,
  companies,
  branches,
  departments,
  fiscalYears,
  filterCompany,
  setFilterCompany,
  onCompanyBlur,
  filterBranch,
  setFilterBranch,
  onBranchBlur,
  filterFiscalYear,
  setFilterFiscalYear,
  filterTxnMonth,
  setFilterTxnMonth,
  departmentFilter,
  setDepartmentFilter,
  onDepartmentBlur,
  filterDocCode,
  setFilterDocCode,
  statusFilter,
  setStatusFilter,
  approvalStatusFilter,
  setApprovalStatusFilter,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  searchQuery,
  setSearchQuery,
  filterAction,
  setFilterAction,
  onOpenLookup,
  listError,
  listSuccess,
  errorFields,
  clearListFieldError,
  onClearSuccess,
}: Arm120FilterBarProps) {
  const companyNameDisplay =
    filterCompany === "ALL" || !filterCompany.trim()
      ? "ทุกบริษัท"
      : companies.find((c) => c.code === filterCompany.trim())?.name || "-"

  const branchNameDisplay =
    filterBranch === "ALL" || !filterBranch.trim()
      ? "ทุกสาขา"
      : branches.find((b) => b.code === filterBranch.trim())?.name || "-"

  const deptNameDisplay =
    departmentFilter === "ALL" || !departmentFilter.trim()
      ? "ทุกแผนก"
      : departments.find((d) => d.code === departmentFilter.trim())?.name || "-"

  const handleLookupHotkey = (
    e: React.KeyboardEvent<HTMLInputElement>,
    type: Exclude<LookupModalType, null>
  ) => {
    if (e.key === "F2" || e.key === "F4") {
      e.preventDefault()
      e.stopPropagation()
      onOpenLookup(type)
    }
  }

  return (
    <>
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-sm text-foreground tracking-tight block">
              อนุมัติ / พิมพ์ซ้ำ / ยกเลิกใบคำสั่งซื้อลูกค้า
            </span>
            <div className="text-[11px] text-muted-foreground">
              ทั้งหมด <strong className="font-mono text-foreground">{totalOrdersCount}</strong> รายการ · ยอดรวมสะสม{" "}
              <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
            </div>
          </div>
        </div>
      </div>

      <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 mb-2">
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="w-12 font-medium text-muted-foreground text-right shrink-0">บริษัท:</span>
            <Input
              value={filterCompany === "ALL" ? "" : filterCompany}
              maxLength={3}
              onChange={(e) => {
                setFilterCompany(e.target.value.toUpperCase())
                clearListFieldError("company")
                onClearSuccess()
              }}
              onBlur={onCompanyBlur}
              onKeyDown={(e) => handleLookupHotkey(e, "COMPANY")}
              className={cn(
                "w-14 h-7 text-xs font-mono text-center bg-background shrink-0",
                errorFields.has("company") && INPUT_ERROR_CLASS
              )}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenLookup("COMPANY")}
              title="ค้นหาบริษัท (F2/F4)"
              className="h-7 w-7 p-0 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
            <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {companyNameDisplay}
            </span>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="w-10 font-medium text-muted-foreground text-right shrink-0">สาขา:</span>
            <Input
              value={filterBranch === "ALL" ? "" : filterBranch}
              maxLength={3}
              onChange={(e) => {
                setFilterBranch(e.target.value.toUpperCase())
                clearListFieldError("branch")
                onClearSuccess()
              }}
              onBlur={onBranchBlur}
              onKeyDown={(e) => handleLookupHotkey(e, "BRANCH")}
              className={cn(
                "w-14 h-7 text-xs font-mono text-center bg-background shrink-0",
                errorFields.has("branch") && INPUT_ERROR_CLASS
              )}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenLookup("BRANCH")}
              title="ค้นหาสาขา (F2/F4)"
              className="h-7 w-7 p-0 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
            <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {branchNameDisplay}
            </span>
          </div>
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ปี / งวด:</span>
            <select
              value={filterFiscalYear}
              onChange={(e) => {
                setFilterFiscalYear(e.target.value)
                onClearSuccess()
              }}
              className="h-7 bg-background border border-border rounded px-2 text-xs text-foreground w-24 shrink-0"
            >
              <option value="ALL">ทุกปี</option>
              {fiscalYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  ปี {String(yr).padStart(2, "0")} ({2500 + yr + 43})
                </option>
              ))}
            </select>
            <Input
              value={filterTxnMonth}
              maxLength={5}
              onChange={(e) => {
                setFilterTxnMonth(e.target.value)
                clearListFieldError("txn_month")
                onClearSuccess()
              }}
              className={cn(
                "w-16 h-7 text-xs font-mono text-center bg-background shrink-0",
                errorFields.has("txn_month") && INPUT_ERROR_CLASS
              )}
              title="งวดเดือน/ปี (ดด/ปป เช่น 11/26)"
            />
            <span className="text-[11px] text-muted-foreground truncate">ดด/ปป</span>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="w-10 font-medium text-muted-foreground text-right shrink-0">แผนก:</span>
            <Input
              value={departmentFilter === "ALL" ? "" : departmentFilter}
              maxLength={3}
              onChange={(e) => {
                setDepartmentFilter(e.target.value.toUpperCase())
                clearListFieldError("department")
                onClearSuccess()
              }}
              onBlur={onDepartmentBlur}
              onKeyDown={(e) => handleLookupHotkey(e, "DEPARTMENT")}
              className={cn(
                "w-14 h-7 text-xs font-mono text-center bg-background shrink-0",
                errorFields.has("department") && INPUT_ERROR_CLASS
              )}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenLookup("DEPARTMENT")}
              title="ค้นหาแผนก (F2/F4)"
              className="h-7 w-7 p-0 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
            <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex-1">
              {deptNameDisplay}
            </span>
            <select
              value={filterDocCode}
              onChange={(e) => setFilterDocCode(e.target.value)}
              className="h-7 bg-background border border-border rounded px-1.5 text-[11px] text-foreground w-24 shrink-0"
              title="ประเภทใบสั่งขาย"
            >
              <option value="101">101 — ขายทั่วไป</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground shrink-0">ช่วงวันที่:</span>
              <div className="w-28">
                <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full text-xs h-7" />
              </div>
              <span className="text-muted-foreground shrink-0">ถึง:</span>
              <div className="w-28">
                <AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full text-xs h-7" />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground shrink-0">สถานะเอกสาร:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-7 bg-background border border-border rounded px-2 text-xs text-foreground w-28"
              >
                <option value="ALL">ทุกสถานะ</option>
                <option value="A">ปกติ</option>
                <option value="I">ยกเลิก</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground shrink-0">สถานะอนุมัติ:</span>
              <select
                value={approvalStatusFilter}
                onChange={(e) => setApprovalStatusFilter(e.target.value)}
                className="h-7 bg-background border border-border rounded px-2 text-xs text-foreground w-32"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="PENDING">รออนุมัติ</option>
                <option value="APPROVED">อนุมัติรอส่ง</option>
                <option value="REJECTED">ไม่อนุมัติ</option>
                <option value="PARTIAL">ส่งบางส่วน</option>
                <option value="DELIVERED">ส่งของแล้ว</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <span className="font-medium text-muted-foreground shrink-0">ค้นหาใบสั่งขาย/ลูกค้า:</span>
              <div className="relative w-40">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    clearListFieldError("search")
                  }}
                  onKeyDown={(e) => handleLookupHotkey(e, "CUSTOMER")}
                  className="h-7 pl-7 text-xs bg-background"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("CUSTOMER")}
                title="ค้นหาลูกค้า (F2/F4)"
                className="h-7 px-2 text-[11px] gap-1 shrink-0"
              >
                <Search className="w-3 h-3" /> ลูกค้า
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">การจัดการ:</span>
            <select
              value={filterAction}
              onChange={(e) => {
                setFilterAction(e.target.value as FilterActionMode)
                onClearSuccess()
              }}
              className="h-7 w-44 bg-white dark:bg-slate-900 border border-blue-400 dark:border-blue-600 rounded px-2 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="APPROVE">อนุมัติคำสั่งซื้อ (F1)</option>
              <option value="REPRINT">พิมพ์ซ้ำใบสั่งขาย (F2)</option>
              <option value="CANCEL">ยกเลิกใบสั่งขาย (F4)</option>
              <option value="INQUIRY">สอบถามรายละเอียด (F5)</option>
            </select>
          </div>
        </div>

        {listError && (
          <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{listError}</span>
          </div>
        )}

        {listSuccess && !listError && (
          <div className="mt-2 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{listSuccess}</span>
          </div>
        )}
      </div>
    </>
  )
}
