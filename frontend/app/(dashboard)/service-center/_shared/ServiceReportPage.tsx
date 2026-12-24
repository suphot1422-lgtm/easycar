"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, ArrowLeft, ChevronLeft, ChevronRight, Download, Loader2, Printer, RefreshCw, Search } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  ServiceOptions, ebcdicSortCompare, fmtMoney,
  getCurrentMmYyyy, getMonthStartCeDmy, getTodayCeDmy,
} from "./service-utils"
import {
  ReportColDef, ReportCompanyHeader, ReportSectionData, ServiceReportPrintModal,
} from "./ServiceReportPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

const REPORT_TYPES = [
  { value: "1", label: "1 — ภาษาไทย" },
  { value: "2", label: "2 — ภาษาอังกฤษ" },
  { value: "3", label: "3 — ทั้งสองภาษา" },
]

const THAI_MONTHS = [
  { value: "01", label: "มกราคม" }, { value: "02", label: "กุมภาพันธ์" },
  { value: "03", label: "มีนาคม" }, { value: "04", label: "เมษายน" },
  { value: "05", label: "พฤษภาคม" }, { value: "06", label: "มิถุนายน" },
  { value: "07", label: "กรกฎาคม" }, { value: "08", label: "สิงหาคม" },
  { value: "09", label: "กันยายน" }, { value: "10", label: "ตุลาคม" },
  { value: "11", label: "พฤศจิกายน" }, { value: "12", label: "ธันวาคม" },
]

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

const labelCls = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const controlCls = "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"

