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
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Search } from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import { CompanyOption } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { Glp210PendingVoucher } from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

interface Glp210ClearSectionProps {
  companies: CompanyOption[]
  companyCode: string
  onCompanyChange: (code: string) => void
  search: string
  onSearchChange: (q: string) => void
  loading: boolean
  onRefresh: () => void
  pendingVoucherCount: number
  pendingLineCount: number
  pendingDebit: number
  pendingCredit: number
  vouchers: Glp210PendingVoucher[]
  totalFiltered: number
  page: number
  totalPages: number
  pageSize: number
  onPageChange: (p: number) => void
}

export function Glp210ClearSection({
  companies,
  companyCode,
  onCompanyChange,
  search,
  onSearchChange,
  loading,
  onRefresh,
  pendingVoucherCount,
  pendingLineCount,
  pendingDebit,
  pendingCredit,
  vouchers,
  totalFiltered,
  page,
  totalPages,
  pageSize,
  onPageChange,
}: Glp210ClearSectionProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="shrink-0 bg-card border border-border rounded-lg px-3.5 py-2 shadow-xs space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => onCompanyChange(e.target.value)}
              className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-input bg-background font-semibold text-foreground"
            >
              <option value="ALL">ทั้งหมดทุกบริษัท</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="ค้นหารหัสเอกสาร, เลขที่เอกสาร, วันที่..."
                className="h-7 pl-7 pr-2 text-xs bg-background"
              />
            </div>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={onRefresh}
              className="h-7 px-2.5 text-xs shrink-0"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-500", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border text-[11px]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold">
            ใบสำคัญรายวันที่เปิดแก้ไขได้: {pendingVoucherCount.toLocaleString("en-US")} ใบ ({pendingLineCount.toLocaleString("en-US")} บรรทัด)
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold">
            เดบิตรวม: {formatCurrency(pendingDebit)} บาท
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold">
            เครดิตรวม: {formatCurrency(pendingCredit)} บาท
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="w-20 text-center whitespace-nowrap">สถานะ</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">วันที่</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">รหัส</TableHead>
              <TableHead className="w-28 text-center whitespace-nowrap">เลขที่เอกสาร</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">ชุด</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">จำนวนบรรทัด</TableHead>
              <TableHead className="w-32 text-right whitespace-nowrap">เดบิต (บาท)</TableHead>
              <TableHead className="w-32 text-right whitespace-nowrap">เครดิต (บาท)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="h-32 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-rose-600" />
                  กำลังโหลดรายการใบสำคัญรายวัน...
                </TableCell>
              </TableRow>
            ) : vouchers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่มีรายการใบสำคัญรายวันที่เปิดแก้ไขได้
                </TableCell>
              </TableRow>
            ) : (
              vouchers.map((v, idx) => {
                const rowNum = (page - 1) * pageSize + idx + 1
                const docNoText =
                  v.doc_no_formatted ||
                  (v.doc_no ? String(v.doc_no).padStart(6, "0") : "-")
                return (
                  <TableRow
                    key={`${v.company_code}-${v.branch_code}-${v.doc_code}-${v.doc_no}-${idx}`}
                    className="h-8 text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <TableCell className="text-center font-mono text-slate-400 py-1">
                      {rowNum}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <GlStatusBadge status={v.status} statusText={v.status_text} />
                    </TableCell>
                    <TableCell className="text-center font-mono py-1 whitespace-nowrap">
                      {v.doc_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono font-semibold py-1 whitespace-nowrap">
                      {v.doc_code || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-rose-700 dark:text-rose-400 py-1 whitespace-nowrap">
                      {docNoText}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-1 whitespace-nowrap">
                      {v.batch_no ? String(v.batch_no) : "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1 whitespace-nowrap">
                      {(v.line_count ?? 0).toLocaleString("en-US")}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold py-1 whitespace-nowrap">
                      {formatCurrency(v.total_debit || 0)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold py-1 whitespace-nowrap">
                      {formatCurrency(v.total_credit || 0)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground pt-0.5">
        <span>
          แสดง {vouchers.length > 0 ? (page - 1) * pageSize + 1 : 0} -{" "}
          {Math.min(page * pageSize, totalFiltered)} จากทั้งหมด{" "}
          {totalFiltered.toLocaleString("en-US")} รายการ
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="h-7 px-2 text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="font-mono px-2">
            หน้า {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="h-7 px-2 text-xs"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
