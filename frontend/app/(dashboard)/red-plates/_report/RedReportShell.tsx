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
import { exportReportToExcel } from "@/lib/report-exporter"
import { cn } from "@/lib/utils"
import { RedReportFilterBar } from "./RedReportFilterBar"
import { RedReportPrintModal } from "./RedReportPrintModal"
import {
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  RedFilterState,
  RedReportColumn,
  RedReportConfig,
  RedReportOptions,
  translateBadgeLabel,
} from "./types"

const PAGE_SIZE = 10

interface Props {
  config: RedReportConfig
}

// M-2: Accurate status badge color mapping across all 6 reports
function renderBadge(rawVal: string, preserveEnglish = false) {
  const val = translateBadgeLabel(rawVal, preserveEnglish)
  const green =
    rawVal === "PAY" ||
    rawVal === "Pay" ||
    rawVal === "ON HAND" ||
    val === "พร้อมใช้งาน" ||
    val === "พร้อมใช้งาน / ON HAND" ||
    val === "คืนป้ายแล้ว" ||
    val === "คืนทดรอง"
  const blue =
    rawVal === "ADV" ||
    rawVal === "Adv" ||
    rawVal === "RV" ||
    val === "รับเงินมัดจำ" ||
    val === "เบิกทดรอง" ||
    val === "รอเคลียร์เงินทดรอง"
  const amber =
    rawVal === "USED" ||
    rawVal === "ON USED" ||
    val === "กำลังใช้งาน" ||
    val === "กำลังใช้งาน / USED" ||
    val === "อยู่ระหว่างใช้งาน" ||
    val === "รอเบิกเงินทดรอง"
  const rose = rawVal === "ERROR" || val === "ข้อมูลไม่สมบูรณ์" || val === "ผิดพลาด"

  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[10px] px-1.5 py-0 font-semibold",
        green && "bg-emerald-50 text-emerald-700 border-emerald-200",
        blue && !green && "bg-blue-50 text-blue-700 border-blue-200",
        amber && !green && !blue && "bg-amber-50 text-amber-700 border-amber-200",
        rose && "bg-rose-50 text-rose-700 border-rose-200",
        !green && !blue && !amber && !rose && "bg-slate-100 text-slate-700 border-slate-200"
      )}
    >
      {val}
    </Badge>
  )
}

function formatCell(
  col: RedReportColumn,
  raw: unknown,
  hide: boolean,
  preserveEnglishBadge = false
): React.ReactNode {
  if (hide || raw === null || raw === undefined || raw === "") {
    return ""
  }
  if (col.format === "money") {
    const num = Number(raw) || 0
    return (
      <span className={cn("font-mono", num < 0 ? "text-rose-600 font-bold" : "text-slate-800")}>
        {fmtMoney(num)}
      </span>
    )
  }
  if (col.format === "blank_zero_money") {
    const num = Number(raw) || 0
    if (num === 0) return ""
    return (
      <span className={cn("font-mono font-semibold", num < 0 ? "text-rose-600" : "text-slate-900")}>
        {fmtMoney(num)}
      </span>
    )
  }
  if (col.format === "number") {
    return <span className="font-mono">{Number(raw).toLocaleString("th-TH")}</span>
  }
  if (col.format === "badge") {
    return renderBadge(String(raw), preserveEnglishBadge)
  }
  if (col.format === "mono") {
    return <span className="font-mono text-slate-800">{String(raw)}</span>
  }
  return <span className="text-slate-800">{String(raw)}</span>
}

function buildDefaultFilter(config: RedReportConfig): RedFilterState {
  return {
    companyCode: config.defaultCompanyCode || "ALL",
    branchCode: "ALL",
    dateFrom: config.defaultDateRangeCurrentMonth ? getMonthStartDmy() : "",
    dateTo: config.defaultDateRangeCurrentMonth ? getTodayDmy() : "",
    asOfDate: config.defaultAsOfToday ? getTodayDmy() : "",
    plateFrom: "",
    plateTo: "",
    option: config.sortOptions?.[0]?.value || "1",
    showAddress: "N",
    lang: "1",
    selectMode: config.modes?.[0]?.value || "1",
    statusFilter: "ALL",
    bankCode: "ALL",
    search: "",
  }
}