export function ServiceReportPage({ prog, title, selectOptions, getColumns, getSummaryItems }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const isMonthlyCost = prog === "mrr230"

  const initialMmYyyy = useMemo(() => getCurrentMmYyyy().split("/"), [])
  const yearOptions = useMemo(() => {
    const curY = new Date().getFullYear()
    return Array.from({ length: 11 }, (_, idx) => String(curY - 5 + idx))
  }, [])

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartCeDmy)
  const [dateTo, setDateTo] = useState(getTodayCeDmy)
  const [selMonth, setSelMonth] = useState(initialMmYyyy[0] || "01")
  const [selYear, setSelYear] = useState(initialMmYyyy[1] || String(new Date().getFullYear()))
  const [selectOpt, setSelectOpt] = useState(selectOptions[0]?.value || "ALL")
  const [reportType, setReportType] = useState("1")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [sections, setSections] = useState<ReportSectionData[]>([])
  const [activeSecCode, setActiveSecCode] = useState<string>("")
  const [companyHeader, setCompanyHeader] = useState<ReportCompanyHeader | undefined>(undefined)
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [formError, setFormError] = useState("")
  const [page, setPage] = useState(1)
  const [printOpen, setPrintOpen] = useState(false)

  const monthYear = `${selMonth}/${selYear}`

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions({
          companies: [...(d.companies || [])].sort((a, b) => ebcdicSortCompare(a.code, b.code)),
          branches: [...(d.branches || [])].sort((a, b) => ebcdicSortCompare(`${a.company_code}${a.code}`, `${b.company_code}${b.code}`)),
          banks: d.banks || [],
          departments: d.departments || [],
        })
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setFormError("")
    try {
      const qs = new URLSearchParams({ company_code: companyCode, select: selectOpt, report_type: reportType })
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (isMonthlyCost) {
        qs.set("month_year", monthYear)
      } else {
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      }
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}/api/v1/service-center/${prog}?${qs.toString()}`)
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        const msg = (data && typeof data.detail === "string" && data.detail) || `ไม่สามารถดึงข้อมูลรายงานได้ (รหัสข้อผิดพลาด ${res.status})`
        setFormError(msg)
        setItems([])
        setSections([])
        setSummary({})
        setCompanyHeader(undefined)
        return
      }
      const nextItems = Array.isArray(data?.items) ? data.items : []
      const nextSections: ReportSectionData[] = Array.isArray(data?.sections) ? data.sections : []
      setItems(nextItems)
      setSections(nextSections)
      setActiveSecCode((prev) => (nextSections.some((s) => s.code === prev) ? prev : nextSections[0]?.code || ""))
      setCompanyHeader(data?.company_header || undefined)
      setSummary(data?.summary || {})
      setPage(1)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์"
      setFormError(`ไม่สามารถโหลดข้อมูลรายงานได้: ${msg}`)
      setItems([])
      setSections([])
      setSummary({})
      setCompanyHeader(undefined)
    } finally {
      setLoading(false)
    }
  }, [prog, companyCode, branchCode, dateFrom, dateTo, monthYear, isMonthlyCost, selectOpt, reportType, search])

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

  const multiSection = sections.length > 1
  const activeSection = useMemo(
    () => (multiSection ? sections.find((s) => s.code === activeSecCode) || sections[0] : sections[0]),
    [multiSection, sections, activeSecCode]
  )
  const displaySel = multiSection && activeSection ? activeSection.code : selectOpt
  const displayItems = multiSection && activeSection ? activeSection.items : items
  const displaySummary = multiSection && activeSection ? activeSection.summary : summary

  const columns = useMemo(() => getColumns(displaySel), [getColumns, displaySel])
  const summaryItems = useMemo(() => getSummaryItems(displaySummary, displaySel), [getSummaryItems, displaySummary, displaySel])
  const totalPages = Math.max(1, Math.ceil(displayItems.length / PAGE_SIZE))
  const pagedItems = useMemo(() => displayItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [displayItems, page])

  const companyLabel = companyCode === "ALL" ? "ทุกบริษัท" : `${companyCode} — ${options.companies.find((c) => c.code === companyCode)?.name || ""}`
  const branchLabel = branchCode === "ALL" ? "ทุกสาขา" : `${branchCode} — ${options.branches.find((b) => b.code === branchCode)?.name || ""}`
  const monthName = THAI_MONTHS.find((m) => m.value === selMonth)?.label || selMonth
  const periodLabel = isMonthlyCost ? `ประจำเดือน ${monthName} ${selYear}` : `วันที่ ${dateFrom || "-"} ถึง ${dateTo || "-"}`

  const handleExport = () => {
    const exportTitle = multiSection && activeSection ? `${title} — ${activeSection.title}` : title
    exportReportToExcel({
      reportCode: title,
      reportTitle: exportTitle,
      companyName: reportType === "2" ? (companyHeader?.company_name_en || companyHeader?.company_name_th || companyLabel) : (companyHeader?.company_name_th || companyLabel),
      params: { บริษัท: companyLabel, สาขา: branchLabel, ช่วงเวลา: periodLabel },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: displayItems.map((r, idx) => [idx + 1, ...columns.map((c) => (c.format === "money" ? Number(r[c.key]) || 0 : (r[c.key] ? String(r[c.key]) : "-")))]),
      summary: Object.fromEntries(summaryItems.map((s) => [s.label, s.value])),
    })
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">ทั้งหมด <strong className="text-slate-800 dark:text-slate-100">{items.length.toLocaleString("th-TH")}</strong> รายการ</span>
        </div>
        <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">{companyLabel} ({branchLabel})</span>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label htmlFor="mrr-cmp" className={labelCls}>บริษัท</label>
            <select id="mrr-cmp" value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("ALL") }} className={controlCls}>
              <option value="ALL">ทุกบริษัท</option>
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label htmlFor="mrr-brn" className={labelCls}>สาขา</label>
            <select id="mrr-brn" value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className={controlCls}>
              <option value="ALL">ทุกสาขา</option>
              {options.branches.filter((b) => companyCode === "ALL" || !b.company_code || b.company_code === companyCode).map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          {isMonthlyCost ? (
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label htmlFor="mrr-month" className={labelCls}>เดือน/ปี</label>
              <select id="mrr-month" value={selMonth} onChange={(e) => setSelMonth(e.target.value)} className={controlCls}>
                {THAI_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.value} — {m.label}</option>)}
              </select>
              <select id="mrr-year" value={selYear} onChange={(e) => setSelYear(e.target.value)} className="h-7 w-24 shrink-0 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-mono">
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          ) : (
            <>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={labelCls}>ตั้งแต่</label>
                <AS400DatePicker
                  value={dateFrom}
                  onChange={setDateFrom}
                  className="flex-1 min-w-0"
                  inputClassName="h-7 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={labelCls}>ถึง</label>
                <AS400DatePicker
                  value={dateTo}
                  onChange={setDateTo}
                  className="flex-1 min-w-0"
                  inputClassName="h-7 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100"
                />
              </div>
            </>
          )}
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label htmlFor="mrr-sel" className={labelCls}>ประเภท</label>
            <select id="mrr-sel" value={selectOpt} onChange={(e) => setSelectOpt(e.target.value)} className={controlCls}>
              {selectOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label htmlFor="mrr-rtype" className={labelCls}>ประเภทรายงาน</label>
            <select id="mrr-rtype" value={reportType} onChange={(e) => setReportType(e.target.value)} className={controlCls}>
              {REPORT_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label htmlFor="mrr-search" className={labelCls}>ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input id="mrr-search" type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="เลขที่เอกสาร, ชื่อลูกค้า..." className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
          </div>
          <div className="md:col-span-2 flex items-center justify-end gap-2 min-w-0">
            <button type="button" onClick={fetchReport} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>ดึงข้อมูล (F5)</span>
            </button>
          </div>
        </div>
        {formError && (
          <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {multiSection && (
        <div className="shrink-0 px-4 py-1.5 bg-slate-100 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          {sections.map((sec) => {
            const active = activeSection?.code === sec.code
            return (
              <button
                key={sec.code}
                type="button"
                onClick={() => { setActiveSecCode(sec.code); setPage(1) }}
                className={`h-7 px-2.5 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${active ? "bg-blue-600 border-blue-600 text-white" : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"}`}
              >
                {sec.title} ({sec.items.length.toLocaleString("th-TH")})
              </button>
            )
          })}
        </div>
      )}

      <div className="shrink-0 px-4 py-1.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-5 text-[11px] text-slate-600 dark:text-slate-300">
        {summaryItems.map((s) => (
          <span key={s.label}>{s.label}: <strong className="font-mono text-slate-900 dark:text-slate-100">{s.value}</strong></span>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 px-2 text-center w-10">#</th>
                {columns.map((c) => (
                  <th key={c.key} className={`py-2 px-2.5 whitespace-nowrap ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"}`}>{c.header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={columns.length + 1} className="py-10 text-center text-slate-500 dark:text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={columns.length + 1} className="py-10 text-center text-slate-400 dark:text-slate-500">ไม่พบข้อมูลตามเงื่อนไขที่กำหนด</td></tr>
              ) : pagedItems.map((r, idx) => (
                <tr key={idx} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-100">
                  <td className="py-1.5 px-2 text-center font-mono text-slate-400 dark:text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</td>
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

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <span>หน้า <strong>{page}</strong> / {totalPages}</span>
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={displayItems.length === 0} onClick={handleExport} className="h-8 px-3 rounded border border-emerald-600 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </button>
          <button type="button" disabled={items.length === 0} onClick={() => setPrintOpen(true)} className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์รายงาน</span>
          </button>
          <button type="button" onClick={handleExit} className="h-8 px-3.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <ServiceReportPrintModal
        open={printOpen} prog={prog} title={title} companyLabel={companyLabel} branchLabel={branchLabel}
        periodLabel={periodLabel} reportType={reportType} companyHeader={companyHeader}
        columns={columns} items={displayItems} summaryItems={summaryItems}
        sections={sections} getColumnsForSection={getColumns} getSummaryForSection={getSummaryItems}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
