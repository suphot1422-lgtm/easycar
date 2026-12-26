"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { RefreshCw, Printer, FileSpreadsheet, LogOut, Search } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"

export interface InsReportColumn {
  header: string
  key: string
  align?: "left" | "center" | "right"
  format?: "currency" | "text"
  className?: string
  render?: (row: Record<string, any>) => React.ReactNode
}

interface InsuranceReportShellProps {
  title: string
  subtitle: string
  endpoint: string
  defaultCompany?: string
  filterMode: "dateRange" | "trackYear"
  columns: InsReportColumn[]
  summaryRender?: (json: Record<string, any>) => React.ReactNode
  rowClassName?: (row: Record<string, any>) => string
}

function getMonthDates() {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return { from: `01/${mm}/${yy}`, to: `${dd}/${mm}/${yy}`, yy }
}

export function InsuranceReportShell({
  title,
  subtitle,
  endpoint,
  defaultCompany = "88",
  filterMode,
  columns,
  summaryRender,
  rowClassName,
}: InsuranceReportShellProps) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const def = getMonthDates()
  const printRef = useRef<HTMLDivElement>(null)

  const [companies, setCompanies] = useState<{ code: string; name: string }[]>([])
  const [branches, setBranches] = useState<{ company_code: string; code: string; full_code: string; name: string }[]>([])
  const [companyCode, setCompanyCode] = useState(defaultCompany)
  const [branchCode, setBranchCode] = useState("ALL")
  const [fromDate, setFromDate] = useState(def.from)
  const [toDate, setToDate] = useState(def.to)
  const [saleMonth, setSaleMonth] = useState("")
  const [saleYear, setSaleYear] = useState("")
  const [trackYear, setTrackYear] = useState(def.yy)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")

  const [rows, setRows] = useState<Record<string, any>[]>([])
  const [rawJson, setRawJson] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch("/api/v1/insurance/pmm110/lookups")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setCompanies(d.companies || [])
        setBranches(d.branches || [])
      })
      .catch(() => {})
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode })
      if (filterMode === "dateRange") {
        if (fromDate) qs.set("from_date", fromDate)
        if (toDate) qs.set("to_date", toDate)
      } else {
        if (saleMonth) qs.set("sale_month", saleMonth)
        if (saleYear) qs.set("sale_year", saleYear)
        if (trackYear) qs.set("track_year", trackYear)
        if (statusFilter !== "ALL") qs.set("status_filter", statusFilter)
      }
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${endpoint}?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setRawJson(json)
        setRows(json.items || [])
      }
    } finally {
      setLoading(false)
    }
  }, [endpoint, companyCode, branchCode, filterMode, fromDate, toDate, saleMonth, saleYear, trackYear, statusFilter, search])

  useEffect(() => {
    const t = setTimeout(fetchData, 180)
    return () => clearTimeout(t)
  }, [fetchData])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") { e.preventDefault(); clearGuard(); router.push("/insurance") }
      else if (e.key === "F5") { e.preventDefault(); fetchData() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, fetchData])

  const handleExport = () => {
    exportReportToExcel({
      reportCode: endpoint.split("/").pop()?.toUpperCase() || "INS",
      reportTitle: title,
      params: { บริษัท: companyCode, สาขา: branchCode },
      headers: columns.map((c) => c.header),
      rows: rows.map((r) => columns.map((c) => (r[c.key] ?? "") as string | number)),
    })
  }

  const curBranches = branches.filter((b) => companyCode === "ALL" || b.company_code === companyCode)

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="bg-white dark:bg-slate-900 border-b px-4 py-2 shrink-0">
        <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h1>
        <p className="text-[11px] text-slate-500">{subtitle}</p>
      </div>

      <div className="bg-white dark:bg-slate-900 border-b px-4 py-2 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center text-xs">
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">บริษัท</label>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="ALL">ทุกบริษัท</option>
              {companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0">สาขา</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="ALL">ทุกสาขา</option>
              {curBranches.map((b) => <option key={b.full_code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          {filterMode === "dateRange" ? (
            <>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ตั้งแต่</label>
                <AS400DatePicker value={fromDate} onChange={setFromDate} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ถึง</label>
                <AS400DatePicker value={toDate} onChange={setToDate} className="h-7 flex-1 text-xs" />
              </div>
            </>
          ) : (
            <>
              <div className="md:col-span-2 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">เดือน/ปีขาย</label>
                <Input value={saleMonth} onChange={(e) => setSaleMonth(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="ดด" className="h-7 w-10 text-center font-mono text-xs px-1" />
                <Input value={saleYear} onChange={(e) => setSaleYear(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="ปป" className="h-7 w-10 text-center font-mono text-xs px-1" />
              </div>
              <div className="md:col-span-1 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ปีติดตาม</label>
                <Input value={trackYear} onChange={(e) => setTrackYear(e.target.value.replace(/\D/g, "").slice(0, 2))} className="h-7 w-10 text-center font-mono text-xs px-1" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">สถานะ</label>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-1.5 bg-white text-xs">
                  <option value="ALL">ทั้งหมด</option>
                  <option value="1">1 — ปฏิเสธ</option>
                  <option value="2">2 — ดำเนินการ</option>
                  <option value="3">3 — อนุมัติ</option>
                  <option value="4">4 — ชำระแล้ว</option>
                </select>
              </div>
            </>
          )}
          <div className={filterMode === "dateRange" ? "md:col-span-3" : "md:col-span-2"}>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหา..." className="h-7 pl-7 text-xs" />
            </div>
          </div>
        </div>
      </div>

      <div ref={printRef} className="flex-1 min-h-0 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border rounded-md overflow-hidden shadow-xs">
          <Table className="w-full text-xs">
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="h-8">
                {columns.map((c) => (
                  <TableHead key={c.key} className={`text-[11px] font-bold ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : ""} ${c.className || ""}`}>
                    {c.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={columns.length} className="h-32 text-center text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
              ) : rows.length === 0 ? (
                <TableRow><TableCell colSpan={columns.length} className="h-32 text-center text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</TableCell></TableRow>
              ) : (
                rows.map((r, idx) => (
                  <TableRow key={idx} className={`h-8 border-b hover:bg-slate-50 ${rowClassName ? rowClassName(r) : ""}`}>
                    {columns.map((c) => (
                      <TableCell key={c.key} className={`py-1 ${c.align === "right" ? "text-right font-mono" : c.align === "center" ? "text-center font-mono" : ""} ${c.className || ""}`}>
                        {c.render ? c.render(r) : c.format === "currency" ? formatCurrency(Number(r[c.key] || 0)) : (r[c.key] ?? "-")}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border-t px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={fetchData} className="h-7 px-2.5 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handleExport} disabled={rows.length === 0} className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-200">
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> ส่งออก Excel
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => printRef.current && printElement(printRef.current, title)} disabled={rows.length === 0} className="h-7 px-2.5 text-xs">
            <Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์รายงาน
          </Button>
          <span className="text-[11px] text-slate-500">รวม {rows.length} รายการ</span>
          {summaryRender && summaryRender(rawJson)}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => { clearGuard(); router.push("/insurance") }} className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200">
          <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
