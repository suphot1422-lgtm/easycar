"use client"

import React from "react"
import {
  Search, RefreshCw, Plus, FileText, Eye, AlertCircle, X,
  ChevronLeft, ChevronRight, Printer, ArrowLeft, Download, Repeat,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm240ChequeRow,
  Arm240DocumentRow,
  Arm240ListTab,
  Arm240Lookups,
  PAGE_SIZE,
  formatDocNo6,
} from "./types"

interface Arm240ListViewProps {
  activeTab: Arm240ListTab
  setActiveTab: (tab: Arm240ListTab) => void
  lookups: Arm240Lookups
  cheques: Arm240ChequeRow[]
  documents: Arm240DocumentRow[]
  totalCount: number
  totalSumAmount: number
  loading: boolean
  listError: string | null
  onClearListError: () => void
  page: number
  setPage: React.Dispatch<React.SetStateAction<number>>
  selectedChequeKey: string | null
  selectedCheque: Arm240ChequeRow | null
  selectedDocKey: string | null
  selectedDoc: Arm240DocumentRow | null
  onSelectCheque: (row: Arm240ChequeRow) => void
  onDoubleClickCheque: (row: Arm240ChequeRow) => void
  onSelectDoc: (row: Arm240DocumentRow) => void
  onDoubleClickDoc: (row: Arm240DocumentRow) => void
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
  onStartNewExchange: () => void
  onExchangeSelectedCheque: (row: Arm240ChequeRow) => void
  onOpenSelectedDoc: (row: Arm240DocumentRow) => void
  onPrintSelectedDoc: (row: Arm240DocumentRow) => void
  onExportSpreadsheet: () => void
  onRefresh: () => void
  onExit: () => void
}

export function getChequeKey(r: Arm240ChequeRow): string {
  return `${r.company_code}-${r.doc_code}-${r.doc_no}-${r.seq_no}-${r.cheque_no}`
}

export function getDocKey(r: Arm240DocumentRow): string {
  return `${r.company_code}-${r.dn_no}-${r.seq_no}`
}

