"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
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
  Filter,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AccountDrillDownModal } from "./AccountDrillDownModal"

export interface FnReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status" | "number" | "percent"
  className?: string
}

export interface FnSortTab {
  id: string
  label: string
}

export interface FnReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: FnReportColumn[]
  sortTabs?: FnSortTab[]
  defaultSortTab?: string
  showPeriodSelector?: boolean
  showReportSelector?: boolean
  showCompanySelector?: boolean
  amountKey?: string
  sortKey?: string
}

const PAGE_SIZE = 10

export function FnReportView({
  programCode,
  programTitle,
  as400Source = "ISZLIB/GLSRC",
  endpoint,
  columns,
  sortTabs = [],
  defaultSortTab = "",
  showPeriodSelector = true,
  showReportSelector = false,
  showCompanySelector = false,
  amountKey = "cur_month_amount",
  sortKey = "account_code",
}: FnReportViewProps) {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [activeTab, setActiveTab] = useState(defaultSortTab || (sortTabs[0]?.id ?? ""))
  const [period, setPeriod] = useState<number>(1)
  const [reportCode, setReportCode] = useState<string>("PL")
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const printableAreaRef = useRef<HTMLDivElement>(null)

  // Drill-down Modal State
  const [drillDownOpen, setDrillDownOpen] = useState(false)
  const [drillDownAccCode, setDrillDownAccCode] = useState("")
  const [drillDownAccName, setDrillDownAccName] = useState("")

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}limit=500`
      if (showPeriodSelector && period) {
        url += `&period=${period}`
      }
      if (showReportSelector && reportCode) {
        url += `&report_code=${reportCode}`
      }
      if (showCompanySelector && companyCode) {
        url += `&company_code=${companyCode}`
      }
      if (activeTab) {
        url += `&mode=${activeTab}&sort_by=${activeTab}`
      }
      const res = await fetch(url)
      if (res.ok) {
        const json = await res.json()
        const items = json.items || json.lines || json.reports || json.allocations || []
        setData(items)
      } else {
        setData([])
      }
    } catch {
      setData([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, period, reportCode, companyCode, activeTab, showPeriodSelector, showReportSelector, showCompanySelector])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleRowDrillDown = useCallback((item: any) => {
    if (!item) return
    const code = item.account_code || item.start_acc || (item.acc_grp ? `${item.acc_grp}-${item.acc_subgrp || ''}` : "")
    if (code && code !== "-") {
      setDrillDownAccCode(code)
      setDrillDownAccName(item.account_name || item.desc || "")
      setDrillDownOpen(true)
    }
  }, [])

  // Global F3 & F5 Keydown Handler per AGENTS.md Rule 10
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Filter and AS/400 EBCDIC Natural sort
  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter((item) =>
        Object.values(item).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      )
    }

    result.sort((a, b) => {
      const valA = String(a[sortKey] || a.account_code || a.line_no || "")
      const valB = String(b[sortKey] || b.account_code || b.line_no || "")
      return as400SortCompare(valA, valB)
    })

    return result
  }, [data, search, sortKey])

  // Reset to page 1 ONLY when search/tab/period changes
  useEffect(() => {
    setPage(1)
    setSelectedRow(null)
  }, [search, activeTab, period, reportCode])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  // Enter Key Listener to open Drill-Down when row is selected
  useEffect(() => {
    const handleEnterKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && selectedRow !== null && paginatedData[selectedRow]) {
        e.preventDefault()
        handleRowDrillDown(paginatedData[selectedRow])
      }
    }
    window.addEventListener("keydown", handleEnterKey)
    return () => window.removeEventListener("keydown", handleEnterKey)
  }, [selectedRow, paginatedData, handleRowDrillDown])

  // Summary totals
  const totalAmount = useMemo(() => {
    return filteredData.reduce((sum, item) => sum + (Number(item[amountKey]) || 0), 0)
  }, [filteredData, amountKey])

  const handleExportExcel = () => {
    if (filteredData.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "บริษัท": companyCode,
        ...(showPeriodSelector ? { "งวดที่": String(period) } : {}),
        ...(showReportSelector ? { "รายงาน": reportCode } : {}),
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: filteredData.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency" || col.format === "number" || col.format === "percent") {
            return Number(val) || 0
          }
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: totalAmount !== 0 ? { "ยอดรวมทั้งสิ้น": formatCurrency(totalAmount) } : undefined,
    })
  }

  const renderCellContent = (item: any, col: FnReportColumn) => {
    const val = item[col.key]
    if (val === undefined || val === null) return "-"

    if (col.format === "currency") {
      const num = Number(val) || 0
      const isNeg = num < 0
      return (
        <span className={cn(isNeg && "text-red-600 font-semibold")}>
          {formatCurrency(num)}
        </span>
      )
    }

    if (col.format === "percent") {
      const num = Number(val) || 0
      const isNeg = num < 0
      return (
        <span className={cn(isNeg ? "text-red-600" : "text-emerald-700")}>
          {num.toFixed(2)}%
        </span>
      )
    }

    if (col.format === "badge") {
      return (
        <Badge variant="outline" className="font-mono text-[10px] bg-slate-50 border-slate-300">
          {String(val).trim()}
        </Badge>
      )
    }

    if (col.format === "status") {
      const s = String(val).trim().toUpperCase()
      const isActive = s === "A" || s === "ACTIVE"
      return (
        <Badge
          className={cn(
            "text-[10px] px-1.5 py-0.5",
            isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
          )}
        >
          {isActive ? "ปกติ" : "ยกเลิก"}
        </Badge>
      )
    }

    return String(val).trim()
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      {/* Top Header Bar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-900 text-rose-400 shadow-sm">
            {programCode}
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            {programTitle}
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-300 hidden sm:inline-flex bg-slate-50">
            {as400Source}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {showCompanySelector && (
            <div className="flex items-center gap-1 mr-1">
              <span className="text-xs text-slate-500">บริษัท:</span>
              <select
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-medium shadow-sm"
              >
                <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
                <option value="77">77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก.</option>
                <option value="88">88 — บัญชีผู้บริหาร</option>
                <option value="11">11 — บริษัท เอ.ที.พร็อพเพอตี้ แลนด์ จำกัด</option>
              </select>
            </div>
          )}

          {showReportSelector && (
            <div className="flex items-center gap-1 mr-1">
              <span className="text-xs text-slate-500">งบ:</span>
              <select
                value={reportCode}
                onChange={(e) => setReportCode(e.target.value)}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-medium shadow-sm"
              >
                <option value="PL">งบกำไรขาดทุน (Income Statement)</option>
                <option value="BS">งบแสดงฐานะการเงิน (Balance Sheet)</option>
              </select>
            </div>
          )}

          {showPeriodSelector && (
            <div className="flex items-center gap-1 mr-1">
              <span className="text-xs text-slate-500">งวด:</span>
              <select
                value={period}
                onChange={(e) => setPeriod(Number(e.target.value))}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-mono font-semibold shadow-sm"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    งวดที่ {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-600", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 shadow-sm"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            Excel
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => printElement("fn-report-printable-area", `${programCode} - ${programTitle}`)}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
            พิมพ์
          </Button>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
        {sortTabs.length > 0 ? (
          <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
            <span className="text-xs text-slate-400 mr-1 flex items-center gap-1 shrink-0">
              <Filter className="h-3 w-3" /> มุมมอง:
            </span>
            {sortTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "px-3 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors",
                  activeTab === tab.id
                    ? "bg-rose-50 text-rose-700 border border-rose-200 font-semibold"
                    : "text-slate-600 hover:bg-slate-100"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-500 font-medium">
            ข้อมูลตามมาตรฐาน AS/400 EBCDIC Collation (บริษัท 99 — บ.ระยองอีซูซุเซลส์ จก.)
          </div>
        )}

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาข้อมูล..."
            className="h-8 pl-8 pr-3 text-xs bg-slate-50/50 border-slate-300 focus:bg-white"
          />
        </div>
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto bg-white p-3">
        <div id="fn-report-printable-area" ref={printableAreaRef} className="rounded border border-slate-200 overflow-hidden shadow-sm bg-white">
          <Table>
            <TableHeader className="bg-slate-100/80 sticky top-0 z-10 border-b border-slate-200">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-12 text-center text-[11px] font-bold text-slate-700 py-1 px-2">
                  #
                </TableHead>
                {columns.map((col, idx) => (
                  <TableHead
                    key={idx}
                    className={cn(
                      "text-[11px] font-bold text-slate-700 py-1 px-2.5",
                      col.align === "center" && "text-center",
                      col.align === "right" && "text-right",
                      col.className
                    )}
                    style={{ width: col.width }}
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
                    className="h-48 text-center text-xs text-slate-400"
                  >
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลจาก PostgreSQL iszdta...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="h-36 text-center text-xs text-slate-400"
                  >
                    ไม่พบรายการข้อมูลที่ตรงตามเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((item, rowIdx) => {
                  const isSelected = selectedRow === rowIdx
                  const isHeader = item.is_header === true
                  const isSummary = item.is_summary === true
                  return (
                    <TableRow
                      key={rowIdx}
                      onClick={() => setSelectedRow(rowIdx)}
                      onDoubleClick={() => handleRowDrillDown(item)}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดบัญชีและยอดเคลื่อนไหว 12 งวด (Drill-down)"
                      className={cn(
                        "h-8 py-1 cursor-pointer transition-colors border-b border-slate-100 text-xs",
                        isHeader && "bg-slate-50 font-bold text-slate-900",
                        isSummary && "bg-rose-50/40 font-bold text-slate-900 border-t border-b border-rose-200",
                        !isHeader && !isSummary && isSelected && "bg-rose-50/80 font-medium",
                        !isHeader && !isSummary && !isSelected && "hover:bg-slate-50/70"
                      )}
                    >
                      <TableCell className="text-center text-[10px] text-slate-400 py-1 px-2 font-mono">
                        {(page - 1) * PAGE_SIZE + rowIdx + 1}
                      </TableCell>
                      {columns.map((col, colIdx) => (
                        <TableCell
                          key={colIdx}
                          className={cn(
                            "py-1 px-2.5",
                            col.align === "center" && "text-center",
                            col.align === "right" && "text-right font-mono",
                            col.key === "account_code" && "font-mono font-bold text-red-700",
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

      {/* Sticky Bottom Single-Line Footer per Rule 10 */}
      <div className="bg-white border-t border-slate-200 px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0 text-xs shadow-md">
        <div className="flex items-center gap-4 text-slate-600">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/finance")}
            className="h-8 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shadow-sm"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>

          <div>
            รวมทั้งสิ้น:{" "}
            <span className="font-mono font-bold text-slate-900">
              {filteredData.length.toLocaleString()}
            </span>{" "}
            รายการ
          </div>
          {totalAmount !== 0 && (
            <div className="border-l border-slate-200 pl-4">
              ยอดรวม:{" "}
              <span className="font-mono font-bold text-rose-700">
                {formatCurrency(totalAmount)}
              </span>{" "}
              บาท
            </div>
          )}
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            หน้า {page} จาก {totalPages} (แถวละ {PAGE_SIZE} รายการ)
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Account Drill-Down Modal on Row Double Click / Enter */}
      <AccountDrillDownModal
        isOpen={drillDownOpen}
        onClose={() => setDrillDownOpen(false)}
        accountCode={drillDownAccCode}
        accountName={drillDownAccName}
        companyCode={companyCode}
      />
    </div>
  )
}
