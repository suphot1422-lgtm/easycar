"use client"

import React from "react"
import {
  AlertCircle, ArrowLeft, ChevronLeft, ChevronRight, Download,
  Edit, FileText, Plus, Printer, RefreshCw, Search, Trash2, X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import { Arm210Lookups, Arm210ReceiptListItem, formatCustCode, formatDocNo6 } from "./types"

const PAGE_SIZE = 10

interface Arm210ListViewProps {
  lookups: Arm210Lookups
  items: Arm210ReceiptListItem[]
  loading: boolean
  listError: string | null
  companyFilter: string
  onCompanyFilterChange: (v: string) => void
  branchFilter: string
  onBranchFilterChange: (v: string) => void
  deptFilter: string
  onDeptFilterChange: (v: string) => void
  statusFilter: string
  onStatusFilterChange: (v: string) => void
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  customerFilter: string
  onCustomerFilterChange: (v: string) => void
  customerFilterName: string
  searchQuery: string
  onSearchQueryChange: (v: string) => void
  page: number
  onPageChange: (p: number) => void
  selectedItem: Arm210ReceiptListItem | null
  onSelectItem: (item: Arm210ReceiptListItem) => void
  onOpenCustomerSearch: () => void
  onOpenNew: () => void
  onOpenEdit: (item: Arm210ReceiptListItem) => void
  onOpenPrint: (item: Arm210ReceiptListItem) => void
  onRequestCancel: (item: Arm210ReceiptListItem) => void
  onExportExcel: () => void
  onRefresh: () => void
  onExit: () => void
}

export function Arm210ListView(props: Arm210ListViewProps) {
  const {
    lookups, items, loading, listError,
    companyFilter, onCompanyFilterChange,
    branchFilter, onBranchFilterChange,
    deptFilter, onDeptFilterChange,
    statusFilter, onStatusFilterChange,
    dateFrom, onDateFromChange,
    dateTo, onDateToChange,
    customerFilter, onCustomerFilterChange, customerFilterName,
    searchQuery, onSearchQueryChange,
    page, onPageChange,
    selectedItem, onSelectItem,
    onOpenCustomerSearch, onOpenNew, onOpenEdit,
    onOpenPrint, onRequestCancel, onExportExcel, onRefresh, onExit,
  } = props

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedItems = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const totalNetSum = items
    .filter((x) => x.status !== "I")
    .reduce((acc, x) => acc + (x.net_amount || 0), 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอ (ห้ามวางปุ่มบนหัวหน้าจอด้านบน) */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-600/10 text-emerald-600 rounded">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm text-foreground tracking-tight">
              ออกใบเสร็จรับเงิน อ้างอิงใบกำกับภาษี
            </div>
            <div className="text-[11px] text-muted-foreground">
              ทั้งหมด <strong className="font-mono text-foreground">{items.length.toLocaleString()}</strong> รายการ • ยอดรับสุทธิรวมทั้งสิ้น{" "}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalNetSum)}</strong> บาท
            </div>
          </div>
        </div>
      </div>

      {/* แถบตัวกรอง 2 แถว */}
      <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
            <select
              value={companyFilter}
              onChange={(e) => onCompanyFilterChange(e.target.value)}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {(lookups.companies.length > 0 ? lookups.companies : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
            <select
              value={branchFilter}
              onChange={(e) => onBranchFilterChange(e.target.value)}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="ALL">ทุกสาขา</option>
              {lookups.branches.map((b) => (
                <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
            <select
              value={deptFilter}
              onChange={(e) => onDeptFilterChange(e.target.value)}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="ALL">ทุกแผนก</option>
              {lookups.departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สถานะ</span>
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="D">นำฝากเช็คแล้ว</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
          <div className="md:col-span-4 flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={onDateFromChange}
                placeholder="จากวันที่"
                className="w-full text-xs"
              />
            </div>
            <span className="text-muted-foreground shrink-0">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={onDateToChange}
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
                  onDateFromChange("")
                  onDateToChange("")
                }}
                className="h-7 px-1.5 text-xs text-slate-500 hover:text-slate-700"
              >
                ล้าง
              </Button>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-20 font-medium text-muted-foreground text-right shrink-0">รหัสลูกค้า</span>
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <Input
                value={customerFilter}
                onChange={(e) => onCustomerFilterChange(e.target.value)}
                placeholder="รหัสลูกค้า"
                className="h-7 w-24 text-xs font-mono font-bold bg-background border-border"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenCustomerSearch}
                className="h-7 px-2 text-xs text-emerald-700 dark:text-emerald-400 gap-1 border-border hover:bg-emerald-50 dark:hover:bg-emerald-950/40 shrink-0"
              >
                <Search className="w-3 h-3" />
                <span>ค้นหา</span>
              </Button>
              {customerFilterName && (
                <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold truncate bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-900 max-w-[130px]">
                  {customerFilterName}
                </span>
              )}
              {customerFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onCustomerFilterChange("")}
                  className="h-7 px-1 text-xs text-slate-400 hover:text-rose-600"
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
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="ค้นหาเลขที่ใบเสร็จ / ชื่อลูกค้า / ธนาคาร / เลขที่เช็ค..."
                className="pl-8 text-xs bg-background border-border h-7"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchQueryChange("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {listError && (
          <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{listError}</span>
          </div>
        )}
      </div>

      {/* ตารางรายการใบเสร็จรับเงิน */}
      <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              <TableHead className="w-28 text-center font-semibold text-[11px]">สถานะ</TableHead>
              <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่ใบเสร็จ</TableHead>
              <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่รับเงิน</TableHead>
              <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">รหัสลูกค้า</TableHead>
              <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อลูกค้า / ลูกหนี้</TableHead>
              <TableHead className="w-44 font-semibold text-[11px]">ธนาคาร / เลขที่เช็ค</TableHead>
              <TableHead className="w-28 text-right font-semibold text-[11px] font-mono">ยอดเงินรวม</TableHead>
              <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">หัก ณ ที่จ่าย</TableHead>
              <TableHead className="w-28 text-right font-semibold text-[11px] font-mono">ยอดรับสุทธิ</TableHead>
              <TableHead className="w-20 text-center font-semibold text-[11px]">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดข้อมูลใบเสร็จรับเงิน...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : pagedItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลใบเสร็จรับเงินตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              pagedItems.map((row, idx) => {
                const globalIdx = (safePage - 1) * PAGE_SIZE + idx
                const isSelected =
                  selectedItem?.receipt_no === row.receipt_no &&
                  selectedItem?.branch_code === row.branch_code &&
                  selectedItem?.fiscal_year === row.fiscal_year
                return (
                  <TableRow
                    key={`${row.fiscal_year}-${row.company_code}-${row.branch_code}-${row.receipt_no}`}
                    onClick={() => onSelectItem(row)}
                    onDoubleClick={() => onOpenEdit(row)}
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium" : "hover:bg-muted/40",
                      idx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล"
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {isSelected ? <span className="text-blue-600 font-bold">►</span> : globalIdx + 1}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      {row.status === "I" ? (
                        <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                          ยกเลิก
                        </Badge>
                      ) : row.status === "D" ? (
                        <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-700 border-blue-300 font-medium">
                          นำฝากเช็คแล้ว
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                          ปกติ
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-600 hover:underline py-1">
                      {formatDocNo6(row.receipt_no)}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{row.receipt_date || "-"}</TableCell>
                    <TableCell className="text-center font-mono text-muted-foreground py-1">
                      {formatCustCode(row.customer_code) || "-"}
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-foreground font-medium line-clamp-1">{row.customer_name}</span>
                        {row.ref_invoices && (
                          <span className="inline-block self-start font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 rounded truncate max-w-[260px]">
                            อ้างอิง: {row.ref_invoices}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground py-1">
                      <div className="truncate max-w-[175px]">
                        <span className="font-medium text-foreground">{row.payment_type_name}</span>
                        {row.bank_code && <span className="ml-1 text-[11px]">({row.bank_code})</span>}
                        {row.cheque_no && <span className="text-[11px] text-muted-foreground ml-1">เช็ค: {row.cheque_no}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium text-foreground py-1">
                      {formatCurrency(row.gross_amount)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-amber-700 dark:text-amber-400 font-semibold py-1">
                      {formatCurrency(row.wht_amount)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                      {formatCurrency(row.net_amount)}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenPrint(row)
                          }}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-blue-600"
                          title="พิมพ์เอกสาร (F8)"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenEdit(row)
                          }}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-amber-600"
                          title="ดู/แก้ไขข้อมูล (F5)"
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

      {/* แถบสรุป + เปลี่ยนหน้า + Bottom Action Bar */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="text-muted-foreground">
              ทั้งหมด <strong className="text-foreground font-mono">{items.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
              <span className="ml-2 text-slate-500 font-mono">
                • ยอดรับสุทธิรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalNetSum)}</strong> บาท
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">หน้า {safePage} / {totalPages}</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => onPageChange(Math.max(1, safePage - 1))} className="h-6 w-6 p-0">
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => onPageChange(Math.min(totalPages, safePage + 1))} className="h-6 w-6 p-0">
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-1.5 shrink-0">
            <Button type="button" size="sm" onClick={onOpenNew} className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0">
              <Plus className="mr-1 h-3.5 w-3.5" /> ออกใบเสร็จใหม่ (F1)
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={!selectedItem} onClick={() => selectedItem && onOpenEdit(selectedItem)} className="h-7 text-[11px] px-2.5 shrink-0">
              <Edit className="mr-1 h-3 w-3 text-blue-600" /> ดู/แก้ไข (F5)
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={!selectedItem} onClick={() => selectedItem && onOpenPrint(selectedItem)} className="h-7 text-[11px] px-2.5 shrink-0">
              <Printer className="mr-1 h-3 w-3 text-slate-600" /> พิมพ์เอกสาร (F8)
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={!selectedItem || selectedItem.status !== "A"} onClick={() => selectedItem && onRequestCancel(selectedItem)} className="h-7 text-[11px] px-2.5 shrink-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50">
              <Trash2 className="mr-1 h-3 w-3" /> ยกเลิกเอกสาร (F4)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onExportExcel} className="h-7 text-[11px] px-2.5 shrink-0">
              <Download className="mr-1 h-3 w-3 text-slate-600" /> ส่งออกเอกเซล
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onRefresh} className="h-7 text-[11px] px-2.5 shrink-0">
              <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F12)
            </Button>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onExit} className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 font-medium">
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
