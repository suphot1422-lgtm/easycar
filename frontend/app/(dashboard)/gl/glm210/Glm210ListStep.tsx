"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react"
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { CompanyOption } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import {
  Glm210BranchOption,
  Glm210VoucherSummary,
  getVoucherKey,
} from "./types"

interface Glm210ListStepProps {
  companies: CompanyOption[]
  branches: Glm210BranchOption[]
  years: string[]
  lockDateDmy: string
  companyCode: string
  onCompanyChange: (c: string) => void
  branchCode: string
  onBranchChange: (b: string) => void
  docCode: string
  onDocCodeChange: (d: string) => void
  onOpenDocCodeLookup: () => void
  year: string
  onYearChange: (y: string) => void
  period: string
  onPeriodChange: (p: string) => void
  dateFrom: string
  onDateFromChange: (d: string) => void
  dateTo: string
  onDateToChange: (d: string) => void
  onClearDates: () => void
  statusFilter: string
  onStatusFilterChange: (s: string) => void
  actionModeFilter: string
  onActionModeFilterChange: (m: string) => void
  search: string
  onSearchChange: (s: string) => void
  vouchers: Glm210VoucherSummary[]
  totalCount: number
  totalDebit: number
  totalCredit: number
  loading: boolean
  page: number
  totalPages: number
  pageSize: number
  selectedKey: string | null
  onSelectKey: (k: string) => void
  onPageChange: (p: number) => void
  onOpenVoucher: (v: Glm210VoucherSummary) => void
  onCreateNew: () => void
  onExit: () => void
  pageError: string | null
  pageMsg: string | null
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
const F4_BTN =
  "bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-2 text-xs shrink-0"

export function Glm210ListStep({
  companies,
  branches,
  years,
  lockDateDmy,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  docCode,
  onDocCodeChange,
  onOpenDocCodeLookup,
  year,
  onYearChange,
  period,
  onPeriodChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  onClearDates,
  statusFilter,
  onStatusFilterChange,
  actionModeFilter,
  onActionModeFilterChange,
  search,
  onSearchChange,
  vouchers,
  totalCount,
  totalDebit,
  totalCredit,
  loading,
  page,
  totalPages,
  pageSize,
  selectedKey,
  onSelectKey,
  onPageChange,
  onOpenVoucher,
  onCreateNew,
  onExit,
  pageError,
  pageMsg,
}: Glm210ListStepProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* 2-Row Inline h-7 Filter Bar (shrink-0) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 space-y-2 text-xs">
        {/* Row 1: บริษัท, สาขา, รหัสเอกสาร, ปี, งวด */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => onCompanyChange(e.target.value)}
              className={SEL}
            >
              {companies.length > 0 ? (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              ) : (
                <option value={companyCode}>{companyCode}</option>
              )}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => onBranchChange(e.target.value)}
              className={SEL}
            >
              <option value="">ทั้งหมด</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name || b.thai_name || b.code}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสเอกสาร</label>
            <div className="flex flex-1 min-w-0 items-center gap-1">
              <Input
                value={docCode}
                maxLength={3}
                onKeyDown={(e) => {
                  if (e.key === "F4") {
                    e.preventDefault()
                    onOpenDocCodeLookup()
                  }
                }}
                onChange={(e) => onDocCodeChange(e.target.value.toUpperCase())}
                className="h-7 flex-1 min-w-0 text-xs font-mono uppercase bg-white dark:bg-background border-slate-300 dark:border-border"
              />
              <Button
                type="button"
                size="sm"
                onClick={onOpenDocCodeLookup}
                className={F4_BTN}
                title="ค้นหารหัสเอกสาร (F4)"
              >
                <Search className="w-3 h-3" />
              </Button>
            </div>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className={LBL}>ปี</label>
            <select
              value={year}
              onChange={(e) => onYearChange(e.target.value)}
              className={cn(SEL, "min-w-[88px]")}
            >
              <option value="">ทั้งหมด</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className={LBL}>งวด</label>
            <select
              value={period}
              onChange={(e) => onPeriodChange(e.target.value)}
              className={SEL}
            >
              <option value="">ทั้งหมด</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={String(m)}>
                  งวด {String(m).padStart(2, "0")}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: ช่วงวันที่, สถานะเอกสาร, การจัดการ, ค้นหา */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <label className={LBL}>ช่วงวันที่</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={dateFrom}
                onChange={onDateFromChange}
                inputClassName="h-7 text-xs"
              />
            </div>
            <span className="text-[11px] text-slate-500 shrink-0">ถึง</span>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={dateTo}
                onChange={onDateToChange}
                inputClassName="h-7 text-xs"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onClearDates}
              className="h-7 px-2 text-[11px] shrink-0"
              title="ล้างช่วงวันที่เพื่อแสดงทั้งหมด"
            >
              <X className="w-3 h-3 mr-0.5" />
              ล้าง
            </Button>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className={LBL}>สถานะเอกสาร:</label>
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className={SEL}
            >
              <option value="">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>การจัดการ:</label>
            <select
              value={actionModeFilter}
              onChange={(e) => onActionModeFilterChange(e.target.value)}
              className={SEL}
            >
              <option value="">ทั้งหมด</option>
              <option value="EDITABLE">แก้ไขได้</option>
              <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="ค้นหาเลขที่, คำอธิบาย, เช็ค..."
                className="h-7 w-full pl-8 text-xs bg-white dark:bg-background border-slate-300 dark:border-border"
              />
            </div>
          </div>
        </div>

        {lockDateDmy && (
          <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
            <Lock className="w-3 h-3 shrink-0" />
            <span>
              วันที่ห้ามแก้ไขข้อมูลระบบบัญชี:{" "}
              <strong className="font-mono">{lockDateDmy}</strong>{" "}
              (เอกสารที่มีวันที่น้อยกว่าหรือเท่ากับวันนี้จะเปิดดูข้อมูลอย่างเดียว)
            </span>
          </div>
        )}

        {pageError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
        {pageMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pageMsg}</span>
          </div>
        )}
      </div>

      {/* Table-Only Scroll Lock Region */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3">
        <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                <TableHead className="w-10 text-center font-mono text-xs font-semibold">
                  #
                </TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold">
                  สถานะ
                </TableHead>
                <TableHead className="w-24 text-center font-mono text-xs font-semibold">
                  วันที่
                </TableHead>
                <TableHead className="w-16 text-center font-mono text-xs font-semibold">
                  รหัส
                </TableHead>
                <TableHead className="w-28 font-mono text-xs font-semibold">
                  เลขที่เอกสาร
                </TableHead>
                <TableHead className="w-20 text-center font-mono text-xs font-semibold">
                  ชุด
                </TableHead>
                <TableHead className="min-w-[200px] text-xs font-semibold">
                  คำอธิบายรายการ
                </TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold">
                  เดบิต
                </TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold">
                  เครดิต
                </TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold">
                  การจัดการ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="h-52 text-center text-xs text-slate-400"
                  >
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                    กำลังโหลดรายการใบสำคัญ...
                  </TableCell>
                </TableRow>
              ) : vouchers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="h-52 text-center text-xs text-slate-400"
                  >
                    ไม่พบรายการใบสำคัญตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                vouchers.map((v, idx) => {
                  const key = getVoucherKey(v)
                  const isSel = selectedKey === key
                  const isCancelled = (v.status || "A").toUpperCase() === "I"
                  const editable = Boolean(v.is_editable)
                  const docNoFmt = v.doc_no_formatted || formatDocNo(v.doc_no)
                  return (
                    <TableRow
                      key={key}
                      onClick={() => onSelectKey(key)}
                      onDoubleClick={() => onOpenVoucher(v)}
                      title="ดับเบิลคลิกเพื่อเปิดเอกสาร"
                      className={cn(
                        "h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-border/50 transition-colors",
                        isSel
                          ? "bg-emerald-50 dark:bg-emerald-950/30 font-medium"
                          : "hover:bg-slate-50 dark:hover:bg-muted/40",
                        isCancelled && !isSel && "bg-rose-50/30 text-slate-500"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {(page - 1) * pageSize + idx + 1}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <GlStatusBadge
                          status={v.status}
                          statusText={v.status_text}
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {v.doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                        {v.doc_code}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-100 py-1 whitespace-nowrap">
                        {docNoFmt || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {v.batch_no > 0 ? v.batch_no : "-"}
                      </TableCell>
                      <TableCell
                        className="py-1 truncate max-w-[260px]"
                        title={v.narration || ""}
                      >
                        {v.narration || v.doc_name || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {formatCurrency(v.total_debit)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {formatCurrency(v.total_credit)}
                      </TableCell>
                      <TableCell
                        className="text-center py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenVoucher(v)}
                          className={cn(
                            "h-6 px-2 text-[11px] gap-1",
                            editable
                              ? "border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                              : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          )}
                        >
                          {editable ? (
                            <>
                              <Edit3 className="w-3 h-3" />
                              แก้ไข
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" />
                              ดูข้อมูล
                            </>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pinned Footer (shrink-0) */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              ทั้งหมด{" "}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {totalCount.toLocaleString()}
              </strong>{" "}
              เอกสาร (หน้าละ {pageSize} แถว)
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              รวมเดบิต:{" "}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatCurrency(totalDebit)}
              </strong>
            </span>
            <span>
              รวมเครดิต:{" "}
              <strong className="font-mono text-sky-700 dark:text-sky-400">
                {formatCurrency(totalCredit)}
              </strong>
            </span>
            <span className="text-[11px] text-slate-400 hidden lg:inline">
              (ดับเบิลคลิกที่แถวเพื่อเปิดเอกสาร)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {page} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-border/50">
          <span className="text-[11px] text-slate-500">
            F1: เพิ่มเอกสารใหม่ | F4: ค้นหารหัสเอกสาร | F3: ออก
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={onCreateNew}
              className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มเอกสาร (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onExit}
              className="h-7 px-3 text-xs gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
