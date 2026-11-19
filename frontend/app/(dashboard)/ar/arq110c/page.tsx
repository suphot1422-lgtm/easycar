"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  BookOpen,
  Download,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Arq110CriteriaBar } from "./Arq110CriteriaBar"
import { Arq110DetailViews } from "./Arq110DetailViews"
import { Arq110CustomerModal, Arq110DocumentModal, Arq110FrameModal, Arq110PrintModal } from "./Arq110Modals"
import { Arq110Tables } from "./Arq110Tables"
import { buildArq110ExportData, downloadCsv } from "./exportHelpers"
import {
  Arq110AgingData,
  Arq110ChequeRow,
  Arq110CoOutstandingRow,
  Arq110CoStatementRow,
  Arq110CustomerRow,
  Arq110Filters,
  Arq110FixInfoData,
  Arq110Metadata,
  Arq110OutstandingRow,
  Arq110StatementRow,
  Arq110SummaryData,
  Arq110Tab,
  FKEY_DEFS,
  getArApiBase,
  getCurrentMonthStartDmy,
  getTodayDmy,
  NavSnapshot,
} from "./types"

function makeDefaultFilters(): Arq110Filters {
  return {
    companyCode: "99",
    branchCode: "ALL",
    deptCode: "ALL",
    docCode: "ALL",
    dateFrom: getCurrentMonthStartDmy(),
    dateTo: getTodayDmy(),
    asOfDate: getTodayDmy(),
    periodDays: 30,
    docNo: "",
    customerCode: "",
    customerName: "",
    frameNo: "",
    customerType: "ALL",
    coStatus: "ALL",
    arStatus: "ALL",
    chequeStatus: "ALL",
    keyword: "",
  }
}

