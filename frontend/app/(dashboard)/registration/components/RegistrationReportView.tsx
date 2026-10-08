"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  Eye,
  FileText,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { printElement } from "@/lib/print-utils"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"

export interface RegistrationReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status"
  className?: string
}

export interface RegistrationFilterOption {
  label: string
  key: string
  options: { label: string; value: string }[]
}

export interface RegistrationReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: RegistrationReportColumn[]
  filterOptions?: RegistrationFilterOption[]
  defaultFilters?: Record<string, string>
  amountKey?: string
  sortKey?: string
  actionButtonLabel?: string
  onActionClick?: () => void
  onRowClick?: (row: any) => void
  onRowDoubleClick?: (row: any) => void
  extraTotalsRenderer?: (items: any[]) => React.ReactNode
}

const PAGE_SIZE = 10

export function RegistrationReportView({
  programCode,
  programTitle,
  as400Source,
  endpoint,
  columns,
  filterOptions = [],
  defaultFilters = {},
  amountKey = "amount",
  sortKey = "customer_code",
  actionButtonLabel,
  onActionClick,
  onRowClick,
  onRowDoubleClick,
  extraTotalsRenderer,
}: RegistrationReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [detailItem, setDetailItem] = useState<any | null>(null)
  const [openDetailModal, setOpenDetailModal] = useState(false)

  const handleRowDblClick = useCallback(
    (item: any) => {
      if (onRowDoubleClick) {
        onRowDoubleClick(item)
      } else {
        setDetailItem(item)
        setOpenDetailModal(true)
      }
    },
    [onRowDoubleClick]
  )

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      Object.entries(filters).forEach(([k, v]) => {
        if (v && v !== "ALL") q.set(k, v)
      })
      q.set("limit", "500")

      const res = await fetch(`${endpoint}?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP error " + res.status)
      const data = await res.json()
      const list = data.items || data || []
      setItems(list)
    } catch (err) {
      console.error(`Error loading ${programCode}:`, err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, search, filters, fromDate, toDate, programCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // AS/400 EBCDIC Natural Sorting (letters before numbers)
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const valA = String(a[sortKey] || "")
      const valB = String(b[sortKey] || "")
      return as400SortCompare(valA, valB)
    })
  }, [items, sortKey])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Sum total amount
  const totalAmountSum = useMemo(() => {
    return items.reduce((acc, curr) => acc + (Number(curr[amountKey]) || 0), 0)
  }, [items, amountKey])

  // Global Keyboard Shortcuts (Rule 10): F3 = Exit, F5 = Refresh, Enter = View Detail
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/registration")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "Enter" && !openDetailModal) {
        if (selectedRowIndex !== null) {
          const item = paginatedItems[selectedRowIndex - (page - 1) * PAGE_SIZE]
          if (item) {
            e.preventDefault()
            handleRowDblClick(item)
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, openDetailModal, selectedRowIndex, page, paginatedItems, handleRowDblClick])

  // Export to Excel (Standard: Company 99)
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: { "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)", ...filters },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: sortedItems.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          let val = item[col.key]
          if (col.format === "currency") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: totalAmountSum > 0 ? { "ยอดเงินรวมทั้งสิ้น": formatCurrency(totalAmountSum) } : undefined,
    })
  }

  // Modernized Iframe Printing (AGENTS.md Section 23)
  const handlePrint = () => {
    const printId = `printable-reg-report-${programCode}`
    const success = printElement(printId, `${programCode} - ${programTitle}`)
    if (!success) {
      window.print()
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/80 bg-muted/40 shrink-0">
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="font-mono text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300"
          >
            {programCode}
          </Badge>
          <span className="text-xs text-muted-foreground">|</span>
          <h1 className="text-sm font-semibold text-foreground tracking-tight">
            {programTitle}
          </h1>
          {as400Source && (
            <span className="text-[10px] text-muted-foreground font-mono">
              ({as400Source})
            </span>
          )}
          <span className="text-xs text-muted-foreground ml-2">
            [99 — บ.ระยองอีซูซุเซลส์ จก. / 00 — สนญ.]
          </span>
        </div>
        <div className="flex items-center gap-2">
          {actionButtonLabel && onActionClick && (
            <Button
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white"
              onClick={onActionClick}
            >
              <Plus className="h-3.5 w-3.5" />
              {actionButtonLabel}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5"
            onClick={fetchData}
            disabled={loading}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
        </div>
      </div>

      {/* Filter Bar with AS400DatePicker */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0 flex-wrap text-xs">
        {/* Search Input */}
        <div className="relative min-w-[200px] max-w-[280px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหา..."
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        {/* Date Filters with AS400DatePicker */}
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground text-[11px]">จาก:</span>
          <div className="w-32">
            <AS400DatePicker
              value={fromDate}
              onChange={(val) => {
                setFromDate(val)
                setPage(1)
              }}
              placeholder="DD/MM/YY"
              className="h-7 text-xs"
            />
          </div>
          <span className="text-muted-foreground text-[11px]">-</span>
          <div className="w-32">
            <AS400DatePicker
              value={toDate}
              onChange={(val) => {
                setToDate(val)
                setPage(1)
              }}
              placeholder="DD/MM/YY"
              className="h-7 text-xs"
            />
          </div>
        </div>

        {/* Dropdown Filters */}
        {filterOptions.map((filter) => (
          <div key={filter.key} className="flex items-center gap-1">
            <span className="text-muted-foreground text-[11px]">{filter.label}:</span>
            <select
              value={filters[filter.key] || "ALL"}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, [filter.key]: e.target.value }))
                setPage(1)
              }}
              className="h-7 px-2 text-xs rounded border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {/* Data Table */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                  #
                </TableHead>
                {columns.map((col) => (
                  <TableHead
                    key={col.key}
                    style={{ width: col.width }}
                    className={cn(
                      "h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700",
                      col.align === "right" && "text-right",
                      col.align === "center" && "text-center",
                      col.className
                    )}
                  >
                    {col.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                      <span>กำลังโหลดข้อมูลจากฐานข้อมูล AS/400...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="h-32 text-center text-xs text-muted-foreground"
                  >
                    ไม่พบข้อมูลที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => {
                        setSelectedRowIndex(globalIdx)
                        if (onRowClick) onRowClick(item)
                      }}
                      onDoubleClick={() => handleRowDblClick(item)}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสาร"
                      className={cn(
                        "h-7 border-b border-border/50 text-xs cursor-pointer transition-colors",
                        isSelected
                          ? "bg-emerald-100/70 dark:bg-emerald-950/60 font-medium"
                          : "hover:bg-muted/40",
                        idx % 2 === 1 && !isSelected && "bg-muted/10"
                      )}
                    >
                      <TableCell className="py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {globalIdx + 1}
                      </TableCell>
                      {columns.map((col) => {
                        const val = item[col.key]
                        return (
                          <TableCell
                            key={col.key}
                            className={cn(
                              "py-1 px-2.5 text-xs truncate",
                              col.align === "right" && "text-right font-mono",
                              col.align === "center" && "text-center",
                              col.className
                            )}
                          >
                            {col.format === "currency" ? (
                              <span
                                className={cn(
                                  "font-mono font-medium",
                                  Number(val) < 0 ? "text-red-600 font-bold" : "text-slate-800"
                                )}
                              >
                                {formatCurrency(Number(val) || 0)}
                              </span>
                            ) : col.format === "date" ? (
                              <span className="font-mono text-slate-700">
                                {val || "-"}
                              </span>
                            ) : col.format === "badge" || col.format === "status" ? (
                              <Badge
                                variant={
                                  val === "A" ||
                                  val === "ใช้งาน (Active)" ||
                                  val === "จดทะเบียนแล้ว" ||
                                  val === "บันทึกแล้ว" ||
                                  val === "หักบัญชีแล้ว"
                                    ? "default"
                                    : "secondary"
                                }
                                className={cn(
                                  "text-[10px] px-1.5 py-0 font-normal",
                                  val === "A" ||
                                    val === "ใช้งาน (Active)" ||
                                    val === "จดทะเบียนแล้ว" ||
                                    val === "บันทึกแล้ว" ||
                                    val === "หักบัญชีแล้ว"
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    : "bg-slate-200 text-slate-700"
                                )}
                              >
                                {val}
                              </Badge>
                            ) : (
                              <span>{val !== null && val !== undefined ? String(val) : "-"}</span>
                            )}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Rule 10 Gold Standard Single-Line Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-4 text-muted-foreground">
          <span>
            จำนวน: <strong className="text-foreground font-mono">{items.length}</strong> รายการ
          </span>
          {totalAmountSum > 0 && (
            <span>
              ยอดรวม:{" "}
              <strong className="text-emerald-700 font-mono font-semibold">
                {formatCurrency(totalAmountSum)}
              </strong>{" "}
              บาท
            </span>
          )}
          {extraTotalsRenderer && extraTotalsRenderer(items)}
        </div>

        {/* Center: Pagination */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={selectedRowIndex === null}
            className="h-7 text-xs px-2.5 gap-1.5 border-blue-300 text-blue-800 hover:bg-blue-50"
            onClick={() => {
              if (selectedRowIndex !== null) {
                const item = paginatedItems[selectedRowIndex - (page - 1) * PAGE_SIZE]
                if (item) handleRowDblClick(item)
              }
            }}
          >
            <Eye className="h-3.5 w-3.5 text-blue-600" />
            ดูรายละเอียด (Enter)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300"
            onClick={handlePrint}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์รายงาน
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/registration")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Hidden Isolated Printable Layout for printElement */}
      <div id={`printable-reg-report-${programCode}`} className="hidden print:block p-8 bg-white text-black font-sans">
        <div className="border-b-2 border-black pb-3 mb-4">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-lg font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h1>
              <h2 className="text-sm font-semibold">{programTitle} ({programCode})</h2>
              <div className="text-xs text-gray-600 font-mono mt-0.5">
                AS/400 Library: {as400Source || "ISZLIB/REGSRC"} | สาขา: 00 สำนักงานใหญ่
              </div>
            </div>
            <div className="text-right text-xs font-mono">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>จำนวน: {items.length} รายการ</div>
            </div>
          </div>
        </div>

        <table className="w-full text-xs border-collapse border border-gray-400">
          <thead>
            <tr className="bg-gray-100 border-b border-gray-400">
              <th className="border border-gray-400 py-1 px-2 text-center w-10">ลำดับ</th>
              {columns.map((c) => (
                <th key={c.key} className={cn("border border-gray-400 py-1 px-2 font-bold", c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left")}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((r, i) => (
              <tr key={i} className="border-b border-gray-300">
                <td className="border border-gray-400 py-1 px-2 text-center font-mono">{i + 1}</td>
                {columns.map((c) => {
                  const val = r[c.key]
                  return (
                    <td key={c.key} className={cn("border border-gray-400 py-1 px-2", c.align === "right" ? "text-right font-mono" : c.align === "center" ? "text-center" : "text-left")}>
                      {c.format === "currency" ? formatCurrency(Number(val) || 0) : String(val !== null && val !== undefined ? val : "-")}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          {totalAmountSum > 0 && (
            <tfoot>
              <tr className="bg-gray-100 font-bold border-t-2 border-black">
                <td colSpan={columns.length} className="border border-gray-400 py-1.5 px-2 text-right">
                  ยอดรวมทั้งสิ้น (บาท):
                </td>
                <td className="border border-gray-400 py-1.5 px-2 text-right font-mono">
                  {formatCurrency(totalAmountSum)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Built-in Row Detail & Print Voucher Modal */}
      {detailItem && (
        <Dialog open={openDetailModal} onOpenChange={setOpenDetailModal}>
          <DialogContent
            showClose={true}
            className="max-w-xl p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900"
          >
            <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                  {programCode}
                </span>
                <DialogTitle className="text-sm font-bold text-white tracking-tight">
                  รายละเอียดข้อมูล / ใบสำคัญ (Voucher Preview)
                </DialogTitle>
              </div>
              <span className="text-[11px] text-slate-300 font-mono">
                {detailItem.code_no || detailItem.doc_no || detailItem.advance_no || detailItem.cheque_no || detailItem.chassis_no || ""}
              </span>
            </DialogHeader>

            <div id={`reg-row-detail-printable-${programCode}`} className="p-6 text-xs space-y-4 bg-white">
              {/* Company & Document Header */}
              <div className="border-b-2 border-slate-900 pb-3 text-center">
                <div className="font-bold text-base text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-xs text-slate-600">สำนักงานใหญ่ (00) — 99 บ.ระยองอีซูซุเซลส์ จก.</div>
                <div className="font-bold text-sm text-emerald-800 mt-1">
                  {programTitle}
                </div>
                <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                  รหัสโปรแกรม: {programCode} | ต้นแบบ AS/400: {as400Source || "ISZLIB/REGSRC"}
                </div>
              </div>

              {/* Formatted Key-Value Grid */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 py-1">
                {columns.map((col) => {
                  const val = detailItem[col.key]
                  return (
                    <div key={col.key} className="flex justify-between items-center border-b border-slate-100 pb-1">
                      <span className="text-slate-500 font-medium">{col.header}:</span>
                      <span
                        className={cn(
                          "font-semibold text-slate-900 text-right truncate max-w-[200px]",
                          col.align === "right" && "font-mono text-emerald-800",
                          col.key === "code_no" || col.key === "doc_no" || col.key === "chassis_no"
                            ? "font-mono font-bold text-red-700"
                            : ""
                        )}
                      >
                        {col.format === "currency"
                          ? `${formatCurrency(Number(val) || 0)} บาท`
                          : (val !== null && val !== undefined ? String(val) : "-")}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Official 3-Party Signatures for Printing */}
              <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-center text-[11px] text-slate-600">
                <div>
                  <div className="border-b border-dotted border-slate-400 pb-8 mb-1"></div>
                  <div className="font-medium">ผู้จัดทำ / จนท.ทะเบียน</div>
                  <div className="text-[10px] text-slate-400 font-mono">วันที่: ____/____/____</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 pb-8 mb-1"></div>
                  <div className="font-medium">ผู้ตรวจสอบ / บัญชี</div>
                  <div className="text-[10px] text-slate-400 font-mono">วันที่: ____/____/____</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 pb-8 mb-1"></div>
                  <div className="font-medium">ผู้อนุมัติ / ผจก.ฝ่าย</div>
                  <div className="text-[10px] text-slate-400 font-mono">วันที่: ____/____/____</div>
                </div>
              </div>
            </div>

            <DialogFooter className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenDetailModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ปิด (Esc)
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  printElement(
                    `reg-row-detail-printable-${programCode}`,
                    `${programCode} - รายละเอียด ${detailItem.code_no || detailItem.doc_no || ""}`
                  )
                }}
                className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-400" />
                พิมพ์เอกสาร / ใบสำคัญ (Print)
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
