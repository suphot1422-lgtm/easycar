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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Building2,
  CheckCircle2,
  Clock,
  X,
  FileText,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule 12: Default 10 rows per page according to AS/400 screen standard
const PAGE_SIZE = 10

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

interface GeneralSalesReportViewProps {
  reportCode: string
  reportTitle: string
  as400Source?: string
  endpoint: string
  columns: ReportColumn[]
  filterOptions?: ReportFilterOption[]
  defaultFilters?: Record<string, string>
  amountKey?: string
  sortKey?: string
  dateKey?: string
  onRowClick?: (row: any) => void
}

export function GeneralSalesReportView({
  reportCode,
  reportTitle,
  as400Source = "ISZLIB/DAYSRC",
  endpoint,
  columns,
  filterOptions = [],
  defaultFilters = {},
  amountKey = "total_amount",
  sortKey,
  dateKey = "order_date_formatted",
  onRowClick,
}: GeneralSalesReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Print Preview Modal State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  // Fetch Data from API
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

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [searchQuery, filters, fromDate, toDate])

  // Global Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPrintModalOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setIsPrintModalOpen(false)
        }
        return
      }

      const isInput = ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)

      if (e.key === "F3") {
        e.preventDefault()
        router.push("/general-sales")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F8") {
        e.preventDefault()
        setIsPrintModalOpen(true)
      } else if (e.key === "ArrowDown" && !isInput) {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev === null ? 0 : Math.min(items.length - 1, prev + 1)))
      } else if (e.key === "ArrowUp" && !isInput) {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev === null ? 0 : Math.max(0, prev - 1)))
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, isPrintModalOpen, items.length])

  // Filter items by Search Query & Date Range
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Date filter
      if (fromDate || toDate) {
        const itemDateStr = String(item[dateKey] || item.doc_date_formatted || item.order_date_formatted || "")
        // format is DD/MM/YY
        if (itemDateStr && itemDateStr !== "-") {
          const parts = itemDateStr.split("/")
          if (parts.length === 3) {
            const itemD = parseInt(parts[0], 10)
            const itemM = parseInt(parts[1], 10)
            const itemY = parseInt(parts[2], 10)
            const itemVal = itemY * 10000 + itemM * 100 + itemD

            if (fromDate) {
              const fParts = fromDate.split("/")
              if (fParts.length === 3) {
                const fVal = parseInt(fParts[2], 10) * 10000 + parseInt(fParts[1], 10) * 100 + parseInt(fParts[0], 10)
                if (itemVal < fVal) return false
              }
            }
            if (toDate) {
              const tParts = toDate.split("/")
              if (tParts.length === 3) {
                const tVal = parseInt(tParts[2], 10) * 10000 + parseInt(tParts[1], 10) * 100 + parseInt(tParts[0], 10)
                if (itemVal > tVal) return false
              }
            }
          }
        }
      }
      return true
    })
  }, [items, dateKey, fromDate, toDate])

  // Client-side sort using AS/400 EBCDIC standard (letters before numbers)
  const sortedItems = useMemo(() => {
    if (!sortKey) return filteredItems
    return [...filteredItems].sort((a, b) =>
      as400SortCompare(String(a[sortKey] || ""), String(b[sortKey] || ""))
    )
  }, [filteredItems, sortKey])

  // Pagination (Rule 12: PAGE_SIZE = 10)
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Sum of total amount
  const totalAmountSum = useMemo(() => {
    return sortedItems.reduce((sum, item) => sum + (Number(item[amountKey]) || 0), 0)
  }, [sortedItems, amountKey])

  // Export Excel (.xlsx)
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode,
      reportTitle,
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": "00 — สำนักงานใหญ่",
        "ช่วงวันที่": fromDate || toDate ? `${fromDate || "เริ่ม"} ถึง ${toDate || "ปัจจุบัน"}` : "ทั้งหมด",
        ...filters,
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: sortedItems.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency") return Number(val) || 0
          return val ?? "-"
        }),
      ]),
      summary: {
        "จำนวนรายการ": `${sortedItems.length} รายการ`,
        "ยอดเงินรวมสุทธิ": totalAmountSum,
      },
    })
  }

  // Print using Isolated Iframe Engine (Rule 28)
  const handlePrintDocument = () => {
    const printContent = document.getElementById(`printable-${reportCode.toLowerCase()}`)
    if (!printContent) return

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${reportCode} - ${reportTitle}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: 'Sarabun', -apple-system, sans-serif; font-size: 11px; color: #1e293b; margin: 0; padding: 12px; }
            .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            .header h1 { font-size: 15px; margin: 0 0 4px 0; color: #0f172a; }
            .header h2 { font-size: 13px; font-weight: normal; margin: 0; color: #475569; }
            .meta { display: flex; justify-content: space-between; font-size: 10px; color: #64748b; margin-top: 6px; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
            th { background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; font-weight: 600; font-size: 10px; }
            td { border: 1px solid #cbd5e1; padding: 5px 6px; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-mono { font-family: monospace; }
            .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px; margin-top: 40px; text-align: center; font-size: 10px; }
            .sig-line { border-bottom: 1px dashed #94a3b8; height: 35px; margin-bottom: 6px; }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `)
    doc.close()

    iframe.contentWindow?.focus()
    setTimeout(() => {
      iframe.contentWindow?.print()
      setTimeout(() => document.body.removeChild(iframe), 1000)
    }, 500)
  }

  // Today DMY (AS/400 2-digit year)
  const todayDMY = useMemo(() => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear()).slice(-2)
    return `${dd}/${mm}/${yy}`
  }, [])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* ─── Top Header Banner (Exact AS/400 Standard - ARM120C / ARM150C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-sm">
            {reportCode}
          </Badge>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
            {reportTitle}
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [{as400Source}]
          </span>
        </div>

        {/* Company & Branch Standard */}
        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300">
            <Building2 className="h-3 w-3 text-slate-500" />
            <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            <span className="font-mono text-[10px] text-slate-400">งวด 01/26 (ปี 2569)</span>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 text-slate-600 gap-1 border-slate-300 cursor-pointer"
            onClick={fetchData}
            disabled={loading}
            title="รีเฟรชข้อมูล (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-blue-600")} />
            <span className="hidden sm:inline">รีเฟรช (F5)</span>
          </Button>
        </div>
      </div>

      {/* ─── Filter Row (Compact Single Line - AS/400 Standard) ───────────── */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่, ลูกค้า, สินค้า..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchData()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        {/* Date Range Filters (AS/400 Daily Date Filter Standard) */}
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">วันที่:</span>
          <div className="w-28">
            <AS400DatePicker
              value={fromDate}
              onChange={setFromDate}
              className="h-7 text-xs"
            />
          </div>
          <span className="text-muted-foreground">-</span>
          <div className="w-28">
            <AS400DatePicker
              value={toDate}
              onChange={setToDate}
              className="h-7 text-xs"
            />
          </div>
        </div>

        {filterOptions.map((f) => (
          <select
            key={f.key}
            value={filters[f.key] || "ALL"}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, [f.key]: e.target.value }))
            }
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium cursor-pointer"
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
          className="h-7 text-xs px-3 border-slate-300 cursor-pointer"
          onClick={fetchData}
        >
          ค้นหา (Enter)
        </Button>

        {(searchQuery || fromDate || toDate || Object.values(filters).some((v) => v !== "ALL")) && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-muted-foreground cursor-pointer"
            onClick={() => {
              setSearchQuery("")
              setFromDate("")
              setToDate("")
              setFilters(defaultFilters)
            }}
          >
            ล้างตัวกรอง
          </Button>
        )}

        {/* Quick action helper hint */}
        <div className="ml-auto text-[11px] text-muted-foreground hidden lg:flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อดูตัวอย่าง/พิมพ์</span>
          <span>•</span>
          <span>F8: พิมพ์รายงาน</span>
          <span>•</span>
          <span>F3: ออก</span>
        </div>
      </div>

      {/* ─── Main Subfile Table ───────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card shadow-sm">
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
                      col.align === "right" && "text-right font-mono",
                      col.align === "center" && "text-center font-mono",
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
                    className="h-40 text-center text-xs text-muted-foreground"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                      <span>กำลังโหลดข้อมูลรายงาน {reportCode}...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="h-40 text-center text-xs text-muted-foreground"
                  >
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <FileText className="h-8 w-8 text-slate-300" />
                      <span className="text-sm font-medium">ไม่พบข้อมูลตามเงื่อนไขที่ระบุ</span>
                      <span className="text-xs text-slate-400">ลองปรับเปลี่ยนคำค้นหาหรือช่วงวันที่</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={item.order_no || item.doc_no || item.job_no || globalIdx}
                      className={cn(
                        "h-8 py-1 px-2.5 text-xs border-b border-border/60 hover:bg-muted/50 cursor-pointer select-none transition-colors",
                        isSelected && "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500/40 font-medium"
                      )}
                      onClick={() => {
                        setSelectedRowIndex(globalIdx)
                        if (onRowClick) onRowClick(item)
                      }}
                      onDoubleClick={() => setIsPrintModalOpen(true)}
                      title="คลิกเพื่อเลือก หรือดับเบิลคลิกเพื่อดูตัวอย่าง/พิมพ์ (Enter)"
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
                                  "font-mono font-bold",
                                  Number(val) < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400"
                                )}
                              >
                                {formatCurrency(Number(val) || 0)}
                              </span>
                            ) : col.format === "date" ? (
                              <span className="font-mono text-slate-600 dark:text-slate-400">
                                {val || "-"}
                              </span>
                            ) : col.format === "badge" ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[10px] px-1.5 py-0 font-medium gap-1",
                                  val === true || val === "APPROVED" || val === "A"
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                    : "bg-amber-50 text-amber-800 border-amber-300"
                                )}
                              >
                                {val === true || val === "APPROVED" || val === "A" ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                    อนุมัติแล้ว
                                  </>
                                ) : (
                                  <>
                                    <Clock className="h-3 w-3 text-amber-500" />
                                    รออนุมัติ
                                  </>
                                )}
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

      {/* ─── Bottom Sticky Footer (Exact AS/400 Standard - ARM120C / ARM150C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{sortedItems.length}</strong> รายการ
          </span>
          {totalAmountSum > 0 && (
            <>
              <span>•</span>
              <span>
                ยอดเงินรวมสุทธิ:{" "}
                <strong className="text-emerald-800 font-mono font-semibold">
                  {formatCurrency(totalAmountSum)}
                </strong>{" "}
                บาท
              </span>
            </>
          )}
        </div>

        {/* Center: Pagination controls */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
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
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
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
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300 cursor-pointer"
            onClick={() => setIsPrintModalOpen(true)}
            title="พิมพ์รายงาน / ดูตัวอย่างเอกสาร (F8)"
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
            onClick={() => router.push("/general-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── Print Preview Modal (F8 / AS/400 Isolated Print Standard) ──────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-white text-slate-900">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 border-b border-slate-200 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-slate-700" />
              พิมพ์รายงาน: {reportCode} — {reportTitle}
            </DialogTitle>
            <Button
              size="sm"
              onClick={handlePrintDocument}
              className="h-7 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              สั่งพิมพ์เอกสาร
            </Button>
          </DialogHeader>

          <div className="p-6 overflow-y-auto max-h-[75vh] bg-slate-100 dark:bg-slate-900/60 flex justify-center">
            <div
              id={`printable-${reportCode.toLowerCase()}`}
              className="bg-white text-slate-900 p-8 rounded shadow-md border border-slate-300 w-full max-w-4xl"
              style={{ fontFamily: "'Sarabun', -apple-system, sans-serif" }}
            >
              {/* Report Header */}
              <div className="header text-center border-b-2 border-slate-900 pb-2.5 mb-3">
                <h1 className="text-base font-bold text-slate-900 m-0 mb-1">
                  บริษัท ระยองอีซูซุเซลส์ จำกัด (RAYONG ISUZU SALES CO., LTD.)
                </h1>
                <h2 className="text-xs font-semibold text-slate-700 m-0">
                  {reportTitle} ({reportCode})
                </h2>
                <div className="meta flex justify-between items-center text-[10px] text-slate-500 mt-2">
                  <span>เงื่อนไข: บริษัท 99 สำนักงานใหญ่ | ช่วงวันที่: {fromDate || "เริ่ม"} - {toDate || "ปัจจุบัน"}</span>
                  <span>พิมพ์เมื่อ: {todayDMY} {new Date().toLocaleTimeString("th-TH")}</span>
                </div>
              </div>

              {/* Data Table */}
              <table className="w-full border-collapse mt-2 text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-2 py-1.5 text-center font-semibold text-[10px] w-9">#</th>
                    {columns.map((c) => (
                      <th
                        key={c.key}
                        className={cn(
                          "border border-slate-300 px-2 py-1.5 font-semibold text-[10px]",
                          c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                        )}
                      >
                        {c.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">{idx + 1}</td>
                      {columns.map((c) => {
                        const val = item[c.key]
                        return (
                          <td
                            key={c.key}
                            className={cn(
                              "border border-slate-300 px-2 py-1.5",
                              c.align === "right" && "text-right font-mono",
                              c.align === "center" && "text-center font-mono"
                            )}
                          >
                            {c.format === "currency"
                              ? formatCurrency(Number(val) || 0)
                              : c.format === "badge"
                              ? val === true || val === "APPROVED" || val === "A" ? "อนุมัติแล้ว" : "รออนุมัติ"
                              : val ?? "-"}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                  {/* Summary row */}
                  {totalAmountSum > 0 && (
                    <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
                      <td colSpan={columns.length} className="border border-slate-300 px-2.5 py-2 text-right">
                        ยอดเงินรวมสุทธิทั้งสิ้น:
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-right font-mono text-emerald-700 font-bold">
                        {formatCurrency(totalAmountSum)}
                      </td>
                    </tr>
                  )}
                  {totalAmountSum > 0 && (
                    <tr className="bg-slate-100 border border-slate-300">
                      <td colSpan={columns.length + 1} className="border border-slate-300 px-2.5 py-2">
                        <strong className="text-slate-800">จำนวนเงินตัวอักษร:</strong> <span className="text-slate-700">{thaiBahtText(totalAmountSum)}</span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Signatures */}
              <div className="signatures grid grid-cols-3 gap-10 mt-10 text-center text-[10px] text-slate-700">
                <div>
                  <div className="sig-line border-b border-dashed border-slate-400 h-9 mb-1.5"></div>
                  <div>ผู้จัดทำรายงาน</div>
                  <div className="text-[9px] text-slate-400 mt-0.5">วันที่: ____/____/____</div>
                </div>
                <div>
                  <div className="sig-line border-b border-dashed border-slate-400 h-9 mb-1.5"></div>
                  <div>ผู้ตรวจสอบข้อมูล</div>
                  <div className="text-[9px] text-slate-400 mt-0.5">วันที่: ____/____/____</div>
                </div>
                <div>
                  <div className="sig-line border-b border-dashed border-slate-400 h-9 mb-1.5"></div>
                  <div>ผู้จัดการฝ่ายขาย / ผู้อนุมัติ</div>
                  <div className="text-[9px] text-slate-400 mt-0.5">วันที่: ____/____/____</div>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
