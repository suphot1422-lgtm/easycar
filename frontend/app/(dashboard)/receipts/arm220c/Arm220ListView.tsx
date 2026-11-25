"use client"

import React from "react"
import {
  Search, RefreshCw, Landmark, Edit, Eye, AlertCircle, X, CheckCircle2,
  ChevronLeft, ChevronRight, Printer, ArrowLeft, Download, BookOpen,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm220ChequeItem,
  Arm220Counts,
  Arm220GlEntry,
  Arm220Lookups,
  PAGE_SIZE,
  formatDocNo6,
  getChequeRowKey,
} from "./types"

interface Arm220ListViewProps {
  activeTab: "pending" | "deposited" | "gl"
  setActiveTab: (tab: "pending" | "deposited" | "gl") => void
  lookups: Arm220Lookups
  items: Arm220ChequeItem[]
  glEntries: Arm220GlEntry[]
  counts: Arm220Counts
  totalAmount: number
  glDebitTotal: number
  glCreditTotal: number
  loading: boolean
  listError: string | null
  successMessage: string | null
  onClearMessages: () => void
  page: number
  setPage: React.Dispatch<React.SetStateAction<number>>
  selectedKeys: Set<string>
  onToggleKey: (row: Arm220ChequeItem) => void
  onTogglePageKeys: (rows: Arm220ChequeItem[]) => void
  activeRowKey: string | null
  activeRow: Arm220ChequeItem | null
  onSelectRow: (row: Arm220ChequeItem) => void
  onDoubleClickRow: (row: Arm220ChequeItem) => void
  companyFilter: string
  setCompanyFilter: (v: string) => void
  branchFilter: string
  setBranchFilter: (v: string) => void
  bankFilter: string
  setBankFilter: (v: string) => void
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
  onOpenBranchSearch: () => void
  onOpenDepositSelected: () => void
  onDepositSingle: (row: Arm220ChequeItem) => void
  onEditSelected: (row: Arm220ChequeItem) => void
  onViewDetail: (row: Arm220ChequeItem) => void
  onPrintSelected: () => void
  onExportExcel: () => void
  onRefresh: () => void
  onExit: () => void
}

