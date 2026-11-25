"use client"

import React from "react"
import {
  Search, RefreshCw, Plus, FileText, Trash2, Edit, AlertCircle, X,
  ChevronLeft, ChevronRight, Printer, ArrowLeft, Download, FilePlus2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm200BillingNoteSummary,
  Arm200Lookups,
  PAGE_SIZE,
  formatDocNo6,
} from "./types"

interface Arm200ListViewProps {
  lookups: Arm200Lookups
  items: Arm200BillingNoteSummary[]
  totalCount: number
  totalSumAmount: number
  loading: boolean
  listError: string | null
  onClearListError: () => void
  page: number
  setPage: React.Dispatch<React.SetStateAction<number>>
  selectedKey: string | null
  selectedRow: Arm200BillingNoteSummary | null
  onSelectRow: (row: Arm200BillingNoteSummary) => void
  onDoubleClickRow: (row: Arm200BillingNoteSummary) => void
  companyFilter: string
  setCompanyFilter: (v: string) => void
  branchFilter: string
  setBranchFilter: (v: string) => void
  deptFilter: string
  setDeptFilter: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  dateFrom: string
  setDateFrom: (v: string) => void
  dateTo: string
  setDateTo: (v: string) => void
  customerFilter: string
  setCustomerFilter: (v: string) => void
  customerFilterName: string
  searchQuery: string
  setSearchQuery: (v: string) => void
  onOpenCustomerSearch: () => void
  onCreateNew: () => void
  onEditSelected: (row: Arm200BillingNoteSummary) => void
  onAppendSelected: (row: Arm200BillingNoteSummary) => void
  onPrintSelected: (row: Arm200BillingNoteSummary) => void
  onOpenReprintLookup: () => void
  onCancelSelected: (row: Arm200BillingNoteSummary) => void
  onExportExcel: () => void
  onRefresh: () => void
  onExit: () => void
}

export function getRowKey(r: Arm200BillingNoteSummary): string {
  return `${r.year_2d}-${r.company_code}-${r.branch_code}-${r.billing_no}`
}