export function Arm240ListView({
  activeTab,
  setActiveTab,
  lookups,
  cheques,
  documents,
  totalCount,
  totalSumAmount,
  loading,
  listError,
  onClearListError,
  page,
  setPage,
  selectedChequeKey,
  selectedCheque,
  selectedDocKey,
  selectedDoc,
  onSelectCheque,
  onDoubleClickCheque,
  onSelectDoc,
  onDoubleClickDoc,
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
  onStartNewExchange,
  onExchangeSelectedCheque,
  onOpenSelectedDoc,
  onPrintSelectedDoc,
  onExportSpreadsheet,
  onRefresh,
  onExit,
}: Arm240ListViewProps) {
  const activeRows = activeTab === "cheques" ? cheques : documents
  const totalPages = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE))
  const paginatedCheques = cheques.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const paginatedDocs = documents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const branchOptions = lookups.branches.filter(
    (b) => companyFilter === "ALL" || b.company_code === companyFilter
  )

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="bg-card border-b border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <Repeat className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm text-foreground tracking-tight">
              ทำการเปลี่ยนหรือแลกเช็ค
            </div>
            <div className="text-[11px] text-muted-foreground">
              ทั้งหมด{" "}
              <strong className="font-mono text-foreground">{totalCount.toLocaleString()}</strong>{" "}
              รายการ · ยอดเงินรวม{" "}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                {formatCurrency(totalSumAmount)}
              </strong>{" "}
              บาท
            </div>
          </div>
        </div>

        {/* ตัวสลับมุมมองแบบ Segmented Pill (ไม่ใช่ปุ่มคำสั่ง) */}
        <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab("cheques")
              setStatusFilter("ALL")
              setPage(1)
              onClearListError()
            }}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "cheques"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            รายการเช็ครับรอเปลี่ยน / แลก
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("documents")
              setStatusFilter("ALL")
              setPage(1)
              onClearListError()
            }}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "documents"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            เอกสารเปลี่ยนเช็ค / เช็คคืน
          </button>
        </div>
      </div>

      {/* แถบตัวกรองกะทัดรัด 2 แถว */}
      <div className="bg-card border-b border-border p-2.5 text-xs shrink-0 space-y-2">
        {/* แถว 1: บริษัท, สาขา, ธนาคาร, สถานะ */}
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
            <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ธนาคาร</span>
            <select
              value={bankFilter}
              onChange={(e) => {
                setBankFilter(e.target.value)
                setPage(1)
              }}
              className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทุกธนาคาร</option>
              {lookups.banks.map((bk) => (
                <option key={bk.code} value={bk.code}>
                  {bk.code} — {bk.name}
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
              {activeTab === "cheques" ? (
                <>
                  <option value="ALL">ทั้งหมด</option>
                  <option value="PENDING">เช็ครอฝาก</option>
                  <option value="EXCHANGED">เปลี่ยน/แลกเช็คแล้ว</option>
                  <option value="DEPOSITED">นำฝากแล้ว</option>
                  <option value="CANCELLED">ยกเลิก</option>
                </>
              ) : (
                <>
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ใช้งาน</option>
                  <option value="I">ยกเลิก</option>
                </>
              )}
            </select>
          </div>
        </div>

        {/* แถว 2: ช่วงวันที่ (01/MM/YY - วันนี้), รหัสลูกหนี้ + ค้นหา, ค้นหาอิสระ */}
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
                className="h-7 px-1.5 text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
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
                placeholder="เช่น 2406030"
                className="h-7 w-24 text-xs font-mono font-bold bg-background border-border"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenCustomerSearch}
                className="h-7 px-2 text-xs text-blue-600 dark:text-blue-400 gap-1 border-border hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer shrink-0"
                title="ค้นหารหัสลูกหนี้"
              >
                <Search className="w-3 h-3" />
                <span>ค้นหา</span>
              </Button>
              {customerFilterName && (
                <span className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold truncate bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-900 max-w-[120px]">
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
                  className="h-7 px-1 text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="ล้างรหัสลูกหนี้"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <span className="w-12 font-medium text-muted-foreground text-right shrink-0">ค้นหา</span>
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="เลขเอกสาร เลขเช็ค หรือชื่อลูกหนี้..."
                className="pl-8 h-7 text-xs bg-background border-border"
              />
            </div>
          </div>
        </div>
      </div>

      {/* แถบคำเตือนสีแดงอ่อนภายในหน้าจอ */}
      {listError && (
        <div className="mx-3 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{listError}</span>
          </div>
          <button type="button" onClick={onClearListError} className="text-rose-600 hover:text-rose-800 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ตารางข้อมูลหลัก */}
      <div className="flex-1 overflow-auto min-h-0 bg-background">
        {activeTab === "cheques" ? (
          <Table>
            <TableHeader className="sticky top-0 bg-muted/95 z-10 shadow-xs">
              <TableRow className="text-[11px] font-bold">
                <TableHead className="w-10 text-center">ลำดับ</TableHead>
                <TableHead className="w-36 text-center">สถานะเช็ค</TableHead>
                <TableHead className="w-24 text-center">เลขเอกสาร</TableHead>
                <TableHead className="w-24 text-center">วันที่เช็ค</TableHead>
                <TableHead className="w-24 text-center">เลขที่เช็ค</TableHead>
                <TableHead className="w-40">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center">วันครบกำหนด</TableHead>
                <TableHead>ลูกหนี้</TableHead>
                <TableHead className="w-28 text-center">พื้นที่นำฝาก</TableHead>
                <TableHead className="w-28 text-right">ยอดเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
                    กำลังโหลดรายการเช็ครับ...
                  </TableCell>
                </TableRow>
              ) : paginatedCheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
                    ไม่พบรายการเช็ครับตามเงื่อนไขที่เลือก (ลองกดปุ่ม ล้าง ที่ช่วงวันที่เพื่อดูข้อมูลทั้งหมด)
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCheques.map((row, idx) => {
                  const key = getChequeKey(row)
                  const isSel = selectedChequeKey === key
                  const badgeCls =
                    row.status_code === "PENDING"
                      ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                      : row.status_code === "EXCHANGED"
                        ? "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300"
                        : row.status_code === "DEPOSITED"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300"
                  return (
                    <TableRow
                      key={key}
                      onClick={() => onSelectCheque(row)}
                      onDoubleClick={() => onDoubleClickCheque(row)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSel
                          ? "bg-blue-50/90 dark:bg-blue-950/40"
                          : "hover:bg-muted/40"
                      )}
                    >
                      <TableCell className="text-center font-mono text-muted-foreground">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold", badgeCls)}>
                          {row.status_label}
                        </span>
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold">
                        {formatDocNo6(row.doc_no)}
                      </TableCell>
                      <TableCell className="text-center font-mono">{row.cheque_date || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        {row.cheque_no}
                      </TableCell>
                      <TableCell className="truncate max-w-[160px]" title={`${row.bank_code} ${row.bank_name}`}>
                        {row.bank_code} — {row.bank_name || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono">{row.cheque_due_date || "-"}</TableCell>
                      <TableCell>
                        <div className="truncate max-w-[240px]" title={`${row.customer_code_formatted} ${row.customer_name}`}>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 mr-1.5">
                            {row.customer_code_formatted}
                          </span>
                          <span>{row.customer_name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center text-[11px]">{row.pay_in_type_label}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.amount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 bg-muted/95 z-10 shadow-xs">
              <TableRow className="text-[11px] font-bold">
                <TableHead className="w-10 text-center">ลำดับ</TableHead>
                <TableHead className="w-24 text-center">สถานะ</TableHead>
                <TableHead className="w-24 text-center">เลขเอกสาร</TableHead>
                <TableHead className="w-24 text-center">วันที่รายการ</TableHead>
                <TableHead className="w-24 text-center">เลขที่เช็ค</TableHead>
                <TableHead className="w-40">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center">วันครบกำหนด</TableHead>
                <TableHead className="w-28">แผนก</TableHead>
                <TableHead>ลูกหนี้</TableHead>
                <TableHead className="w-28 text-right">ยอดเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
                    กำลังโหลดรายการเอกสาร...
                  </TableCell>
                </TableRow>
              ) : paginatedDocs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
                    ไม่พบเอกสารเปลี่ยนหรือแลกเช็คตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedDocs.map((row, idx) => {
                  const key = getDocKey(row)
                  const isSel = selectedDocKey === key
                  return (
                    <TableRow
                      key={key}
                      onClick={() => onSelectDoc(row)}
                      onDoubleClick={() => onDoubleClickDoc(row)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSel ? "bg-blue-50/90 dark:bg-blue-950/40" : "hover:bg-muted/40"
                      )}
                    >
                      <TableCell className="text-center font-mono text-muted-foreground">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold",
                            row.is_active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300"
                          )}
                        >
                          {row.status_label}
                        </span>
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        {formatDocNo6(row.dn_no)}
                      </TableCell>
                      <TableCell className="text-center font-mono">{row.return_date || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-semibold">{row.cheque_no}</TableCell>
                      <TableCell className="truncate max-w-[160px]">
                        {row.bank_code} — {row.bank_name || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono">{row.cheque_due_date || "-"}</TableCell>
                      <TableCell className="truncate max-w-[110px]">
                        {row.department_code} — {row.department_name || "-"}
                      </TableCell>
                      <TableCell>
                        <div className="truncate max-w-[220px]">
                          <span className="font-mono font-semibold mr-1.5">{row.customer_code_formatted}</span>
                          <span>{row.customer_name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.amount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {/* แถบแบ่งหน้า + สรุปยอด */}
      <div className="bg-card border-t border-border px-3 py-1.5 flex items-center justify-between text-xs shrink-0">
        <div className="text-muted-foreground">
          แสดง{" "}
          <strong className="text-foreground font-mono">
            {activeRows.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, activeRows.length)}
          </strong>{" "}
          จาก{" "}
          <strong className="text-foreground font-mono">{activeRows.length.toLocaleString()}</strong>{" "}
          รายการ
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-7 px-2 text-xs cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="px-2 font-mono font-semibold text-xs">
            หน้า {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-7 px-2 text-xs cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่าง (Bottom Action Bar) */}
      <div className="bg-slate-50 dark:bg-slate-900 border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "cheques" ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (selectedCheque) {
                  onExchangeSelectedCheque(selectedCheque)
                } else {
                  onStartNewExchange()
                }
              }}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 cursor-pointer"
            >
              <Repeat className="w-3.5 h-3.5" />
              ทำรายการเปลี่ยน/แลกเช็ค
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={onStartNewExchange}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              สร้างเอกสารเปลี่ยนเช็คใหม่
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={activeTab === "cheques" ? !selectedCheque : !selectedDoc}
            onClick={() => {
              if (activeTab === "cheques" && selectedCheque) {
                onExchangeSelectedCheque(selectedCheque)
              } else if (activeTab === "documents" && selectedDoc) {
                onOpenSelectedDoc(selectedDoc)
              }
            }}
            className="h-7 text-xs gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            ดูรายละเอียด
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={activeTab !== "documents" || !selectedDoc}
            onClick={() => selectedDoc && onPrintSelectedDoc(selectedDoc)}
            className="h-7 text-xs gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์ใบสำคัญเปลี่ยนเช็ค
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={activeRows.length === 0}
            onClick={onExportSpreadsheet}
            className="h-7 text-xs gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออกตารางข้อมูล
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-7 text-xs gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExit}
          className="h-7 text-xs gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          ออก
        </Button>
      </div>
    </div>
  )
}
