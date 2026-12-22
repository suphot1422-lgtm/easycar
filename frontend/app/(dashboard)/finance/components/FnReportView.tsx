"use client"

import { Fragment, useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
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
  AlertCircle,
  Info,
  FileText,
  X,
} from "lucide-react"
import { cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AccountDrillDownModal } from "./AccountDrillDownModal"
import { OrgLookupModal, OrgLookupItem } from "./OrgLookupModal"
import {
  FnReportColumn,
  FnHeaderGroup,
  FnSortTab,
  FnReportTypeOption,
  FnCompanyOption,
  FnReportCatalogItem,
  FnReportViewProps,
  formatAccountingNumber,
  formatAccountingPercent,
} from "./FnReportView.types"

export type {
  FnReportColumn,
  FnHeaderGroup,
  FnSortTab,
  FnReportTypeOption,
  FnReportViewProps,
}

const DEFAULT_PAGE_SIZE = 25

export function FnReportView({
  programTitle,
  programSubtitle,
  endpoint,
  columns: staticColumns = [],
  headerGroups: staticHeaderGroups,
  resolveColumns,
  sortTabs = [],
  defaultSortTab = "",
  showPeriodSelector = false,
  showReportSelector = true,
  showCompanySelector = true,
  showLangSelector = true,
  showPrefixSelector = true,
  reportTypeOptions,
  defaultReportType = "",
  amountKey = "cur_month_amount",
  sortKey = "line_no",
  disablePagination = true,
  widePrint = false,
}: FnReportViewProps) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [activeTab, setActiveTab] = useState(defaultSortTab || (sortTabs[0]?.id ?? ""))
  const [period, setPeriod] = useState<number>(1)
  const [reportCode, setReportCode] = useState<string>("")
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [lang, setLang] = useState<string>("1")
  const [reportType, setReportType] = useState<string>(defaultReportType)
  const [prefixCode, setPrefixCode] = useState<string>("")
  const [prefixName, setPrefixName] = useState<string>("")
  const [companies, setCompanies] = useState<FnCompanyOption[]>([])
  const [catalog, setCatalog] = useState<FnReportCatalogItem[]>([])
  const [colHeaders, setColHeaders] = useState<string[]>([])
  const [metaInfo, setMetaInfo] = useState<{
    companyNameTh?: string
    companyNameEn?: string
    startDate?: string
    endDate?: string
  }>({})
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const [orgModalOpen, setOrgModalOpen] = useState(false)
  const printableAreaRef = useRef<HTMLDivElement>(null)

  const [drillDownOpen, setDrillDownOpen] = useState(false)
  const [drillDownAccCode, setDrillDownAccCode] = useState("")
  const [drillDownAccName, setDrillDownAccName] = useState("")

  // Load companies dynamically
  useEffect(() => {
    const loadCompanies = async () => {
      if (showCompanySelector) {
        try {
          const res = await fetch("/api/v1/finance/companies")
          if (res.ok) {
            const raw = await res.json()
            const list = Array.isArray(raw) ? raw : raw.items || raw.companies || []
            const mapped: FnCompanyOption[] = list.map((c: any) => ({
              code: String(c.code ?? c.company_code ?? "").trim(),
              name: String(c.name ?? c.name_th ?? c.company_name ?? "").trim(),
              is_default: Boolean(c.is_default),
            })).filter((c: FnCompanyOption) => c.code !== "")
            if (mapped.length > 0) {
              setCompanies(mapped)
              const def = mapped.find((c) => c.is_default || c.code === "99") || mapped[0]
              if (def?.code) setCompanyCode(def.code)
            }
          }
        } catch {
          // Keep default fallback
        }
      }
    }
    loadCompanies()
  }, [showCompanySelector])

  // Load selected report catalog from FNM210C (GSKRB1 where RNDRB1='Y') per selected company & screen layout
  useEffect(() => {
    const loadCatalog = async () => {
      if (!showReportSelector) return
      try {
        const params = new URLSearchParams({ selected_only: "true" })
        if (showCompanySelector && companyCode.trim()) {
          params.set("company_code", companyCode.trim())
        }
        const layoutMatch = endpoint.match(/[?&]layout=([^&]+)/)
        if (layoutMatch && layoutMatch[1]) {
          params.set("layout", decodeURIComponent(layoutMatch[1]))
        }
        const res = await fetch(`/api/v1/finance/reports/catalog?${params.toString()}`)
        if (res.ok) {
          const raw = await res.json()
          const list: FnReportCatalogItem[] = Array.isArray(raw) ? raw : raw.items || []
          setCatalog(list)
          setReportCode((prev) => (prev && list.some((c) => c.report_code === prev) ? prev : ""))
        }
      } catch {
        // Keep empty catalog
      }
    }
    loadCatalog()
  }, [showReportSelector, showCompanySelector, companyCode, endpoint])
  const fetchData = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    setEmptyNotice(null)
    try {
      const params = new URLSearchParams()
      params.set("limit", "1000")
      if (showPeriodSelector && period) {
        params.set("period", String(period))
      }
      if (showReportSelector && reportCode.trim()) {
        params.set("report_code", reportCode.trim())
      }
      if (showCompanySelector && companyCode.trim()) {
        params.set("company_code", companyCode.trim())
      }
      if (showLangSelector) {
        params.set("lang", lang)
      }
      if (reportTypeOptions && reportType.trim()) {
        params.set("report_type", reportType.trim())
      }
      if (showPrefixSelector && prefixCode.trim()) {
        params.set("prefix_code", prefixCode.trim())
      }
      if (activeTab) {
        params.set("mode", activeTab)
        params.set("sort_by", activeTab)
      }
      const sep = endpoint.includes("?") ? "&" : "?"
      const res = await fetch(`${endpoint}${sep}${params.toString()}`)
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.detail || errJson?.message || "ไม่สามารถโหลดข้อมูลรายงานได้ กรุณาลองใหม่อีกครั้ง")
      }
      const json = await res.json()
      const items = json.items || json.lines || json.reports || json.allocations || []
      setData(items)
      setColHeaders(Array.isArray(json.col_headers) ? json.col_headers : [])
      setMetaInfo({
        companyNameTh: json.company_name_th || json.company_name,
        companyNameEn: json.company_name_en,
        startDate: json.start_date,
        endDate: json.end_date,
      })
      if ((json.is_empty || items.length === 0) && json.message) {
        setEmptyNotice(json.message)
      }
    } catch (err: unknown) {
      setData([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูลรายงาน")
    } finally {
      setLoading(false)
    }
  }, [
    endpoint,
    period,
    reportCode,
    companyCode,
    lang,
    reportType,
    prefixCode,
    activeTab,
    showPeriodSelector,
    showReportSelector,
    showCompanySelector,
    showLangSelector,
    showPrefixSelector,
    reportTypeOptions,
  ])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const resolvedLayout = useMemo(() => {
    if (resolveColumns) {
      return resolveColumns(reportType, colHeaders)
    }
    return { columns: staticColumns, headerGroups: staticHeaderGroups }
  }, [resolveColumns, reportType, colHeaders, staticColumns, staticHeaderGroups])

  const activeColumns = resolvedLayout.columns
  const activeHeaderGroups = resolvedLayout.headerGroups

  const handleRowDrillDown = useCallback((item: any) => {
    if (!item) return
    const code =
      item.account_code ||
      item.start_acc ||
      (item.acc_grp ? `${item.acc_grp}-${item.acc_subgrp || ""}` : "")
    if (code && code !== "-") {
      setDrillDownAccCode(code)
      setDrillDownAccName(item.desc_th || item.account_name || item.desc_en || "")
      setDrillDownOpen(true)
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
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
      const q = search.toLowerCase().trim()
      result = result.filter((item) =>
        Object.values(item).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      )
    }

    result.sort((a, b) => {
      if (sortKey === "line_no") {
        const repA = String(a.report_code || "")
        const repB = String(b.report_code || "")
        if (repA !== repB) return repA.localeCompare(repB)
        const orgA = String(a.org_code || "")
        const orgB = String(b.org_code || "")
        if (orgA !== orgB) return orgA.localeCompare(orgB)
        return (Number(a.line_no) || 0) - (Number(b.line_no) || 0)
      }
      const valA = String(a[sortKey] ?? a.account_code ?? a.line_no ?? "")
      const valB = String(b[sortKey] ?? b.account_code ?? b.line_no ?? "")
      return as400SortCompare(valA, valB)
    })

    return result
  }, [data, search, sortKey])

  useEffect(() => {
    setPage(1)
    setSelectedRow(null)
  }, [search, activeTab, period, reportCode, reportType, prefixCode, companyCode])

  const totalPages = disablePagination ? 1 : Math.max(1, Math.ceil(filteredData.length / DEFAULT_PAGE_SIZE))
  const visibleData = useMemo(() => {
    if (disablePagination) return filteredData
    const start = (page - 1) * DEFAULT_PAGE_SIZE
    return filteredData.slice(start, start + DEFAULT_PAGE_SIZE)
  }, [filteredData, page, disablePagination])

  useEffect(() => {
    const handleEnterKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && selectedRow !== null && visibleData[selectedRow]) {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag === "INPUT" || tag === "SELECT" || tag === "BUTTON") return
        e.preventDefault()
        handleRowDrillDown(visibleData[selectedRow])
      }
    }
    window.addEventListener("keydown", handleEnterKey)
    return () => window.removeEventListener("keydown", handleEnterKey)
  }, [selectedRow, visibleData, handleRowDrillDown])

  const getDescriptionText = useCallback(
    (item: any): string => {
      const th = String(item.desc_th ?? item.account_name ?? "").trim()
      const en = String(item.desc_en ?? "").trim()
      if (lang === "2") return en || th
      if (lang === "3") {
        if (th && en && th !== en) return `${th} / ${en}`
        return th || en
      }
      return th || en
    },
    [lang]
  )

  const handleExportExcel = () => {
    if (filteredData.length === 0) return
    const compLabel = companies.find((c) => c.code === companyCode)?.name || companyCode
    exportReportToExcel({
      reportCode: "รายงานการเงิน",
      reportTitle: programTitle,
      params: {
        บริษัท: `${companyCode} — ${compLabel}`,
        ...(showReportSelector ? { รายงาน: reportCode || "ทั้งหมด" } : {}),
        ...(showPrefixSelector && prefixCode ? { หน่วยงาน: prefixCode } : {}),
        ...(metaInfo.startDate && metaInfo.endDate
          ? { ช่วงวันที่: `${metaInfo.startDate} ถึง ${metaInfo.endDate}` }
          : {}),
      },
      headers: activeColumns.map((c) => c.header),
      rows: filteredData.map((item) => {
        const valFlag = String(item.val_flag ?? "").trim().toUpperCase()
        const isHdr = item.is_header === true || valFlag === "0" || valFlag === "H"
        return activeColumns.map((col) => {
          if (col.key === "account_name") return getDescriptionText(item)
          const val = item[col.key]
          if (isHdr && (col.format === "currency" || col.format === "number" || col.format === "percent")) {
            return ""
          }
          if (col.format === "currency" || col.format === "number" || col.format === "percent") {
            return Number(val) || 0
          }
          if (col.format === "ref") {
            return !val || Number(val) === 0 ? "" : String(val)
          }
          return val !== null && val !== undefined ? String(val) : ""
        })
      }),
    })
  }
  const renderCellContent = (item: any, col: FnReportColumn) => {
    const valFlag = String(item.val_flag ?? "").trim().toUpperCase()
    const isHdr = item.is_header === true || valFlag === "0" || valFlag === "H"

    if (col.key === "account_name") {
      const desc = getDescriptionText(item)
      const indentLevel = Math.max(1, Math.min(5, Number(item.print_indent || 1)))
      return (
        <div style={{ paddingLeft: `${(indentLevel - 1) * 16}px` }} className="leading-snug">
          {desc || "-"}
        </div>
      )
    }

    const val = item[col.key]
    if (col.format === "ref") {
      const n = Number(val)
      return !val || isNaN(n) || n === 0 ? "" : String(n)
    }

    if (isHdr && (col.format === "currency" || col.format === "number" || col.format === "percent")) {
      return ""
    }

    if (val === undefined || val === null || val === "") {
      return col.format === "currency" || col.format === "percent" ? "0.00" : "-"
    }

    if (col.format === "currency" || col.format === "number") {
      const num = Number(val) || 0
      const isNeg = num < 0
      return (
        <span className={cn("tabular-nums", isNeg && "text-rose-700 dark:text-rose-400 font-semibold")}>
          {formatAccountingNumber(num)}
        </span>
      )
    }

    if (col.format === "percent") {
      const num = Number(val) || 0
      const isNeg = num < 0
      return (
        <span
          className={cn(
            "tabular-nums",
            isNeg ? "text-rose-700 dark:text-rose-400 font-semibold" : "text-slate-700 dark:text-slate-300"
          )}
        >
          {formatAccountingPercent(num)}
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

  const activeCompanyName =
    metaInfo.companyNameTh ||
    companies.find((c) => c.code === companyCode)?.name ||
    companyCode

  const selectedCatalogItem = catalog.find((c) => c.report_code === reportCode)
  const activeReportLabel = selectedCatalogItem
    ? `${selectedCatalogItem.report_code} — ${lang === "2" ? selectedCatalogItem.name_en || selectedCatalogItem.name_th : selectedCatalogItem.name_th}`
    : "ทั้งหมด"

  const renderTableHeader = () => {
    if (!activeHeaderGroups || activeHeaderGroups.length === 0) {
      return (
        <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
          {activeColumns.map((col, idx) => (
            <TableHead
              key={idx}
              className={cn(
                "text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 px-2 border-l border-slate-200/80 dark:border-slate-700 first:border-l-0 whitespace-nowrap",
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
      )
    }

    // Build 2-row grouped header: groups with label === "" and colSpan === 1 use rowSpan=2
    let colCursor = 0
    const row1Cells: React.ReactNode[] = []
    const row2Cols: FnReportColumn[] = []

    activeHeaderGroups.forEach((grp, gIdx) => {
      if (!grp.label && grp.colSpan >= 1) {
        for (let k = 0; k < grp.colSpan; k++) {
          const col = activeColumns[colCursor + k]
          if (col) {
            row1Cells.push(
              <TableHead
                key={`g-${gIdx}-${k}`}
                rowSpan={2}
                className={cn(
                  "text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 px-2 border-l border-slate-200/80 dark:border-slate-700 first:border-l-0 align-middle whitespace-nowrap",
                  col.align === "center" && "text-center",
                  col.align === "right" && "text-right",
                  col.className
                )}
                style={{ width: col.width }}
              >
                {col.header}
              </TableHead>
            )
          }
        }
      } else {
        row1Cells.push(
          <TableHead
            key={`g-${gIdx}`}
            colSpan={grp.colSpan}
            className={cn(
              "text-[11px] font-bold text-slate-800 dark:text-slate-100 py-1 px-2 border-l border-b border-slate-300 dark:border-slate-600 bg-slate-200/60 dark:bg-slate-800 whitespace-nowrap",
              grp.align === "right" ? "text-right" : grp.align === "left" ? "text-left" : "text-center"
            )}
          >
            {grp.label}
          </TableHead>
        )
        for (let k = 0; k < grp.colSpan; k++) {
          const col = activeColumns[colCursor + k]
          if (col) row2Cols.push(col)
        }
      }
      colCursor += grp.colSpan
    })

    return (
      <>
        <TableRow className="h-7 border-b border-slate-200 dark:border-slate-700">{row1Cells}</TableRow>
        <TableRow className="h-7 border-b border-slate-300 dark:border-slate-600">
          {row2Cols.map((col, idx) => (
            <TableHead
              key={`r2-${idx}`}
              className={cn(
                "text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 px-2 border-l border-slate-200/80 dark:border-slate-700 whitespace-nowrap",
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
      </>
    )
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50/50 dark:bg-slate-950 rounded-md border border-slate-200 dark:border-slate-800">
      {/* Zero-Action Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
              {programTitle}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {programSubtitle || `${activeCompanyName}${metaInfo.startDate && metaInfo.endDate ? ` • ช่วงวันที่ ${metaInfo.startDate} ถึง ${metaInfo.endDate}` : ""}`}
            </p>
          </div>
        </div>
      </div>
      {/* Inline Horizontal h-7 Parameter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3.5 py-2 shrink-0 space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          {showCompanySelector && (
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                บริษัท
              </label>
              <select
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
              >
                {companies.length === 0 ? (
                  <option value="99">99 — บริษัทหลัก</option>
                ) : (
                  companies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {showReportSelector && (
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                รหัสรายงาน
              </label>
              <select
                value={reportCode}
                onChange={(e) => setReportCode(e.target.value)}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="">ทั้งหมด</option>
                {catalog.map((r) => (
                  <option key={r.report_code} value={r.report_code}>
                    {r.report_code} — {lang === "2" ? r.name_en || r.name_th : r.name_th}
                  </option>
                ))}
              </select>
            </div>
          )}

          {showLangSelector && (
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                ภาษาพิมพ์
              </label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
              >
                <option value="1">1 — ไทย</option>
                <option value="2">2 — อังกฤษ</option>
                <option value="3">3 — ทั้งสองภาษา</option>
              </select>
            </div>
          )}

          {reportTypeOptions && reportTypeOptions.length > 0 && (
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                ประเภท
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
              >
                {reportTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {showPeriodSelector && (
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                งวด
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(Number(e.target.value))}
                className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-mono font-semibold"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    งวดที่ {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {showPrefixSelector && (
            <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                หน่วยงาน
              </label>
              <Input
                value={prefixCode}
                onChange={(e) => {
                  setPrefixCode(e.target.value)
                  setPrefixName("")
                }}
                placeholder="ทั้งหมด"
                title={prefixName || "ระบุรหัสหน่วยงานหรือกดค้นหา"}
                className="h-7 flex-1 min-w-0 text-xs font-mono px-2"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => setOrgModalOpen(true)}
                className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                title="ค้นหาหน่วยงาน"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
              {prefixCode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPrefixCode("")
                    setPrefixName("")
                  }}
                  className="h-7 px-1.5 text-xs shrink-0"
                  title="ล้างหน่วยงาน"
                >
                  <X className="w-3 h-3" />
                </Button>
              )}
            </div>
          )}

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหา
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="กรองรายการ..."
                className="h-7 pl-7 pr-2 text-xs bg-slate-50/60 dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        {sortTabs.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto pt-1 border-t border-slate-100 dark:border-slate-800">
            {sortTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors",
                  activeTab === tab.id
                    ? "bg-rose-50 text-rose-700 border border-rose-200 font-semibold"
                    : "text-slate-600 hover:bg-slate-100"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!errorMsg && emptyNotice && (
          <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-medium flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{emptyNotice}</span>
          </div>
        )}
      </div>
      {/* Main Table Area (Internal Scroll Only) */}
      <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900 p-2">
        <div
          id="fn-report-printable-area"
          ref={printableAreaRef}
          className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <style>{`
            .fn-print-header { display: none; }
            @media print {
              ${widePrint ? "@page { size: A4 landscape; margin: 6mm 8mm; }" : "@page { size: A4 portrait; margin: 8mm 10mm; }"}
              .fn-print-header { display: block !important; margin-bottom: 8px; border-bottom: 1.5px solid #1e293b; padding-bottom: 6px; }
            }
          `}</style>
          <div className="fn-print-header">
            <div className="text-sm font-bold text-slate-900">{activeCompanyName}</div>
            <div className="text-xs font-bold text-slate-800">{programTitle}</div>
            <div className="text-[11px] text-slate-600">
              รายงาน: {activeReportLabel}
              {prefixCode ? ` • หน่วยงาน: ${prefixCode}` : ""}
              {metaInfo.startDate && metaInfo.endDate
                ? ` • งวดวันที่: ${metaInfo.startDate} ถึง ${metaInfo.endDate}`
                : ""}
            </div>
          </div>

          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              {renderTableHeader()}
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={Math.max(1, activeColumns.length)}
                    className="h-44 text-center text-xs text-slate-400"
                  >
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลรายงาน...
                  </TableCell>
                </TableRow>
              ) : visibleData.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={Math.max(1, activeColumns.length)}
                    className="h-36 text-center text-xs text-slate-400"
                  >
                    ไม่พบรายการข้อมูลตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                visibleData.map((item, rowIdx) => {
                  const isSelected = selectedRow === rowIdx
                  const valFlag = String(item.val_flag ?? "").trim().toUpperCase()
                  const isHeader = item.is_header === true || valFlag === "0" || valFlag === "H"
                  const isSummary = item.is_summary === true
                  const underline = String(item.underline_flag ?? "").trim()
                  const prevItem = rowIdx > 0 ? visibleData[rowIdx - 1] : null
                  const showSectionBanner =
                    item.report_code &&
                    (!prevItem ||
                      prevItem.report_code !== item.report_code ||
                      prevItem.org_code !== item.org_code)

                  const sectionTitle =
                    lang === "2"
                      ? item.report_name_en || item.report_name_th || item.report_code
                      : item.report_name_th || item.report_name_en || item.report_code

                  return (
                    <Fragment key={`frag-${item.report_code || ""}-${item.org_code || ""}-${item.line_no || rowIdx}-${rowIdx}`}>
                      {showSectionBanner && (
                        <TableRow
                          className="bg-slate-100/90 dark:bg-slate-800/80 border-y border-slate-200 dark:border-slate-700"
                        >
                          <TableCell
                            colSpan={activeColumns.length}
                            className="py-1 px-2.5 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                          >
                            รายงาน {item.report_code}: {sectionTitle}
                            {item.org_code ? ` (หน่วยงาน: ${String(item.org_code).trim()})` : ""}
                          </TableCell>
                        </TableRow>
                      )}
                      <TableRow
                        onClick={() => setSelectedRow(rowIdx)}
                        onDoubleClick={() => handleRowDrillDown(item)}
                        className={cn(
                          "h-7 cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800 text-xs divide-x divide-slate-100 dark:divide-slate-800",
                          isHeader && "bg-slate-50/80 dark:bg-slate-900 font-bold text-slate-900 dark:text-slate-100",
                          isSummary && "bg-rose-50/40 font-bold text-slate-900 border-y border-rose-200",
                          !isHeader && !isSummary && isSelected && "bg-amber-50 dark:bg-amber-950/30 font-medium",
                          !isHeader && !isSummary && !isSelected && "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        )}
                      >
                        {activeColumns.map((col, colIdx) => {
                          const isNumericCol =
                            col.format === "currency" || col.format === "number" || col.format === "percent"
                          return (
                            <TableCell
                              key={colIdx}
                              className={cn(
                                "py-1 px-2",
                                col.align === "center" && "text-center",
                                col.align === "right" && "text-right font-mono",
                                col.key === "line_no" && "font-mono text-slate-500",
                                col.key === "account_code" && "font-mono font-semibold text-rose-700",
                                isNumericCol && underline === "1" && "!border-b !border-slate-800 dark:!border-slate-200",
                                isNumericCol &&
                                  underline === "2" &&
                                  "!border-b-[3px] !border-double !border-slate-900 dark:!border-slate-100 font-bold",
                                col.className
                              )}
                            >
                              {renderCellContent(item, col)}
                            </TableCell>
                          )
                        })}
                      </TableRow>
                    </Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0 text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={filteredData.length === 0}
            className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => printElement("fn-report-printable-area", programTitle)}
            disabled={filteredData.length === 0}
            className="h-7 px-2.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์รายงาน
          </Button>
          <span className="text-slate-600 dark:text-slate-400 px-2 font-medium">
            รวม <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{filteredData.length.toLocaleString()}</span> รายการ
          </span>
          {!disablePagination && totalPages > 1 && (
            <div className="flex items-center gap-1 pl-2 border-l border-slate-200">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-xs text-slate-500 px-1">
                {page}/{totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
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

      <AccountDrillDownModal
        isOpen={drillDownOpen}
        onClose={() => setDrillDownOpen(false)}
        accountCode={drillDownAccCode}
        accountName={drillDownAccName}
        companyCode={companyCode}
      />

      <OrgLookupModal
        open={orgModalOpen}
        onOpenChange={setOrgModalOpen}
        companyCode={companyCode}
        onSelect={(org: OrgLookupItem) => {
          setPrefixCode(org.prefix_code)
          setPrefixName(org.name_th || org.name_en || "")
        }}
      />
    </div>
  )
}
