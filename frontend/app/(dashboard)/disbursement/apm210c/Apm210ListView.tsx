"use client"

import React from "react"
import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Printer,
  Ban,
  LogOut,
  FileText,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import {
  Apm210CashPaymentListItem,
  Apm210Lookups,
  formatDocNo6,
  formatMoney,
  paymentTypeLabel,
} from "./types"

interface ListViewProps {
  items: Apm210CashPaymentListItem[]
  totalCount: number
  totalAmountSum: number
  loading: boolean
  page: number
  pageSize: number
  lookups: Apm210Lookups
  companyFilter: string
  branchFilter: string
  statusFilter: string
  dateFrom: string
  dateTo: string
  vendorFilter: string
  searchText: string
  focusedItem: Apm210CashPaymentListItem | null
  onFilterChange: (patch: {
    companyFilter?: string
    branchFilter?: string
    statusFilter?: string
    dateFrom?: string
    dateTo?: string
    vendorFilter?: string
    searchText?: string
    page?: number
  }) => void
  onOpenVendorLookup: () => void
  onRefresh: () => void
  onFocusItem: (item: Apm210CashPaymentListItem) => void
  onCreateNew: () => void
  onOpenEdit: (item: Apm210CashPaymentListItem) => void
  onOpenPrint: (item: Apm210CashPaymentListItem) => void
  onRequestCancel: (item: Apm210CashPaymentListItem) => void
  onExportCsv: () => void
  onExit: () => void
}

