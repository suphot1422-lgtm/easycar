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
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

export interface ReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status"
  className?: string
}

export interface ReportFilterOption {
  label: string
  key: string
  options: { label: string; value: string }[]
}

interface CarSalesReportViewProps {
  reportCode: string
  reportTitle: string
  as400Source?: string
  endpoint: string
  columns: ReportColumn[]
  filterOptions?: ReportFilterOption[]
  defaultFilters?: Record<string, string>
  amountKey?: string
  sortKey?: string
}

const PAGE_SIZE = 12

export function CarSalesReportView({
  reportCode,
  reportTitle,
  as400Source = "ISZLIB/CARSRC",
  endpoint,
  columns,
  filterOptions = [],
  defaultFilters = {},
  amountKey = "net_amount",
  sortKey,
}: CarSalesReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL(endpoint, window.location.origin)
      url.searchParams.set("limit", "500")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      Object.entries(filters).forEach(([k, v]) => {
        if (v && v !== "ALL") {
          url.searchParams.set(k, v)
        }
      })

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, searchQuery, filters])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Reset page when filters or search change
  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [searchQuery, filters])

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Natural Sorting per AS/400
  const sortedItems = useMemo(() => {
    if (!sortKey) return items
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

  // Calculations
  const totalAmount = useMemo(() => {
    return sortedItems.reduce((acc, it) => acc + (Number(it[amountKey]) || 0), 0)
  }, [sortedItems, amountKey])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode,
      reportTitle,
      params: {
        "บริษัท": "99",
        "คำค้นหา": searchQuery || "ทั้งหมด",
        ...filters,
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: sortedItems.map((r, idx) => [
        idx + 1,
        ...columns.map((c) => {
          const val = r[c.key]
          if (c.format === "currency") return Number(val) || 0
          return val ?? "-"
        }),
      ]),
      summary: {
        "จำนวนรายการ": `${sortedItems.length} รายการ`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">
            {reportCode}
          </Badge>
          <span className="font-semibold text-sm">{reportTitle}</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [{as400Source}]
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2 text-slate-600"
          onClick={fetchData}
          title="รีเฟรช (F10)"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </Button>
      </div>

      {/* Filter Row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาข้อมูล (เลขที่, รหัสลูกค้า, รุ่น, คัสซี)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchData()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        {filterOptions.map((f) => (
          <select
            key={f.key}
            value={filters[f.key] || "ALL"}
            onChange={(e) => setFilters((prev) => ({ ...prev, [f.key]: e.target.value }))}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-mono"
          >
            {f.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ))}

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={fetchData}
        >
          ค้นหา (Enter)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs px-2 text-muted-foreground"
          onClick={() => {
            setSearchQuery("")
            setFilters(defaultFilters)
          }}
        >
          ล้างตัวกรอง
        </Button>
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                  #
                </TableHead>
                {columns.map((c, idx) => (
                  <TableHead
                    key={idx}
                    className={cn(
                      "h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700",
                      c.width,
                      c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : "text-left",
                      c.className
                    )}
                  >
                    {c.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="h-48 text-center text-xs text-muted-foreground">
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="h-48 text-center text-xs text-muted-foreground">
                    ไม่พบข้อมูล
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((r, idx) => {
                  const absoluteIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === absoluteIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => setSelectedRowIndex(absoluteIdx)}
                      className={cn(
                        "h-8 py-1 px-2.5 text-xs cursor-pointer border-b border-border/40 hover:bg-muted/40",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/30 font-medium"
                      )}
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {absoluteIdx + 1}
                      </TableCell>
                      {columns.map((c, cIdx) => {
                        const val = r[c.key]
                        return (
                          <TableCell
                            key={cIdx}
                            className={cn(
                              "h-8 py-1 px-2.5 text-xs",
                              c.align === "center" ? "text-center" : c.align === "right" ? "text-right font-mono" : "text-left",
                              c.className
                            )}
                          >
                            {c.format === "currency" ? (
                              formatCurrency(Number(val) || 0)
                            ) : c.format === "date" ? (
                              <span className="font-mono">{r[`${c.key}_formatted`] || val || "-"}</span>
                            ) : c.format === "status" ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[10px] py-0 px-1.5",
                                  val === true || val === "Y"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border-amber-200"
                                )}
                              >
                                {val === true || val === "Y" ? "อนุมัติแล้ว" : "รออนุมัติ"}
                              </Badge>
                            ) : c.format === "badge" ? (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                                {val || "-"}
                              </Badge>
                            ) : (
                              val ?? "-"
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

      {/* APM120 Single-line Sticky Footer */}
      <div className="sticky bottom-0 z-20 bg-background/95 backdrop-blur border-t border-border/80 px-3 py-1.5 flex items-center justify-between shadow-sm shrink-0">
        {/* Left: Summary */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{sortedItems.length}</strong> รายการ
          </span>
          {totalAmount > 0 && (
            <span className="text-slate-600">
              มูลค่ารวม: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท
            </span>
          )}
        </div>

        {/* Middle: Pagination */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-mono text-slate-600 px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-7 px-3 text-xs text-slate-700 border-slate-300"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
            พิมพ์รายงาน
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
