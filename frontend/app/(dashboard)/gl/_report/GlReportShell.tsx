"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  LogOut,
  Printer,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { extractApiError, GL_API_BASE } from "../_shared/glUtils"
import {
  GlAccountLookupModal,
  GlPrefixLookupModal,
} from "../_shared/GlLookupModals"
import {
  GlCustomerLookupModal,
  GlDocCodeLookupModal,
  GlVendorLookupModal,
} from "../_shared/GlLinkingLookups"
import {
  GlAccountDetailModal,
  GlVoucherDetailModal,
} from "../_shared/GlDetailModals"
import { GlReportFilterBar, GlReportLookupTarget } from "./GlReportFilterBar"
import { formatGlReportCellValue, GlReportTable } from "./GlReportTable"
import { GlReportPrintModal } from "./GlReportPrintModal"
import { GL_REPORT_CONFIGS } from "./reportConfigs"
import {
  fmtReportMoney,
  getRowType,
  getRowVal,
  GlReportConfig,
  GlReportFilterState,
  GlReportMeta,
  GlReportRow,
} from "./types"

const PAGE_SIZE = 10

function createInitialFilter(config: GlReportConfig): GlReportFilterState {
  const defaultYear = String(new Date().getFullYear()).slice(-2)
  return {
    company_code: config.allowAllCompany ? "" : "99",
    branch_code: "",
    prefix_code: "",
    dept_code: "",
    depts: "",
    from_dept: "",
    to_dept: "",
    code_id: "",
    year: defaultYear,
    period: config.defaultPeriod ?? (config.usePeriod ? "1" : ""),
    from_period: "1",
    to_period: "12",
    date_from: "",
    date_to: "",
    doc_code: "",
    from_doc_code: "",
    to_doc_code: "",
    account_code: "",
    from_account: "",
    to_account: "",
    partner_code: "",
    option: config.defaultOption ?? (config.options?.[0]?.value || "1"),
    stat_mode: config.defaultStatMode ?? (config.statModes?.[0]?.value || "1"),
    sort_mode: config.defaultSortMode ?? (config.sortModes?.[0]?.value || "1"),
    select_mode: config.defaultSelectMode ?? (config.selectModes?.[0]?.value || "2"),
    group_by: config.defaultGroupBy ?? (config.groupByOptions?.[0]?.value || "doc_code"),
    source: config.defaultSource ?? (config.sourceOptions?.[0]?.value || "GSKGMM"),
    lang: "1",
    search: "",
  }
}

