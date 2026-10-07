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
  ArrowLeft,
  Calendar,
  FileText,
  X,
  Copy,
  Check,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

export interface TaxReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status" | "number" | "percent" | "locked_code"
  className?: string
}

export interface TaxSortTab {
  id: string
  label: string
}

export interface TaxReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: TaxReportColumn[]
  sortTabs?: TaxSortTab[]
  defaultSortTab?: string
  showCompanySelector?: boolean
  showMonthSelector?: boolean
  showPeriodSelector?: boolean
  baseAmountKey?: string
  vatAmountKey?: string
  totalAmountKey?: string
  sortKey?: string
  actionButton?: {
    label: string
    onClick: () => void
    icon?: React.ReactNode
  }
}

// Strict AS/400 Page Size standard per AGENTS.md
const PAGE_SIZE = 10

function printElementContent(elementId: string, title: string) {
  const content = document.getElementById(elementId)
  if (!content) return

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
        <title>${title}</title>
        <meta charset="utf-8" />
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Sarabun:wght@300;400;500;600;700&display=swap" rel="stylesheet">
        <style>
          @page {
            size: A4 landscape;
            margin: 8mm 8mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            margin: 0;
            padding: 4px;
            font-family: 'Sarabun', 'JetBrains Mono', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 11px;
            color: #0f172a;
            background: #ffffff;
            line-height: 1.35;
          }
          .font-mono { font-family: 'JetBrains Mono', monospace; }
          table { border-collapse: collapse; width: 100%; margin-top: 6px; margin-bottom: 6px; font-size: 10px; }
          th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }
          th { background-color: #f8fafc; font-weight: 600; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .text-left { text-align: left; }
          .font-bold { font-weight: bold; }
          .font-semibold { font-weight: 600; }
          .text-xs { font-size: 11px; }
          .text-sm { font-size: 13px; }
          .text-base { font-size: 15px; }
          .flex { display: flex; }
          .items-center { align-items: center; }
          .justify-between { justify-content: space-between; }
          .justify-end { justify-content: flex-end; }
          .grid { display: grid; }
          .grid-cols-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .gap-2 { gap: 8px; }
          .border { border: 1px solid #cbd5e1; }
          .border-b { border-bottom: 1px solid #cbd5e1; }
          .border-t { border-top: 1px solid #cbd5e1; }
          .rounded { border-radius: 4px; }
          .p-2 { padding: 8px; }
          .p-4 { padding: 16px; }
          .bg-slate-50 { background-color: #f8fafc; }
          .text-slate-500 { color: #64748b; }
          .text-slate-700 { color: #334155; }
          .text-slate-900 { color: #0f172a; }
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

export function TaxReportView({
  programCode,
  programTitle,
  as400Source = "ISZLIB/PURSRC",
  endpoint,
  columns,
  sortTabs = [],
  defaultSortTab = "",
  showCompanySelector = true,
  showMonthSelector = true,
  showPeriodSelector = false,
  baseAmountKey = "base_amount",
  vatAmountKey = "vat_amount",
  totalAmountKey = "total_amount",
  sortKey = "tax_invoice_no",
  actionButton,
}: TaxReportViewProps) {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [activeTab, setActiveTab] = useState(defaultSortTab || (sortTabs[0]?.id ?? ""))
  // Default Company 99 per AGENTS.md
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [month, setMonth] = useState<string>("01/26")
  const [period, setPeriod] = useState<number>(0)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Modals
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleOpenVoucher = (row: any) => {
    setSelectedVoucher(row)
    setVoucherModalOpen(true)
  }

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}limit=500`
      if (showCompanySelector && companyCode) {
        url += `&company_code=${encodeURIComponent(companyCode)}`
      }
      if (showMonthSelector && month) {
        url += `&month=${encodeURIComponent(month)}`
      }
      if (showPeriodSelector) {
        url += `&period=${period}`
      }
      const res = await fetch(url)
      if (!res.ok) throw new Error("Network error")
      const json = await res.json()
      const items = json.items || json.data || (Array.isArray(json) ? json : [])
      setData(items)
    } catch {
      setData([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, companyCode, month, period, showCompanySelector, showMonthSelector, showPeriodSelector])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // AS/400 Keyboard Shortcuts: F3 Exit, F5 Refresh
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((row) =>
        Object.values(row).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      )
    }
    // EBCDIC Sort
    const activeSortKey = activeTab || sortKey
    result.sort((a, b) => {
      const valA = String(a[activeSortKey] || "")
      const valB = String(b[activeSortKey] || "")
      return as400SortCompare(valA, valB)
    })
    return result
  }, [data, search, activeTab, sortKey])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const totals = useMemo(() => {
    return filteredData.reduce(
      (acc, row) => ({
        base: acc.base + (Number(row[baseAmountKey]) || 0),
        vat: acc.vat + (Number(row[vatAmountKey]) || 0),
        total: acc.total + (Number(row[totalAmountKey]) || 0),
      }),
      { base: 0, vat: 0, total: 0 }
    )
  }, [filteredData, baseAmountKey, vatAmountKey, totalAmountKey])

  const handleExportExcel = () => {
    if (filteredData.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "บริษัท": companyCode === "99" ? "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)" : companyCode,
        ...(showMonthSelector ? { "เดือนภาษี": month } : {}),
        ...(showPeriodSelector ? { "งวดยื่น": String(period) } : {}),
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: filteredData.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency" || col.format === "number") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: {
        ...(totals.base > 0 ? { "มูลค่าฐานภาษี": formatCurrency(totals.base) } : {}),
        ...(totals.vat > 0 ? { "ภาษี": formatCurrency(totals.vat) } : {}),
        ...(totals.total > 0 ? { "ยอดรวมทั้งสิ้น": formatCurrency(totals.total) } : {}),
      },
    })
  }

  const handleCopyDocNo = (text: string) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shadow-xs shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/tax")}
            className="h-8 w-8 p-0 text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-900 text-rose-100 shadow-xs">
              {programCode}
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">{programTitle}</h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              {as400Source}
            </Badge>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {showCompanySelector && (
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <select
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value)
                  setPage(1)
                }}
                className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
              >
                <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
                <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
                <option value="ALL">ทุกบริษัท (ALL)</option>
              </select>
            </div>
          )}

          {showMonthSelector && (
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-500 font-medium">เดือน (MM/YY):</span>
              <input
                type="text"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                maxLength={5}
                className="w-16 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-center font-mono font-bold text-xs"
              />
            </div>
          )}

          {showPeriodSelector && (
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
              <span className="text-slate-500 font-medium">ยื่นแบบ:</span>
              <select
                value={period}
                onChange={(e) => {
                  setPeriod(Number(e.target.value))
                  setPage(1)
                }}
                className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
              >
                <option value={0}>0 — ปกติ</option>
                <option value={1}>1 — ยื่นเพิ่มเติม ครั้งที่ 1</option>
                <option value={2}>2 — ยื่นเพิ่มเติม ครั้งที่ 2</option>
                <option value={3}>3 — ยื่นเพิ่มเติม ครั้งที่ 3</option>
              </select>
            </div>
          )}

          {actionButton && (
            <Button
              size="sm"
              onClick={actionButton.onClick}
              className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
            >
              {actionButton.icon}
              {actionButton.label}
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 w-8 p-0 text-slate-500"
            title="รีเฟรชข้อมูล (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Sub-Header: Search & Sort Tabs */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          {sortTabs.length > 0 && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded text-xs">
              {sortTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id)
                    setPage(1)
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded font-medium transition-colors",
                    activeTab === tab.id
                      ? "bg-white dark:bg-slate-900 text-rose-600 shadow-xs font-bold"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <span className="text-[11px] text-slate-400 italic hidden md:inline">
            * ดับเบิลคลิกที่รายการเพื่อดูตัวอย่างเอกสารก่อนพิมพ์
          </span>
        </div>

        <div className="relative w-64">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหาข้อมูลภาษี..."
            className="h-7 pl-8 text-xs bg-slate-50 border-slate-200 focus:bg-white"
          />
        </div>
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900 p-3">
        <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300 py-1.5">
                  #
                </TableHead>
                {columns.map((col) => (
                  <TableHead
                    key={col.key}
                    style={{ width: col.width }}
                    className={cn(
                      "text-xs font-bold text-slate-700 dark:text-slate-300 py-1.5 px-2.5",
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
                  <TableCell colSpan={columns.length + 1} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลภาษี AS/400 (iszdta)...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="h-48 text-center text-slate-400">
                    ไม่พบรายการข้อมูลภาษีตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((row, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenVoucher(row)}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างเอกสารก่อนพิมพ์"
                      className={cn(
                        "h-8 border-b border-slate-100 dark:border-slate-800/60 hover:bg-rose-50/40 cursor-pointer select-none transition-colors",
                        isSelected && "bg-rose-100/50 dark:bg-rose-950/30 font-medium"
                      )}
                    >
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">
                        {globalIdx}
                      </TableCell>
                      {columns.map((col) => {
                        const val = row[col.key]
                        return (
                          <TableCell
                            key={col.key}
                            className={cn(
                              "text-xs py-1 px-2.5 font-mono",
                              col.align === "right" && "text-right",
                              col.align === "center" && "text-center",
                              col.format === "locked_code" && "text-red-700 dark:text-red-400 font-bold",
                              col.className
                            )}
                          >
                            {col.format === "currency" ? (
                              <span className={cn(Number(val) < 0 ? "text-red-600 font-bold" : "text-slate-800 dark:text-slate-200")}>
                                {formatCurrency(Number(val) || 0)}
                              </span>
                            ) : col.format === "percent" ? (
                              `${Number(val || 7)}%`
                            ) : col.format === "badge" || col.format === "status" ? (
                              <Badge variant="outline" className="text-[10px] py-0 px-1 font-mono">
                                {String(val || "-")}
                              </Badge>
                            ) : (
                              String(val ?? "-")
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
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-400">
          <span>
            จำนวน: <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredData.length}</strong> รายการ
          </span>
          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
          <div className="flex items-center gap-3 font-mono">
            {totals.base > 0 && (
              <span>
                ฐานภาษี: <strong className="text-slate-900 dark:text-slate-100 font-semibold">{formatCurrency(totals.base)}</strong>
              </span>
            )}
            {totals.vat > 0 && (
              <span>
                ภาษี: <strong className="text-rose-600 font-bold">{formatCurrency(totals.vat)}</strong>
              </span>
            )}
            {totals.total > 0 && (
              <span>
                ยอดรวมสุทธิ: <strong className="text-emerald-700 dark:text-emerald-400 font-bold">{formatCurrency(totals.total)}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Center: Pagination */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1 text-slate-700 dark:text-slate-300">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Actions */}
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
            onClick={() => router.push("/tax")}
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
              <FileText className="h-4 w-4 text-rose-400" />
              <span className="font-semibold text-sm">
                ตัวอย่างเอกสารภาษีก่อนพิมพ์ —{" "}
                {selectedVoucher?.tax_invoice_no
                  ? `ใบกำกับภาษี #${selectedVoucher.tax_invoice_no}`
                  : selectedVoucher?.cert_no
                  ? `หนังสือรับรองหักภาษี #${selectedVoucher.cert_no}`
                  : selectedVoucher?.delivery_no
                  ? `ใบส่งของ #${selectedVoucher.delivery_no}`
                  : `เอกสาร #${selectedVoucher?.doc_no || ""}`}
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
              id="printable-tax-voucher-card"
              className="w-full max-w-2xl bg-white text-slate-900 p-6 rounded shadow-md border border-slate-300 text-xs flex flex-col"
              style={{ minHeight: "520px" }}
            >
              {/* Company & Document Header */}
              <div className="flex justify-between items-start border-b border-slate-300 pb-3 mb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-[11px] text-slate-600">
                    สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000
                  </p>
                  <p className="text-[11px] text-slate-600 font-mono">
                    เลขประจำตัวผู้เสียภาษี: 0215536000155 (สำนักงานใหญ่ สาขา 00000)
                  </p>
                </div>
                <div className="text-right">
                  <div className="inline-block px-3 py-1 bg-rose-900 text-white font-bold text-xs rounded mb-1">
                    {selectedVoucher?.cert_no
                      ? "หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ)"
                      : selectedVoucher?.customer_code
                      ? "ใบกำกับภาษี / ใบเสร็จรับเงิน (ภาษีขาย)"
                      : "ใบกำกับภาษี (ภาษีซื้อ)"}
                  </div>
                  <p className="text-[11px] text-slate-700 font-mono">
                    <strong>เลขที่เอกสาร:</strong>{" "}
                    {selectedVoucher?.tax_invoice_no || selectedVoucher?.cert_no || selectedVoucher?.delivery_no || selectedVoucher?.doc_no || "-"}
                  </p>
                  <p className="text-[11px] text-slate-700 font-mono">
                    <strong>วันที่เอกสาร:</strong>{" "}
                    {selectedVoucher?.tax_date || selectedVoucher?.cert_date || selectedVoucher?.doc_date || "-"}
                  </p>
                </div>
              </div>

              {/* Partner / Customer Info Box */}
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5 mb-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 text-[11px]">
                    {selectedVoucher?.customer_code ? "รหัสลูกค้า:" : "รหัสผู้จำหน่าย/คู่ค้า:"}
                  </span>{" "}
                  <strong className="font-mono text-slate-900">
                    {selectedVoucher?.customer_code || selectedVoucher?.vendor_code || "-"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px]">สาขาที่:</span>{" "}
                  <strong className="text-slate-900 font-mono">
                    {selectedVoucher?.branch_no !== undefined ? selectedVoucher.branch_no : "00 (สำนักงานใหญ่)"}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 text-[11px]">
                    {selectedVoucher?.customer_name ? "ชื่อลูกค้า:" : "ชื่อผู้จำหน่าย/ผู้มีเงินได้:"}
                  </span>{" "}
                  <strong className="text-slate-900">
                    {selectedVoucher?.customer_name || selectedVoucher?.vendor_name || selectedVoucher?.entity_name || "-"}
                  </strong>
                </div>
                {selectedVoucher?.tax_id && (
                  <div>
                    <span className="text-slate-500 text-[11px]">เลขประจำตัวผู้เสียภาษี:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {selectedVoucher.tax_id}
                    </strong>
                  </div>
                )}
                {selectedVoucher?.ref_voucher_no && (
                  <div>
                    <span className="text-slate-500 text-[11px]">ใบสำคัญอ้างอิง:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {selectedVoucher.ref_voucher_no}
                    </strong>
                  </div>
                )}
                {selectedVoucher?.address && (
                  <div className="col-span-2">
                    <span className="text-slate-500 text-[11px]">ที่อยู่/สถานประกอบการ:</span>{" "}
                    <span className="text-slate-800">
                      {selectedVoucher.address}
                    </span>
                  </div>
                )}
                {selectedVoucher?.form_type && (
                  <div>
                    <span className="text-slate-500 text-[11px]">แบบฟอร์มยื่น:</span>{" "}
                    <strong className="text-rose-700 font-bold">
                      {selectedVoucher.form_type}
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
                      <th className="border border-slate-300 p-1.5 text-left font-semibold">
                        รายการ / คำอธิบาย
                      </th>
                      <th className="border border-slate-300 p-1.5 text-right w-24 font-semibold">
                        มูลค่าฐานภาษี
                      </th>
                      <th className="border border-slate-300 p-1.5 text-center w-16 font-semibold">
                        อัตรา
                      </th>
                      <th className="border border-slate-300 p-1.5 text-right w-24 font-semibold">
                        จำนวนภาษี
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">1</td>
                      <td className="border border-slate-300 p-1.5">
                        {selectedVoucher?.customer_name
                          ? `ค่าสินค้า/บริการ — ตามใบกำกับภาษีเลขที่ ${selectedVoucher?.tax_invoice_no || ""}`
                          : selectedVoucher?.cert_no
                          ? `ภาษีเงินได้หัก ณ ที่จ่าย ตามหนังสือรับรองเลขที่ ${selectedVoucher?.cert_no || ""}`
                          : `ค่าสินค้า/บริการ — ตามใบส่งของเลขที่ ${selectedVoucher?.delivery_no || ""}`}
                      </td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">
                        {formatCurrency(Number(selectedVoucher?.base_amount) || 0)}
                      </td>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">
                        {selectedVoucher?.wht_rate ? `${selectedVoucher.wht_rate}%` : `${selectedVoucher?.vat_pct || 7}%`}
                      </td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono font-bold text-rose-700">
                        {formatCurrency(Number(selectedVoucher?.vat_amount || selectedVoucher?.wht_amount) || 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Totals Summary Box */}
              <div className="border border-slate-300 rounded p-2.5 bg-slate-50 mb-4 ml-auto w-72 text-xs">
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-600">มูลค่ารวมฐานภาษี:</span>
                  <span className="font-mono font-medium">
                    {formatCurrency(Number(selectedVoucher?.base_amount) || 0)} บาท
                  </span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-600">
                    {selectedVoucher?.cert_no ? "ภาษีหัก ณ ที่จ่าย:" : "ภาษีมูลค่าเพิ่ม (VAT):"}
                  </span>
                  <span className="font-mono font-bold text-rose-700">
                    {formatCurrency(Number(selectedVoucher?.vat_amount || selectedVoucher?.wht_amount) || 0)} บาท
                  </span>
                </div>
                <div className="flex justify-between py-1 border-t border-slate-300 mt-1 font-bold text-slate-900">
                  <span>ยอดรวมทั้งสิ้น:</span>
                  <span className="font-mono text-emerald-800 text-sm">
                    {formatCurrency(Number(selectedVoucher?.total_amount || selectedVoucher?.base_amount) || 0)} บาท
                  </span>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 text-center pt-4 border-t border-slate-300 text-[11px] text-slate-600 mt-auto">
                <div>
                  <div className="h-10 border-b border-dashed border-slate-400 mx-6 mb-1"></div>
                  <p>ผู้จัดทำเอกสาร / เจ้าหน้าที่บัญชี</p>
                </div>
                <div>
                  <div className="h-10 border-b border-dashed border-slate-400 mx-6 mb-1"></div>
                  <p>ผู้มีอำนาจลงนาม / สมุห์บัญชี</p>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-7 gap-1"
              onClick={() => handleCopyDocNo(selectedVoucher?.tax_invoice_no || selectedVoucher?.cert_no || selectedVoucher?.delivery_no || "")}
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copied ? "คัดลอกแล้ว" : "คัดลอกเลขที่"}
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs h-7"
                onClick={() => setVoucherModalOpen(false)}
              >
                ปิด (Esc)
              </Button>
              <Button
                size="sm"
                className="text-xs h-7 gap-1 bg-rose-600 hover:bg-rose-700 text-white"
                onClick={() =>
                  printElementContent(
                    "printable-tax-voucher-card",
                    `Tax_Doc_${selectedVoucher?.tax_invoice_no || selectedVoucher?.cert_no || "Doc"}`
                  )
                }
              >
                <Printer className="h-3 w-3" />
                พิมพ์เอกสารนี้
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Report Print Preview Modal ─── */}
      <Dialog open={reportModalOpen} onOpenChange={setReportModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] p-0 overflow-hidden flex flex-col bg-slate-100 dark:bg-slate-900 border-slate-300 shadow-2xl">
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold text-sm">
                พิมพ์รายงาน — {programCode}: {programTitle}
              </span>
            </div>
            <button
              onClick={() => setReportModalOpen(false)}
              className="text-slate-400 hover:text-white rounded p-1 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-auto p-4 md:p-6 flex justify-center bg-slate-200/70 dark:bg-slate-950">
            <div
              id="printable-tax-report-card"
              className="w-full bg-white text-slate-900 p-6 rounded shadow-md border border-slate-300 text-xs"
            >
              {/* Report Header */}
              <div className="border-b border-slate-300 pb-3 mb-3">
                <div className="flex justify-between items-center">
                  <div>
                    <h2 className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                    <p className="text-xs text-slate-600 font-semibold">{programTitle}</p>
                  </div>
                  <div className="text-right text-[11px] font-mono text-slate-600">
                    <p><strong>โปรแกรม:</strong> {programCode} ({as400Source})</p>
                    <p><strong>ประจำงวด:</strong> {month}</p>
                    <p><strong>วันที่พิมพ์:</strong> {new Date().toLocaleDateString("th-TH")}</p>
                  </div>
                </div>
              </div>

              {/* Table */}
              <table className="w-full border-collapse border border-slate-300 text-xs mb-3">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-300 p-1 text-center w-10 font-semibold">#</th>
                    {columns.map((c) => (
                      <th
                        key={c.key}
                        className={cn(
                          "border border-slate-300 p-1 font-semibold",
                          c.align === "right" && "text-right",
                          c.align === "center" && "text-center"
                        )}
                      >
                        {c.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="border border-slate-300 p-1 text-center font-mono">{idx + 1}</td>
                      {columns.map((col) => {
                        const val = row[col.key]
                        return (
                          <td
                            key={col.key}
                            className={cn(
                              "border border-slate-300 p-1 font-mono",
                              col.align === "right" && "text-right",
                              col.align === "center" && "text-center"
                            )}
                          >
                            {col.format === "currency"
                              ? formatCurrency(Number(val) || 0)
                              : col.format === "percent"
                              ? `${Number(val || 7)}%`
                              : String(val ?? "-")}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                    <td colSpan={columns.length - 2} className="border border-slate-300 p-1.5 text-right">
                      ยอดรวมทั้งสิ้น ({filteredData.length} รายการ):
                    </td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono text-rose-700">
                      {formatCurrency(totals.vat)}
                    </td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono text-emerald-800">
                      {formatCurrency(totals.total || totals.base)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="flex justify-between items-center pt-3 text-[11px] text-slate-500 border-t border-slate-200">
                <span>ระบบบัญชีและการผลิต AS/400 Cloud Edition — ISZDTA1</span>
                <span>หน้า 1 / 1</span>
              </div>
            </div>
          </div>

          <div className="px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-7"
              onClick={() => setReportModalOpen(false)}
            >
              ปิด
            </Button>
            <Button
              size="sm"
              className="text-xs h-7 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
              onClick={() =>
                printElementContent(
                  "printable-tax-report-card",
                  `${programCode}_Tax_Report_${month.replace("/", "_")}`
                )
              }
            >
              <Printer className="h-3 w-3" />
              พิมพ์รายงานนี้
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