export function Arm200ListView({
  lookups,
  items,
  totalCount,
  totalSumAmount,
  loading,
  listError,
  onClearListError,
  page,
  setPage,
  selectedKey,
  selectedRow,
  onSelectRow,
  onDoubleClickRow,
  companyFilter,
  setCompanyFilter,
  branchFilter,
  setBranchFilter,
  deptFilter,
  setDeptFilter,
  statusFilter,
  setStatusFilter,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  customerFilter,
  setCustomerFilter,
  customerFilterName,
  searchQuery,
  setSearchQuery,
  onOpenCustomerSearch,
  onCreateNew,
  onEditSelected,
  onAppendSelected,
  onPrintSelected,
  onOpenReprintLookup,
  onCancelSelected,
  onExportExcel,
  onRefresh,
  onExit,
}: Arm200ListViewProps) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedRows = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const branchOptions = lookups.branches.filter(
    (b) => companyFilter === "ALL" || b.company_code === companyFilter
  )

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm text-foreground tracking-tight">
              ออกใบวางบิล อ้างอิงใบกำกับภาษี
            </div>
            <div className="text-[11px] text-muted-foreground">
              ทั้งหมด <strong className="font-mono text-foreground">{totalCount.toLocaleString()}</strong> รายการ · ยอดวางบิลรวมทั้งสิ้น{" "}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalSumAmount)}</strong> บาท
            </div>
          </div>
        </div>
      </div>

      {/* แถบตัวกรอง 2 แถวกะทัดรัด */}
      <div className="bg-card border-b border-border p-2.5 text-xs shrink-0 space-y-2">
        {/* แถว 1: บริษัท, สาขา, แผนก, สถานะ */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value)
                setBranchFilter("ALL")
                setPage(1)
              }}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกบริษัท</option>
              {lookups.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกสาขา</option>
              {branchOptions.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกแผนก</option>
              {lookups.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สถานะ</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="PAID">รับชำระแล้ว</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>
        </div>

        {/* แถว 2: ช่วงวันที่ (01/MM/YY - วันนี้), รหัสลูกหนี้ + ปุ่ม F2 ค้นหา, ช่องค้นหาอิสระ */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={(v) => {
                  setDateFrom(v)
                  setPage(1)
                }}
                placeholder="จากวันที่"
                className="w-full text-xs"
              />
            </div>
            <span className="text-muted-foreground shrink-0">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={(v) => {
                  setDateTo(v)
                  setPage(1)
                }}
                placeholder="ถึงวันที่"
                className="w-full text-xs"
              />
            </div>
            {(dateFrom || dateTo) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFrom("")
                  setDateTo("")
                  setPage(1)
                }}
                className="h-7 px-1.5 text-xs text-slate-500 hover:text-slate-700"
              >
                ล้าง
              </Button>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-20 font-medium text-muted-foreground text-right shrink-0">รหัสลูกหนี้</span>
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <Input
                value={customerFilter}
                onChange={(e) => {
                  setCustomerFilter(e.target.value)
                  setPage(1)
                }}
                placeholder="เช่น 2500060"
                className="h-7 w-24 text-xs font-mono font-bold bg-background border-border"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenCustomerSearch}
                className="h-7 px-2 text-xs text-blue-600 dark:text-blue-400 gap-1 border-border hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer shrink-0"
                title="ค้นหารหัสลูกหนี้ (F2)"
              >
                <Search className="w-3 h-3" />
                <span>F2 ค้นหา</span>
              </Button>
              {customerFilterName && (
                <span className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold truncate bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-900 max-w-[130px]">
                  {customerFilterName}
                </span>
              )}
              {customerFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCustomerFilter("")
                    setPage(1)
                  }}
                  className="h-7 px-1 text-xs text-slate-400 hover:text-rose-600"
                  title="ล้างรหัสลูกหนี้"
                >
                  <X className="w-3 h-3" />
                </Button>
              )}
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขที่ใบวางบิล / ชื่อลูกหนี้ / เลขที่ใบกำกับ / ทะเบียน..."
                className="pl-8 text-xs bg-background border-border h-7"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Inline Soft-Red Alert Banner */}
        {listError && (
          <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{listError}</span>
            </div>
            <button type="button" onClick={onClearListError} className="text-rose-500 hover:text-rose-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ตารางรายการใบวางบิล */}
      <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-24 text-center font-semibold text-[11px]">สถานะ</TableHead>
              <TableHead className="w-32 text-center font-semibold text-[11px]">เลขที่ใบวางบิล</TableHead>
              <TableHead className="w-24 text-center font-semibold text-[11px]">วันที่วางบิล</TableHead>
              <TableHead className="w-16 text-center font-semibold text-[11px]">สาขา</TableHead>
              <TableHead className="w-24 text-center font-semibold text-[11px]">รหัสลูกหนี้</TableHead>
              <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อลูกหนี้ / อ้างอิงใบกำกับ</TableHead>
              <TableHead className="w-20 text-center font-semibold text-[11px]">จำนวนฉบับ</TableHead>
              <TableHead className="w-32 text-right font-semibold text-[11px]">ยอดรวมวางบิล</TableHead>
              <TableHead className="w-20 text-center font-semibold text-[11px]">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                    <span>กำลังโหลดรายการใบวางบิล...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบรายการใบวางบิลตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((row, idx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + idx
                const isSelected = selectedKey === getRowKey(row)
                return (
                  <TableRow
                    key={getRowKey(row)}
                    onClick={() => onSelectRow(row)}
                    onDoubleClick={() => onDoubleClickRow(row)}
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium" : "hover:bg-muted/40",
                      idx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขใบวางบิล (F5)"
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {isSelected ? <span className="text-blue-600 font-bold">►</span> : globalIdx + 1}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      {row.payment_status === "CANCELLED" ? (
                        <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                          ยกเลิก
                        </Badge>
                      ) : row.payment_status === "PAID" ? (
                        <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-700 border-blue-300 font-medium">
                          รับชำระแล้ว
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                          ปกติ
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-600 py-1">
                      {row.display_no}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{row.billing_date || "-"}</TableCell>
                    <TableCell className="text-center font-mono py-1">{row.branch_code}</TableCell>
                    <TableCell className="text-center font-mono text-muted-foreground py-1">
                      {row.customer_code_formatted}
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-foreground font-medium line-clamp-1">{row.customer_name}</span>
                        {row.ref_invoices && (
                          <span className="text-[10px] font-mono text-muted-foreground line-clamp-1">
                            อ้างอิง: {row.ref_invoices}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{row.items_count}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                      {formatCurrency(row.total_amount)}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            onPrintSelected(row)
                          }}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-blue-600"
                          title="พิมพ์ใบวางบิล (F8)"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            onEditSelected(row)
                          }}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-amber-600"
                          title="ดู/แก้ไขใบวางบิล (F5)"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — แถบสรุป + Bottom Action Bar */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <span className="text-muted-foreground">
            ทั้งหมด <strong className="text-foreground font-mono">{items.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
            <span className="ml-2 text-slate-500 font-mono">
              · ยอดวางบิลรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumAmount)}</strong> บาท
            </span>
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={onCreateNew}
              className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
            >
              <Plus className="mr-1 h-3.5 w-3.5" /> ออกใบวางบิลใหม่ (F1)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedRow}
              onClick={() => selectedRow && onEditSelected(selectedRow)}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <Edit className="mr-1 h-3 w-3 text-blue-600" /> ดู/แก้ไข (F5)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedRow || !selectedRow.is_editable}
              onClick={() => selectedRow && onAppendSelected(selectedRow)}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <FilePlus2 className="mr-1 h-3 w-3 text-emerald-600" /> เพิ่มใบกำกับเข้าใบเดิม (F6)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => (selectedRow ? onPrintSelected(selectedRow) : onOpenReprintLookup())}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <Printer className="mr-1 h-3 w-3 text-slate-600" /> พิมพ์ใบวางบิล (F8)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedRow || !selectedRow.is_cancellable}
              onClick={() => selectedRow && onCancelSelected(selectedRow)}
              className="h-7 text-[11px] px-2.5 shrink-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="mr-1 h-3 w-3" /> ยกเลิกเอกสาร (F21)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportExcel}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <Download className="mr-1 h-3 w-3 text-slate-600" /> ส่งออกตาราง
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F12)
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExit}
            className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
