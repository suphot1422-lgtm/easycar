"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  LogOut,
  Printer,
  RefreshCw,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { exportReportToExcel } from "@/lib/report-exporter"
import { cn } from "@/lib/utils"
import { RegReportDetailModal } from "./RegReportDetailModal"
import { RegReportFilterBar } from "./RegReportFilterBar"
import { RegReportPrintModal } from "./RegReportPrintModal"
import {
  fmtMoney,
  getFirstOfMonthDmy,
  getTodayDmy,
  RegFilterState,
  RegReportColumn,
  RegReportConfig,
  RegReportOptions,
  RegReportSection,
} from "./types"

const PAGE_SIZE = 10

interface Props {
  config: RegReportConfig
}

function renderBadge(val: string) {
  const green = val === "เคลียร์ยอด" || val === "ลูกค้าจ่าย" || val === "รอเคลียร์เงินทดรอง"
  const blue = val === "เบิกทดรอง" || val === "บริษัทจ่าย"
  const amber = val === "รับเงิน" || val === "รอเบิกเงินทดรอง"
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[10px] px-1.5 py-0 font-semibold",
        green && "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
        blue && "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
        amber && !green && !blue && "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
        !green && !blue && !amber && "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
      )}
    >
      {val}
    </Badge>
  )
}