export function GlReportShell({ reportKey }: { reportKey: string }) {
  const router = useRouter()
  const config = GL_REPORT_CONFIGS[reportKey] || GL_REPORT_CONFIGS.glr110

  const [meta, setMeta] = useState<GlReportMeta>({
    companies: [],
    branches: [],
    prefixes: [],
    departments: [],
    doc_codes: [],
    years: [],
  })
  const [filter, setFilter] = useState<GlReportFilterState>(() =>
    createInitialFilter(config)
  )
  const [rows, setRows] = useState<GlReportRow[]>([])
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [companyName, setCompanyName] = useState<string>("")
  const [subtitleText, setSubtitleText] = useState<string>("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  const [printOpen, setPrintOpen] = useState(false)
  const [lookupTarget, setLookupTarget] = useState<GlReportLookupTarget | null>(null)
  const [voucherModal, setVoucherModal] = useState<{
    open: boolean
    docCode?: string
    docNo?: number | string
    branchCode?: string
  }>({ open: false })
  const [accountModal, setAccountModal] = useState<{
    open: boolean
    accountCode?: string
  }>({ open: false })

  const loadMeta = useCallback(async (cmpCode: string) => {
    try {
      const qs = new URLSearchParams({ company_code: cmpCode || "99" })
      const res = await fetch(`${GL_API_BASE}/reports/meta?${qs.toString()}`)
      if (!res.ok) return
      const json = await res.json()
      const years: string[] = Array.isArray(json?.years)
        ? json.years.map((y: unknown) => String(y ?? "").trim()).filter(Boolean)
        : []
      setMeta({
        companies: Array.isArray(json?.companies) ? json.companies : [],
        branches: Array.isArray(json?.branches) ? json.branches : [],
        prefixes: Array.isArray(json?.prefixes) ? json.prefixes : [],
        departments: Array.isArray(json?.departments) ? json.departments : [],
        doc_codes: Array.isArray(json?.doc_codes) ? json.doc_codes : [],
        years,
        fiscal_dates: Array.isArray(json?.fiscal_dates) ? json.fiscal_dates : [],
      })
      if (years.length > 0) {
        setFilter((prev) =>
          years.includes(prev.year) ? prev : { ...prev, year: years[0] }
        )
      }
    } catch {
      // Keep graceful empty metadata
    }
  }, [])

  useEffect(() => {
    loadMeta(filter.company_code || "99")
  }, [filter.company_code, loadMeta])

  const buildQueryParams = useCallback(
    (f: GlReportFilterState): URLSearchParams => {
      const qs = new URLSearchParams()
      if (config.useCompany && f.company_code) qs.set("company_code", f.company_code)
      if (config.useBranch && f.branch_code) qs.set("branch_code", f.branch_code)
      if (config.usePrefix && f.prefix_code.trim()) qs.set("prefix_code", f.prefix_code.trim())
      if (config.useDept && f.dept_code) qs.set("dept_code", f.dept_code)
      if (config.useMultiDept && f.depts.trim()) qs.set("depts", f.depts.trim())
      if (config.useDeptRange) {
        if (f.from_dept.trim()) qs.set("from_dept", f.from_dept.trim())
        if (f.to_dept.trim()) qs.set("to_dept", f.to_dept.trim())
      }
      if (config.useCodeId && f.code_id.trim()) qs.set("code_id", f.code_id.trim())
      if (config.useYear && f.year) qs.set("year", f.year)
      if (config.usePeriod && f.period) qs.set("period", f.period)
      if (config.usePeriodRange) {
        if (f.from_period) qs.set("from_period", f.from_period)
        if (f.to_period) qs.set("to_period", f.to_period)
      }
      if (config.useDateRange) {
        if (f.date_from.trim()) qs.set("date_from", f.date_from.trim())
        if (f.date_to.trim()) qs.set("date_to", f.date_to.trim())
      }
      if (config.useDocCode && f.doc_code.trim()) qs.set("doc_code", f.doc_code.trim())
      if (config.useDocCodeRange) {
        if (f.from_doc_code.trim()) qs.set("from_doc_code", f.from_doc_code.trim())
        if (f.to_doc_code.trim()) qs.set("to_doc_code", f.to_doc_code.trim())
      }
      if (config.useAccount && f.account_code.trim()) qs.set("account_code", f.account_code.trim())
      if (config.useAccountRange) {
        if (f.from_account.trim()) qs.set("from_account", f.from_account.trim())
        if (f.to_account.trim()) qs.set("to_account", f.to_account.trim())
      }
      if (config.usePartner && f.partner_code.trim()) qs.set("partner_code", f.partner_code.trim())
      if (config.options && f.option) qs.set("option", f.option)
      if (config.statModes && f.stat_mode) qs.set("stat_mode", f.stat_mode)
      if (config.sortModes && f.sort_mode) qs.set("sort_mode", f.sort_mode)
      if (config.selectModes && f.select_mode) qs.set("select_mode", f.select_mode)
      if (config.groupByOptions && f.group_by) qs.set("group_by", f.group_by)
      if (config.sourceOptions && f.source) qs.set("source", f.source)
      if (config.useLang && f.lang) qs.set("lang", f.lang)
      if (config.useSearch !== false && f.search.trim()) qs.set("search", f.search.trim())
      return qs
    },
    [config]
  )

  const fetchReport = useCallback(
    async (f: GlReportFilterState) => {
      setLoading(true)
      setError(null)
      try {
        const qs = buildQueryParams(f)
        const url = `${GL_API_BASE}${config.endpoint}${qs.toString() ? `?${qs.toString()}` : ""}`
        const res = await fetch(url)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(extractApiError(json, "ไม่สามารถดึงข้อมูลรายงานได้"))
        }
        const items: GlReportRow[] = Array.isArray(json?.items) ? json.items : []
        setRows(items)
        setSummary(json?.summary && typeof json.summary === "object" ? json.summary : {})
        setCompanyName(String(json?.company_name || "").trim())
        setSubtitleText(String(json?.subtitle || "").trim())
        setPage(1)
        setSelectedRow(null)
      } catch (err) {
        setError(extractApiError(err, "ไม่สามารถดึงข้อมูลรายงานได้"))
        setRows([])
        setSummary({})
      } finally {
        setLoading(false)
      }
    },
    [buildQueryParams, config.endpoint]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchReport(filter)
    }, 120)
    return () => clearTimeout(timer)
  }, [
    filter.company_code,
    filter.branch_code,
    filter.dept_code,
    filter.year,
    filter.period,
    filter.from_period,
    filter.to_period,
    filter.option,
    filter.stat_mode,
    filter.sort_mode,
    filter.select_mode,
    filter.group_by,
    filter.source,
    filter.lang,
    fetchReport,
  ])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (lookupTarget || voucherModal.open || accountModal.open) return
      if (e.key === "F8") {
        e.preventDefault()
        if (rows.length > 0) setPrintOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else router.push("/gl")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [lookupTarget, voucherModal.open, accountModal.open, printOpen, rows.length, router])

  const columns = useMemo(() => config.getColumns(filter), [config, filter])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return rows.slice(start, start + PAGE_SIZE)
  }, [rows, safePage])

  const normalRowCount = useMemo(
    () => rows.filter((r) => getRowType(r) === "normal").length,
    [rows]
  )

  const resolvedCompanyName = useMemo(() => {
    if (companyName) return companyName
    if (!filter.company_code) return "ทุกบริษัท"
    const found = meta.companies.find((c) => c.code === filter.company_code)
    return found ? `${found.code} — ${found.name}` : `บริษัท ${filter.company_code}`
  }, [companyName, filter.company_code, meta.companies])

  const criteriaLines = useMemo(() => {
    const list: { label: string; value: string }[] = []
    if (config.useCompany) list.push({ label: "บริษัท", value: resolvedCompanyName })
    if (config.useBranch && filter.branch_code) list.push({ label: "สาขา", value: filter.branch_code })
    if (config.useYear && filter.year) list.push({ label: "ปีบัญชี", value: `20${filter.year.slice(-2)}` })
    if (config.usePeriod && filter.period) list.push({ label: "งวดบัญชี", value: `งวดที่ ${filter.period}` })
    if (config.usePeriodRange) list.push({ label: "ช่วงงวด", value: `งวดที่ ${filter.from_period} ถึง ${filter.to_period}` })
    if (config.useDateRange && (filter.date_from || filter.date_to)) {
      list.push({ label: "ช่วงวันที่", value: `${filter.date_from || "-"} ถึง ${filter.date_to || "-"}` })
    }
    if (config.usePrefix && filter.prefix_code) list.push({ label: "หน่วยงาน", value: filter.prefix_code })
    if (config.useAccount && filter.account_code) list.push({ label: "รหัสบัญชี", value: filter.account_code })
    if (config.useAccountRange && (filter.from_account || filter.to_account)) {
      list.push({ label: "ช่วงรหัสบัญชี", value: `${filter.from_account || "-"} ถึง ${filter.to_account || "-"}` })
    }
    if (config.useDocCode && filter.doc_code) list.push({ label: "รหัสเอกสาร", value: filter.doc_code })
    if (config.useDocCodeRange && (filter.from_doc_code || filter.to_doc_code)) {
      list.push({ label: "ช่วงรหัสเอกสาร", value: `${filter.from_doc_code || "-"} ถึง ${filter.to_doc_code || "-"}` })
    }
    if (config.usePartner && filter.partner_code) list.push({ label: "รหัสคู่ค้า", value: filter.partner_code })
    return list
  }, [config, filter, resolvedCompanyName])

  const handleExportExcel = () => {
    const paramsObj: Record<string, string> = {}
    for (const c of criteriaLines) paramsObj[c.label] = c.value

    const headers = columns.map((c) =>
      c.groupHeader ? `${c.groupHeader} - ${c.header}` : c.header
    )
    const exportRows = rows.map((row) =>
      columns.map((col) => {
        const val = formatGlReportCellValue(col, row, filter, true)
        if (typeof val === "number" || typeof val === "string") return val
        return String(val ?? "")
      })
    )
    const summaryObj: Record<string, string | number> = {
      "จำนวนรายการทั้งหมด": normalRowCount,
    }
    for (const sf of config.summaryFields || []) {
      const raw = getRowVal(summary, sf.key, sf.altKeys)
      summaryObj[sf.label] =
        sf.format === "money" ? Number(raw ?? 0) : Number(raw ?? 0)
    }

    exportReportToExcel({
      reportCode: config.excelName,
      reportTitle: config.title,
      params: paramsObj,
      headers,
      rows: exportRows,
      summary: summaryObj,
    })
  }

  const handleRowDoubleClick = (row: GlReportRow) => {
    if (config.drillDown === "voucher") {
      const dno = row.doc_no
      const dcd = String(row.doc_code ?? "").trim()
      if (dno && Number(dno) > 0) {
        setVoucherModal({
          open: true,
          docCode: dcd,
          docNo: dno as number | string,
          branchCode: String(row.branch_code ?? filter.branch_code ?? ""),
        })
      }
    } else if (config.drillDown === "account") {
      const acc = String(row.account_code ?? row.compact_code ?? "").trim()
      if (acc) {
        setAccountModal({ open: true, accountCode: acc })
      }
    }
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Header + FilterBar (shrink-0, ZERO buttons in top title row) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
              {config.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {config.subtitle}
            </p>
          </div>
        </div>

        <GlReportFilterBar
          config={config}
          meta={meta}
          filter={filter}
          loading={loading}
          onChange={(patch) => setFilter((prev) => ({ ...prev, ...patch }))}
          onSearch={() => fetchReport(filter)}
          onOpenLookup={(t) => setLookupTarget(t)}
        />

        {error && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Main Table — Table-Only Scroll Lock */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3">
        <GlReportTable
          columns={columns}
          rows={pagedRows}
          filter={filter}
          loading={loading}
          page={safePage}
          pageSize={PAGE_SIZE}
          selectedRow={selectedRow}
          onSelectRow={setSelectedRow}
          onRowDoubleClick={config.drillDown && config.drillDown !== "none" ? handleRowDoubleClick : undefined}
        />
      </div>

      {/* Pinned Footer (shrink-0) */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              พบทั้งหมด{" "}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {normalRowCount.toLocaleString("th-TH")}
              </strong>{" "}
              รายการ
            </span>
            {(config.summaryFields || []).map((sf) => {
              const raw = getRowVal(summary, sf.key, sf.altKeys)
              const valStr =
                sf.format === "money"
                  ? fmtReportMoney(raw ?? 0)
                  : Number(raw ?? 0).toLocaleString("th-TH")
              return (
                <span key={sf.key}>
                  {sf.label}:{" "}
                  <strong
                    className={cn(
                      "font-mono",
                      sf.tone === "emerald"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : sf.tone === "rose"
                          ? "text-rose-700 dark:text-rose-400"
                          : "text-slate-900 dark:text-slate-100"
                    )}
                  >
                    {valStr}
                  </strong>
                  {sf.unit ? ` ${sf.unit}` : ""}
                </span>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-border/50">
          <span className="text-[11px] text-slate-500">
            F4: ค้นหารหัส | F8: พิมพ์รายงาน | F3: ออก
            {config.drillDown === "voucher"
              ? " · ดับเบิลคลิกที่แถวเพื่อดูใบสำคัญ"
              : config.drillDown === "account"
                ? " · ดับเบิลคลิกที่แถวเพื่อดูรายละเอียดบัญชี"
                : ""}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={rows.length === 0}
              onClick={() => setPrintOpen(true)}
              className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์รายงาน (F8)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={rows.length === 0}
              onClick={handleExportExcel}
              className="h-7 px-3 text-xs gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              ส่งออก Excel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => router.push("/gl")}
              className="h-7 px-3 text-xs gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {/* Print Modal (Full Dataset) */}
      <GlReportPrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        config={config}
        columns={columns}
        rows={rows}
        summary={summary}
        filter={filter}
        companyName={resolvedCompanyName}
        subtitleText={subtitleText}
        criteriaLines={criteriaLines}
      />

      {/* F4 Lookup Modals */}
      <GlAccountLookupModal
        open={lookupTarget === "account" || lookupTarget === "from_account" || lookupTarget === "to_account"}
        onOpenChange={(o) => { if (!o) setLookupTarget(null) }}
        companyCode={filter.company_code || "99"}
        detailOnly={false}
        onSelect={(item) => {
          const code = item.full_account_code || item.account_code
          if (lookupTarget === "account") setFilter((p) => ({ ...p, account_code: code }))
          else if (lookupTarget === "from_account") setFilter((p) => ({ ...p, from_account: code, to_account: p.to_account || code }))
          else if (lookupTarget === "to_account") setFilter((p) => ({ ...p, to_account: code }))
          setLookupTarget(null)
        }}
      />
      <GlPrefixLookupModal
        open={lookupTarget === "prefix"}
        onOpenChange={(o) => { if (!o) setLookupTarget(null) }}
        companyCode={filter.company_code || "99"}
        onSelect={(item) => {
          setFilter((p) => ({ ...p, prefix_code: item.prefix_code }))
          setLookupTarget(null)
        }}
      />
      <GlDocCodeLookupModal
        open={lookupTarget === "doc_code" || lookupTarget === "from_doc_code" || lookupTarget === "to_doc_code"}
        onOpenChange={(o) => { if (!o) setLookupTarget(null) }}
        onSelect={(item) => {
          const code = item.code.slice(0, 3).toUpperCase()
          if (lookupTarget === "doc_code") setFilter((p) => ({ ...p, doc_code: code }))
          else if (lookupTarget === "from_doc_code") setFilter((p) => ({ ...p, from_doc_code: code, to_doc_code: p.to_doc_code || code }))
          else if (lookupTarget === "to_doc_code") setFilter((p) => ({ ...p, to_doc_code: code }))
          setLookupTarget(null)
        }}
      />
      <GlCustomerLookupModal
        open={lookupTarget === "partner_cust"}
        onOpenChange={(o) => { if (!o) setLookupTarget(null) }}
        onSelect={(item) => {
          setFilter((p) => ({ ...p, partner_code: item.code }))
          setLookupTarget(null)
        }}
      />
      <GlVendorLookupModal
        open={lookupTarget === "partner_vend"}
        onOpenChange={(o) => { if (!o) setLookupTarget(null) }}
        onSelect={(item) => {
          setFilter((p) => ({ ...p, partner_code: item.code }))
          setLookupTarget(null)
        }}
      />

      {/* Drill-down Detail Modals */}
      <GlVoucherDetailModal
        open={voucherModal.open}
        onOpenChange={(o) => setVoucherModal((p) => ({ ...p, open: o }))}
        docCode={voucherModal.docCode}
        docNo={voucherModal.docNo}
        companyCode={filter.company_code || "99"}
        branchCode={voucherModal.branchCode}
        year={filter.year}
      />
      <GlAccountDetailModal
        open={accountModal.open}
        onOpenChange={(o) => setAccountModal((p) => ({ ...p, open: o }))}
        accountCode={accountModal.accountCode}
        companyCode={filter.company_code || "99"}
        year={filter.year}
      />
    </div>
  )
}