export default function Arq110Page() {
  const router = useRouter()
  const [metadata, setMetadata] = useState<Arq110Metadata>({
    companies: [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [],
    departments: [],
    customer_types: [],
    doc_codes: [],
    frames: [],
  })
  const [filters, setFilters] = useState<Arq110Filters>(makeDefaultFilters)
  const [activeTab, setActiveTab] = useState<Arq110Tab | null>(null)
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  const [customers, setCustomers] = useState<Arq110CustomerRow[]>([])
  const [coOutstanding, setCoOutstanding] = useState<Arq110CoOutstandingRow[]>([])
  const [coStatement, setCoStatement] = useState<Arq110CoStatementRow[]>([])
  const [fixInfo, setFixInfo] = useState<Arq110FixInfoData | null>(null)
  const [outstanding, setOutstanding] = useState<Arq110OutstandingRow[]>([])
  const [statement, setStatement] = useState<Arq110StatementRow[]>([])
  const [summary, setSummary] = useState<Arq110SummaryData | null>(null)
  const [aging, setAging] = useState<Arq110AgingData | null>(null)
  const [cheques, setCheques] = useState<Arq110ChequeRow[]>([])
  const [summaryMeta, setSummaryMeta] = useState<Record<string, number>>({})

  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [frameModalOpen, setFrameModalOpen] = useState(false)
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [printModalOpen, setPrintModalOpen] = useState(false)

  const filtersRef = useRef(filters)
  filtersRef.current = filters
  const activeTabRef = useRef(activeTab)
  activeTabRef.current = activeTab
  const pageRef = useRef(page)
  pageRef.current = page

  useEffect(() => {
    let mounted = true
    fetch(`${getArApiBase()}/ar/arq110/metadata?company_code=99`)
      .then((r) => r.json())
      .then((d) => {
        if (mounted && d?.companies) setMetadata(d)
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  const fetchTabData = useCallback(
    async (tab: Arq110Tab, f: Arq110Filters, targetPage = 1, extra?: { direction?: "prev" | "next" }) => {
      setLoading(true)
      setFormError(null)
      setErrorField(null)
      try {
        const base = getArApiBase()
        const sp = new URLSearchParams()
        let url = ""

        if (tab === "F1") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("customer_type", f.customerType)
          if (f.keyword.trim() || f.customerCode.trim()) sp.set("search", f.keyword.trim() || f.customerCode.trim())
          url = `${base}/ar/arq110/customers?${sp}`
        } else if (tab === "F2") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("dept_code", f.deptCode)
          sp.set("status_filter", f.coStatus)
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (f.docNo.trim()) sp.set("doc_no", f.docNo.trim())
          if (f.frameNo.trim()) sp.set("frame_no", f.frameNo.trim())
          if (f.dateFrom.trim()) sp.set("date_from", f.dateFrom.trim())
          if (f.dateTo.trim()) sp.set("date_to", f.dateTo.trim())
          url = `${base}/ar/arq110/co-outstanding?${sp}`
        } else if (tab === "F3" || tab === "F4") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("dept_code", f.deptCode)
          if (tab === "F4") sp.set("by_style", "true")
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (f.docNo.trim()) sp.set("doc_no", f.docNo.trim())
          if (f.frameNo.trim()) sp.set("frame_no", f.frameNo.trim())
          if (f.dateFrom.trim()) sp.set("date_from", f.dateFrom.trim())
          if (f.dateTo.trim()) sp.set("date_to", f.dateTo.trim())
          url = `${base}/ar/arq110/co-statement?${sp}`
        } else if (tab === "F5") {
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (extra?.direction) sp.set("direction", extra.direction)
          url = `${base}/ar/arq110/fix-info?${sp}`
        } else if (tab === "F6") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("dept_code", f.deptCode)
          sp.set("doc_code", f.docCode)
          sp.set("balance_filter", f.arStatus)
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (f.docNo.trim()) sp.set("doc_no", f.docNo.trim())
          if (f.frameNo.trim()) sp.set("frame_no", f.frameNo.trim())
          if (f.dateFrom.trim()) sp.set("date_from", f.dateFrom.trim())
          if (f.dateTo.trim()) sp.set("date_to", f.dateTo.trim())
          url = `${base}/ar/arq110/outstanding?${sp}`
        } else if (tab === "F7") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("dept_code", f.deptCode)
          sp.set("doc_code", f.docCode)
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (f.docNo.trim()) sp.set("doc_no", f.docNo.trim())
          if (f.dateFrom.trim()) sp.set("date_from", f.dateFrom.trim())
          if (f.dateTo.trim()) sp.set("date_to", f.dateTo.trim())
          url = `${base}/ar/arq110/statement?${sp}`
        } else if (tab === "F8") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (extra?.direction) sp.set("direction", extra.direction)
          url = `${base}/ar/arq110/summary?${sp}`
        } else if (tab === "F9") {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("dept_code", f.deptCode)
          sp.set("period_days", String(f.periodDays || 30))
          if (f.asOfDate.trim()) sp.set("as_of_date", f.asOfDate.trim())
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          url = `${base}/ar/arq110/aging?${sp}`
        } else {
          sp.set("company_code", f.companyCode)
          sp.set("branch_code", f.branchCode)
          sp.set("dept_code", f.deptCode)
          sp.set("cheque_status", f.chequeStatus)
          if (f.customerCode.trim()) sp.set("customer_code", f.customerCode.trim())
          if (f.docNo.trim()) sp.set("doc_no", f.docNo.trim())
          if (f.dateFrom.trim()) sp.set("date_from", f.dateFrom.trim())
          if (f.dateTo.trim()) sp.set("date_to", f.dateTo.trim())
          url = `${base}/ar/arq110/cheques?${sp}`
        }

        const res = await fetch(url)
        if (!res.ok) throw new Error(`ไม่สามารถดึงข้อมูลได้ (${res.status})`)
        const data = await res.json()

        if (tab === "F1") {
          setCustomers(data.items || [])
          setSummaryMeta({ total_open_balance: data.total_open_balance || 0 })
        } else if (tab === "F2") {
          setCoOutstanding(data.items || [])
          setSummaryMeta(data.summary || {})
        } else if (tab === "F3" || tab === "F4") {
          setCoStatement(data.items || [])
          setSummaryMeta(data.summary || {})
        } else if (tab === "F5") {
          setFixInfo(data)
          if (data?.customer?.customer_code) {
            setFilters((prev) => ({
              ...prev,
              customerCode: data.customer.customer_code,
              customerName: data.customer.customer_name || "",
            }))
          }
        } else if (tab === "F6") {
          setOutstanding(data.items || [])
          setSummaryMeta(data.summary || {})
        } else if (tab === "F7") {
          setStatement(data.items || [])
          setSummaryMeta(data.summary || {})
        } else if (tab === "F8") {
          setSummary(data)
          if (data?.customer_code) {
            setFilters((prev) => ({
              ...prev,
              customerCode: data.customer_code,
              customerName: data.customer_name || "",
            }))
          }
        } else if (tab === "F9") {
          setAging(data)
        } else {
          setCheques(data.items || [])
          setSummaryMeta(data.summary || {})
        }
        setPage(targetPage)
      } catch (err) {
        setFormError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล")
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const navigateTo = useCallback(
    (targetTab: Arq110Tab, nextFilters?: Arq110Filters, pushHistory = true) => {
      const curTab = activeTabRef.current
      const curFilters = filtersRef.current
      const curPage = pageRef.current
      if (pushHistory && curTab !== null) {
        const curLabel = FKEY_DEFS.find((d) => d.key === curTab)?.shortLabel || curTab
        setNavHistory((prev) => [...prev.slice(-19), { tab: curTab, filters: { ...curFilters }, page: curPage, label: curLabel }])
      }
      const f = nextFilters || curFilters
      if (nextFilters) setFilters(nextFilters)
      setActiveTab(targetTab)
      fetchTabData(targetTab, f, 1)
    },
    [fetchTabData]
  )

  const handleBackOrExit = useCallback(() => {
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1]
      setNavHistory((h) => h.slice(0, -1))
      setFilters(prev.filters)
      setActiveTab(prev.tab)
      if (prev.tab) {
        fetchTabData(prev.tab, prev.filters, prev.page)
      }
    } else {
      router.push("/ar")
    }
  }, [navHistory, fetchTabData, router])

  const handleRefresh = useCallback(() => {
    const t = activeTabRef.current
    if (!t) {
      setFormError("กรุณาเลือกฟังก์ชันการสอบถาม (F1 – F11) ก่อนค้นหาหรือรีเฟรชข้อมูล")
      return
    }
    fetchTabData(t, filtersRef.current, 1)
  }, [fetchTabData])

  const handleDrillCustomer = useCallback(
    (code: string, name: string, target: Arq110Tab) => {
      const next: Arq110Filters = {
        ...filtersRef.current,
        customerCode: code,
        customerName: name,
        docNo: "",
        dateFrom: target === "F6" || target === "F7" ? "" : filtersRef.current.dateFrom,
        dateTo: target === "F6" || target === "F7" ? "" : filtersRef.current.dateTo,
      }
      navigateTo(target, next, true)
    },
    [navigateTo]
  )

  const handleDrillOrder = useCallback(
    (orderNo: string, customerCode: string, customerName: string, frameNo?: string) => {
      const next: Arq110Filters = {
        ...filtersRef.current,
        customerCode,
        customerName,
        docNo: orderNo,
        frameNo: frameNo || "",
        dateFrom: "",
        dateTo: "",
      }
      navigateTo("F3", next, true)
    },
    [navigateTo]
  )

  const handleDrillDocument = useCallback(
    (docNo: string, docCode: string, customerCode: string, customerName: string) => {
      const next: Arq110Filters = {
        ...filtersRef.current,
        customerCode,
        customerName,
        docCode,
        docNo,
        dateFrom: "",
        dateTo: "",
      }
      navigateTo("F7", next, true)
    },
    [navigateTo]
  )

  const lastLiveQueryRef = useRef("")

  // Instant Live Filter (1st character / dropdown change, 180ms debounce)
  useEffect(() => {
    const key = [
      activeTab || "",
      filters.companyCode,
      filters.branchCode,
      filters.deptCode,
      filters.docCode,
      filters.dateFrom,
      filters.dateTo,
      filters.asOfDate,
      filters.periodDays,
      filters.customerCode,
      filters.frameNo,
      filters.docNo,
      filters.keyword,
      filters.coStatus,
      filters.arStatus,
      filters.chequeStatus,
    ].join("|")
    if (!activeTab) {
      lastLiveQueryRef.current = key
      return
    }
    if (key === lastLiveQueryRef.current) return
    const timer = setTimeout(() => {
      lastLiveQueryRef.current = key
      fetchTabData(activeTab, filtersRef.current, 1)
    }, 180)
    return () => clearTimeout(timer)
  }, [
    activeTab,
    filters.companyCode,
    filters.branchCode,
    filters.deptCode,
    filters.docCode,
    filters.dateFrom,
    filters.dateTo,
    filters.asOfDate,
    filters.periodDays,
    filters.customerCode,
    filters.frameNo,
    filters.docNo,
    filters.keyword,
    filters.coStatus,
    filters.arStatus,
    filters.chequeStatus,
    fetchTabData,
  ])

  // Keyboard shortcuts F1–F12
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (customerModalOpen || frameModalOpen || docModalOpen || printModalOpen) {
        if (e.key === "Escape") {
          setCustomerModalOpen(false)
          setFrameModalOpen(false)
          setDocModalOpen(false)
          setPrintModalOpen(false)
        }
        return
      }
      if (e.key === "F1") {
        e.preventDefault()
        setCustomerModalOpen(true)
        return
      }
      const fMap: Record<string, Arq110Tab> = {
        F2: "F2", F3: "F3", F4: "F4",
        F6: "F6", F7: "F7", F8: "F8", F9: "F9", F11: "F11",
      }
      if (fMap[e.key]) {
        e.preventDefault()
        navigateTo(fMap[e.key], undefined, activeTabRef.current !== null && activeTabRef.current !== fMap[e.key])
      } else if (e.key === "F10") {
        e.preventDefault()
        handleRefresh()
      } else if (e.key === "F12") {
        e.preventDefault()
        handleBackOrExit()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [customerModalOpen, frameModalOpen, printModalOpen, navigateTo, handleRefresh, handleBackOrExit])

  const companyLabel = useMemo(() => {
    if (filters.companyCode === "ALL") return "ทุกบริษัท"
    const found = metadata.companies.find((c) => c.code === filters.companyCode)
    return found ? `${found.code} ${found.name}` : filters.companyCode
  }, [metadata.companies, filters.companyCode])

  const branchLabel = useMemo(() => {
    if (filters.branchCode === "ALL") return "ทุกสาขา"
    const found = metadata.branches.find((b) => b.code === filters.branchCode)
    return found ? `${found.code} ${found.name}` : filters.branchCode
  }, [metadata.branches, filters.branchCode])

  const activeDef = FKEY_DEFS.find((d) => d.key === activeTab) || null
  const prevSnap = navHistory.length > 0 ? navHistory[navHistory.length - 1] : null

  const exportData = useMemo(
    () =>
      buildArq110ExportData({
        activeTab,
        customers,
        coOutstanding,
        coStatement,
        fixInfo,
        outstanding,
        statement,
        summary,
        aging,
        cheques,
        summaryMeta,
      }),
    [activeTab, customers, coOutstanding, coStatement, fixInfo, outstanding, statement, summary, aging, cheques, summaryMeta]
  )

  const contextSummaryLine = `บริษัท: ${companyLabel} · สาขา: ${branchLabel}${
    filters.customerCode ? ` · ลูกหนี้: ${filters.customerCode} ${filters.customerName}` : ""
  }${filters.dateFrom || filters.dateTo ? ` · ช่วงวันที่: ${filters.dateFrom || "-"} ถึง ${filters.dateTo || "-"}` : " · ทุกช่วงวันที่"}`

  const handleExportExcel = () => {
    if (!activeTab) {
      setFormError("กรุณาเลือกฟังก์ชันการสอบถามก่อนส่งออกข้อมูล")
      return
    }
    downloadCsv(`สอบถามข้อมูลลูกหนี้_${activeDef?.shortLabel || activeTab}.csv`, exportData)
  }

  const handleOpenPrint = () => {
    if (!activeTab) {
      setFormError("กรุณาเลือกฟังก์ชันการสอบถามก่อนพิมพ์เอกสาร")
      return
    }
    setPrintModalOpen(true)
  }

  return (
    <div className="h-full flex flex-col gap-2 p-2.5 overflow-hidden bg-slate-50/70 dark:bg-slate-950">
      {/* Top Card: Title + Utility Buttons + F1–F11 Ribbon (modeled on GLQ110 reference) */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shrink-0 shadow-xs space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                สอบถามข้อมูลระบบลูกหนี้การค้า
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleRefresh}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรชข้อมูล (F10)
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก Excel
            </button>
            <button
              type="button"
              onClick={handleOpenPrint}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์
            </button>
            <button
              type="button"
              onClick={handleBackOrExit}
              className={`h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                prevSnap
                  ? "bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
                  : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {prevSnap ? `ย้อนกลับ ${prevSnap.label} (F12)` : "ออก (F12)"}
            </button>
          </div>
        </div>

        {/* F2–F11 Single-Row Compact Pill Ribbon */}
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5">
          {FKEY_DEFS.map((def) => {
            const isActive = activeTab === def.key
            return (
              <button
                key={def.key}
                type="button"
                onClick={() => navigateTo(def.key, undefined, activeTab !== null && activeTab !== def.key)}
                title={def.desc}
                className={`h-7 px-2 rounded-md border text-left flex items-center gap-1.5 transition-all ${
                  isActive
                    ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-400/50 shadow-xs"
                    : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span
                  className={`px-1 py-0.5 rounded text-[10px] font-bold shrink-0 leading-none ${
                    isActive
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {def.key}
                </span>
                <span className="text-[11px] font-semibold truncate">{def.shortLabel}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Criteria Bar */}
      <Arq110CriteriaBar
        activeTab={activeTab}
        metadata={metadata}
        filters={filters}
        onChange={(patch) => {
          setFormError(null)
          setErrorField(null)
          setFilters((prev) => ({ ...prev, ...patch }))
        }}
        onSearch={() => {
          if (activeTab) {
            fetchTabData(activeTab, filtersRef.current, 1)
          } else {
            navigateTo("F1", filtersRef.current, false)
          }
        }}
        onOpenCustomerModal={() => setCustomerModalOpen(true)}
        onOpenFrameModal={() => setFrameModalOpen(true)}
        onOpenDocModal={() => setDocModalOpen(true)}
        onShowAllDates={() => {
          const next = { ...filtersRef.current, dateFrom: "", dateTo: "" }
          setFilters(next)
          if (activeTab) fetchTabData(activeTab, next, 1)
        }}
        onResetCurrentMonth={() => {
          const next = { ...filtersRef.current, dateFrom: getCurrentMonthStartDmy(), dateTo: getTodayDmy() }
          setFilters(next)
          if (activeTab) fetchTabData(activeTab, next, 1)
        }}
        formError={formError}
        errorField={errorField}
      />

      {/* Main Panel: Dark Context Strip + Content */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-xs">
        <div className="px-3.5 py-1.5 bg-slate-900 text-white flex items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            <span>
              <span className="text-emerald-300 font-semibold">บริษัท:</span> {companyLabel}
            </span>
            <span>
              <span className="text-slate-400 font-semibold">สาขา:</span> {branchLabel}
            </span>
            {filters.customerCode && (
              <span className="truncate max-w-[300px]">
                <span className="text-amber-300 font-semibold">ลูกหนี้:</span> {filters.customerCode}{" "}
                {filters.customerName}
              </span>
            )}
            <span className="text-slate-300">
              {filters.dateFrom || filters.dateTo
                ? `ช่วงวันที่: ${filters.dateFrom || "-"} – ${filters.dateTo || "-"}`
                : "ทุกช่วงวันที่"}
            </span>
          </div>
          <div className="shrink-0 font-semibold text-emerald-300">
            {activeDef ? `${activeDef.key} : ${activeDef.label}` : "ยังไม่ได้เลือกฟังก์ชันการสอบถาม (กรุณากด F2 – F11)"}
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
            <span className="text-xs font-medium">กำลังโหลดข้อมูล...</span>
          </div>
        ) : activeTab === null ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 text-slate-500">
            <Layers className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
            <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
              กรุณากดเลือกฟังก์ชันการสอบถาม (F2 – F11) เพื่อแสดงข้อมูล
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              สามารถระบุเงื่อนไขด้านบนแล้วเลือกฟังก์ชันที่ต้องการ เช่น ใบสั่งขายค้างส่ง (F2), หนี้คงค้างรายเอกสาร (F6),
              สเตทเมนท์ลูกหนี้ (F7), สรุปยอดลูกหนี้ (F8), วิเคราะห์อายุหนี้ (F9) หรือเช็คครบกำหนด (F11)
            </p>
          </div>
        ) : activeTab === "F5" || activeTab === "F8" || activeTab === "F9" ? (
          <Arq110DetailViews
            activeTab={activeTab}
            fixInfo={fixInfo}
            summary={summary}
            aging={aging}
            onNavigateFix={(dir) => fetchTabData("F5", filtersRef.current, 1, { direction: dir })}
            onNavigateSummary={(dir) => fetchTabData("F8", filtersRef.current, 1, { direction: dir })}
            onDrillCustomer={handleDrillCustomer}
          />
        ) : (
          <Arq110Tables
            activeTab={activeTab}
            page={page}
            onPageChange={setPage}
            customers={customers}
            coOutstanding={coOutstanding}
            coStatement={coStatement}
            outstanding={outstanding}
            statement={statement}
            cheques={cheques}
            summaryMeta={summaryMeta}
            onDrillCustomer={handleDrillCustomer}
            onDrillOrder={handleDrillOrder}
            onDrillDocument={handleDrillDocument}
          />
        )}
      </div>

      {/* Modals */}
      <Arq110CustomerModal
        open={customerModalOpen}
        companyCode={filters.companyCode}
        branchCode={filters.branchCode}
        onClose={() => setCustomerModalOpen(false)}
        onSelect={(code, name) => {
          const next = { ...filtersRef.current, customerCode: code, customerName: name }
          setFilters(next)
          if (activeTab) fetchTabData(activeTab, next, 1)
        }}
      />
      <Arq110FrameModal
        open={frameModalOpen}
        onClose={() => setFrameModalOpen(false)}
        onSelect={(frameNo) => {
          const next = { ...filtersRef.current, frameNo }
          setFilters(next)
          if (activeTab) fetchTabData(activeTab, next, 1)
        }}
      />
      <Arq110DocumentModal
        open={docModalOpen}
        companyCode={filters.companyCode}
        branchCode={filters.branchCode}
        customerCode={filters.customerCode}
        onClose={() => setDocModalOpen(false)}
        onSelect={(docNo, customerCode, customerName) => {
          const next = {
            ...filtersRef.current,
            docNo,
            customerCode: filtersRef.current.customerCode || customerCode,
            customerName: filtersRef.current.customerName || customerName,
          }
          setFilters(next)
          if (activeTab) fetchTabData(activeTab, next, 1)
        }}
      />
      <Arq110PrintModal
        open={printModalOpen}
        activeTab={activeTab}
        companyLabel={companyLabel}
        contextLine={contextSummaryLine}
        headers={exportData.headers}
        rows={exportData.rows}
        footerText={exportData.footerText}
        onClose={() => setPrintModalOpen(false)}
      />
    </div>
  )
}