export function Arm220ListView({
  activeTab,
  setActiveTab,
  lookups,
  items,
  glEntries,
  counts,
  totalAmount,
  glDebitTotal,
  glCreditTotal,
  loading,
  listError,
  successMessage,
  onClearMessages,
  page,
  setPage,
  selectedKeys,
  onToggleKey,
  onTogglePageKeys,
  activeRowKey,
  activeRow,
  onSelectRow,
  onDoubleClickRow,
  companyFilter,
  setCompanyFilter,
  branchFilter,
  setBranchFilter,
  bankFilter,
  setBankFilter,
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
  onOpenBranchSearch,
  onOpenDepositSelected,
  onDepositSingle,
  onEditSelected,
  onViewDetail,
  onPrintSelected,
  onExportExcel,
  onRefresh,
  onExit,
}: Arm220ListViewProps) {
  const activeList = activeTab === "gl" ? glEntries : items
  const totalPages = Math.max(1, Math.ceil(activeList.length / PAGE_SIZE))
  const paginatedCheques = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const paginatedGl = glEntries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const branchOptions = lookups.branches.filter(
    (b) => companyFilter === "ALL" || b.company_code === companyFilter
  )

  const selectableOnPage = paginatedCheques.filter(
    (r) => r.doc_status === "A" && r.cheque_status !== "P"
  )
  const allPageSelected =
    selectableOnPage.length > 0 &&
    selectableOnPage.every((r) => selectedKeys.has(getChequeRowKey(r)))

  const selectedCheques = items.filter((r) => selectedKeys.has(getChequeRowKey(r)))
  const selectedSumAmount = selectedCheques.reduce((sum, r) => sum + (r.amount || 0), 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm text-foreground tracking-tight">
              นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด
            </div>
            <div className="text-[11px] text-muted-foreground">
              รอนำฝาก <strong className="font-mono text-amber-600 dark:text-amber-400">{counts.pending_count.toLocaleString()}</strong> ฉบับ ·{" "}
              นำฝากแล้ว <strong className="font-mono text-emerald-600 dark:text-emerald-400">{counts.deposited_count.toLocaleString()}</strong> ฉบับ ·{" "}
              ยอดเช็ครอนำฝากรวม{" "}
              <strong className="font-mono text-foreground">{formatCurrency(counts.pending_amount)}</strong> บาท
            </div>
          </div>
        </div>
      </div>

      {/* แถบตัวกรองกะทัดรัด 2 แถว */}
      <div className="bg-card border-b border-border p-2.5 text-xs shrink-0 space-y-2">
        {/* แถว 1: บริษัท, สาขา, ธนาคาร, สถานะเช็ค */}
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

          <div className="flex items-center gap-1.5">
            <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 min-w-0 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกสาขา</option>
              {branchOptions.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenBranchSearch}
              className="h-7 px-2 text-[11px] shrink-0"
              title="ค้นหาสาขา (F2)"
            >
              <Search className="w-3 h-3" />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ธนาคาร</span>
            <select
              value={bankFilter}
              onChange={(e) => {
                setBankFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 min-w-0 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกธนาคาร</option>
              {lookups.banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-16 font-medium text-muted-foreground text-right shrink-0">สถานะเช็ค</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทั้งหมดตามแท็บ</option>
              <option value="O">เช็คในมือ</option>
              <option value="E">รอนำฝาก</option>
              <option value="P">นำฝากแล้ว</option>
              <option value="H">ระงับเช็ค</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>
        </div>

        {/* แถว 2: ช่วงวันที่ครบกำหนด + ล้าง, รหัสลูกค้า + F2 ค้นหา, ช่องค้นหาเลขเช็ค/ใบเสร็จ/ลูกค้า */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-20 font-medium text-muted-foreground text-right shrink-0">
              วันครบกำหนด
            </span>
            <AS400DatePicker
              value={dateFrom}
              onChange={(v) => {
                setDateFrom(v)
                setPage(1)
              }}
              className="w-28"
              inputClassName="h-7 text-xs font-mono"
            />
            <span className="text-muted-foreground">-</span>
            <AS400DatePicker
              value={dateTo}
              onChange={(v) => {
                setDateTo(v)
                setPage(1)
              }}
              className="w-28"
              inputClassName="h-7 text-xs font-mono"
            />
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
                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground shrink-0"
              >
                <X className="w-3 h-3 mr-0.5" /> ล้าง
              </Button>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-12 font-medium text-muted-foreground text-right shrink-0">ลูกค้า</span>
            <Input
              value={customerFilter}
              onChange={(e) => {
                setCustomerFilter(e.target.value)
                setPage(1)
              }}
              placeholder="รหัสลูกค้า"
              className="h-7 w-24 text-xs font-mono"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenCustomerSearch}
              className="h-7 px-2 text-[11px] shrink-0"
            >
              <Search className="w-3 h-3 mr-1" /> ค้นหา (F2)
            </Button>
            {customerFilterName && (
              <span className="text-[11px] text-blue-600 dark:text-blue-400 truncate">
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
                className="h-7 w-6 p-0 text-muted-foreground shrink-0"
                title="ล้างลูกค้า"
              >
                <X className="w-3 h-3" />
              </Button>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขที่เช็ค, เลขที่ใบเสร็จ, ชื่อลูกค้า..."
                className="h-7 pl-8 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* แถบแท็บสลับมุมมอง 3 แท็บ */}
      <div className="bg-muted/20 border-b border-border px-3 pt-1.5 flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveTab("pending")
            setPage(1)
          }}
          className={cn(
            "px-3 py-1.5 text-xs font-semibold rounded-t border-b-2 transition-colors flex items-center gap-1.5",
            activeTab === "pending"
              ? "bg-card text-blue-700 dark:text-blue-400 border-blue-600"
              : "text-muted-foreground border-transparent hover:text-foreground"
          )}
        >
          <span>เช็ครับที่รอนำฝาก</span>
          <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0 bg-amber-50 text-amber-700 border-amber-200">
            {counts.pending_count.toLocaleString()}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("deposited")
            setPage(1)
          }}
          className={cn(
            "px-3 py-1.5 text-xs font-semibold rounded-t border-b-2 transition-colors flex items-center gap-1.5",
            activeTab === "deposited"
              ? "bg-card text-blue-700 dark:text-blue-400 border-blue-600"
              : "text-muted-foreground border-transparent hover:text-foreground"
          )}
        >
          <span>ประวัติเช็คที่นำฝากแล้ว</span>
          <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-200">
            {counts.deposited_count.toLocaleString()}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("gl")
            setPage(1)
          }}
          className={cn(
            "px-3 py-1.5 text-xs font-semibold rounded-t border-b-2 transition-colors flex items-center gap-1.5",
            activeTab === "gl"
              ? "bg-card text-blue-700 dark:text-blue-400 border-blue-600"
              : "text-muted-foreground border-transparent hover:text-foreground"
          )}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>การลงบัญชีแยกประเภท</span>
        </button>
      </div>

      {/* แถบแจ้งเตือน Inline Soft-Red Alert Banner & Success Banner */}
      {(listError || successMessage) && (
        <div className="px-3 pt-2 shrink-0">
          {listError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{listError}</span>
              </div>
              <button type="button" onClick={onClearMessages} className="text-rose-600 hover:text-rose-800">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {successMessage && (
            <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successMessage}</span>
              </div>
              <button type="button" onClick={onClearMessages} className="text-emerald-600 hover:text-emerald-800">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ตารางข้อมูลหลัก */}
      <div className="flex-1 overflow-auto min-h-0 px-3 py-2">
        {activeTab === "gl" ? (
          <div className="rounded border border-border bg-card overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/60 sticky top-0 z-10">
                <TableRow className="text-[11px]">
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-24 text-center">วันที่ลงบัญชี</TableHead>
                  <TableHead className="w-24 text-center">เลขที่ใบสำคัญ</TableHead>
                  <TableHead className="w-16 text-center">ลำดับ</TableHead>
                  <TableHead className="w-24">รหัสบัญชี</TableHead>
                  <TableHead>ชื่อบัญชี</TableHead>
                  <TableHead className="w-24 text-center">เลขที่เช็ค</TableHead>
                  <TableHead>คำอธิบายรายการ</TableHead>
                  <TableHead className="w-28 text-right">เดบิต (บาท)</TableHead>
                  <TableHead className="w-28 text-right">เครดิต (บาท)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center text-muted-foreground">
                      กำลังโหลดรายการบัญชีแยกประเภท...
                    </TableCell>
                  </TableRow>
                ) : paginatedGl.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center text-muted-foreground">
                      ไม่พบรายการลงบัญชีแยกประเภทการนำฝากเช็คตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedGl.map((g, idx) => (
                    <TableRow key={`${g.year_2d}-${g.voucher_no}-${g.seq_no}-${idx}`} className="h-8 text-xs">
                      <TableCell className="text-center font-mono text-muted-foreground">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono">{g.post_date || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-600">
                        {formatDocNo6(g.voucher_no)}
                      </TableCell>
                      <TableCell className="text-center font-mono">{g.seq_no}</TableCell>
                      <TableCell className="font-mono font-semibold">{g.account_code}</TableCell>
                      <TableCell>{g.account_name}</TableCell>
                      <TableCell className="text-center font-mono">{g.cheque_no || "-"}</TableCell>
                      <TableCell className="truncate max-w-[200px] text-muted-foreground">{g.narrative}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {g.debit_amount > 0 ? formatCurrency(g.debit_amount) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {g.credit_amount > 0 ? formatCurrency(g.credit_amount) : "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded border border-border bg-card overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/60 sticky top-0 z-10">
                <TableRow className="text-[11px]">
                  <TableHead className="w-9 text-center">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      disabled={selectableOnPage.length === 0}
                      onChange={() => onTogglePageKeys(selectableOnPage)}
                      className="rounded border-slate-300"
                      aria-label="เลือกทั้งหมดในหน้านี้"
                    />
                  </TableHead>
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-24 text-center">สถานะ</TableHead>
                  <TableHead className="w-24 text-center">วันครบกำหนด</TableHead>
                  <TableHead className="w-28 text-center">เลขที่เช็ค</TableHead>
                  <TableHead>ธนาคาร</TableHead>
                  <TableHead className="w-24 text-center">ประเภทนำฝาก</TableHead>
                  <TableHead className="w-24 text-center">รหัสลูกค้า</TableHead>
                  <TableHead>ชื่อลูกค้า</TableHead>
                  <TableHead className="w-24 text-center">เลขที่ใบเสร็จ</TableHead>
                  <TableHead className="w-28 text-right">จำนวนเงิน (บาท)</TableHead>
                  <TableHead className="w-24 text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-44 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                        <span>กำลังโหลดรายการเช็ครับ...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedCheques.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-44 text-center text-muted-foreground">
                      <div className="space-y-2">
                        <div>ไม่พบรายการเช็ครับตามเงื่อนไขที่เลือก</div>
                        {(dateFrom || dateTo) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDateFrom("")
                              setDateTo("")
                              setPage(1)
                            }}
                            className="h-7 text-xs"
                          >
                            แสดงรายการเช็คทั้งหมด (ล้างช่วงวันที่)
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedCheques.map((row, idx) => {
                    const rowKey = getChequeRowKey(row)
                    const isChecked = selectedKeys.has(rowKey)
                    const isActive = activeRowKey === rowKey
                    const canDeposit = row.doc_status === "A" && row.cheque_status !== "P"
                    const badgeClass =
                      row.doc_status === "I"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : row.cheque_status === "P"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : row.cheque_status === "H"
                        ? "bg-slate-100 text-slate-700 border-slate-300"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => onSelectRow(row)}
                        onDoubleClick={() => onDoubleClickRow(row)}
                        className={cn(
                          "h-8 text-xs cursor-pointer transition-colors",
                          isActive
                            ? "bg-blue-100/70 dark:bg-blue-900/40 font-medium"
                            : idx % 2 === 0
                            ? "bg-card hover:bg-muted/30"
                            : "bg-muted/10 hover:bg-muted/30"
                        )}
                      >
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={!canDeposit}
                            onChange={() => onToggleKey(row)}
                            className="rounded border-slate-300 disabled:opacity-40"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0 font-normal", badgeClass)}>
                            {row.cheque_status_label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono">{row.cheque_date || "-"}</TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {row.cheque_no}
                        </TableCell>
                        <TableCell className="truncate max-w-[160px]" title={`${row.bank_code} ${row.bank_name}`}>
                          <span className="font-mono font-semibold mr-1">{row.bank_code}</span>
                          <span className="text-muted-foreground">{row.bank_name}</span>
                        </TableCell>
                        <TableCell className="text-center">{row.payin_label}</TableCell>
                        <TableCell className="text-center font-mono">{row.customer_code}</TableCell>
                        <TableCell className="truncate max-w-[180px]" title={row.customer_name}>
                          {row.customer_name}
                        </TableCell>
                        <TableCell className="text-center font-mono">{formatDocNo6(row.doc_no)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.amount)}
                        </TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-0.5">
                            {canDeposit && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => onDepositSingle(row)}
                                className="h-6 w-6 p-0 text-blue-600 hover:bg-blue-50"
                                title="นำฝากเช็คฉบับนี้"
                              >
                                <Landmark className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onEditSelected(row)}
                              className="h-6 w-6 p-0 text-amber-600 hover:bg-amber-50"
                              title="แก้ไขข้อมูลเช็ค"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onViewDetail(row)}
                              className="h-6 w-6 p-0 text-slate-600 hover:bg-slate-100"
                              title="ดูรายละเอียดและคู่บัญชี"
                            >
                              <Eye className="w-3.5 h-3.5" />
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
        )}
      </div>

      {/* แถบสรุป + Bottom Action Bar */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-border/40 text-[11px]">
          {activeTab === "gl" ? (
            <span className="text-muted-foreground">
              ทั้งหมด <strong className="text-foreground font-mono">{glEntries.length.toLocaleString()}</strong> รายการ ·{" "}
              เดบิตรวม <strong className="font-mono text-blue-700 dark:text-blue-400">{formatCurrency(glDebitTotal)}</strong> บาท ·{" "}
              เครดิตรวม <strong className="font-mono text-amber-700 dark:text-amber-400">{formatCurrency(glCreditTotal)}</strong> บาท
            </span>
          ) : (
            <span className="text-muted-foreground">
              ทั้งหมด <strong className="text-foreground font-mono">{items.length.toLocaleString()}</strong> ฉบับ ·{" "}
              ยอดรวมเช็ค <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท{" "}
              <span className="text-slate-500">({thaiBahtText(totalAmount)})</span>
              {selectedCheques.length > 0 && (
                <span className="ml-2 text-blue-700 dark:text-blue-400 font-semibold">
                  · เลือกแล้ว {selectedCheques.length} ฉบับ ({formatCurrency(selectedSumAmount)} บาท)
                </span>
              )}
            </span>
          )}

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
              disabled={selectedCheques.length === 0 && (!activeRow || activeRow.doc_status !== "A" || activeRow.cheque_status === "P")}
              onClick={onOpenDepositSelected}
              className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
            >
              <Landmark className="mr-1 h-3.5 w-3.5" />
              นำฝากเช็คที่เลือก{selectedCheques.length > 0 ? ` (${selectedCheques.length})` : ""}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!activeRow}
              onClick={() => activeRow && onEditSelected(activeRow)}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <Edit className="mr-1 h-3 w-3 text-amber-600" /> แก้ไขข้อมูลเช็ค (F1)
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!activeRow}
              onClick={() => activeRow && onViewDetail(activeRow)}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <Eye className="mr-1 h-3 w-3 text-blue-600" /> ดูรายละเอียด/คู่บัญชี
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={items.length === 0 && !activeRow}
              onClick={onPrintSelected}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <Printer className="mr-1 h-3 w-3 text-slate-600" /> พิมพ์ใบนำฝาก
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activeList.length === 0}
              onClick={onExportExcel}
              className="h-7 text-[11px] px-2.5 shrink-0 text-emerald-700 dark:text-emerald-400"
            >
              <Download className="mr-1 h-3 w-3" /> ส่งออกตารางเอ็กซ์เซล
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="h-7 text-[11px] px-2.5 shrink-0"
            >
              <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F5)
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
