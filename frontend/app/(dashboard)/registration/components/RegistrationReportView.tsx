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
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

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
  extraTotalsRenderer?: (items: any[]) => React.ReactNode
}

const PAGE_SIZE = 12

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
      q.set("limit", "1000")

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

  // Export to Excel
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: { "บริษัท": "88", ...filters },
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

  // Print Report
  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/80 bg-muted/40 shrink-0">
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="font-mono text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300"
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
        </div>
        <div className="flex items-center gap-2">
          {actionButtonLabel && onActionClick && (
            <Button
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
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

      {/* Filter Bar */}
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

        {/* Date Filters */}
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground text-[11px]">จาก:</span>
          <Input
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value)
              setPage(1)
            }}
            placeholder="DD/MM/YY"
            maxLength={8}
            className="h-7 w-24 text-xs font-mono bg-background text-center"
          />
          <span className="text-muted-foreground text-[11px]">-</span>
          <Input
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value)
              setPage(1)
            }}
            placeholder="DD/MM/YY"
            maxLength={8}
            className="h-7 w-24 text-xs font-mono bg-background text-center"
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
                    className="text-center py-8 text-xs text-muted-foreground"
                  >
                    <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="text-center py-8 text-xs text-muted-foreground"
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
                      key={item.doc_no || item.advance_no || item.cheque_no || item.code_no || globalIdx}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium"
                      )}
                      onClick={() => {
                        setSelectedRowIndex(globalIdx)
                        if (onRowClick) onRowClick(item)
                      }}
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {globalIdx + 1}
                      </TableCell>
                      {columns.map((col) => {
                        const val = item[col.key]
                        return (
                          <TableCell
                            key={col.key}
                            className={cn(
                              "h-8 py-1 px-2.5 truncate",
                              col.align === "right" && "text-right font-mono",
                              col.align === "center" && "text-center font-mono",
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

      {/* APM120 Gold Standard Single-Line Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-4 text-muted-foreground">
          <span>
            จำนวน: <strong className="text-foreground font-mono">{items.length}</strong> รายการ
          </span>
          {totalAmountSum > 0 && (
            <span>
              ยอดรวม:{" "}
              <strong className="text-blue-700 font-mono font-semibold">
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
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300"
            onClick={handlePrint}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์รายงาน
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-blue-300 text-blue-800 hover:bg-blue-50"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-blue-600" />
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
    </div>
  )
}
