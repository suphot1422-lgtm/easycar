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
  onRowDoubleClick?: (row: any) => void
  rowTooltip?: string | ((row: any) => string)
}

const PAGE_SIZE = 10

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
  onRowDoubleClick,
  rowTooltip,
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
      } else if (e.key === "F5" || e.key === "F12") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrint()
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
  const pageAmount = useMemo(() => {
    return paginatedItems.reduce((acc, it) => acc + (Number(it[amountKey]) || 0), 0)
  }, [paginatedItems, amountKey])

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

  // Print via Isolated Iframe Engine (Guarantees no blank pages)
  const handlePrint = () => {
    const title = `${reportCode} - ${reportTitle}`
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
            const isMono =
              col.format === "currency" ||
              col.key.includes("code") ||
              col.key.includes("no") ||
              col.key.includes("date")
            return `<td style="text-align: ${align}; ${isMono ? "font-family: monospace;" : ""}">${displayVal}</td>`
          })
          .join("")}
      </tr>
    `
      )
      .join("")

    const html = `
      <div style="text-align: center; margin-bottom: 14px;">
        <h2 style="font-size: 16px; font-weight: bold; margin: 0; color: #000;">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
        <h3 style="font-size: 13px; font-weight: 600; margin: 3px 0; color: #1e293b;">${reportTitle} (${reportCode})</h3>
        <div style="font-size: 11px; color: #64748b;">
          <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")}</span>
          <span style="margin-left: 20px;">จำนวนรวม: ${sortedItems.length} รายการ</span>
          ${totalAmount > 0 ? `<span style="margin-left: 20px; font-weight: bold; color: #b91c1c;">ยอดรวม: ฿${formatCurrency(totalAmount)}</span>` : ""}
        </div>
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
        <thead>
          <tr style="background-color: #f1f5f9;">
            <th style="border: 1px solid #475569; padding: 5px 6px; text-align: center; width: 35px;">#</th>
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
          totalAmount > 0
            ? `
          <tfoot>
            <tr style="background-color: #f8fafc; font-weight: bold;">
              <td colspan="${columns.length}" style="border: 1px solid #475569; padding: 6px; text-align: right;">ยอดรวมสุทธิทั้งสิ้น:</td>
              <td style="border: 1px solid #475569; padding: 6px; text-align: right; font-family: monospace; color: #b91c1c;">฿${formatCurrency(totalAmount)}</td>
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
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้จัดการฝ่ายขาย</p></div>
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
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
            table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
            tr { page-break-inside: avoid; page-break-after: auto; }
            thead { display: table-header-group; }
            tfoot { display: table-footer-group; }
            th, td { border: 1px solid #94a3b8; padding: 4px 6px; }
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
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 2000)
    }, 400)
  }

  return (
    <div className="-m-3 sm:-m-4 flex-1 min-h-0 flex flex-col h-[calc(100vh-52px)] max-h-[calc(100vh-52px)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Header Banner - Pure White Ultra-compact */}
      <div className="flex items-center justify-between px-4 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
            {reportCode}
          </Badge>
          <h1 className="font-bold text-sm text-slate-900 dark:text-slate-100">{reportTitle}</h1>
          <Badge
            variant="outline"
            className="text-[10px] font-mono border-slate-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400 py-0"
          >
            {as400Source}
          </Badge>
          <Badge
            variant="secondary"
            className="text-[10px] font-mono bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 py-0"
          >
            {items.length} rows
          </Badge>
        </div>
      </div>

      {/* Filter Row - Ultra-compact */}
      <div className="flex items-center gap-2 px-4 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 text-xs">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchData()
            }}
            placeholder="ค้นหา..."
            className="h-7 pl-8 text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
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
                      onDoubleClick={() => onRowDoubleClick && onRowDoubleClick(r)}
                      title={
                        rowTooltip
                          ? typeof rowTooltip === "function"
                            ? rowTooltip(r)
                            : rowTooltip
                          : onRowDoubleClick
                          ? "ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสาร"
                          : undefined
                      }
                      className={cn(
                        "h-8 py-1 px-2.5 text-xs border-b border-border/40 transition-colors",
                        onRowDoubleClick ? "cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/40" : "hover:bg-muted/40",
                        isSelected && "bg-blue-100/70 dark:bg-blue-900/40 font-medium"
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

      {/* Sticky Bottom Summary Footer */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-4 py-2 flex items-center justify-between text-xs gap-3 z-20">
        {/* Left: Summary */}
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-slate-600 dark:text-slate-400">
            รวมหน้านี้: <strong className="text-slate-900 dark:text-slate-100">{paginatedItems.length}</strong> รายการ
          </span>
          {pageAmount > 0 && (
            <span className="text-slate-600 dark:text-slate-400">
              มูลค่าหน้านี้: <strong className="text-emerald-700 dark:text-emerald-400 font-bold">฿{formatCurrency(pageAmount)}</strong> บาท
            </span>
          )}
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-slate-500 dark:text-slate-400">
            รวมทั้งสิ้น: <strong className="text-slate-800 dark:text-slate-200 font-bold">{sortedItems.length}</strong> รายการ
          </span>
          {totalAmount > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              มูลค่ารวมทั้งสิ้น: <strong className="text-red-700 dark:text-red-400 font-bold">฿{formatCurrency(totalAmount)}</strong> บาท
            </span>
          )}
        </div>

        {/* Center-Right: Pagination */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 border-slate-200 dark:border-slate-700"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-xs font-mono text-slate-600 dark:text-slate-400 px-2">
            หน้า {page} จาก {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 border-slate-200 dark:border-slate-700"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Actions with Exit (F3) on Far Right */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            className="h-7 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700"
            title="รีเฟรช (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-600", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-7 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-7 text-xs px-3 border-slate-300 hover:bg-slate-100 text-slate-700 font-medium"
          >
            <LogOut className="h-3.5 w-3.5 mr-1 text-slate-600" />
            ออก (F3)
          </Button>
        </div>
      </div>

    </div>
  )
}
