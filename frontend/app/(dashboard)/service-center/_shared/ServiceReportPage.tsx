"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Loader2, Printer, RefreshCw, Search } from "lucide-react"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ServiceOptions, fmtMoney, getCurrentMmYyyy, getMonthStartCeDmy, getTodayCeDmy } from "./service-utils"
import { ReportColDef, ServiceReportPrintModal } from "./ServiceReportPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface SelectDef {
  value: string
  label: string
}

interface Props {
  prog: "mrr210" | "mrr220" | "mrr230"
  title: string
  selectOptions: SelectDef[]
  getColumns: (sel: string) => ReportColDef[]
  getSummaryItems: (summary: Record<string, unknown>, sel: string) => { label: string; value: string }[]
}

export function ServiceReportPage({ prog, title, selectOptions, getColumns, getSummaryItems }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const isMonthlyCost = prog === "mrr230"

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartCeDmy)
  const [dateTo, setDateTo] = useState(getTodayCeDmy)
  const [monthYear, setMonthYear] = useState(getCurrentMmYyyy)
  const [selectOpt, setSelectOpt] = useState(selectOptions[0]?.value || "1")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, select: selectOpt })
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (isMonthlyCost) {
        if (monthYear.trim()) qs.set("month_year", monthYear.trim())
      } else {
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      }
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}/api/v1/service-center/${prog}?${qs.toString()}`)
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setSummary(data.summary || {})
      setPage(1)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [prog, companyCode, branchCode, dateFrom, dateTo, monthYear, isMonthlyCost, selectOpt, search])

  useEffect(() => {
    const t = setTimeout(fetchReport, 150)
    return () => clearTimeout(t)
  }, [fetchReport])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [printOpen, handleExit, fetchReport])

  const columns = useMemo(() => getColumns(selectOpt), [getColumns, selectOpt])
  const summaryItems = useMemo(() => getSummaryItems(summary, selectOpt), [getSummaryItems, summary, selectOpt])
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  const companyLabel = companyCode === "ALL" ? "ทุกบริษัท" : `${companyCode} — ${options.companies.find((c) => c.code === companyCode)?.name || ""}`
  const branchLabel = branchCode === "ALL" ? "ทุกสาขา" : `${branchCode} — ${options.branches.find((b) => b.code === branchCode)?.name || ""}`
  const periodLabel = isMonthlyCost ? `ประจำเดือน ${monthYear}` : `วันที่ ${dateFrom || "-"} ถึง ${dateTo || "-"}`

  const handleExport = () => {
    exportReportToExcel({
      reportCode: title,
      reportTitle: title,
      params: { บริษัท: companyLabel, สาขา: branchLabel, ช่วงเวลา: periodLabel },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: items.map((r, idx) => [idx + 1, ...columns.map((c) => (c.format === "money" ? Number(r[c.key]) || 0 : (r[c.key] ? String(r[c.key]) : "-")))]),
      summary: Object.fromEntries(summaryItems.map((s) => [s.label, s.value])),
    })
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900">{title}</h1>
          <span className="text-[11px] text-slate-500">ทั้งหมด <strong>{items.length.toLocaleString()}</strong> รายการ</span>
        </div>
        <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-600">{companyLabel} ({branchLabel})</span>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          <option value="ALL">ทุกบริษัท</option>
          {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
        </select>
        <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          <option value="ALL">ทุกสาขา</option>
          {options.branches.filter((b) => companyCode === "ALL" || !b.company_code || b.company_code === companyCode).map((b) => (
            <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
          ))}
        </select>
        {isMonthlyCost ? (
          <input type="text" value={monthYear} onChange={(e) => setMonthYear(e.target.value)} placeholder="ดด/ปปปป" className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
        ) : (
          <>
            <input type="text" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="วว/ดด/ปป" className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
            <span className="text-slate-400">ถึง</span>
            <input type="text" value={dateTo} onChange={(e) => setDateTo(e.target.value)} placeholder="วว/ดด/ปป" className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
          </>
        )}
        <select value={selectOpt} onChange={(e) => setSelectOpt(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          {selectOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาเลขที่, ชื่อ..." className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 text-xs" />
        </div>
        <button type="button" onClick={fetchReport} className="h-7 px-2.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>ดึงข้อมูล (F5)</span>
        </button>
      </div>

      <div className="shrink-0 px-4 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-5 text-[11px]">
        {summaryItems.map((s) => (
          <span key={s.label}>{s.label}: <strong className="font-mono text-slate-900">{s.value}</strong></span>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="py-2 px-2 text-center w-10">#</th>
                {columns.map((c) => (
                  <th key={c.key} className={`py-2 px-2.5 whitespace-nowrap ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"}`}>{c.header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={columns.length + 1} className="py-10 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={columns.length + 1} className="py-10 text-center text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่กำหนด</td></tr>
              ) : pagedItems.map((r, idx) => (
                <tr key={idx} className="hover:bg-blue-50/40">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                  {columns.map((c) => (
                    <td key={c.key} className={`py-1.5 px-2.5 ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"} ${c.format === "mono" || c.format === "money" ? "font-mono" : ""}`}>
                      {c.format === "money" ? fmtMoney(r[c.key]) : (r[c.key] ? String(r[c.key]) : "-")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600">
          <span>หน้า <strong>{page}</strong> / {totalPages}</span>
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={items.length === 0} onClick={handleExport} className="h-8 px-3 rounded border border-emerald-600 bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </button>
          <button type="button" disabled={items.length === 0} onClick={() => setPrintOpen(true)} className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์รายงาน</span>
          </button>
          <button type="button" onClick={handleExit} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <ServiceReportPrintModal
        open={printOpen} title={title} companyLabel={companyLabel} branchLabel={branchLabel}
        periodLabel={periodLabel} columns={columns} items={items} summaryItems={summaryItems}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
