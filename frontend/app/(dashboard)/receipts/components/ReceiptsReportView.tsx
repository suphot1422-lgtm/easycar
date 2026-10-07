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
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  FileText,
  X,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

export interface ReceiptReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status"
  className?: string
}

export interface ReceiptFilterOption {
  label: string
  key: string
  options: { label: string; value: string }[]
}

export interface ReceiptsReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: ReceiptReportColumn[]
  filterOptions?: ReceiptFilterOption[]
  defaultFilters?: Record<string, string>
  amountKey?: string
  sortKey?: string
  actionButtonLabel?: string
  onActionClick?: () => void
  onRowClick?: (row: any) => void
  extraTotalsRenderer?: (items: any[]) => React.ReactNode
}

// Strictly 10 rows per page per AGENTS.md AS/400 Gold Standard
const PAGE_SIZE = 10

// Isolated Printable Iframe Function to Guarantee Crisp Print Without Blank Pages
function printElementContent(elementId: string, title: string, orientation: "portrait" | "landscape" = "portrait") {
  const content = document.getElementById(elementId)
  if (!content) return

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.right = "0"
  iframe.style.bottom = "0"
  iframe.style.width = "0"
  iframe.style.height = "0"
  iframe.style.border = "none"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${title}</title>
        <meta charset="utf-8" />
        <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet">
        <script src="https://cdn.tailwindcss.com"></script>
        <style>
          @page { size: A4 ${orientation}; margin: ${orientation === "landscape" ? "8mm 10mm" : "12mm 15mm"}; }
          body { font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, sans-serif; background: #fff; color: #000; margin: 0; padding: 12px; }
          .font-mono { font-family: 'JetBrains Mono', monospace; }
          table { border-collapse: collapse; width: 100%; margin-top: 6px; margin-bottom: 6px; font-size: 11px; }
          th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }
          th { background-color: #f8fafc; font-weight: 600; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .text-left { text-align: left; }
          .font-bold { font-weight: bold; }
          .font-semibold { font-weight: 600; }
          .font-medium { font-weight: 500; }
          .text-xs { font-size: 11px; }
          .text-sm { font-size: 13px; }
          .text-base { font-size: 15px; }
          .text-lg { font-size: 17px; }
          .flex { display: flex; }
          .items-center { align-items: center; }
          .justify-between { justify-content: space-between; }
          .justify-end { justify-content: flex-end; }
          .grid { display: grid; }
          .grid-cols-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .grid-cols-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .grid-cols-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .gap-2 { gap: 8px; }
          .gap-4 { gap: 16px; }
          .border { border: 1px solid #cbd5e1; }
          .border-b { border-bottom: 1px solid #cbd5e1; }
          .border-t { border-top: 1px solid #cbd5e1; }
          .rounded { border-radius: 4px; }
          .p-2 { padding: 8px; }
          .p-4 { padding: 16px; }
          .p-6 { padding: 24px; }
          .py-1 { padding-top: 4px; padding-bottom: 4px; }
          .px-2 { padding-left: 8px; padding-right: 8px; }
          .mb-1 { margin-bottom: 4px; }
          .mb-2 { margin-bottom: 8px; }
          .mb-3 { margin-bottom: 12px; }
          .mb-4 { margin-bottom: 16px; }
          .mt-2 { margin-top: 8px; }
          .mt-auto { margin-top: auto; }
          .bg-slate-50 { background-color: #f8fafc; }
          .bg-slate-100 { background-color: #f1f5f9; }
          .bg-white { background-color: #ffffff; }
          .text-slate-500 { color: #64748b; }
          .text-slate-600 { color: #475569; }
          .text-slate-700 { color: #334155; }
          .text-slate-800 { color: #1e293b; }
          .text-slate-900 { color: #0f172a; }
          .text-emerald-800 { color: #065f46; }
          .border-slate-200 { border-color: #e2e8f0; }
          .border-slate-300 { border-color: #cbd5e1; }
          .border-slate-400 { border-color: #94a3b8; }
          @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="p-2">
          ${content.innerHTML}
        </div>
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe)
      }
    }, 2000)
  }, 400)
}

export function ReceiptsReportView({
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
}: ReceiptsReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [reportModalOpen, setReportModalOpen] = useState(false)

  const handleOpenVoucher = (row: any) => {
    setSelectedVoucher(row)
    setVoucherModalOpen(true)
  }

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

  // AS/400 F3 Exit & F5 Refresh Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Instant Client-side Filter & Dropdown Match
  const filteredItems = useMemo(() => {
    let result = items
    if (search.trim()) {
      const s = search.trim().toLowerCase()
      result = result.filter((item) =>
        Object.values(item).some(
          (v) => v !== null && v !== undefined && String(v).toLowerCase().includes(s)
        )
      )
    }
    Object.entries(filters).forEach(([k, v]) => {
      if (k === "report_type") return
      if (v && v !== "ALL" && result.length > 0 && k in result[0]) {
        result = result.filter((item) => String(item[k] || "") === v)
      }
    })
    return result
  }, [items, search, filters])

  // AS/400 EBCDIC Natural Sorting (letters before numbers)
  const sortedItems = useMemo(() => {
    return [...filteredItems].sort((a, b) => {
      const valA = String(a[sortKey] || "")
      const valB = String(b[sortKey] || "")
      return as400SortCompare(valA, valB)
    })
  }, [filteredItems, sortKey])

  // Pagination (Strictly 10 items)
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Sum total amount
  const totalAmountSum = useMemo(() => {
    return sortedItems.reduce((acc, curr) => acc + (Number(curr[amountKey]) || 0), 0)
  }, [sortedItems, amountKey])

  // Export to Excel
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: { "บริษัท": "99", ...filters },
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
        </div>
        <div className="flex items-center gap-2">
          {actionButtonLabel && onActionClick && (
            <Button
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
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
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground text-[11px] whitespace-nowrap">จาก:</span>
          <div className="w-28">
            <AS400DatePicker
              value={fromDate}
              onChange={(val) => {
                setFromDate(val)
                setPage(1)
              }}
              className="h-7 text-xs bg-background"
            />
          </div>
          <span className="text-muted-foreground text-[11px]">-</span>
          <div className="w-28">
            <AS400DatePicker
              value={toDate}
              onChange={(val) => {
                setToDate(val)
                setPage(1)
              }}
              className="h-7 text-xs bg-background"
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

        <div className="ml-auto hidden md:flex items-center gap-1.5 text-[11px] text-muted-foreground font-normal">
          <FileText className="h-3.5 w-3.5 text-blue-600" />
          <span>ดับเบิลคลิกที่รายการเพื่อดูตัวอย่างเอกสารก่อนพิมพ์</span>
        </div>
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
                      key={item.billing_no || item.receipt_no || item.cheque_no || item.advance_no || globalIdx}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer select-none",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium"
                      )}
                      onClick={() => {
                        setSelectedRowIndex(globalIdx)
                        if (onRowClick) onRowClick(item)
                      }}
                      onDoubleClick={() => handleOpenVoucher(item)}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างเอกสารก่อนพิมพ์"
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
                                variant="outline"
                                className={cn(
                                  "text-[10px] px-1.5 py-0 font-normal",
                                  val === "A" || val === "อนุมัติแล้ว" || val === "ตัดยอดแล้ว" || val === "นำฝากแล้ว" || val === "เงินสด"
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    : val === "เช็ค"
                                    ? "bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 font-medium"
                                    : val === "โอนเงิน"
                                    ? "bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 font-medium"
                                    : "bg-slate-100 text-slate-700 border-slate-300"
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
            จำนวน: <strong className="text-foreground font-mono">{sortedItems.length}</strong> รายการ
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
          {extraTotalsRenderer && extraTotalsRenderer(sortedItems)}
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
            onClick={() => setReportModalOpen(true)}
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
            onClick={() => router.push("/receipts")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── Voucher Preview Modal (Double Click to View Before Print) ─── */}
      <Dialog open={voucherModalOpen} onOpenChange={setVoucherModalOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] p-0 overflow-hidden flex flex-col bg-slate-100 dark:bg-slate-900 border-slate-300 shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold text-sm">
                ตัวอย่างเอกสารก่อนพิมพ์ —{" "}
                {selectedVoucher?.billing_no
                  ? `ใบวางบิล #${selectedVoucher.billing_no}`
                  : selectedVoucher?.receipt_no
                  ? `ใบเสร็จรับเงิน #${selectedVoucher.receipt_no}`
                  : `เอกสาร #${selectedVoucher?.doc_code || ""}`}
              </span>
            </div>
            <button
              onClick={() => setVoucherModalOpen(false)}
              className="text-slate-400 hover:text-white rounded p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Document Body (Printable Paper Card) */}
          <div className="flex-1 overflow-auto p-4 md:p-6 flex justify-center bg-slate-200/70 dark:bg-slate-950">
            <div
              id="printable-voucher-card"
              className="w-full max-w-2xl bg-white text-slate-900 p-6 rounded shadow-md border border-slate-300 text-xs flex flex-col"
              style={{ minHeight: "560px" }}
            >
              {/* Company & Document Header */}
              <div className="flex justify-between items-start border-b border-slate-300 pb-3 mb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-[11px] text-slate-600">
                    สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000
                  </p>
                  <p className="text-[11px] text-slate-600 font-mono">
                    เลขประจำตัวผู้เสียภาษี: 0215536000155
                  </p>
                </div>
                <div className="text-right">
                  <div className="inline-block px-3 py-1 bg-slate-900 text-white font-bold text-xs rounded mb-1">
                    {selectedVoucher?.billing_no
                      ? "ใบวางบิล / ใบแจ้งหนี้"
                      : "ใบสำคัญรับเงิน / ใบเสร็จรับเงิน"}
                  </div>
                  <p className="text-[11px] text-slate-700 font-mono">
                    <strong>เลขที่:</strong>{" "}
                    {selectedVoucher?.billing_no || selectedVoucher?.receipt_no || "-"}
                  </p>
                  <p className="text-[11px] text-slate-700 font-mono">
                    <strong>วันที่:</strong>{" "}
                    {selectedVoucher?.billing_date || selectedVoucher?.receipt_date || "-"}
                  </p>
                </div>
              </div>

              {/* Customer Info Box */}
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5 mb-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 text-[11px]">รหัสลูกค้า:</span>{" "}
                  <strong className="font-mono text-slate-900">
                    {selectedVoucher?.customer_code || "-"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px]">แผนก:</span>{" "}
                  <strong className="text-slate-900">
                    {selectedVoucher?.department_name || selectedVoucher?.department || "-"}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 text-[11px]">ชื่อลูกค้า:</span>{" "}
                  <strong className="text-slate-900">
                    {selectedVoucher?.customer_name || "-"}
                  </strong>
                </div>
                {selectedVoucher?.payment_type_name && (
                  <div>
                    <span className="text-slate-500 text-[11px]">ประเภทการชำระ:</span>{" "}
                    <strong className="text-slate-900">
                      {selectedVoucher.payment_type_name}
                    </strong>
                  </div>
                )}
                {selectedVoucher?.bank_code && (
                  <div>
                    <span className="text-slate-500 text-[11px]">ธนาคาร:</span>{" "}
                    <strong className="text-slate-900">
                      {selectedVoucher.bank_name ? `${selectedVoucher.bank_code} — ${selectedVoucher.bank_name}` : selectedVoucher.bank_code}
                    </strong>
                  </div>
                )}
                {selectedVoucher?.cheque_no && (
                  <div>
                    <span className="text-slate-500 text-[11px]">เลขที่เช็ค:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {selectedVoucher.cheque_no}
                    </strong>
                  </div>
                )}
                {selectedVoucher?.due_date && (
                  <div>
                    <span className="text-slate-500 text-[11px]">วันครบกำหนดชำระ:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {selectedVoucher.due_date}
                    </strong>
                  </div>
                )}
              </div>

              {/* Items Table */}
              <div className="flex-1 mb-3">
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className="border border-slate-300 p-1.5 text-center w-12 font-semibold">
                        ลำดับ
                      </th>
                      <th className="border border-slate-300 p-1.5 text-center font-semibold">
                        เอกสาร / ใบกำกับภาษีอ้างอิง
                      </th>
                      <th className="border border-slate-300 p-1.5 text-center w-24 font-semibold">
                        รหัสเอกสาร
                      </th>
                      <th className="border border-slate-300 p-1.5 text-center w-28 font-semibold">
                        {selectedVoucher?.billing_no ? "วันครบกำหนด" : "วันที่รับเงิน"}
                      </th>
                      <th className="border border-slate-300 p-1.5 text-right w-36 font-semibold">
                        จำนวนเงิน (บาท)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 p-2 text-center font-mono">1</td>
                      <td className="border border-slate-300 p-2 font-mono">
                        {selectedVoucher?.ref_invoice_no || selectedVoucher?.invoice_no || "-"}
                      </td>
                      <td className="border border-slate-300 p-2 text-center font-mono">
                        {selectedVoucher?.doc_code || selectedVoucher?.receipt_doc_code || "125"}
                      </td>
                      <td className="border border-slate-300 p-2 text-center font-mono">
                        {selectedVoucher?.due_date || selectedVoucher?.receipt_date || "-"}
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(selectedVoucher?.amount || 0)}
                      </td>
                    </tr>
                    {/* Blank spacer rows to give authentic paper look */}
                    <tr className="h-10 text-transparent">
                      <td className="border border-slate-300">.</td>
                      <td className="border border-slate-300">.</td>
                      <td className="border border-slate-300">.</td>
                      <td className="border border-slate-300">.</td>
                      <td className="border border-slate-300">.</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 font-bold">
                      <td
                        colSpan={4}
                        className="border border-slate-300 p-2 text-right text-slate-700"
                      >
                        ยอดเงินรวมสุทธิทั้งสิ้น (Net Total):
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono text-emerald-800 text-sm">
                        {formatCurrency(selectedVoucher?.amount || 0)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Amount in Thai Words */}
                <div className="bg-slate-50 border border-slate-200 rounded p-2 text-xs flex items-center justify-between mt-2">
                  <span className="text-slate-600 font-medium">จำนวนเงินตัวหนังสือ:</span>
                  <span className="font-bold text-slate-900">
                    ({thaiBahtText(selectedVoucher?.amount || 0)})
                  </span>
                </div>
              </div>

              {/* Signatures Section */}
              <div className="pt-4 border-t border-slate-300 mt-auto">
                <div className="grid grid-cols-4 gap-4 text-center text-[10px]">
                  <div>
                    <div className="h-12 border-b border-dashed border-slate-400 mb-1"></div>
                    <p className="font-semibold text-slate-800">ผู้จัดทำ</p>
                    <p className="text-slate-500 font-mono">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="h-12 border-b border-dashed border-slate-400 mb-1"></div>
                    <p className="font-semibold text-slate-800">ผู้ตรวจสอบ</p>
                    <p className="text-slate-500 font-mono">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="h-12 border-b border-dashed border-slate-400 mb-1"></div>
                    <p className="font-semibold text-slate-800">
                      {selectedVoucher?.billing_no ? "ผู้รับวางบิล" : "ผู้รับเงิน"}
                    </p>
                    <p className="text-slate-500 font-mono">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="h-12 border-b border-dashed border-slate-400 mb-1"></div>
                    <p className="font-semibold text-slate-800">ผู้มีอำนาจลงนาม</p>
                    <p className="text-slate-500 font-mono">วันที่ ..../..../....</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-300 shrink-0">
            <span className="text-xs text-muted-foreground">
              สามารถกดปุ่มสั่งพิมพ์เพื่อพิมพ์เอกสารนี้แยกเป็นใบเดี่ยวได้ทันที
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs px-3"
                onClick={() => setVoucherModalOpen(false)}
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs px-3 gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
                onClick={() => {
                  const docTitle = selectedVoucher?.billing_no
                    ? `BillingNote_${selectedVoucher.billing_no}`
                    : `ReceiptVoucher_${selectedVoucher?.receipt_no || "Doc"}`
                  printElementContent("printable-voucher-card", docTitle, "portrait")
                }}
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์เอกสารนี้
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Full Report Print Preview Modal ─── */}
      <Dialog open={reportModalOpen} onOpenChange={setReportModalOpen}>
        <DialogContent className="max-w-5xl max-h-[92vh] p-0 overflow-hidden flex flex-col bg-slate-100 dark:bg-slate-900 border-slate-300 shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold text-sm">
                ตัวอย่างรายงานก่อนพิมพ์ (Print Preview) — {programCode}: {programTitle}
              </span>
            </div>
            <button
              onClick={() => setReportModalOpen(false)}
              className="text-slate-400 hover:text-white rounded p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Report Paper Preview Body */}
          <div className="flex-1 overflow-auto p-4 md:p-6 flex justify-center bg-slate-200/70 dark:bg-slate-950">
            <div
              id="printable-report-card"
              className="w-full bg-white text-slate-900 p-6 rounded shadow-md border border-slate-300 text-xs flex flex-col"
              style={{ minHeight: "600px" }}
            >
              {/* Report Header */}
              <div className="flex justify-between items-start border-b border-slate-300 pb-3 mb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5">
                    {programCode} | {programTitle} {as400Source ? `(${as400Source})` : ""}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-1">
                    เงื่อนไข: {fromDate ? `ตั้งแต่วันที่ ${fromDate}` : "ตั้งแต่วันแรก"}{" "}
                    {toDate ? `ถึงวันที่ ${toDate}` : "ถึงปัจจุบัน"}
                    {search ? ` | คำค้นหา: "${search}"` : ""}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-600 font-mono">
                  <p><strong>วันที่พิมพ์:</strong> {new Date().toLocaleDateString("th-TH")} {new Date().toLocaleTimeString("th-TH", { hour: '2-digit', minute: '2-digit' })}</p>
                  <p><strong>จำนวนรายการ:</strong> {sortedItems.length} รายการ</p>
                  <p><strong>ผู้พิมพ์:</strong> Admin</p>
                </div>
              </div>

              {/* Table of items */}
              <div className="flex-1 mb-3">
                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className="border border-slate-300 p-1.5 text-center w-10 font-semibold">
                        #
                      </th>
                      {columns.map((col) => (
                        <th
                          key={col.key}
                          style={{ width: col.width }}
                          className={cn(
                            "border border-slate-300 p-1.5 font-semibold text-slate-800",
                            col.align === "right" && "text-right",
                            col.align === "center" && "text-center"
                          )}
                        >
                          {col.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedItems.map((item, idx) => (
                      <tr key={idx} className={idx % 2 === 1 ? "bg-slate-50/50" : ""}>
                        <td className="border border-slate-300 p-1.5 text-center font-mono text-slate-600">
                          {idx + 1}
                        </td>
                        {columns.map((col) => {
                          const val = item[col.key]
                          return (
                            <td
                              key={col.key}
                              className={cn(
                                "border border-slate-300 p-1.5",
                                col.align === "right" && "text-right font-mono",
                                col.align === "center" && "text-center font-mono"
                              )}
                            >
                              {col.format === "currency" ? (
                                <span className="font-mono font-medium">
                                  {formatCurrency(Number(val) || 0)}
                                </span>
                              ) : col.format === "date" ? (
                                <span className="font-mono">{val || "-"}</span>
                              ) : (
                                <span>{val !== null && val !== undefined ? String(val) : "-"}</span>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                      <td colSpan={columns.length} className="border border-slate-300 p-2 text-right">
                        ยอดรวมทั้งสิ้น ({sortedItems.length} รายการ):
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono text-emerald-800 text-xs">
                        {formatCurrency(totalAmountSum)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Extra Totals & Amount in Words if applicable */}
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded p-2 text-xs mt-2">
                  <span className="text-slate-600 font-medium">
                    ยอดเงินรวมตัวหนังสือ: <strong className="text-slate-900">({thaiBahtText(totalAmountSum)})</strong>
                  </span>
                  {extraTotalsRenderer && (
                    <div>{extraTotalsRenderer(sortedItems)}</div>
                  )}
                </div>
              </div>

              {/* Signatures */}
              <div className="pt-4 border-t border-slate-300 mt-auto">
                <div className="grid grid-cols-2 gap-12 text-center text-[10px]">
                  <div>
                    <div className="h-10 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto"></div>
                    <p className="font-semibold text-slate-800">ผู้พิมพ์รายงาน</p>
                    <p className="text-slate-500 font-mono">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="h-10 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto"></div>
                    <p className="font-semibold text-slate-800">ผู้ตรวจสอบรายงาน</p>
                    <p className="text-slate-500 font-mono">วันที่ ..../..../....</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-300 shrink-0">
            <span className="text-xs text-muted-foreground">
              แสดงรายการทั้งหมด {sortedItems.length} รายการตามเงื่อนไขที่เลือก
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs px-3"
                onClick={() => setReportModalOpen(false)}
              >
                ยกเลิก
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs px-3 gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
                onClick={() => {
                  printElementContent("printable-report-card", `${programCode}_${programTitle}`, "landscape")
                }}
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์รายงาน
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
