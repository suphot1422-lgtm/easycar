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
import { RedPlateVoucherModal } from "./RedPlatesLookupModals"

export interface RedPlateReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status"
  className?: string
}

export interface RedPlateFilterOption {
  label: string
  key: string
  options: { label: string; value: string }[]
}

export interface RedPlatesReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: RedPlateReportColumn[]
  filterOptions?: RedPlateFilterOption[]
  defaultFilters?: Record<string, string>
  amountKey?: string
  sortKey?: string
  actionButtonLabel?: string
  onActionClick?: () => void
  onRowClick?: (row: any) => void
  onRowDoubleClick?: (row: any) => void
  extraTotalsRenderer?: (items: any[]) => React.ReactNode
}

// Strictly 10 rows per page across all systems (AGENTS.md Rule 7)
const PAGE_SIZE = 10

export function RedPlatesReportView({
  programCode,
  programTitle,
  as400Source,
  endpoint,
  columns,
  filterOptions = [],
  defaultFilters = {},
  amountKey = "amount",
  sortKey = "plate_no",
  actionButtonLabel,
  onActionClick,
  onRowClick,
  onRowDoubleClick,
  extraTotalsRenderer,
}: RedPlatesReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Built-in Voucher Detail Modal state
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedVoucherItem, setSelectedVoucherItem] = useState<any | null>(null)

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

  // Pagination (Strictly PAGE_SIZE = 10)
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Sum total amount
  const totalAmountSum = useMemo(() => {
    return items.reduce((acc, curr) => acc + (Number(curr[amountKey]) || 0), 0)
  }, [items, amountKey])

  // Handle Row Double Click or Enter Key
  const handleRowDoubleClick = (item: any) => {
    if (onRowDoubleClick) {
      onRowDoubleClick(item)
    } else {
      setSelectedVoucherItem(item)
      setVoucherModalOpen(true)
    }
  }

  // Global Keyboard Shortcuts (F3: Exit to Menu, F5: Refresh, Enter: Open detail on selected row)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "Enter" && selectedRowIndex !== null && !voucherModalOpen) {
        const item = sortedItems[selectedRowIndex]
        if (item) {
          e.preventDefault()
          handleRowDoubleClick(item)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, selectedRowIndex, sortedItems, voucherModalOpen])

  // Export to Excel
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
          const val = item[col.key]
          if (col.format === "currency") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: totalAmountSum > 0 ? { "ยอดเงินรวมทั้งสิ้น": formatCurrency(totalAmountSum) } : undefined,
    })
  }

  // Print via Isolated Iframe Engine (Guarantees no blank pages)
  const handlePrint = () => {
    const title = `${programCode} - ${programTitle}`
    const rowsHtml = sortedItems
      .map(
        (item, idx) => `
      <tr>
        <td style="text-align: center; font-family: monospace;">${idx + 1}</td>
        ${columns
          .map((col) => {
            const val = item[col.key]
            let displayVal = val !== null && val !== undefined ? String(val) : "-"
            if (col.format === "currency") displayVal = formatCurrency(Number(val) || 0)
            const align = col.align === "right" ? "right" : col.align === "center" ? "center" : "left"
            return `<td style="text-align: ${align}; ${col.format === "currency" ? "font-family: monospace;" : ""}">${displayVal}</td>`
          })
          .join("")}
      </tr>
    `
      )
      .join("")

    const html = `
      <div style="text-align: center; margin-bottom: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 8px;">
        <h2 style="margin: 0; font-size: 15px; font-weight: bold; color: #0f172a;">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
        <h3 style="margin: 3px 0 0 0; font-size: 13px; font-weight: bold; color: #334155;">${programCode} — ${programTitle}</h3>
        <p style="margin: 4px 0 0 0; font-size: 10px; color: #64748b;">
          ช่วงวันที่: ${fromDate || "ทั้งหมด"} ถึง ${toDate || "ปัจจุบัน"} | 
          วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH")} | 
          จำนวนข้อมูล: ${items.length} รายการ
        </p>
      </div>
      <table>
        <thead>
          <tr>
            <th style="border: 1px solid #475569; padding: 5px 6px; text-align: center; width: 40px; font-weight: bold;">ลำดับ</th>
            ${columns
              .map(
                (col) =>
                  `<th style="border: 1px solid #475569; padding: 5px 6px; text-align: ${col.align || "left"}; font-weight: bold;">${col.header}</th>`
              )
              .join("")}
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        ${
          totalAmountSum > 0
            ? `
          <tfoot>
            <tr style="background-color: #f8fafc; font-weight: bold;">
              <td colspan="${columns.length}" style="border: 1px solid #475569; padding: 6px; text-align: right;">ยอดรวมสุทธิทั้งสิ้น:</td>
              <td style="border: 1px solid #475569; padding: 6px; text-align: right; font-family: monospace; color: #b91c1c;">฿${formatCurrency(totalAmountSum)}</td>
            </tr>
          </tfoot>
        `
            : ""
        }
      </table>
      <div style="margin-top: 35px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center; font-size: 11px; page-break-inside: avoid;">
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้จัดทำรายงาน</p></div>
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้ตรวจสอบ</p></div>
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>สมุห์บัญชี</p></div>
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้จัดการฝ่ายการเงิน</p></div>
      </div>
    `

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "1123px"
    iframe.style.height = "794px"
    iframe.style.border = "0"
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
          <style>
            @page { size: A4 landscape; margin: 8mm 10mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 10px; font-size: 11px; color: #0f172a; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #475569; padding: 4px 6px; }
            th { background-color: #f1f5f9 !important; font-weight: bold; }
          </style>
        </head>
        <body>
          ${html}
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        try {
          if (document.body.contains(iframe)) document.body.removeChild(iframe)
        } catch (e) {}
      }, 60000)
    }, 500)
  }

  const renderCellContent = (item: any, col: RedPlateReportColumn) => {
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
      const isAvailable =
        val === "พร้อมใช้งาน (ว่าง)" ||
        val === "คืนมัดจำแล้ว" ||
        val === "คืนเงินทดรองแล้ว" ||
        val === "หักบัญชีแล้ว" ||
        val === "ใช้งาน (Active)" ||
        val === "Y"

      return (
        <Badge
          variant="outline"
          className={cn(
            "text-[10px] px-1.5 py-0 font-medium",
            isAvailable
              ? "bg-emerald-50 text-emerald-800 border-emerald-300"
              : "bg-slate-100 text-slate-700 border-slate-300"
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
          <span className="text-[11px] text-slate-400 font-mono hidden md:inline ml-2">
            [99 — บ.ระยองอีซูซุเซลส์ จก. / 00 — สนญ.]
          </span>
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

        {/* Date Filter with AS400DatePicker */}
        <div className="flex items-center gap-1 text-[11px]">
          <span className="text-muted-foreground">จาก:</span>
          <div className="w-28">
            <AS400DatePicker
              value={fromDate}
              onChange={(d) => {
                setFromDate(d)
                setPage(1)
              }}
              className="h-7 text-xs"
            />
          </div>
          <span className="text-muted-foreground">-</span>
          <div className="w-28">
            <AS400DatePicker
              value={toDate}
              onChange={(d) => {
                setToDate(d)
                setPage(1)
              }}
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
                      key={idx}
                      onClick={() => {
                        setSelectedRowIndex(globalIdx)
                        if (onRowClick) onRowClick(item)
                      }}
                      onDoubleClick={() => handleRowDoubleClick(item)}
                      title="ดับเบิลคลิก หรือกด Enter เพื่อดูรายละเอียด / พิมพ์เอกสาร"
                      className={cn(
                        "h-8 border-b border-border/60 text-xs transition-colors cursor-pointer select-none",
                        isSelected
                          ? "bg-primary/10 hover:bg-primary/15 font-medium"
                          : idx % 2 === 0
                          ? "bg-card hover:bg-muted/50"
                          : "bg-muted/20 hover:bg-muted/50"
                      )}
                    >
                      <TableCell className="py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {isSelected ? (
                          <span className="text-blue-600 font-bold">▶</span>
                        ) : (
                          globalIdx + 1
                        )}
                      </TableCell>
                      {columns.map((col) => (
                        <TableCell
                          key={col.key}
                          className={cn(
                            "py-1 px-2.5",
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

      {/* Sticky Bottom Summary Footer (Gold Standard) */}
      <div className="shrink-0 border-t border-slate-200 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-4 py-2 flex items-center justify-between text-xs gap-3">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-4">
          <span className="text-slate-600">
            จำนวน: <strong className="text-slate-900 font-mono">{items.length}</strong> รายการ
          </span>
          {amountKey && totalAmountSum > 0 && (
            <span className="text-slate-600">
              ยอดรวม:{" "}
              <strong className="text-red-700 font-mono font-bold">
                ฿{formatCurrency(totalAmountSum)}
              </strong>{" "}
              บาท
            </span>
          )}
          {extraTotalsRenderer && extraTotalsRenderer(items)}
        </div>

        {/* Center: Pagination (PAGE_SIZE = 10) */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="h-7 w-7 p-0 border-slate-200"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-slate-600 text-[11px] font-mono px-1">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="h-7 w-7 p-0 border-slate-200"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Export & Exit Action Buttons */}
        <div className="flex items-center gap-2">
          {selectedRowIndex !== null && sortedItems[selectedRowIndex] && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleRowDoubleClick(sortedItems[selectedRowIndex])}
              className="h-8 text-xs px-2.5 border-blue-200 bg-blue-50/50 hover:bg-blue-100/50 text-blue-700"
              title="ดูรายละเอียดหรือพิมพ์เอกสารของแถวที่เลือก"
            >
              <Eye className="h-3.5 w-3.5 mr-1" />
              ดูรายละเอียด (Enter)
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-8 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
            พิมพ์รายงาน
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/red-plates")}
            className="h-8 text-xs px-3 border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <LogOut className="h-3.5 w-3.5 mr-1 text-slate-600" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Universal Built-in Voucher Detail Modal */}
      <RedPlateVoucherModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        programCode={programCode}
        programTitle={programTitle}
        item={selectedVoucherItem}
        columns={columns}
      />
    </div>
  )
}
