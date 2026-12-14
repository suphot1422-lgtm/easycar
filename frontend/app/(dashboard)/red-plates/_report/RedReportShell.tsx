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
} from "./types"

const PAGE_SIZE = 10

interface Props {
  config: RedReportConfig
}

const BADGE_THAI_MAP: Record<string, string> = {
  "ON HAND": "พร้อมใช้งาน",
  "ON USED": "กำลังใช้งาน",
  "USED": "กำลังใช้งาน",
  "ADV": "เบิกทดรอง",
  "Adv": "เบิกทดรอง",
  "PAY": "คืนทดรอง",
  "Pay": "คืนทดรอง",
  "RV": "รับเงินมัดจำ",
  "Rec": "รับเงิน",
}

function renderBadge(rawVal: string) {
  const val = BADGE_THAI_MAP[rawVal] || rawVal
  const green =
    rawVal === "PAY" ||
    rawVal === "Pay" ||
    rawVal === "ON HAND" ||
    val === "พร้อมใช้งาน" ||
    val === "คืนป้ายแล้ว" ||
    val === "คืนทดรอง" ||
    val === "รอเคลียร์เงินทดรอง"
  const blue =
    rawVal === "ADV" ||
    rawVal === "Adv" ||
    rawVal === "RV" ||
    val === "รับเงินมัดจำ" ||
    val === "เบิกทดรอง"
  const amber =
    rawVal === "USED" ||
    rawVal === "ON USED" ||
    val === "กำลังใช้งาน" ||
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

function formatCell(col: RedReportColumn, raw: unknown, hide: boolean): React.ReactNode {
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
    return renderBadge(String(raw))
  }
  if (col.format === "mono") {
    return <span className="font-mono text-slate-800">{String(raw)}</span>
  }
  return <span className="text-slate-800">{String(raw)}</span>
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
  })

  const [filter, setFilter] = useState<RedFilterState>(() => ({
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
    search: "",
  }))

  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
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
      if (filter.search.trim()) qs.set("search", filter.search.trim())

      const res = await fetch(`${config.endpoint}?${qs.toString()}`)
      if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        throw new Error(errBody?.detail || "ไม่สามารถโหลดข้อมูลรายงานได้")
      }
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setSummary(data.summary || {})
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
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const handleFilterChange = (patch: Partial<RedFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }))
    setPage(1)
  }

  const handleExportExcel = useCallback(() => {
    if (items.length === 0) return
    const summaryObj: Record<string, string | number> = {}
    config.summaryDefs.forEach((sdef) => {
      const val = summary[sdef.key]
      if (val !== undefined && val !== null) {
        summaryObj[sdef.label] = sdef.format === "money" ? fmtMoney(val) : Number(val)
      }
    })
    exportReportToExcel({
      reportCode: config.excelPrefix,
      reportTitle: config.title,
      params: {
        "บริษัท": filter.companyCode === "ALL" ? "ทั้งหมด" : filter.companyCode,
        "สาขา": filter.branchCode === "ALL" ? "ทั้งหมด" : filter.branchCode,
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: items.map((row, idx) => [
        idx + 1,
        ...columns.map((c) => {
          const val = row[c.key]
          if (c.format === "money" || c.format === "blank_zero_money") {
            return val === null || val === undefined || val === "" ? "" : Number(val) || 0
          }
          if (c.format === "badge" && val !== null && val !== undefined) {
            return BADGE_THAI_MAP[String(val)] || String(val)
          }
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: summaryObj,
    })
  }, [items, config, columns, summary, filter])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (printOpen) return
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (items.length > 0) setPrintOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, router, fetchReport, items.length])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-rose-50 text-rose-700">
            <FileText className="w-4 h-4" />
          </div>
          <h1 className="text-base font-bold text-slate-900 leading-tight">{config.title}</h1>
        </div>
      </div>

      <RedReportFilterBar
        config={config}
        options={options}
        state={filter}
        loading={loading}
        onChange={handleFilterChange}
        onRefresh={fetchReport}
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

                  return (
                    <TableRow
                      key={idx}
                      className={cn(
                        "h-8 text-xs transition-colors hover:bg-blue-50/70 border-b border-slate-100",
                        isOddGroup ? "bg-rose-50/70" : "bg-white",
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
                            {formatCell(c, row[c.key], hide)}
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
          <div className="flex flex-wrap items-center gap-4">
            {config.summaryDefs.map((sdef) => {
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

          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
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
        columns={columns}
        items={items}
        summary={summary}
        filter={filter}
      />
    </div>
  )
}
