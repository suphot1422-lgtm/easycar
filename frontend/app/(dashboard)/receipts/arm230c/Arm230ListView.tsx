"use client"

import React from "react"
import {
  Search, RefreshCw, Plus, Eye, AlertCircle, X,
  ChevronLeft, ChevronRight, Printer, ArrowLeft, Download, Coins, CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import { Arm230AdvanceItem, Arm230Lookups, PAGE_SIZE } from "./types"

interface Arm230ListViewProps {
  lookups: Arm230Lookups
  items: Arm230AdvanceItem[]
  totalCount: number
  totalAmount: number
  totalSettled: number
  totalBalance: number
  loading: boolean
  listError: string | null
  onClearListError: () => void
  page: number
  setPage: React.Dispatch<React.SetStateAction<number>>
  selectedKey: string | null
  selectedRow: Arm230AdvanceItem | null
  onSelectRow: (row: Arm230AdvanceItem) => void
  onDoubleClickRow: (row: Arm230AdvanceItem) => void
  companyFilter: string
  setCompanyFilter: (v: string) => void
  branchFilter: string
  setBranchFilter: (v: string) => void
  docCodeFilter: string
  setDocCodeFilter: (v: string) => void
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
  onMatchSelected: (row: Arm230AdvanceItem) => void
  onViewDetail: (row: Arm230AdvanceItem) => void
  onPrintSelected: (row: Arm230AdvanceItem) => void
  onExportExcel: () => void
  onRefresh: () => void
  onExit: () => void
}

export function getArm230RowKey(r: Arm230AdvanceItem): string {
  return `${r.year_2d}-${r.company_code}-${r.branch_code}-${r.doc_code}-${r.advance_no}-${r.seq_no}`
}

export function Arm230ListView({
  lookups,
  items,
  totalCount,
  totalAmount,
  totalSettled,
  totalBalance,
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
  docCodeFilter,
  setDocCodeFilter,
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
  onMatchSelected,
  onViewDetail,
  onPrintSelected,
  onExportExcel,
  onRefresh,
  onExit,
}: Arm230ListViewProps) {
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
          <div className="p-1.5 bg-emerald-600/10 text-emerald-600 rounded">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm text-foreground tracking-tight">
              บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน๊ต ล่วงหน้า
            </div>
            <div className="text-[11px] text-muted-foreground">
              ทั้งหมด <strong className="font-mono text-foreground">{totalCount.toLocaleString()}</strong> รายการ · ยอดรับรวม{" "}
              <strong className="font-mono text-foreground">{formatCurrency(totalAmount)}</strong> · ตัดยอดแล้ว{" "}
              <strong className="font-mono text-blue-600 dark:text-blue-400">{formatCurrency(totalSettled)}</strong> · คงเหลือรอตัด{" "}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalBalance)}</strong> บาท
            </div>
          </div>
        </div>
      </div>

      {/* แถบตัวกรองกะทัดรัด 2 แถว */}
      <div className="bg-card border-b border-border p-2.5 text-xs shrink-0 space-y-2">
        {/* แถว 1: บริษัท, สาขา, ประเภทเอกสารรับล่วงหน้า/เครดิตโน๊ต, สถานะ */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div className="flex items-center gap-2">
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value)
                setBranchFilter("ALL")
                setPage(1)
              }}
              className="flex-1 min-w-0 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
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
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 min-w-0 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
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
            <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทเอกสาร</span>
            <select
              value={docCodeFilter}
              onChange={(e) => {
                setDocCodeFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 min-w-0 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกประเภท (รับล่วงหน้า / ลดหนี้)</option>
              {lookups.advance_doc_types.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">สถานะ</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 min-w-0 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="OPEN">รอตัดยอด</option>
              <option value="PARTIAL">ตัดบางส่วน</option>
              <option value="SETTLED">ตัดครบแล้ว</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          </div>
        </div>

        {/* แถว 2: ช่วงวันที่ (01/MM/YY - วันนี้), รหัสลูกค้า + ปุ่ม F2 ค้นหา, ช่องค้นหาเลขเอกสาร/ลูกค้า */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่</span>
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
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ลูกหนี้</span>
            <Input
              value={customerFilter}
              onChange={(e) => {
                setCustomerFilter(e.target.value)
                setPage(1)
              }}
              placeholder="รหัสลูกหนี้..."
              className="w-24 h-7 px-2 text-xs font-mono"
            />
            {customerFilter && (
              <button
                type="button"
                onClick={() => {
                  setCustomerFilter("")
                  setPage(1)
                }}
                className="p-1 text-slate-400 hover:text-rose-500"
                title="ล้างรหัสลูกหนี้"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenCustomerSearch}
              className="h-7 px-2 text-xs shrink-0 gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
            >
              <Search className="w-3 h-3" /> ค้นหา (F2)
            </Button>
            {customerFilterName && (
              <span className="text-[11px] text-slate-500 truncate max-w-[140px]" title={customerFilterName}>
                {customerFilterName}
              </span>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ค้นหา</span>
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขที่เอกสาร / ชื่อลูกหนี้ / เลขที่เช็ค..."
                className="h-7 pl-7 pr-6 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("")
                    setPage(1)
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Inline Soft-Red Alert Banner */}
        {listError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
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

      {/* ตารางรายการ (10 แถว/หน้า, Sticky Header) */}
      <div className="flex-1 overflow-auto relative bg-background">
        <Table>
          <TableHeader className="bg-muted/80 sticky top-0 z-10 shadow-xs">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10 text-center font-bold border-b border-border">#</TableHead>
              <TableHead className="w-28 text-center font-bold border-b border-border">สถานะ</TableHead>
              <TableHead className="w-40 font-bold border-b border-border">ประเภทเอกสาร</TableHead>
              <TableHead className="w-28 font-bold border-b border-border">เลขที่ / ลำดับ</TableHead>
              <TableHead className="w-20 text-center font-bold border-b border-border">วันที่</TableHead>
              <TableHead className="w-28 font-bold border-b border-border">แผนก</TableHead>
              <TableHead className="font-bold border-b border-border">ลูกหนี้</TableHead>
              <TableHead className="w-36 font-bold border-b border-border">ธนาคาร / เลขที่เช็ค</TableHead>
              <TableHead className="w-28 text-right font-bold border-b border-border">ยอดรับเต็ม</TableHead>
              <TableHead className="w-28 text-right font-bold border-b border-border">ตัดยอดแล้ว</TableHead>
              <TableHead className="w-28 text-right font-bold border-b border-border">ยอดคงเหลือ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                  กำลังโหลดข้อมูลรายการใบรับเงินล่วงหน้าและเครดิตโน๊ต...
                </TableCell>
              </TableRow>
            ) : paginatedRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-32 text-center text-muted-foreground">
                  ไม่พบข้อมูลรายการตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((row, idx) => {
                const rKey = getArm230RowKey(row)
                const isSelected = selectedKey === rKey
                const isCan = row.status_code === "CANCELLED"
                const rowNo = (page - 1) * PAGE_SIZE + idx + 1
                const statusBadgeClass =
                  row.status_code === "CANCELLED"
                    ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                    : row.status_code === "SETTLED"
                      ? "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
                      : row.status_code === "PARTIAL"
                        ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400"
                        : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"

                return (
                  <TableRow
                    key={rKey}
                    onClick={() => onSelectRow(row)}
                    onDoubleClick={() => onDoubleClickRow(row)}
                    className={cn(
                      "cursor-pointer transition-colors border-b border-border/60",
                      isSelected
                        ? "bg-blue-50/90 dark:bg-blue-950/50"
                        : "hover:bg-muted/40",
                      isCan && "opacity-65"
                    )}
                  >
                    <TableCell className="text-center font-mono text-muted-foreground py-1.5">
                      {rowNo}
                    </TableCell>
                    <TableCell className="text-center py-1.5">
                      <span className={cn("px-2 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap", statusBadgeClass)}>
                        {row.status_label}
                      </span>
                    </TableCell>
                    <TableCell className="py-1.5">
                      <span className="font-mono text-muted-foreground mr-1">{row.doc_code}</span>
                      <span className="truncate">{row.doc_name}</span>
                    </TableCell>
                    <TableCell className="py-1.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                      {row.year_2d}/{row.advance_no}
                      {row.seq_no > 0 ? `-${row.seq_no}` : ""}
                    </TableCell>
                    <TableCell className="text-center py-1.5 font-mono">
                      {row.receipt_date || "-"}
                    </TableCell>
                    <TableCell className="py-1.5 truncate max-w-[120px]" title={row.dept_name}>
                      {row.dept_code} {row.dept_name}
                    </TableCell>
                    <TableCell className="py-1.5">
                      <span className="font-mono text-muted-foreground mr-1.5">{row.customer_code_formatted}</span>
                      <span className="font-medium text-foreground">{row.customer_name}</span>
                    </TableCell>
                    <TableCell className="py-1.5 font-mono text-[11px]">
                      {row.bank_code || row.cheque_no
                        ? `${row.bank_code || "-"} / ${row.cheque_no || "-"}`
                        : row.chq_type_name}
                    </TableCell>
                    <TableCell className="text-right py-1.5 font-mono">
                      {formatCurrency(row.amount)}
                    </TableCell>
                    <TableCell className="text-right py-1.5 font-mono text-blue-600 dark:text-blue-400">
                      {formatCurrency(row.settled_amount || 0)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right py-1.5 font-mono font-bold",
                        row.balance > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                      )}
                    >
                      {formatCurrency(row.balance)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* แถบสรุปและเปลี่ยนหน้าด้านล่าง */}
      <div className="bg-muted/30 border-t border-border px-4 py-1.5 flex items-center justify-between text-[11px] text-muted-foreground shrink-0">
        <div>
          แสดงหน้า <strong className="font-mono text-foreground">{page}</strong> /{" "}
          <strong className="font-mono text-foreground">{totalPages}</strong> (ทั้งหมด{" "}
          <strong className="font-mono text-foreground">{items.length.toLocaleString()}</strong> รายการ) ·
          ดับเบิลคลิกแถวเพื่อเข้าสู่หน้าจับคู่ตัดยอดหรือดูรายละเอียด
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-6 px-2 text-xs gap-1"
          >
            <ChevronLeft className="w-3 h-3" /> ก่อนหน้า
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-6 px-2 text-xs gap-1"
          >
            ถัดไป <ChevronRight className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่าง */}
      <div className="bg-card border-t border-border px-3 py-2 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            size="sm"
            onClick={onCreateNew}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> สร้างรายการตัดยอดใหม่ (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedRow || selectedRow.balance <= 0 || selectedRow.status_code === "CANCELLED"}
            onClick={() => selectedRow && onMatchSelected(selectedRow)}
            className="h-7 px-2.5 text-xs gap-1.5 border-blue-300 text-blue-700 hover:bg-blue-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> จับคู่ตัดยอด
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedRow}
            onClick={() => selectedRow && onViewDetail(selectedRow)}
            className="h-7 px-2.5 text-xs gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" /> ดูรายละเอียด
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedRow}
            onClick={() => selectedRow && onPrintSelected(selectedRow)}
            className="h-7 px-2.5 text-xs gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสำคัญตัดยอด
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={items.length === 0}
            onClick={onExportExcel}
            className="h-7 px-2.5 text-xs gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> ส่งออกตาราง
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-7 px-2.5 text-xs gap-1.5"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExit}
          className="h-7 px-3 text-xs gap-1.5 text-slate-600"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