function formatCell(col: RegReportColumn, raw: unknown, hide: boolean): React.ReactNode {
  if (hide || raw === null || raw === undefined || raw === "") {
    return ""
  }
  if (col.format === "money") {
    const num = Number(raw) || 0
    return (
      <span className={cn("font-mono", num < 0 ? "text-rose-600 dark:text-rose-400 font-bold" : "text-slate-800 dark:text-slate-200")}>
        {fmtMoney(num)}
      </span>
    )
  }
  if (col.format === "group_end_money") {
    const num = Number(raw) || 0
    return (
      <span className={cn("font-mono font-semibold", num < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-slate-100")}>
        {fmtMoney(num)}
      </span>
    )
  }
  if (col.format === "blank_zero_money") {
    const num = Number(raw) || 0
    if (num === 0) return ""
    return (
      <span className={cn("font-mono font-semibold", num < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-slate-100")}>
        {fmtMoney(num)}
      </span>
    )
  }
  if (col.format === "number") {
    return <span className="font-mono text-slate-800 dark:text-slate-200">{Number(raw).toLocaleString("th-TH")}</span>
  }
  if (col.format === "badge") {
    return renderBadge(String(raw))
  }
  if (col.format === "mono") {
    return <span className="font-mono text-slate-800 dark:text-slate-200">{String(raw)}</span>
  }
  return <span className="text-slate-800 dark:text-slate-200">{String(raw)}</span>
}

function buildDefaultFilter(config: RegReportConfig): RegFilterState {
  return {
    companyCode: config.defaultCompanyCode || "ALL",
    branchCode: "ALL",
    dateFrom: config.useDateRange ? getFirstOfMonthDmy() : "",
    dateTo: config.useDateRange ? getTodayDmy() : "",
    asOfDate: config.defaultAsOfToday ? getTodayDmy() : "",
    regType: "ALL",
    selectMode: config.modes?.[0]?.value || "1",
    search: "",
  }
}

export function RegReportShell({ config }: Props) {
  const router = useRouter()
  const { setActiveProgram, clearGuard } = useNavigationGuard()

  const [options, setOptions] = useState<RegReportOptions>({
    companies: [
      { code: "88", name: "บัญชีผู้บริหาร" },
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    ],
    branches: [],
    provinces: [],
  })

  const [filter, setFilter] = useState<RegFilterState>(() => buildDefaultFilter(config))
  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [sections, setSections] = useState<RegReportSection[]>([])
  const [activeSectionMode, setActiveSectionMode] = useState<string>("1")
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [printOpen, setPrintOpen] = useState(false)
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    setActiveProgram({ code: config.id.toUpperCase(), title: config.title })
    return () => {
      setActiveProgram(null)
    }
  }, [config.id, config.title, setActiveProgram])

  const exitToHub = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  useEffect(() => {
    fetch("/api/v1/registration/reports/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions((prev) => ({
          companies: Array.isArray(d.companies) && d.companies.length > 0 ? d.companies : prev.companies,
          branches: Array.isArray(d.branches) ? d.branches : [],
          provinces: Array.isArray(d.provinces) ? d.provinces : [],
        }))
      })
      .catch(() => {})
  }, [])

  const validateRequiredDates = useCallback((): Set<string> => {
    const missing = new Set<string>()
    if (config.requiredDateRange) {
      if (!filter.dateFrom.trim()) missing.add("dateFrom")
      if (!filter.dateTo.trim()) missing.add("dateTo")
    }
    if (config.requiredAsOfDate && !filter.asOfDate.trim()) {
      missing.add("asOfDate")
    }
    return missing
  }, [config.requiredDateRange, config.requiredAsOfDate, filter.dateFrom, filter.dateTo, filter.asOfDate])

  const fetchReport = useCallback(async () => {
    const missing = validateRequiredDates()
    if (missing.size > 0) {
      setInvalidFields(missing)
      setErrorMsg("กรุณาระบุวันที่ให้ครบถ้วนก่อนประมวลผลรายงาน")
      setItems([])
      setSections([])
      setSummary({})
      setLoading(false)
      return
    }
    setInvalidFields(new Set())
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams()
      if (config.useCompany !== false && filter.companyCode !== "ALL") {
        qs.set("company_code", filter.companyCode)
      }
      if (config.useBranch !== false && filter.branchCode !== "ALL") {
        qs.set("branch_code", filter.branchCode)
      }
      if (config.useDateRange && filter.dateFrom.trim()) qs.set("date_from", filter.dateFrom.trim())
      if (config.useDateRange && filter.dateTo.trim()) qs.set("date_to", filter.dateTo.trim())
      if (config.useAsOfDate && filter.asOfDate.trim()) qs.set("as_of_date", filter.asOfDate.trim())
      if (config.useRegType && filter.regType !== "ALL") qs.set("reg_type", filter.regType)
      if (config.modes && config.modes.length > 0) qs.set("select_mode", filter.selectMode)
      if (filter.search.trim()) qs.set("search", filter.search.trim())

      const res = await fetch(`${config.endpoint}?${qs.toString()}`)
      if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        throw new Error(errBody?.detail || "ไม่สามารถโหลดข้อมูลรายงานได้")
      }
      const data = await res.json()
      if (data.mode === "ALL" && Array.isArray(data.sections)) {
        setSections(data.sections)
        const firstMode = data.sections[0]?.mode || "1"
        setActiveSectionMode((prev) =>
          data.sections.some((sec: RegReportSection) => sec.mode === prev) ? prev : firstMode
        )
        const cur = data.sections.find((sec: RegReportSection) => sec.mode === firstMode) || data.sections[0]
        setItems(Array.isArray(cur?.items) ? cur.items : [])
        setSummary(cur?.summary || {})
      } else {
        setSections([])
        setItems(Array.isArray(data.items) ? data.items : [])
        setSummary(data.summary || {})
      }
      setSelectedIdx(0)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดรายงาน"
      setErrorMsg(msg)
      setItems([])
      setSections([])
    } finally {
      setLoading(false)
    }
  }, [config, filter, validateRequiredDates])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchReport()
    }, 180)
    return () => clearTimeout(timer)
  }, [fetchReport])

  const isAllMode = filter.selectMode === "ALL" && sections.length > 0
  const activeSection = useMemo(
    () => (isAllMode ? sections.find((sec) => sec.mode === activeSectionMode) || sections[0] : null),
    [isAllMode, sections, activeSectionMode]
  )
  const effectiveMode = activeSection ? activeSection.mode : filter.selectMode
  const displayItems = useMemo(() => (activeSection ? activeSection.items : items), [activeSection, items])
  const displaySummary = useMemo(() => (activeSection ? activeSection.summary : summary), [activeSection, summary])

  const columns = useMemo(
    () => (config.getModeColumns ? config.getModeColumns(effectiveMode) : config.getColumns(effectiveMode)),
    [config, effectiveMode]
  )
  const activeSummaryDefs = useMemo(
    () => (config.getSummaryDefs ? config.getSummaryDefs(effectiveMode) : config.summaryDefs),
    [config, effectiveMode]
  )
  const subKeySet = useMemo(
    () => new Set(config.getGroupSubtotalCols?.(effectiveMode) || []),
    [config, effectiveMode]
  )

  const totalPages = Math.max(1, Math.ceil(displayItems.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => displayItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [displayItems, page]
  )

  useEffect(() => {
    setSelectedIdx(0)
  }, [page, activeSectionMode])

  const handleFilterChange = (patch: Partial<RegFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }))
    setPage(1)
  }

  const handleResetFilters = useCallback(() => {
    setFilter(buildDefaultFilter(config))
    setInvalidFields(new Set())
    setErrorMsg(null)
    setPage(1)
  }, [config])

  const selectedCompanyName = useMemo(() => {
    if (config.companyLockedNote) return "บริษัท ระยองอีซูซุเซลส์ จำกัด (ทุกบริษัท 88 + 99)"
    if (filter.companyCode === "ALL") return "บริษัท ระยองอีซูซุเซลส์ จำกัด (ทุกบริษัท)"
    const hit = options.companies.find((c) => c.code === filter.companyCode)
    return hit ? `${hit.code} — ${hit.name}` : `บริษัท ${filter.companyCode}`
  }, [config.companyLockedNote, filter.companyCode, options.companies])

  const handleExportExcel = useCallback(() => {
    if (displayItems.length === 0) return
    const summaryObj: Record<string, string | number> = {}
    activeSummaryDefs.forEach((sdef) => {
      const val = displaySummary[sdef.key]
      if (val === undefined || val === null) return
      summaryObj[sdef.label] =
        sdef.format === "money"
          ? fmtMoney(val)
          : `${Number(val).toLocaleString("th-TH")}${sdef.unit ? ` ${sdef.unit}` : ""}`
    })

    const compObj = options.companies.find((c) => c.code === filter.companyCode)
    const brnObj = options.branches.find(
      (b) => b.code === filter.branchCode && (filter.companyCode === "ALL" || !b.company_code || b.company_code === filter.companyCode)
    )
    const paramsObj: Record<string, string> = {}
    if (config.useCompany !== false) {
      paramsObj["บริษัท"] = filter.companyCode === "ALL" ? "ทั้งหมด" : compObj ? `${compObj.code} — ${compObj.name}` : filter.companyCode
    } else if (config.companyLockedNote) {
      paramsObj["บริษัท"] = config.companyLockedNote
    }
    if (config.useBranch !== false) {
      paramsObj["สาขา"] = filter.branchCode === "ALL" ? "ทั้งหมด" : brnObj ? `${brnObj.code} — ${brnObj.name}` : filter.branchCode
    }
    if (config.useDateRange) paramsObj[config.dateRangeLabel || "ช่วงวันที่"] = `${filter.dateFrom || "-"} ถึง ${filter.dateTo || "-"}`
    if (config.useAsOfDate && filter.asOfDate) paramsObj[config.asOfDateLabel || "ณ วันที่"] = filter.asOfDate
    if (config.useRegType) paramsObj["ประเภทค่าทะเบียน"] = filter.regType === "ALL" ? "ทั้งหมด" : filter.regType === "1" ? "บริษัทจ่าย" : "ลูกค้าจ่าย"
    if (config.modes && config.modes.length > 0) {
      const mObj = config.modes.find((m) => m.value === effectiveMode)
      paramsObj[config.modeLabel || "รูปแบบ"] = activeSection?.title || mObj?.label || effectiveMode
    }
    if (filter.search.trim()) paramsObj["คำค้นหา"] = filter.search.trim()

    exportReportToExcel({
      reportCode: config.excelPrefix,
      reportTitle: activeSection ? `${config.title} — ${activeSection.title}` : config.title,
      companyName: selectedCompanyName,
      params: paramsObj,
      headers: [
        { header: "ลำดับ", isInteger: true },
        ...columns.map((c) => ({ header: c.header, isInteger: c.format === "number" })),
      ],
      rows: displayItems.map((row, idx) => [
        idx + 1,
        ...columns.map((c) => {
          const val = row[c.key]
          if (c.format === "money" || c.format === "blank_zero_money" || c.format === "group_end_money") {
            return val === null || val === undefined || val === "" ? "" : Number(val) || 0
          }
          if (c.format === "number") return val === null || val === undefined || val === "" ? "" : Number(val)
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: summaryObj,
    })
  }, [displayItems, displaySummary, activeSection, activeSummaryDefs, config, columns, effectiveMode, filter, options, selectedCompanyName])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (printOpen || detailRow !== null) return
      const tag = (e.target as HTMLElement | null)?.tagName
      const inInput = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA"

      if (e.key === "F3") {
        e.preventDefault()
        exitToHub()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (displayItems.length > 0) setPrintOpen(true)
      } else if (e.key === "F12") {
        e.preventDefault()
        handleResetFilters()
      } else if (!inInput && e.key === "ArrowDown" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((prev) => Math.min(pagedItems.length - 1, prev + 1))
      } else if (!inInput && e.key === "ArrowUp" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((prev) => Math.max(0, prev - 1))
      } else if (!inInput && e.key === "Enter" && pagedItems[selectedIdx]) {
        e.preventDefault()
        setDetailRow(pagedItems[selectedIdx])
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, detailRow, exitToHub, fetchReport, handleResetFilters, displayItems.length, pagedItems, selectedIdx])

  const detailGroupRows = useMemo(() => {
    if (!detailRow) return []
    const gkey = detailRow.group_key
    if (!gkey) return [detailRow]
    return displayItems.filter((it) => it.group_key === gkey)
  }, [detailRow, displayItems])

  const firstSubColIdx = useMemo(() => {
    if (subKeySet.size === 0) return -1
    return columns.findIndex((c) => subKeySet.has(c.key))
  }, [columns, subKeySet])

  const handleDrillToInquiry = useCallback(
    (chassisNo: string) => {
      setDetailRow(null)
      clearGuard()
      router.push(`/registration/rgq110c?chassis=${encodeURIComponent(chassisNo)}`)
    },
    [clearGuard, router]
  )

  return (
    <div className="h-full flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
            <FileText className="w-4 h-4" />
          </div>
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">{config.title}</h1>
        </div>
        <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden md:inline">
          ดับเบิลคลิกที่แถวหรือกด Enter เพื่อดูรายละเอียด
        </span>
      </div>

      <RegReportFilterBar
        config={config}
        options={options}
        state={filter}
        invalidFields={invalidFields}
        onChange={handleFilterChange}
      />

      {errorMsg && (
        <div className="shrink-0 mx-3 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isAllMode && (
        <div className="shrink-0 px-3 pt-2 flex flex-wrap items-center gap-1.5">
          {sections.map((sec) => {
            const active = activeSection?.mode === sec.mode
            return (
              <button
                key={sec.mode}
                type="button"
                onClick={() => {
                  setActiveSectionMode(sec.mode)
                  setPage(1)
                }}
                className={cn(
                  "h-7 px-3 rounded border text-xs font-semibold transition-colors",
                  active
                    ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                )}
              >
                {sec.title} ({sec.total.toLocaleString("th-TH")})
              </button>
            )
          })}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-11 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 px-2">#</TableHead>
                {columns.map((c) => (
                  <TableHead
                    key={c.key}
                    style={c.width ? { minWidth: c.width } : undefined}
                    className={cn(
                      "text-[11px] font-bold text-slate-700 dark:text-slate-200 px-2 whitespace-nowrap",
                      c.align === "right" && "text-right",
                      c.align === "center" && "text-center"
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
                  <TableCell colSpan={columns.length + 1} className="h-36 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังประมวลผลข้อมูลรายงาน...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="h-36 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((row, idx) => {
                  const grpIdx = Number(row.group_index ?? idx)
                  const isFirstOfGroup = row.is_first_in_group !== false
                  const isLastOfGroup = row.is_last_in_group === true
                  const prevRow = idx > 0 ? pagedItems[idx - 1] : null
                  const isFirstOfBranch =
                    idx === 0 ||
                    String(row.branch_group_key || `${row.company_code}-${row.branch_code}`) !==
                      String(prevRow?.branch_group_key || `${prevRow?.company_code}-${prevRow?.branch_code}`)
                  const isOddGroup = config.useGroupShading && grpIdx % 2 === 1
                  const isSelected = idx === selectedIdx
                  const grpSub = row.group_subtotals as Record<string, unknown> | null | undefined
                  const showSubRow = Boolean(isLastOfGroup && grpSub && firstSubColIdx > 0)

                  return (
                    <React.Fragment key={idx}>
                      <TableRow
                        onClick={() => setSelectedIdx(idx)}
                        onDoubleClick={() => setDetailRow(row)}
                        className={cn(
                          "h-8 text-xs transition-colors hover:bg-blue-50/70 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 cursor-pointer",
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                            : isOddGroup
                            ? "bg-rose-50/70 dark:bg-rose-950/25"
                            : "bg-white dark:bg-slate-900",
                          isFirstOfGroup && idx > 0 && "border-t-2 border-slate-300 dark:border-slate-600"
                        )}
                      >
                        <TableCell className="text-center font-mono text-[11px] text-slate-500 dark:text-slate-400 px-2">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        {columns.map((c) => {
                          const hide = Boolean(
                            c.hideOnRepeat &&
                              (c.repeatScope === "branch" ? !isFirstOfBranch : !(isFirstOfGroup || idx === 0))
                          )
                          return (
                            <TableCell
                              key={c.key}
                              className={cn(
                                "px-2 py-1.5 whitespace-nowrap",
                                c.align === "right" && "text-right",
                                c.align === "center" && "text-center"
                              )}
                            >
                              {formatCell(c, row[c.key], hide)}
                            </TableCell>
                          )
                        })}
                      </TableRow>
                      {showSubRow && grpSub && (
                        <TableRow
                          className={cn(
                            "h-7 text-[11px] font-bold border-b border-slate-300 dark:border-slate-600",
                            isOddGroup ? "bg-rose-100/60 dark:bg-rose-950/40" : "bg-slate-100/80 dark:bg-slate-800/80"
                          )}
                        >
                          <TableCell className="px-2 py-1" />
                          <TableCell colSpan={firstSubColIdx} className="px-2 py-1 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {String(grpSub.label || "รวมยอดกลุ่ม")}
                            {grpSub.units !== undefined ? ` (${Number(grpSub.units).toLocaleString("th-TH")} รายการ)` : ""}:
                          </TableCell>
                          {columns.slice(firstSubColIdx).map((c) => (
                            <TableCell
                              key={c.key}
                              className="px-2 py-1 text-right font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap"
                            >
                              {subKeySet.has(c.key) && grpSub[c.key] !== undefined ? fmtMoney(grpSub[c.key]) : ""}
                            </TableCell>
                          ))}
                        </TableRow>
                      )}
                    </React.Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-4 mr-4 min-w-0">
            {activeSummaryDefs.map((sdef) => {
              const val = displaySummary[sdef.key]
              if (val === undefined || val === null) return null
              return (
                <span key={sdef.key}>
                  {sdef.label}:{" "}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {sdef.format === "money"
                      ? `${fmtMoney(val)} บาท`
                      : `${Number(val).toLocaleString("th-TH")} ${sdef.unit || ""}`}
                  </strong>
                </span>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 overflow-x-auto whitespace-nowrap shrink-0">
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1.5 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200" disabled={loading} onClick={fetchReport}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1.5 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200" onClick={handleResetFilters}>
            <RotateCcw className="w-3.5 h-3.5" />
            ล้างตัวกรอง (F12)
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1.5 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200" disabled={displayItems.length === 0} onClick={() => setPrintOpen(true)}>
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1.5 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40" disabled={displayItems.length === 0} onClick={handleExportExcel}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-3 gap-1 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200" onClick={exitToHub}>
            <LogOut className="w-3.5 h-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <RegReportDetailModal
        open={detailRow !== null}
        onOpenChange={(open) => {
          if (!open) setDetailRow(null)
        }}
        title={activeSection ? `${config.title} — ${activeSection.title}` : config.title}
        columns={columns}
        row={detailRow}
        groupRows={detailGroupRows}
        onDrillToInquiry={handleDrillToInquiry}
      />

      <RegReportPrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        config={config}
        options={options}
        columns={columns}
        summaryDefs={activeSummaryDefs}
        items={displayItems}
        summary={displaySummary}
        sections={isAllMode ? sections : undefined}
        filter={filter}
      />
    </div>
  )
}