export function Apm210ListView({
  items,
  totalCount,
  totalAmountSum,
  loading,
  page,
  pageSize,
  lookups,
  companyFilter,
  branchFilter,
  statusFilter,
  dateFrom,
  dateTo,
  vendorFilter,
  searchText,
  focusedItem,
  onFilterChange,
  onOpenVendorLookup,
  onRefresh,
  onFocusItem,
  onCreateNew,
  onOpenEdit,
  onOpenPrint,
  onRequestCancel,
  onExportCsv,
  onExit,
}: ListViewProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* ส่วนหัวหน้ารายการ */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                จัดทำใบจ่ายเงินสด
              </span>
              <Badge variant="secondary" className="text-[11px] font-normal text-slate-600 bg-slate-100 dark:bg-slate-800">
                บริษัท {companyFilter === "ALL" ? "ทั้งหมด" : companyFilter} | สาขา {branchFilter === "ALL" ? "ทั้งหมด" : branchFilter}
              </Badge>
            </div>
            <div className="text-[11px] text-muted-foreground">
              ทั้งหมด <strong className="font-mono text-foreground">{totalCount}</strong> รายการ · ยอดจ่ายสุทธิรวม{" "}
              <strong className="font-mono text-blue-600 dark:text-blue-400">{formatMoney(totalAmountSum)}</strong> บาท
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
          className="h-7 text-xs gap-1.5"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          รีเฟรช (F12)
        </Button>
      </div>

      {/* แถบตัวกรอง 2 แถว */}
      <div className="bg-card border-b border-border p-2.5 px-4 shrink-0 space-y-2">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground shrink-0">บริษัท:</span>
            <select
              value={companyFilter}
              onChange={(e) => onFilterChange({ companyFilter: e.target.value, page: 1 })}
              className="h-7 text-xs border border-border rounded px-2 bg-background font-medium"
            >
              <option value="ALL">ทั้งหมด</option>
              {lookups.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground shrink-0">สาขา:</span>
            <select
              value={branchFilter}
              onChange={(e) => onFilterChange({ branchFilter: e.target.value, page: 1 })}
              className="h-7 text-xs border border-border rounded px-2 bg-background font-medium"
            >
              <option value="ALL">ทุกสาขา</option>
              {lookups.branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground shrink-0">สถานะ:</span>
            <select
              value={statusFilter}
              onChange={(e) => onFilterChange({ statusFilter: e.target.value, page: 1 })}
              className="h-7 text-xs border border-border rounded px-2 bg-background font-medium"
            >
              <option value="all">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground shrink-0">ผู้จำหน่าย:</span>
            <Input
              value={vendorFilter}
              maxLength={5}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onFilterChange({ vendorFilter: e.target.value.toUpperCase(), page: 1 })}
              className="h-7 w-20 text-xs font-mono"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenVendorLookup}
              className="h-7 px-2 text-blue-600 border-blue-200"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground shrink-0">ตั้งแต่วันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={(val) => onFilterChange({ dateFrom: val, page: 1 })}
              />
            </div>
            <span className="text-muted-foreground shrink-0">ถึงวันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={(val) => onFilterChange({ dateTo: val, page: 1 })}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-1 max-w-sm">
            <span className="text-muted-foreground shrink-0">คำค้นหา:</span>
            <Input
              value={searchText}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onFilterChange({ searchText: e.target.value, page: 1 })}
              className="h-7 text-xs flex-1"
            />
            <Button
              type="button"
              size="sm"
              onClick={onRefresh}
              className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* ตารางรายการใบจ่ายเงินสด */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
            <TableRow className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 divide-x divide-slate-200 dark:divide-slate-700">
              <TableHead className="w-10 text-center py-1.5">ลำดับ</TableHead>
              <TableHead className="w-16 text-center py-1.5">สถานะ</TableHead>
              <TableHead className="w-20 text-center py-1.5">ประเภท</TableHead>
              <TableHead className="w-24 text-center py-1.5 font-bold text-blue-700 dark:text-blue-300">เลขที่เอกสาร</TableHead>
              <TableHead className="w-20 text-center py-1.5">วันที่จ่าย</TableHead>
              <TableHead className="w-16 text-center py-1.5">สาขา/แผนก</TableHead>
              <TableHead className="min-w-[200px] text-left px-2 py-1.5">ผู้จำหน่าย / ผู้รับเงิน</TableHead>
              <TableHead className="w-24 text-center py-1.5">วิธีชำระ</TableHead>
              <TableHead className="min-w-[160px] text-left px-2 py-1.5">คำอธิบายรายการ</TableHead>
              <TableHead className="w-28 text-right px-2 py-1.5 font-bold">ยอดจ่ายสุทธิ</TableHead>
              <TableHead className="w-28 text-center py-1.5">การจัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-500" />
                  กำลังโหลดข้อมูลใบจ่ายเงินสด...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-slate-400">
                  ไม่พบข้อมูลใบจ่ายเงินสดตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              items.map((item, idx) => {
                const isFocused =
                  focusedItem?.payment_no === item.payment_no &&
                  focusedItem?.company_code === item.company_code &&
                  focusedItem?.branch_code === item.branch_code &&
                  focusedItem?.fiscal_year === item.fiscal_year
                const isCanceled = item.status === "I"
                return (
                  <TableRow
                    key={`${item.fiscal_year}-${item.company_code}-${item.branch_code}-${item.doc_code}-${item.payment_no}`}
                    onClick={() => onFocusItem(item)}
                    onDoubleClick={() => onOpenEdit(item)}
                    className={cn(
                      "cursor-pointer divide-x divide-slate-100 dark:divide-slate-800/60 transition-colors",
                      isFocused ? "bg-blue-50 dark:bg-blue-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-800/40",
                      isCanceled && "opacity-60"
                    )}
                  >
                    <TableCell className="text-center font-mono text-slate-500 py-1.5">
                      {(page - 1) * pageSize + idx + 1}
                    </TableCell>
                    <TableCell className="text-center py-1.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          isCanceled
                            ? "bg-rose-50 text-rose-700 border-rose-300"
                            : "bg-emerald-50 text-emerald-700 border-emerald-300"
                        )}
                      >
                        {isCanceled ? "ยกเลิก" : "ปกติ"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center py-1.5 text-[11px]">
                      {item.pv_type === "C" ? "ค่าใช้จ่าย" : "ค่าสินค้า"}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">
                      {formatDocNo6(item.payment_no)}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1.5">{item.payment_date}</TableCell>
                    <TableCell className="text-center font-mono py-1.5">
                      {item.branch_code}/{item.department}
                    </TableCell>
                    <TableCell className="text-left px-2 py-1.5">
                      <span className="font-mono text-slate-500 mr-1.5">{item.vendor_code}</span>
                      <span className="font-medium">{item.payee_name}</span>
                    </TableCell>
                    <TableCell className="text-center py-1.5 text-[11px]">
                      {paymentTypeLabel(item.payment_type)}
                    </TableCell>
                    <TableCell className="text-left px-2 py-1.5 truncate max-w-[220px]">
                      {item.narrative || item.ref_invoice_no}
                    </TableCell>
                    <TableCell className="text-right px-2 py-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {formatMoney(item.net_amount)}
                    </TableCell>
                    <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenEdit(item)}
                          className="h-6 w-6 p-0 text-blue-600 hover:bg-blue-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenPrint(item)}
                          className="h-6 w-6 p-0 text-indigo-600 hover:bg-indigo-50"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isCanceled}
                          onClick={() => onRequestCancel(item)}
                          className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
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

      {/* แถบแบ่งหน้า */}
      <div className="shrink-0 px-4 py-1.5 bg-card border-t border-border flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">
          ทั้งหมด <strong className="font-mono text-foreground">{totalCount}</strong> รายการ · ยอดจ่ายสุทธิรวมทั้งสิ้น{" "}
          <strong className="font-mono text-foreground">{formatMoney(totalAmountSum)}</strong> บาท
        </span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-muted-foreground">
            หน้า {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onFilterChange({ page: Math.max(1, page - 1) })}
            className="h-6 w-6 p-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onFilterChange({ page: Math.min(totalPages, page + 1) })}
            className="h-6 w-6 p-0"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่าง */}
      <div className="shrink-0 flex items-center justify-between px-4 py-2 bg-slate-50/80 dark:bg-slate-900/50 border-t border-border overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={onCreateNew}
            className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" /> จัดทำใบจ่ายเงินใหม่ (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!focusedItem}
            onClick={() => focusedItem && onOpenEdit(focusedItem)}
            className="h-7 text-xs gap-1"
          >
            <Eye className="h-3.5 w-3.5 text-blue-500" /> แก้ไข/ดูรายละเอียด (F5)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!focusedItem}
            onClick={() => focusedItem && onOpenPrint(focusedItem)}
            className="h-7 text-xs gap-1"
          >
            <Printer className="h-3.5 w-3.5 text-indigo-500" /> พิมพ์เอกสาร (F8)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!focusedItem || focusedItem.status === "I"}
            onClick={() => focusedItem && onRequestCancel(focusedItem)}
            className="h-7 text-xs gap-1 text-rose-600 border-rose-200 hover:bg-rose-50"
          >
            <Ban className="h-3.5 w-3.5 text-rose-500" /> ยกเลิกเอกสาร (F4)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportCsv}
            className="h-7 text-xs gap-1"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> ส่งออกตาราง
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-7 text-xs gap-1"
          >
            <RefreshCw className="h-3.5 w-3.5" /> รีเฟรช (F12)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExit}
            className="h-7 text-xs gap-1"
          >
            <LogOut className="h-3.5 w-3.5" /> ออก (F3)
          </Button>
        </div>
        <span className="text-[11px] text-muted-foreground hidden md:inline ml-3">
          (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
        </span>
      </div>
    </div>
  )
}
