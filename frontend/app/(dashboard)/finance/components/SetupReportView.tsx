"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  RefreshCw,
  LogOut,
  Printer,
  FileSpreadsheet,
  Search,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { printElement } from "@/lib/print-utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { ReportHeaderItem } from "../fnm110c/types"

export interface SetupReportCol {
  key: string
  header: string
  align?: "left" | "center" | "right"
  widthClass?: string
  mono?: boolean
}

interface SetupReportViewProps {
  title: string
  subtitle: string
  endpoint: string
  exportName: string
  columns: SetupReportCol[]
  showReportFilter?: boolean
  showCompanyFilter?: boolean
}

interface CompanyItem {
  code: string
  name: string
}

const PAGE_SIZE = 10

export function SetupReportView({
  title,
  subtitle,
  endpoint,
  exportName,
  columns,
  showReportFilter = true,
  showCompanyFilter = false,
}: SetupReportViewProps) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [headers, setHeaders] = useState<ReportHeaderItem[]>([])
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [reportCode, setReportCode] = useState("")
  const [companyCode, setCompanyCode] = useState("")
  const [items, setItems] = useState<Record<string, any>[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  useEffect(() => {
    const loadFilters = async () => {
      try {
        if (showReportFilter) {
          const res = await fetch("/api/v1/finance/setup/report-headers")
          if (res.ok) {
            const json = await res.json()
            setHeaders(json.items || [])
          }
        }
        if (showCompanyFilter) {
          const res = await fetch("/api/v1/finance/companies")
          if (res.ok) {
            const list = await res.json()
            if (Array.isArray(list)) setCompanies(list)
          }
        }
      } catch {
        // handled on main fetch
      }
    }
    loadFilters()
  }, [showReportFilter, showCompanyFilter])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams()
      if (showReportFilter && reportCode) params.set("report_code", reportCode)
      if (showCompanyFilter && companyCode) params.set("company_code", companyCode)
      const qs = params.toString()
      const res = await fetch(qs ? `${endpoint}?${qs}` : endpoint)
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถโหลดข้อมูลรายงานได้")
      }
      const json = await res.json()
      setItems(json.items || json.reports || [])
      setPage(1)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูลรายงาน")
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, showReportFilter, showCompanyFilter, reportCode, companyCode])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items
    const q = search.toLowerCase().trim()
    return items.filter((row) =>
      Object.values(row).some((val) => String(val ?? "").toLowerCase().includes(q))
    )
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredItems, safePage]
  )

  const handlePrint = useCallback(() => {
    printElement("setup-report-printable-area", title)
  }, [title])

  const handleExportExcel = useCallback(() => {
    if (filteredItems.length === 0) return
    const allHeaders = [
      ...(showReportFilter ? ["รหัสรายงาน", "ชื่อรายงาน"] : []),
      ...columns.map((c) => c.header),
    ]
    const rows = filteredItems.map((r) => [
      ...(showReportFilter ? [r.report_code ?? "", r.report_name_th ?? ""] : []),
      ...columns.map((c) => r[c.key] ?? ""),
    ])
    exportReportToExcel({
      reportCode: exportName,
      reportTitle: title,
      params: {
        ...(showReportFilter ? { "รูปแบบรายงาน": reportCode || "ทั้งหมด" } : {}),
        ...(showCompanyFilter ? { "บริษัท": companyCode || "ทั้งหมด" } : {}),
      },
      headers: allHeaders,
      rows,
    })
  }, [filteredItems, columns, exportName, title, showReportFilter, showCompanyFilter, reportCode, companyCode])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrint()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchReport, handlePrint])

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
          {title}
        </h1>
        <p className="text-[11px] text-slate-500 mt-0.5">
          {subtitle} • ทั้งหมด {filteredItems.length.toLocaleString()} รายการ
        </p>
      </div>

      {/* Inline Horizontal Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          {showReportFilter && (
            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                รูปแบบรายงาน
              </label>
              <select
                value={reportCode}
                onChange={(e) => setReportCode(e.target.value)}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="">ทั้งหมด (ทุกรูปแบบรายงาน)</option>
                {headers.map((h) => (
                  <option key={h.report_code} value={h.report_code}>
                    {h.report_code} — {h.thai_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {showCompanyFilter && (
            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                บริษัท
              </label>
              <select
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="">ทั้งหมด (ทุกบริษัท)</option>
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={`${(showReportFilter || showCompanyFilter) ? "md:col-span-7" : "md:col-span-12"} flex items-center gap-2 min-w-0`}>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหาในรายงาน
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="พิมพ์คำค้นหา..."
                className="h-7 pl-8 text-xs bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Screen Table */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-auto shadow-sm">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                {showReportFilter && (
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">
                    รายงาน
                  </TableHead>
                )}
                {columns.map((c) => (
                  <TableHead
                    key={c.key}
                    className={`text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 ${
                      c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : "text-left"
                    } ${c.widthClass || ""}`}
                  >
                    {c.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length + (showReportFilter ? 1 : 0)} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลรายงาน...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + (showReportFilter ? 1 : 0)} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((row, idx) => (
                  <TableRow
                    key={idx}
                    className="h-8 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs"
                  >
                    {showReportFilter && (
                      <TableCell className="text-center font-mono font-bold text-blue-700 py-1">
                        {row.report_code}
                      </TableCell>
                    )}
                    {columns.map((c) => (
                      <TableCell
                        key={c.key}
                        className={`py-1 ${
                          c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : "text-left"
                        } ${c.mono ? "font-mono" : ""}`}
                      >
                        {String(row[c.key] ?? "") || "-"}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <span>
            แสดง {filteredItems.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} ถึง{" "}
            {Math.min(safePage * PAGE_SIZE, filteredItems.length)} จากทั้งหมด {filteredItems.length} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> ก่อนหน้า
            </Button>
            <span className="font-mono text-[11px] px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Hidden Printable Full Report */}
      <div id="setup-report-printable-area" className="hidden">
        <div style={{ marginBottom: "10px" }}>
          <h2 style={{ fontSize: "15px", fontWeight: "bold", margin: 0 }}>{title}</h2>
          <p style={{ fontSize: "11px", margin: "2px 0" }}>
            {subtitle} • พิมพ์เมื่อ {new Date().toLocaleDateString("th-TH")}
          </p>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
          <thead>
            <tr style={{ backgroundColor: "#f1f5f9", borderBottom: "1px solid #94a3b8" }}>
              {showReportFilter && <th style={{ padding: "4px", textAlign: "center", border: "1px solid #cbd5e1" }}>รายงาน</th>}
              {columns.map((c) => (
                <th
                  key={c.key}
                  style={{
                    padding: "4px",
                    textAlign: c.align || "left",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((row, idx) => (
              <tr key={idx}>
                {showReportFilter && (
                  <td style={{ padding: "3px 4px", textAlign: "center", border: "1px solid #e2e8f0" }}>
                    {row.report_code}
                  </td>
                )}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    style={{
                      padding: "3px 4px",
                      textAlign: c.align || "left",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    {String(row[c.key] ?? "") || "-"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            disabled={loading || filteredItems.length === 0}
            className="h-7 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={loading || filteredItems.length === 0}
            className="h-7 px-3 text-xs font-semibold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchReport}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
