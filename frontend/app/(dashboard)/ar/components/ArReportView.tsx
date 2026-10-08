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
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { ArVoucherModal } from "./ArLookupModals"

export interface ArReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status"
  className?: string
}

export interface ArFilterOption {
  label: string
  key: string
  options: { label: string; value: string }[]
}

export interface ArSortTab {
  id: string
  label: string
}

export interface ArReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: ArReportColumn[]
  filterOptions?: ArFilterOption[]
  defaultFilters?: Record<string, string>
  sortTabs?: ArSortTab[]
  defaultSortTab?: string
  amountKey?: string
  sortKey?: string
  actionButtonLabel?: string
  onActionClick?: () => void
  onRowClick?: (row: any) => void
  extraTotalsRenderer?: (items: any[]) => React.ReactNode
}

// AS/400 Gold Standard Page Size
const PAGE_SIZE = 10

export function ArReportView({
  programCode,
  programTitle,
  as400Source,
  endpoint,
  columns,
  filterOptions = [],
  defaultFilters = {},
  sortTabs,
  defaultSortTab,
  amountKey = "amount",
  sortKey = "customer_code",
  actionButtonLabel,
  onActionClick,
  onRowClick,
  extraTotalsRenderer,
}: ArReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters)
  const [activeSortTab, setActiveSortTab] = useState<string>(
    defaultSortTab || (sortTabs && sortTabs.length > 0 ? sortTabs[0].id : "")
  )
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Voucher Detail Modal State
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<any>(null)

  const voucherType = useMemo(() => {
    if (programCode === "ARR320C") return "CHEQUE"
    if (programCode === "ARR350C") return "STATEMENT"
    return "INVOICE"
  }, [programCode])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (activeSortTab) q.set("sort_by", activeSortTab)
      Object.entries(filters).forEach(([k, v]) => {
        if (v && v !== "ALL") q.set(k, v)
      })
      q.set("limit", "500")

      const res = await fetch(`${endpoint}?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP error " + res.status)
      const data = await res.json()
      const list = data.items || data || []
      setItems(list)
      setSelectedRowIndex(null)
    } catch (err) {
      console.error(`Error loading ${programCode}:`, err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, search, filters, fromDate, toDate, activeSortTab, programCode])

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

  // Pagination (Fixed 10 rows standard)
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Sum total amount
  const totalAmountSum = useMemo(() => {
    return items.reduce((acc, curr) => acc + (Number(curr[amountKey]) || 0), 0)
  }, [items, amountKey])

  // Keyboard shortcut listeners (Enter = View Details, F5 = Refresh, F3 = Exit)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !voucherModalOpen) {
        if (selectedRowIndex !== null && paginatedItems[selectedRowIndex]) {
          setSelectedVoucher(paginatedItems[selectedRowIndex])
          setVoucherModalOpen(true)
        } else if (paginatedItems.length > 0) {
          setSelectedVoucher(paginatedItems[0])
          setSelectedRowIndex(0)
          setVoucherModalOpen(true)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/ar")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selectedRowIndex, paginatedItems, voucherModalOpen, fetchData, router])

  // Export to Excel
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)",
        ...(activeSortTab ? { "เรียงตาม": activeSortTab } : {}),
        ...filters,
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: sortedItems.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: totalAmountSum > 0 ? { "ยอดเงินรวมทั้งสิ้น": formatCurrency(totalAmountSum) } : undefined,
    })
  }

  // Print
  const handlePrint = () => {
    window.print()
  }

  const renderCellContent = (item: any, col: ArReportColumn) => {
    const val = item[col.key]

    if (col.format === "currency") {
      const num = Number(val) || 0
      return (
        <span
          className={cn(
            "font-mono font-medium",
            num < 0 && "text-red-700 font-bold",
            num === 0 && "text-muted-foreground"
          )}
        >
          {formatCurrency(num)}
        </span>
      )
    }

    if (col.format === "date") {
      return <span className="font-mono text-slate-700">{val || "-"}</span>
    }

    if (col.format === "badge" || col.format === "status") {
      const isPositive =
        val === "ชำระครบแล้ว" ||
        val === "ผ่านบัญชีแล้ว" ||
        val === "ไม่มีหนี้ค้าง" ||
        val === "ยังไม่ถึงกำหนด" ||
        val === "A"

      const isWarning =
        val === "คงค้างชำระ" ||
        val === "ยังไม่ผ่านบัญชี" ||
        val === "มีหนี้ค้าง" ||
        val?.includes("เกินกำหนด")

      return (
        <Badge
          variant="outline"
          className={cn(
            "text-[10px] px-1.5 py-0 font-medium",
            isPositive && "bg-emerald-50 text-emerald-800 border-emerald-300",
            isWarning && "bg-amber-50 text-amber-800 border-amber-300",
            !isPositive && !isWarning && "bg-slate-100 text-slate-700 border-slate-300"
          )}
        >
          {val || "-"}
        </Badge>
      )
    }

    return <span>{val !== null && val !== undefined ? String(val) : "-"}</span>
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background">
      {/* Top Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-card/50">
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="font-mono text-xs font-bold bg-primary/10 text-primary border-primary/30"
          >
            {programCode}
          </Badge>
          <span className="text-xs text-muted-foreground">|</span>
          <h1 className="text-xs font-semibold text-foreground tracking-tight">
            {programTitle}
          </h1>
          {as400Source && (
            <span className="text-[10px] font-mono text-muted-foreground/70 hidden sm:inline">
              ({as400Source})
            </span>
          )}
          <Badge
            variant="outline"
            className="font-mono text-[11px] bg-slate-100 text-slate-800 border-slate-300 ml-1 hidden md:inline-flex"
          >
            99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {actionButtonLabel && (
            <Button
              size="sm"
              onClick={onActionClick}
              className="h-7 text-xs px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              {actionButtonLabel}
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-7 text-xs px-2 border-border"
          >
            <RefreshCw className={cn("h-3 w-3 mr-1", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
        </div>
      </div>

      {/* Sub-Sort Tabs (if available per AS/400 spec) */}
      {sortTabs && sortTabs.length > 0 && (
        <div className="flex items-center gap-1 px-3 py-1 bg-slate-100/70 border-b border-border text-xs">
          <span className="text-[11px] text-muted-foreground mr-1">การจัดเรียง:</span>
          {sortTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveSortTab(tab.id)
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 text-xs rounded transition-colors",
                activeSortTab === tab.id
                  ? "bg-white font-semibold text-primary shadow-sm border border-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-muted/40 border-b border-border text-xs">
        {/* Search */}
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหา..."
            className="h-7 pl-7 text-xs bg-background"
          />
        </div>

        {/* Date Filter (AS/400 Gold Standard DatePicker) */}
        <div className="flex items-center gap-1 text-[11px]">
          <span className="text-muted-foreground">จาก:</span>
          <AS400DatePicker
            value={fromDate}
            onChange={(v) => {
              setFromDate(v)
              setPage(1)
            }}
            className="h-7 w-28 text-xs font-mono bg-background"
          />
          <span className="text-muted-foreground">-</span>
          <AS400DatePicker
            value={toDate}
            onChange={(v) => {
              setToDate(v)
              setPage(1)
            }}
            className="h-7 w-28 text-xs font-mono bg-background"
          />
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
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                      <span>กำลังโหลดข้อมูล AS/400 (iszdta)...</span>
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
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedRowIndex === idx

                  return (
                    <TableRow
                      key={idx}
                      onClick={() => {
                        setSelectedRowIndex(idx)
                        if (onRowClick) onRowClick(item)
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation()
                        setSelectedRowIndex(idx)
                        setSelectedVoucher(item)
                        setVoucherModalOpen(true)
                      }}
                      title="ดับเบิลคลิก หรือกด Enter เพื่อดูรายละเอียดและพิมพ์เอกสาร"
                      className={cn(
                        "h-8 border-b border-border/50 text-xs transition-colors cursor-pointer select-none",
                        idx % 2 === 1 ? "bg-muted/20" : "bg-card",
                        isSelected
                          ? "bg-primary/10 hover:bg-primary/15 font-medium"
                          : "hover:bg-muted/50"
                      )}
                    >
                      <TableCell className="py-1 px-2.5 text-center font-mono text-[11px] text-muted-foreground">
                        {globalIdx}
                      </TableCell>
                      {columns.map((col) => (
                        <TableCell
                          key={col.key}
                          className={cn(
                            "py-1 px-2.5 text-[11px]",
                            col.align === "right" && "text-right",
                            col.align === "center" && "text-center",
                            col.className
                          )}
                        >
                          {renderCellContent(item, col)}
                        </TableCell>
                      ))}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Single-Line Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border bg-card text-xs shrink-0 select-none">
        {/* Left: Summary totals */}
        <div className="flex items-center gap-4 text-slate-700">
          <div>
            <span>จำนวน: </span>
            <span className="font-mono font-bold text-foreground">
              {items.length.toLocaleString()}
            </span>
            <span> รายการ</span>
          </div>

          {totalAmountSum > 0 && (
            <div>
              <span>ยอดรวม: </span>
              <span className="font-mono font-bold text-primary">
                {formatCurrency(totalAmountSum)}
              </span>
              <span> บาท</span>
            </div>
          )}

          {extraTotalsRenderer && extraTotalsRenderer(items)}
        </div>

        {/* Center: Pagination */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-6 w-6 p-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <span className="font-mono text-xs">
            {page} / {totalPages}
          </span>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-6 w-6 p-0"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (selectedRowIndex !== null && paginatedItems[selectedRowIndex]) {
                setSelectedVoucher(paginatedItems[selectedRowIndex])
                setVoucherModalOpen(true)
              } else if (paginatedItems.length > 0) {
                setSelectedVoucher(paginatedItems[0])
                setSelectedRowIndex(0)
                setVoucherModalOpen(true)
              }
            }}
            className="h-7 text-xs px-2 border-border text-blue-700 hover:text-blue-800 bg-blue-50/50 hover:bg-blue-100/50"
          >
            <Eye className="h-3 w-3 mr-1 text-blue-600" />
            ดูรายละเอียด (Enter)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-7 text-xs px-2 border-border"
          >
            <Printer className="h-3 w-3 mr-1" />
            พิมพ์รายงาน
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 text-xs px-2 border-border"
          >
            <FileSpreadsheet className="h-3 w-3 mr-1 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={() => router.push("/ar")}
            className="h-7 text-xs px-2 bg-slate-900 hover:bg-slate-800 text-white"
          >
            <LogOut className="h-3 w-3 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Universal AS/400 AR Voucher Detail Modal */}
      <ArVoucherModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        voucherType={voucherType}
        data={selectedVoucher}
        programCode={programCode}
      />
    </div>
  )
}
