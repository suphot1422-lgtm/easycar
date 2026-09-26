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
  ArrowLeft,
  Filter,
  Calendar,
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

const PAGE_SIZE = 14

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
  const [companyCode, setCompanyCode] = useState<string>("77")
  const [month, setMonth] = useState<string>("01/26")
  const [period, setPeriod] = useState<number>(0)
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}limit=500`
      if (showCompanySelector && companyCode) {
        url += `&company_code=${companyCode}`
      }
      if (showMonthSelector && month) {
        url += `&month=${month}`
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
    result.sort((a, b) => {
      const valA = String(a[sortKey] || "")
      const valB = String(b[sortKey] || "")
      return as400SortCompare(valA, valB)
    })
    return result
  }, [data, search, sortKey])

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
        "บริษัท": companyCode,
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

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xs shrink-0">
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
                <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
                <option value="99">99 — สำนักงานใหญ่ ระยอง</option>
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
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs text-emerald-700 hover:bg-emerald-50 border-emerald-300"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            Excel
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-8 text-xs text-slate-600 hover:bg-slate-100"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 w-8 p-0 text-slate-500"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Sub-Header: Search & Sort Tabs */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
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
            className="h-8 pl-8 text-xs bg-slate-50 border-slate-200 focus:bg-white"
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
                  ลำดับ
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
                  const isSelected = selectedRow === globalIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => setSelectedRow(globalIdx)}
                      className={cn(
                        "h-8 border-b border-slate-100 dark:border-slate-800/60 hover:bg-rose-50/40 cursor-pointer transition-colors",
                        isSelected && "bg-rose-100/50 dark:bg-rose-950/30"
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
                              formatCurrency(Number(val) || 0)
                            ) : col.format === "percent" ? (
                              `${Number(val || 7)}%`
                            ) : col.format === "badge" ? (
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

      {/* Sticky Bottom Footer */}
      <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0 shadow-lg border-t border-slate-800">
        <div className="flex items-center gap-4">
          <span className="text-slate-400">
            แสดง {paginatedData.length} จากทั้งหมด <strong className="text-white">{filteredData.length}</strong> รายการ
          </span>
          <div className="h-3.5 w-px bg-slate-700" />
          <div className="flex items-center gap-3 font-mono">
            {totals.base > 0 && (
              <span>
                มูลค่าฐานภาษี: <strong className="text-amber-300">฿{formatCurrency(totals.base)}</strong>
              </span>
            )}
            {totals.vat > 0 && (
              <span>
                ภาษี: <strong className="text-rose-400">฿{formatCurrency(totals.vat)}</strong>
              </span>
            )}
            {totals.total > 0 && (
              <span>
                ยอดรวมสุทธิ: <strong className="text-emerald-400">฿{formatCurrency(totals.total)}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Pagination controls */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-7 w-7 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-mono text-slate-300">
            หน้า {page} / {totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-7 w-7 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