export function RedReportShell({ config }: Props) {
  const router = useRouter()

  const [options, setOptions] = useState<RedReportOptions>({
    companies: [
      { code: "88", name: "บัญชีผู้บริหาร" },
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    ],
    branches: [],
    provinces: [],
    banks: [],
  })

  const [filter, setFilter] = useState<RedFilterState>(() => buildDefaultFilter(config))
  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch("/api/v1/red-plates/reports/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions((prev) => ({
          companies: Array.isArray(d.companies) && d.companies.length > 0 ? d.companies : prev.companies,
          branches: Array.isArray(d.branches) ? d.branches : [],
          provinces: Array.isArray(d.provinces) ? d.provinces : [],
          banks: Array.isArray(d.banks) ? d.banks : [],
        }))
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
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
      if (config.usePlateRange && filter.plateFrom.trim()) qs.set("plate_from", filter.plateFrom.trim())
      if (config.usePlateRange && filter.plateTo.trim()) qs.set("plate_to", filter.plateTo.trim())
      if (config.useSortOption) qs.set("option", filter.option)
      if (config.useShowAddress) qs.set("show_address", filter.showAddress)
      if (config.useLang) qs.set("lang", filter.lang)
      if (config.modes && config.modes.length > 0) qs.set("select_mode", filter.selectMode)
      if (config.useStatusFilter && filter.statusFilter !== "ALL") {
        qs.set("status_filter", filter.statusFilter)
      }
      if (config.useBankFilter && filter.bankCode && filter.bankCode !== "ALL") {
        qs.set("bank_code", filter.bankCode)
      }
      if (filter.search.trim()) qs.set("search", filter.search.trim())

      const res = await fetch(`${config.endpoint}?${qs.toString()}`)
      if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        throw new Error(errBody?.detail || "ไม่สามารถโหลดข้อมูลรายงานได้")
      }
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setSummary(data.summary || {})
      setSelectedIdx(0)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดรายงาน"
      setErrorMsg(msg)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [config, filter])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchReport()
    }, 180)
    return () => clearTimeout(timer)
  }, [fetchReport])

  const columns = useMemo(() => config.getColumns(filter), [config, filter])
  const activeSummaryDefs = useMemo(
    () => (config.getSummaryDefs ? config.getSummaryDefs(filter) : config.summaryDefs),
    [config, filter]
  )
  const preserveEnglishBadge = config.id === "rpr310" && (filter.lang === "2" || filter.lang === "3")
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  useEffect(() => {
    setSelectedIdx(0)
  }, [page])

  const hasActiveFilters = useMemo(() => {
    const def = buildDefaultFilter(config)
    return (
      filter.companyCode !== def.companyCode ||
      filter.branchCode !== def.branchCode ||
      filter.plateFrom !== "" ||
      filter.plateTo !== "" ||
      filter.statusFilter !== "ALL" ||
      filter.bankCode !== "ALL" ||
      filter.search.trim() !== "" ||
      filter.showAddress !== "N" ||
      filter.lang !== "1" ||
      filter.option !== def.option ||
      filter.selectMode !== def.selectMode
    )
  }, [config, filter])

  const handleFilterChange = (patch: Partial<RedFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }))
    setPage(1)
  }

  const handleResetFilters = () => {
    setFilter(buildDefaultFilter(config))
    setPage(1)
  }

  const handleExportExcel = useCallback(() => {
    if (items.length === 0) return
    const summaryObj: Record<string, string | number> = {}
    activeSummaryDefs.forEach((sdef) => {
      const val = summary[sdef.key]
      if (val !== undefined && val !== null) {
        summaryObj[sdef.label] =
          sdef.format === "money"
            ? fmtMoney(val)
            : `${Number(val).toLocaleString("th-TH")}${sdef.unit ? ` ${sdef.unit}` : ""}`
      }
    })

    const compObj = options.companies.find((c) => c.code === filter.companyCode)
    const brnObj = options.branches.find(
      (b) =>
        b.code === filter.branchCode &&
        (filter.companyCode === "ALL" || !b.company_code || b.company_code === filter.companyCode)
    )
    const paramsObj: Record<string, string> = {}
    if (config.useCompany !== false) {
      paramsObj["บริษัท"] =
        filter.companyCode === "ALL"
          ? "ทั้งหมด"
          : compObj
          ? `${compObj.code} — ${compObj.name}`
          : filter.companyCode
    }
    if (config.useBranch !== false) {
      paramsObj["สาขา"] =
        filter.branchCode === "ALL"
          ? "ทั้งหมด"
          : brnObj
          ? `${brnObj.code} — ${brnObj.name}`
          : filter.branchCode
    }
    if (config.useDateRange) {
      paramsObj[config.dateRangeLabel || "ช่วงวันที่"] = `${filter.dateFrom || "-"} ถึง ${filter.dateTo || "-"}`
    }
    if (config.useAsOfDate && filter.asOfDate) {
      paramsObj[config.asOfDateLabel || "ณ วันที่"] = filter.asOfDate
    }
    if (config.usePlateRange && (filter.plateFrom || filter.plateTo)) {
      paramsObj["ช่วงเลขป้ายแดง"] = `${filter.plateFrom || "-"} ถึง ${filter.plateTo || "-"}`
    }
    if (config.useSortOption) {
      const sOpt = config.sortOptions?.find((o) => o.value === filter.option)?.label
      if (sOpt) paramsObj[config.sortOptionLabel || "เรียงตาม"] = sOpt
    }
    if (config.useShowAddress) {
      paramsObj[config.showAddressLabel || "แสดงที่อยู่"] = filter.showAddress === "Y" ? "แสดง" : "ไม่แสดง"
    }
    if (config.useLang) {
      paramsObj["ภาษา"] =
        filter.lang === "2" ? "อังกฤษ" : filter.lang === "3" ? "ไทย + อังกฤษ" : "ไทย"
    }
    if (config.modes && config.modes.length > 0) {
      const mOpt = config.modes.find((m) => m.value === filter.selectMode)?.label
      if (mOpt) paramsObj[config.modeLabel || "รูปแบบรายงาน"] = mOpt
    }
    if (config.useStatusFilter) {
      const stOpt = config.statusFilterOptions?.find((o) => o.value === filter.statusFilter)?.label
      if (stOpt) paramsObj[config.statusFilterLabel || "สถานะ"] = stOpt
    }
    if (config.useBankFilter) {
      const bkObj = options.banks.find((b) => b.code === filter.bankCode)
      paramsObj["ธนาคาร"] =
        !filter.bankCode || filter.bankCode === "ALL"
          ? "ทั้งหมด"
          : bkObj
          ? `${bkObj.code} — ${bkObj.name}`
          : filter.bankCode
    }
    if (filter.search.trim()) {
      paramsObj["คำค้นหา"] = filter.search.trim()
    }

    exportReportToExcel({
      reportCode: config.excelPrefix,
      reportTitle: config.title,
      companyName: "บริษัท ระยองอีซูซุเซลส์ จำกัด",
      params: paramsObj,
      headers: [
        { header: "ลำดับ", isInteger: true },
        ...columns.map((c) => ({ header: c.header, isInteger: c.format === "number" })),
      ],
      rows: items.map((row, idx) => [
        idx + 1,
        ...columns.map((c) => {
          const val = row[c.key]
          if (c.format === "money" || c.format === "blank_zero_money") {
            return val === null || val === undefined || val === "" ? "" : Number(val) || 0
          }
          if (c.format === "number") {
            return val === null || val === undefined || val === "" ? "" : Number(val)
          }
          if (c.format === "badge" && val !== null && val !== undefined) {
            return translateBadgeLabel(String(val), preserveEnglishBadge)
          }
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: summaryObj,
    })
  }, [items, config, columns, activeSummaryDefs, summary, filter, options, preserveEnglishBadge])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (printOpen) return
      const tag = (e.target as HTMLElement | null)?.tagName
      const inInput = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA"

      if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (items.length > 0) setPrintOpen(true)
      } else if (!inInput && e.key === "ArrowDown" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((prev) => Math.min(pagedItems.length - 1, prev + 1))
      } else if (!inInput && e.key === "ArrowUp" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((prev) => Math.max(0, prev - 1))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, router, fetchReport, items.length, pagedItems.length])

  const pageHeading =
    config.id === "rpr310" && filter.lang === "2" && config.englishTitle
      ? config.englishTitle
      : config.title

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-rose-50 text-rose-700">
            <FileText className="w-4 h-4" />
          </div>
          <h1 className="text-base font-bold text-slate-900 leading-tight">{pageHeading}</h1>
        </div>
      </div>

      <RedReportFilterBar
        config={config}
        options={options}
        state={filter}
        hasActiveFilters={hasActiveFilters}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
      />

      {errorMsg && (
        <div className="shrink-0 mx-3 mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-11 text-center text-[11px] font-bold text-slate-700 px-2">#</TableHead>
                {columns.map((c) => (
                  <TableHead
                    key={c.key}
                    style={c.width ? { minWidth: c.width } : undefined}
                    className={cn(
                      "text-[11px] font-bold text-slate-700 px-2 whitespace-nowrap",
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
                  const isFirstOfPage = idx === 0
                  const showGroupFields = isFirstOfGroup || isFirstOfPage
                  const isOddGroup = config.useGroupShading && grpIdx % 2 === 1
                  const isSelected = idx === selectedIdx

                  return (
                    <TableRow
                      key={idx}
                      onClick={() => setSelectedIdx(idx)}
                      className={cn(
                        "h-8 text-xs transition-colors hover:bg-blue-50/70 border-b border-slate-100 cursor-pointer",
                        isSelected
                          ? "bg-blue-50/80 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                          : isOddGroup
                          ? "bg-rose-50/70"
                          : "bg-white",
                        isFirstOfGroup && idx > 0 && "border-t-2 border-slate-300"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 px-2">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      {columns.map((c) => {
                        const hide = Boolean(c.hideOnRepeat && !showGroupFields)
                        return (
                          <TableCell
                            key={c.key}
                            className={cn(
                              "px-2 py-1.5 whitespace-nowrap",
                              c.align === "right" && "text-right",
                              c.align === "center" && "text-center"
                            )}
                          >
                            {formatCell(c, row[c.key], hide, preserveEnglishBadge)}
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

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
          <div className="flex flex-wrap items-center gap-4 mr-4 min-w-0">
            {activeSummaryDefs.map((sdef) => {
              const val = summary[sdef.key]
              if (val === undefined || val === null) return null
              return (
                <span key={sdef.key}>
                  {sdef.label}:{" "}
                  <strong className="font-mono text-slate-900">
                    {sdef.format === "money"
                      ? `${fmtMoney(val)} บาท`
                      : `${Number(val).toLocaleString("th-TH")} ${sdef.unit || ""}`}
                  </strong>
                </span>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1.5 border-slate-300 text-slate-700"
            disabled={loading}
            onClick={fetchReport}
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1.5 border-slate-300"
            disabled={items.length === 0}
            onClick={() => setPrintOpen(true)}
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
            disabled={items.length === 0}
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700"
            onClick={() => router.push("/red-plates")}
          >
            <LogOut className="w-3.5 h-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <RedReportPrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        config={config}
        options={options}
        columns={columns}
        summaryDefs={activeSummaryDefs}
        items={items}
        summary={summary}
        filter={filter}
      />
    </div>
  )
}
