"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Loader2,
  Printer,
} from "lucide-react"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { CarReportConfig, CarReportOptions, GroupByConfig, fmtMoney, getMonthStartDmy, getTodayDmy } from "./types"
import { CarSalesReportFilterBar, FilterState } from "./CarSalesReportFilterBar"
import { CarSalesReportPrintModal } from "./CarSalesReportPrintModal"
import { buildExcelDetailRows, computeGroupMeta, findSubtotalColIndex, getDetailRows, isGroupByActive } from "./grouping"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface Props {
  config: CarReportConfig
  groupBy?: GroupByConfig
}

function formatCell(val: unknown, format?: string): React.ReactNode {
  if (val === null || val === undefined || val === "") {
    return <span className="text-slate-400">-</span>
  }
  if (format === "money") return fmtMoney(val)
  if (format === "number") return Number(val).toLocaleString("th-TH")
  if (format === "bool") {
    return val ? (
      <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-semibold">
        อนุมัติแล้ว
      </span>
    ) : (
      <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10.5px] font-semibold">
        รออนุมัติ
      </span>
    )
  }
  return String(val)
}

export function CarSalesReportShell({ config, groupBy: groupByProp }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [options, setOptions] = useState<CarReportOptions>({
    companies: [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [],
    departments: [],
    receive_types: [],
  })

  const [filter, setFilter] = useState<FilterState>(() => ({
    companyCode: "99",
    branchCode: "ALL",
    departmentCode: "ALL",
    receiveType: "ALL",
    dateFrom: config.useDateRange ? getMonthStartDmy() : "",
    dateTo: config.useDateRange ? getTodayDmy() : "",
    asOfDate: config.useAsOfDate ? getTodayDmy() : "",
    custFrom: "",
    custTo: "",
    productFrom: "",
    productTo: "",
    freebieFrom: "",
    freebieTo: "",
    chassisFrom: "",
    chassisTo: "",
    salesmanFrom: "",
    salesmanTo: "",
    engineNo: "",
    yearCode: "",
    orderFrom: "",
    orderTo: "",
    option: config.options?.[0]?.value || "1",
    select: config.selects?.[0]?.value || "1",
    showRemark: false,
    search: "",
  }))

  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [expandedRow, setExpandedRow] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/car/crr-reports/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions({
          companies: Array.isArray(d.companies) && d.companies.length > 0 ? d.companies : options.companies,
          branches: Array.isArray(d.branches) ? d.branches : [],
          departments: Array.isArray(d.departments) ? d.departments : [],
          receive_types: Array.isArray(d.receive_types) ? d.receive_types : [],
        })
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: filter.companyCode })
      if (filter.branchCode !== "ALL") qs.set("branch_code", filter.branchCode)
      if (config.useDepartment && filter.departmentCode !== "ALL") qs.set("department_code", filter.departmentCode)
      if (config.useReceiveType && filter.receiveType !== "ALL") qs.set("receive_type", filter.receiveType)
      if (config.useDateRange && filter.dateFrom.trim()) qs.set("date_from", filter.dateFrom.trim())
      if (config.useDateRange && filter.dateTo.trim()) qs.set("date_to", filter.dateTo.trim())
      if (config.useAsOfDate && filter.asOfDate.trim()) qs.set("as_of_date", filter.asOfDate.trim())
      if (config.useCustomerRange && filter.custFrom.trim()) qs.set("cust_from", filter.custFrom.trim())
      if (config.useCustomerRange && filter.custTo.trim()) qs.set("cust_to", filter.custTo.trim())
      if (config.useProductRange && filter.productFrom.trim()) qs.set("product_from", filter.productFrom.trim())
      if (config.useProductRange && filter.productTo.trim()) qs.set("product_to", filter.productTo.trim())
      if (config.useFreebieRange && (!config.freebieRangeWhenSelect || filter.select === config.freebieRangeWhenSelect)) {
        if (filter.freebieFrom.trim()) qs.set("freebie_from", filter.freebieFrom.trim())
        if (filter.freebieTo.trim()) qs.set("freebie_to", filter.freebieTo.trim())
      }
      if (config.useChassisRange && filter.chassisFrom.trim()) qs.set("chassis_from", filter.chassisFrom.trim())
      if (config.useChassisRange && filter.chassisTo.trim()) qs.set("chassis_to", filter.chassisTo.trim())
      if (config.useSalesmanRange && filter.salesmanFrom.trim()) qs.set("salesman_from", filter.salesmanFrom.trim())
      if (config.useSalesmanRange && filter.salesmanTo.trim()) qs.set("salesman_to", filter.salesmanTo.trim())
      if (config.useEngineNo && filter.engineNo.trim()) qs.set("engine_no", filter.engineNo.trim())
      if (config.useYearOrderRange && filter.yearCode.trim()) qs.set("year_code", filter.yearCode.trim())
      if (config.useYearOrderRange && filter.orderFrom.trim()) qs.set("order_from", filter.orderFrom.trim())
      if (config.useYearOrderRange && filter.orderTo.trim()) qs.set("order_to", filter.orderTo.trim())
      if (config.options) qs.set("option", filter.option)
      if (config.selects) qs.set("select", filter.select)
      if (config.useShowRemark) qs.set("show_remark", filter.showRemark ? "true" : "false")
      if (filter.search.trim()) qs.set("search", filter.search.trim())

      const res = await fetch(`${API_BASE}${config.endpoint}?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายงานได้")
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setSummary(data.summary || {})
      setExpandedRow(null)
      setPage(1)
    } catch (err) {
      setItems([])
      setSummary({})
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [config, filter])

  useEffect(() => {
    const t = setTimeout(() => {
      fetchReport()
    }, 180)
    return () => clearTimeout(t)
  }, [fetchReport])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/car-sales")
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
      } else if (e.key === "Escape" && printOpen) {
        e.preventDefault()
        setPrintOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [printOpen, handleExit, fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const companyLabel = useMemo(() => {
    if (filter.companyCode === "ALL") return "ทุกบริษัท"
    const c = options.companies.find((x) => x.code === filter.companyCode)
    return c ? `${c.code} — ${c.name}` : filter.companyCode
  }, [filter.companyCode, options.companies])

  const branchLabel = useMemo(() => {
    if (filter.branchCode === "ALL") return "ทุกสาขา"
    const b = options.branches.find(
      (x) => x.code === filter.branchCode && (filter.companyCode === "ALL" || !x.company_code || x.company_code === filter.companyCode)
    )
    return b ? `${b.code} — ${b.name}` : filter.branchCode
  }, [filter.branchCode, filter.companyCode, options.branches])

  const periodLabel = useMemo(() => {
    const parts: string[] = []
    if (config.useDateRange && (filter.dateFrom || filter.dateTo)) {
      parts.push(`${config.dateRangeLabel || "วันที่"}: ${filter.dateFrom || "เริ่มต้น"} ถึง ${filter.dateTo || "ล่าสุด"}`)
    }
    if (config.useAsOfDate && filter.asOfDate) {
      parts.push(`${config.asOfDateLabel || "ณ วันที่"}: ${filter.asOfDate}`)
    }
    if (config.useYearOrderRange && (filter.yearCode || filter.orderFrom || filter.orderTo)) {
      parts.push(`ปี ${filter.yearCode || "ทั้งหมด"} ใบจอง ${filter.orderFrom || "เริ่มต้น"}–${filter.orderTo || "สุดท้าย"}`)
    }
    return parts.join(" | ") || "ทั้งหมด"
  }, [config, filter])

  const selectOverride = config.selectOverrides?.[filter.select]
  const effectiveColumns = selectOverride?.columns ?? config.columns
  const effectiveSummaryCards = selectOverride?.summaryCards ?? config.summaryCards
  const effectiveDetailType =
    selectOverride && "detailType" in selectOverride
      ? selectOverride.detailType || undefined
      : config.detailType
  const candidateGroupBy = groupByProp ?? config.groupBy
  const activeGroupBy = isGroupByActive(candidateGroupBy, filter.option, filter.select)
    ? candidateGroupBy
    : undefined
  const groupMeta = useMemo(
    () => (activeGroupBy ? computeGroupMeta(items, activeGroupBy) : []),
    [items, activeGroupBy]
  )

  const handleExportExcel = useCallback(() => {
    const exportRows: (string | number | null | undefined)[][] = []
    items.forEach((row, idx) => {
      exportRows.push([
        idx + 1,
        ...effectiveColumns.map((c) => {
          const v = row[c.key]
          if (c.format === "money" || c.format === "number") return Number(v) || 0
          if (c.format === "bool") return v ? "อนุมัติแล้ว" : "รออนุมัติ"
          return v !== null && v !== undefined && v !== "" ? String(v) : "-"
        }),
      ])
      if (effectiveDetailType && getDetailRows(effectiveDetailType, row).length > 0) {
        exportRows.push(...buildExcelDetailRows(effectiveDetailType, row))
      }
    })
    exportReportToExcel({
      reportCode: config.excelPrefix,
      reportTitle: config.title,
      params: { บริษัท: companyLabel, สาขา: branchLabel, เงื่อนไข: periodLabel },
      headers: ["ลำดับ", ...effectiveColumns.map((c) => c.header)],
      rows: exportRows,
      summary: Object.fromEntries(
        effectiveSummaryCards.map((sc) => [
          sc.label,
          sc.format === "money"
            ? `${fmtMoney(summary[sc.key])} บาท`
            : `${(Number(summary[sc.key]) || 0).toLocaleString("th-TH")}${sc.unit ? ` ${sc.unit}` : ""}`,
        ])
      ),
    })
  }, [config, effectiveColumns, effectiveSummaryCards, effectiveDetailType, companyLabel, branchLabel, periodLabel, items, summary])

  const hasExpand = Boolean(effectiveDetailType)
  const colSpanTotal = effectiveColumns.length + (hasExpand ? 2 : 1)
  const subtotalColIdx = activeGroupBy ? findSubtotalColIndex(effectiveColumns, activeGroupBy.subtotalKey) : -1

  const renderDetailRow = (row: Record<string, unknown>) => {
    if (effectiveDetailType === "freebies") {
      const list = (row.freebies as Record<string, unknown>[]) || []
      if (list.length === 0) return <div className="text-[11px] text-slate-400">ไม่มีรายการของแถม</div>
      return (
        <div className="text-[11px]">
          <div className="font-semibold text-slate-700 mb-1">รายการของแถม/อุปกรณ์ ({list.length} รายการ):</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
            {list.map((it, i) => (
              <div key={i} className="px-2 py-1 rounded bg-white border border-slate-200 flex justify-between gap-2">
                <span className="truncate">{String(it.code)} — {String(it.name)} (x{Number(it.qty)})</span>
                <span className="font-mono font-semibold shrink-0">{fmtMoney(it.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )
    }
    if (effectiveDetailType === "payments") {
      const list = (row.payments as Record<string, unknown>[]) || []
      if (list.length === 0) return <div className="text-[11px] text-slate-400">ยังไม่มีรายการรับชำระ</div>
      return (
        <table className="w-full text-[11px] bg-white border border-slate-200 rounded">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              <th className="py-1 px-2 text-left">ขั้น</th>
              <th className="py-1 px-2 text-left">เลขที่ใบเสร็จ</th>
              <th className="py-1 px-2 text-center">วันที่รับ</th>
              <th className="py-1 px-2 text-left">ประเภทเงินรับ</th>
              <th className="py-1 px-2 text-left">ธนาคาร / เลขเช็ค</th>
              <th className="py-1 px-2 text-right">เดบิต</th>
              <th className="py-1 px-2 text-right">เครดิต</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((p, i) => (
              <tr key={i}>
                <td className="py-1 px-2 font-mono">{String(p.stage)}</td>
                <td className="py-1 px-2 font-mono font-semibold">{String(p.doc_no)}</td>
                <td className="py-1 px-2 text-center font-mono">{String(p.doc_date || "-")}</td>
                <td className="py-1 px-2">{String(p.receive_type || "-")}</td>
                <td className="py-1 px-2 font-mono">{[p.bank_code, p.cheque_no].filter(Boolean).join(" ") || "-"}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(p.dr_amt)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(p.cr_amt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
    }
    if (effectiveDetailType === "gl_lines") {
      const list = (row.lines as Record<string, unknown>[]) || []
      if (list.length === 0) return <div className="text-[11px] text-slate-400">ไม่พบรายการลงบัญชีแยกประเภท</div>
      return (
        <table className="w-full text-[11px] bg-white border border-slate-200 rounded">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              <th className="py-1 px-2 text-left">รหัสบัญชี</th>
              <th className="py-1 px-2 text-left">ชื่อบัญชี</th>
              <th className="py-1 px-2 text-center">รหัสย่อย</th>
              <th className="py-1 px-2 text-right">ก่อนขาย (เดบิต)</th>
              <th className="py-1 px-2 text-right">ก่อนขาย (เครดิต)</th>
              <th className="py-1 px-2 text-right">อนุมัติ (เดบิต)</th>
              <th className="py-1 px-2 text-right">อนุมัติ (เครดิต)</th>
              <th className="py-1 px-2 text-right">หลังขาย (เดบิต)</th>
              <th className="py-1 px-2 text-right">หลังขาย (เครดิต)</th>
              <th className="py-1 px-2 text-right">คงเหลือ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((ln, i) => (
              <tr key={i}>
                <td className="py-1 px-2 font-mono font-semibold">{String(ln.account_code)}</td>
                <td className="py-1 px-2">{String(ln.account_name || "-")}</td>
                <td className="py-1 px-2 text-center font-mono">{String(ln.prefix || "-")}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(ln.bef_dr)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(ln.bef_cr)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(ln.app_dr)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(ln.app_cr)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(ln.aft_dr)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmtMoney(ln.aft_cr)}</td>
                <td className="py-1 px-2 text-right font-mono font-semibold">{fmtMoney(ln.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
    }
    return null
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* 1. Header Bar — Pure Thai, no program code badge */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 dark:text-white">{config.title}</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{items.length.toLocaleString()}</strong> รายการ
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium">
            {companyLabel} ({branchLabel})
          </span>
        </div>
      </div>

      {/* 2. Filter Bar */}
      <CarSalesReportFilterBar
        config={config}
        options={options}
        state={filter}
        loading={loading}
        onChange={(patch) => setFilter((prev) => ({ ...prev, ...patch }))}
        onRefresh={fetchReport}
      />

      {/* 2B. Summary Strip */}
      {effectiveSummaryCards.length > 0 && (
        <div className="shrink-0 px-4 py-1.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px]">
          {effectiveSummaryCards.map((sc) => (
            <div key={sc.key} className="flex items-center gap-1.5">
              <span className="text-slate-500">{sc.label}:</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {sc.format === "money"
                  ? `${fmtMoney(summary[sc.key])} บาท`
                  : `${(Number(summary[sc.key]) || 0).toLocaleString("th-TH")}${sc.unit ? ` ${sc.unit}` : ""}`}
              </strong>
            </div>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 3. Main Table */}
      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  {hasExpand && <th className="py-2 px-1.5 w-8" />}
                  <th className="py-2 px-2 text-center w-10">#</th>
                  {effectiveColumns.map((c) => (
                    <th
                      key={c.key}
                      className={`py-2 px-2.5 whitespace-nowrap ${
                        c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                      }`}
                    >
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={colSpanTotal} className="py-10 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                        <span>กำลังโหลดข้อมูลรายงาน...</span>
                      </div>
                    </td>
                  </tr>
                ) : pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={colSpanTotal} className="py-10 text-center text-slate-400">
                      ไม่พบข้อมูลตามเงื่อนไขที่กำหนด
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((row, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const rowNo = globalIdx + 1
                    const isExpanded = expandedRow === rowNo
                    const gm = activeGroupBy ? groupMeta[globalIdx] : undefined
                    const showGroupLabel = !gm || gm.isFirstInGroup || idx === 0
                    const isGroupChange = Boolean(gm && gm.isFirstInGroup && idx > 0)
                    const rowBg = gm
                      ? gm.groupIndex % 2 === 1
                        ? "bg-rose-50/70 dark:bg-rose-950/30"
                        : "bg-white dark:bg-slate-900"
                      : ""
                    const dividerCls = isGroupChange ? "border-t-2 border-slate-300 dark:border-slate-600" : ""
                    const hideSet = activeGroupBy?.hideRepeatKeys || [activeGroupBy?.key || ""]
                    const subtotalMode = activeGroupBy?.subtotalMode || "row"
                    return (
                      <React.Fragment key={rowNo}>
                        <tr
                          onClick={hasExpand ? () => setExpandedRow(isExpanded ? null : rowNo) : undefined}
                          className={`${rowBg} ${dividerCls} hover:bg-blue-50/70 dark:hover:bg-slate-800/70 align-top ${hasExpand ? "cursor-pointer" : ""}`}
                        >
                          {hasExpand && (
                            <td className="py-1.5 px-1.5 text-center text-slate-400">
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5 inline" /> : <ChevronDown className="w-3.5 h-3.5 inline" />}
                            </td>
                          )}
                          <td className="py-1.5 px-2 text-center text-slate-400 font-mono">{rowNo}</td>
                          {effectiveColumns.map((c) => {
                            const hideThis = Boolean(gm && !showGroupLabel && hideSet.includes(c.key))
                            const isReplaceSub = Boolean(gm && activeGroupBy?.subtotalKey === c.key && subtotalMode === "replace")
                            return (
                              <td
                                key={c.key}
                                className={`py-1.5 px-2.5 ${
                                  c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                                } ${c.format === "mono" || c.format === "money" || c.format === "number" ? "font-mono" : ""}`}
                              >
                                {hideThis ? null : isReplaceSub ? (
                                  gm?.isLastInGroup ? (
                                    <span className="font-bold text-slate-900 dark:text-white">{fmtMoney(gm.groupSubtotal)}</span>
                                  ) : null
                                ) : (
                                  <>
                                    <div className={c.key === effectiveColumns[0].key ? "font-semibold text-red-700 dark:text-red-400" : ""}>
                                      {formatCell(row[c.key], c.format)}
                                    </div>
                                    {c.subKey && Boolean(row[c.subKey]) && (
                                      <div className="text-[10.5px] text-slate-400 font-mono">{String(row[c.subKey])}</div>
                                    )}
                                  </>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                        {hasExpand && isExpanded && (
                          <tr className="bg-slate-50/80 dark:bg-slate-900/60">
                            <td colSpan={colSpanTotal} className="p-3">
                              {renderDetailRow(row)}
                            </td>
                          </tr>
                        )}
                        {gm && gm.isLastInGroup && activeGroupBy?.subtotalKey && subtotalMode === "row" && subtotalColIdx >= 0 && (
                          <tr className={`${rowBg} border-t border-slate-300 dark:border-slate-600 text-[11px] font-bold text-slate-800 dark:text-slate-100`}>
                            <td
                              colSpan={(hasExpand ? 2 : 1) + subtotalColIdx}
                              className="py-1 px-2.5 text-right"
                            >
                              {activeGroupBy.subtotalLabel || "รวมกลุ่ม"} {gm.groupLabel} ({gm.groupCount.toLocaleString("th-TH")} รายการ):
                            </td>
                            <td className="py-1 px-2.5 text-right font-mono text-red-700 dark:text-red-400">
                              {fmtMoney(gm.groupSubtotal)}
                            </td>
                            {effectiveColumns.length - subtotalColIdx - 1 > 0 && (
                              <td colSpan={effectiveColumns.length - subtotalColIdx - 1} />
                            )}
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 4. Sticky Footer Action Bar */}
      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span>
            แสดงหน้า <strong>{page}</strong> / {totalPages} (หน้าละ {PAGE_SIZE} แถว • รวม {items.length.toLocaleString()} รายการ)
          </span>
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportExcel}
            className="h-8 px-3 rounded border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => setPrintOpen(true)}
            className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์รายงาน</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="h-8 px-3.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <CarSalesReportPrintModal
        open={printOpen}
        config={config}
        columns={effectiveColumns}
        summaryCards={effectiveSummaryCards}
        detailType={effectiveDetailType}
        groupBy={activeGroupBy}
        companyLabel={companyLabel}
        branchLabel={branchLabel}
        periodLabel={periodLabel}
        items={items}
        summary={summary}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
