"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  LogOut,
  RefreshCw,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  extractApiError,
  formatGlAccountCode,
  GL_API_BASE,
} from "../_shared/glUtils"
import {
  GlAccountLookupModal,
  GlPrefixLookupModal,
} from "../_shared/GlLookupModals"
import { GlDocCodeLookupModal } from "../_shared/GlLinkingLookups"
import {
  GlAccountDetailModal,
  GlVoucherDetailModal,
} from "../_shared/GlDetailModals"
import { Glq110CriteriaBar } from "./Glq110CriteriaBar"
import { Glq110AnalyticsPanel } from "./Glq110AnalyticsPanel"
import { Glq110DataTable } from "./Glq110DataTable"
import {
  GLQ_MODE_CONFIG,
  GLQMode,
  GlqAccountModalState,
  GlqBranchOption,
  GlqCompanyOption,
  GlqMetadataResponse,
  GlqNavSnapshot,
  GlqRow,
  GlqSummaryMeta,
  GlqVoucherModalState,
} from "./types"
import {
  annotateGroupedRows,
  exportGlqToExcel,
  formatSignedAmount,
  normalizeYear2,
  PAGE_SIZE,
} from "./glq110Utils"

export default function Glq110Page() {
  const router = useRouter()
  const metaAppliedRef = useRef(false)

  const [mode, setMode] = useState<GLQMode>("F1")
  const [navHistory, setNavHistory] = useState<GlqNavSnapshot[]>([])

  const [companies, setCompanies] = useState<GlqCompanyOption[]>([])
  const [branches, setBranches] = useState<GlqBranchOption[]>([])
  const [years, setYears] = useState<string[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [year, setYear] = useState(() => normalizeYear2(new Date().getFullYear()))
  const [period, setPeriod] = useState<number>(() => new Date().getMonth() + 1)

  const [accountCode, setAccountCode] = useState("")
  const [prefixCode, setPrefixCode] = useState("")
  const [docCode, setDocCode] = useState("")
  const [docNo, setDocNo] = useState("")
  const [searchInput, setSearchInput] = useState("")

  const [items, setItems] = useState<GlqRow[]>([])
  const [total, setTotal] = useState(0)
  const [summaryMeta, setSummaryMeta] = useState<GlqSummaryMeta>({})
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null)
  const [highlightedRowKey, setHighlightedRowKey] = useState<string | null>(null)
  const [showAnalytics, setShowAnalytics] = useState(false)

  const [accountLookupOpen, setAccountLookupOpen] = useState(false)
  const [prefixLookupOpen, setPrefixLookupOpen] = useState(false)
  const [docCodeLookupOpen, setDocCodeLookupOpen] = useState(false)

  const [voucherModal, setVoucherModal] = useState<GlqVoucherModalState>({
    open: false,
    docCode: "",
    docNo: "",
    branchCode: "00",
  })
  const [accountModal, setAccountModal] = useState<GlqAccountModalState>({
    open: false,
    accountCode: "",
  })

  // Load metadata (companies, branches, years, default_year, default_period)
  useEffect(() => {
    let active = true
    async function loadMeta() {
      try {
        const res = await fetch(
          `${GL_API_BASE}/glq110/metadata?company_code=${encodeURIComponent(companyCode)}`
        )
        if (!res.ok || !active) return
        const meta: GlqMetadataResponse = await res.json()
        if (!active) return
        if (Array.isArray(meta.companies) && meta.companies.length > 0) {
          setCompanies(meta.companies)
        }
        if (Array.isArray(meta.branches)) {
          setBranches(meta.branches)
        }
        if (Array.isArray(meta.years) && meta.years.length > 0) {
          setYears(meta.years.map((y) => normalizeYear2(y)))
        }
        if (!metaAppliedRef.current) {
          metaAppliedRef.current = true
          if (meta.default_year !== undefined && meta.default_year !== null && String(meta.default_year).trim()) {
            setYear(normalizeYear2(meta.default_year))
          }
          if (meta.default_period && Number(meta.default_period) >= 1 && Number(meta.default_period) <= 12) {
            setPeriod(Number(meta.default_period))
          }
        }
      } catch {
        // Keep defaults gracefully
      }
    }
    loadMeta()
    return () => {
      active = false
    }
  }, [companyCode])

  const buildModeUrl = useCallback(
    (targetLimit: number, targetOffset: number): string => {
      const yr2 = normalizeYear2(year)
      if (mode === "F1") {
        const qs = new URLSearchParams({
          company_code: companyCode,
          limit: String(targetLimit),
          offset: String(targetOffset),
        })
        if (searchInput.trim()) qs.set("search", searchInput.trim())
        if (accountCode.trim()) qs.set("start_account", accountCode.trim())
        return `${GL_API_BASE}/accounts?${qs.toString()}`
      }
      if (mode === "F2") {
        const qs = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode || "ALL",
          year: yr2,
          period: String(period),
          doc_code: docCode.trim() ? docCode.trim().toUpperCase() : "ALL",
          limit: String(targetLimit),
          offset: String(targetOffset),
        })
        if (prefixCode.trim()) qs.set("prefix_code", prefixCode.trim())
        if (accountCode.trim()) qs.set("account_code", accountCode.trim())
        if (docNo.trim()) qs.set("doc_no", docNo.trim())
        if (searchInput.trim()) qs.set("search", searchInput.trim())
        return `${GL_API_BASE}/glq110/f2-by-doc?${qs.toString()}`
      }
      if (mode === "F3") {
        const qs = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode || "ALL",
          year: yr2,
          period: String(period),
          limit: String(targetLimit),
          offset: String(targetOffset),
        })
        if (accountCode.trim()) qs.set("account_code", accountCode.trim())
        if (prefixCode.trim()) qs.set("prefix_code", prefixCode.trim())
        if (docCode.trim()) qs.set("doc_code", docCode.trim().toUpperCase())
        if (docNo.trim()) qs.set("doc_no", docNo.trim())
        if (searchInput.trim()) qs.set("search", searchInput.trim())
        return `${GL_API_BASE}/glq110/f3-by-account?${qs.toString()}`
      }
      const qs = new URLSearchParams({
        mode,
        company_code: companyCode,
        year: yr2,
        period: String(period),
        limit: String(targetLimit),
        offset: String(targetOffset),
      })
      if (prefixCode.trim()) qs.set("prefix_code", prefixCode.trim())
      if (accountCode.trim()) qs.set("start_account", accountCode.trim())
      if (searchInput.trim()) qs.set("search", searchInput.trim())
      return `${GL_API_BASE}/glq110/trial-balance?${qs.toString()}`
    },
    [mode, companyCode, branchCode, year, period, accountCode, prefixCode, docCode, docNo, searchInput]
  )

  const fetchData = useCallback(async () => {
    setLoading(true)
    setFormError(null)
    try {
      const offset = (page - 1) * PAGE_SIZE
      const url = buildModeUrl(PAGE_SIZE, offset)
      const res = await fetch(url)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโหลดข้อมูลระบบบัญชีแยกประเภทได้"))
      }
      setItems(Array.isArray(json?.items) ? json.items : [])
      setTotal(Number(json?.total || 0))
      if (mode === "F1") {
        setSummaryMeta({})
      } else if (mode === "F2") {
        setSummaryMeta({
          docCodeName: json.doc_code_name,
          distinctVouchers: Number(json.distinct_vouchers || 0),
          totalDebit: Number(json.total_debit || 0),
          totalCredit: Number(json.total_credit || 0),
        })
      } else if (mode === "F3") {
        setSummaryMeta({
          formattedAccountCode: json.account_code,
          accountThaiName: json.account_thai_name,
          accountEngName: json.account_eng_name,
          balanceForward: Number(json.balance_forward || 0),
          totalDebit: Number(json.total_debit || 0),
          totalCredit: Number(json.total_credit || 0),
          balanceLeft: Number(json.balance_left || 0),
        })
      } else {
        setSummaryMeta({
          prefixName: json.prefix_name,
          totalCurrentDebit: Number(json.total_current_debit || 0),
          totalCurrentCredit: Number(json.total_current_credit || 0),
          totalYtdDebit: Number(json.total_ytd_debit || 0),
          totalYtdCredit: Number(json.total_ytd_credit || 0),
        })
      }
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถโหลดข้อมูลระบบบัญชีแยกประเภทได้"))
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [buildModeUrl, mode, page])

  useEffect(() => {
    const timer = setTimeout(fetchData, 100)
    return () => clearTimeout(timer)
  }, [fetchData])

  const groupedRows = useMemo(
    () => annotateGroupedRows(mode, items),
    [mode, items]
  )

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const pushSnapshot = useCallback(
    (rowKey?: string) => {
      setNavHistory((prev) => [
        ...prev,
        {
          mode,
          companyCode,
          branchCode,
          year,
          period,
          accountCode,
          prefixCode,
          docCode,
          docNo,
          searchInput,
          page,
          selectedRowKey: rowKey ?? selectedRowKey,
          label: GLQ_MODE_CONFIG[mode].shortTitle,
        },
      ])
    },
    [mode, companyCode, branchCode, year, period, accountCode, prefixCode, docCode, docNo, searchInput, page, selectedRowKey]
  )

  const handlePopHistory = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.length === 0) return prev
      const last = prev[prev.length - 1]
      setMode(last.mode)
      setCompanyCode(last.companyCode)
      setBranchCode(last.branchCode)
      setYear(last.year)
      setPeriod(last.period)
      setAccountCode(last.accountCode)
      setPrefixCode(last.prefixCode)
      setDocCode(last.docCode)
      setDocNo(last.docNo)
      setSearchInput(last.searchInput)
      setPage(last.page)
      setSelectedRowKey(last.selectedRowKey)
      setHighlightedRowKey(last.selectedRowKey)
      return prev.slice(0, -1)
    })
  }, [])

  const handleSwitchMode = useCallback((nextMode: GLQMode) => {
    setMode(nextMode)
    setPage(1)
    setSelectedRowKey(null)
    setHighlightedRowKey(null)
  }, [])

  const handleDrillToF3 = useCallback(
    (targetAcc: string, targetPrefix?: string, rowKey?: string) => {
      if (!targetAcc || targetAcc === "-") return
      pushSnapshot(rowKey)
      setAccountCode(targetAcc)
      if (targetPrefix !== undefined) {
        setPrefixCode(targetPrefix.replace(/-/g, ""))
      }
      setSearchInput("")
      setPage(1)
      setSelectedRowKey(null)
      setHighlightedRowKey(null)
      setMode("F3")
    },
    [pushSnapshot]
  )

  const handleDrillToF4 = useCallback(
    (targetPrefix: string, rowKey?: string) => {
      if (!targetPrefix) return
      pushSnapshot(rowKey)
      setPrefixCode(targetPrefix.replace(/-/g, ""))
      setSearchInput("")
      setPage(1)
      setSelectedRowKey(null)
      setHighlightedRowKey(null)
      setMode("F4")
    },
    [pushSnapshot]
  )

  const handleDrillToF2 = useCallback(
    (targetDocCode: string, targetDocNo?: number | string, rowKey?: string) => {
      if (!targetDocCode) return
      pushSnapshot(rowKey)
      setDocCode(targetDocCode)
      setDocNo(targetDocNo ? String(targetDocNo) : "")
      setSearchInput("")
      setPage(1)
      setSelectedRowKey(null)
      setHighlightedRowKey(null)
      setMode("F2")
    },
    [pushSnapshot]
  )

  const handleBackOrExit = useCallback(() => {
    if (navHistory.length > 0) {
      handlePopHistory()
    } else {
      router.push("/gl")
    }
  }, [navHistory.length, handlePopHistory, router])

  const hasAnyModalOpen =
    accountLookupOpen ||
    prefixLookupOpen ||
    docCodeLookupOpen ||
    voucherModal.open ||
    accountModal.open

  useEffect(() => {
    if (hasAnyModalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleSwitchMode("F1")
      } else if (e.key === "F2") {
        e.preventDefault()
        handleSwitchMode("F2")
      } else if (e.key === "F3") {
        e.preventDefault()
        handleSwitchMode("F3")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleSwitchMode("F4")
      } else if (e.key === "F5") {
        e.preventDefault()
        handleSwitchMode("F5")
      } else if (e.key === "F6") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        handleBackOrExit()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [hasAnyModalOpen, handleSwitchMode, fetchData, handleBackOrExit])

  const resolvedCompanyName = useMemo(() => {
    const c = companies.find((x) => x.code === companyCode)
    return c?.thai_name || c?.name || companyCode
  }, [companies, companyCode])

  const resolvedBranchName = useMemo(() => {
    if (!branchCode || branchCode === "ALL") return "ทั้งหมด"
    const b = branches.find((x) => x.code === branchCode)
    return b?.thai_name || b?.name || branchCode
  }, [branches, branchCode])

  const handleExportExcel = async () => {
    if (exporting) return
    setExporting(true)
    setFormError(null)
    try {
      const res = await fetch(buildModeUrl(2000, 0))
      const json = res.ok ? await res.json().catch(() => ({})) : {}
      const exportRows: GlqRow[] =
        Array.isArray(json?.items) && json.items.length > 0 ? json.items : items
      if (exportRows.length === 0) {
        setFormError("ไม่มีรายการข้อมูลสำหรับส่งออกไฟล์")
        return
      }
      exportGlqToExcel({
        mode,
        items: exportRows,
        companyCode,
        companyName: resolvedCompanyName,
        branchCode,
        branchName: resolvedBranchName,
        year,
        period,
      })
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถส่งออกข้อมูลเป็นไฟล์ได้"))
    } finally {
      setExporting(false)
    }
  }

  const handleResetFilters = () => {
    setAccountCode("")
    setPrefixCode("")
    setDocCode("")
    setDocNo("")
    setSearchInput("")
    setFormError(null)
    setPage(1)
    setSelectedRowKey(null)
    setHighlightedRowKey(null)
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Top Header (ZERO buttons, pure Thai) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 flex items-center gap-3">
        <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
          <BookOpen className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
            สอบถามข้อมูลระบบบัญชีแยกประเภท
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {GLQ_MODE_CONFIG[mode].thaiTitle} — {GLQ_MODE_CONFIG[mode].subtitle}
          </p>
        </div>
      </div>

      {/* Mode Strip (F1-F5) + Compact 2-Row Inline h-7 Criteria Bar */}
      <Glq110CriteriaBar
        mode={mode}
        onModeChange={handleSwitchMode}
        companies={companies}
        branches={branches}
        years={years}
        companyCode={companyCode}
        onCompanyChange={(c) => {
          setCompanyCode(c)
          setBranchCode("ALL")
          setPage(1)
          setHighlightedRowKey(null)
        }}
        branchCode={branchCode}
        onBranchChange={(b) => {
          setBranchCode(b)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        year={year}
        onYearChange={(y) => {
          setYear(y)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        period={period}
        onPeriodChange={(p) => {
          setPeriod(p)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        accountCode={accountCode}
        onAccountCodeChange={(a) => {
          setAccountCode(a)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        prefixCode={prefixCode}
        onPrefixCodeChange={(p) => {
          setPrefixCode(p)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        docCode={docCode}
        onDocCodeChange={(d) => {
          setDocCode(d)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        docNo={docNo}
        onDocNoChange={(n) => {
          setDocNo(n)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        searchInput={searchInput}
        onSearchChange={(s) => {
          setSearchInput(s)
          setPage(1)
          setHighlightedRowKey(null)
        }}
        onOpenAccountLookup={() => setAccountLookupOpen(true)}
        onOpenPrefixLookup={() => setPrefixLookupOpen(true)}
        onOpenDocCodeLookup={() => setDocCodeLookupOpen(true)}
        onResetFilters={handleResetFilters}
        formError={formError}
        onDismissError={() => setFormError(null)}
      />

      {/* Collapsible Summary Panel */}
      {showAnalytics && (
        <Glq110AnalyticsPanel
          mode={mode}
          year={year}
          period={period}
          total={total}
          docCode={docCode}
          accountCode={accountCode}
          prefixCode={prefixCode}
          summaryMeta={summaryMeta}
          items={items}
          onClose={() => setShowAnalytics(false)}
        />
      )}

      {/* Table-Only Scroll Lock Region */}
      <Glq110DataTable
        mode={mode}
        rows={groupedRows}
        loading={loading}
        page={page}
        pageSize={PAGE_SIZE}
        selectedRowKey={selectedRowKey}
        highlightedRowKey={highlightedRowKey}
        onSelectRow={(k) => {
          setSelectedRowKey(k)
          setHighlightedRowKey(null)
        }}
        onOpenVoucherModal={(dcd, dno, brn) =>
          setVoucherModal({
            open: true,
            docCode: dcd || docCode || "ALL",
            docNo: dno,
            branchCode: brn || (branchCode !== "ALL" ? branchCode : "00"),
          })
        }
        onOpenAccountModal={(acc) =>
          setAccountModal({ open: true, accountCode: acc })
        }
        onDrillToF3={handleDrillToF3}
        onDrillToF4={handleDrillToF4}
        onDrillToF2={handleDrillToF2}
      />

      {/* Pinned Footer (shrink-0) */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              ทั้งหมด{" "}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {total.toLocaleString()}
              </strong>{" "}
              รายการ (หน้าละ {PAGE_SIZE} แถว)
            </span>
            {mode === "F2" && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  รวมเดบิต:{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatSignedAmount(summaryMeta.totalDebit)}
                  </strong>
                </span>
                <span>
                  รวมเครดิต:{" "}
                  <strong className="font-mono text-rose-700 dark:text-rose-400">
                    {formatSignedAmount(summaryMeta.totalCredit)}
                  </strong>
                </span>
              </>
            )}
            {mode === "F3" && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  ยอดยกมา:{" "}
                  <strong className="font-mono text-amber-700 dark:text-amber-400">
                    {formatSignedAmount(summaryMeta.balanceForward)}
                  </strong>
                </span>
                <span>
                  ยอดคงเหลือ:{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatSignedAmount(summaryMeta.balanceLeft)}
                  </strong>
                </span>
              </>
            )}
            {(mode === "F4" || mode === "F5") && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  ยอดสะสมเดบิต:{" "}
                  <strong className="font-mono text-sky-700 dark:text-sky-400">
                    {formatSignedAmount(summaryMeta.totalYtdDebit)}
                  </strong>
                </span>
                <span>
                  ยอดสะสมเครดิต:{" "}
                  <strong className="font-mono text-rose-700 dark:text-rose-400">
                    {formatSignedAmount(summaryMeta.totalYtdCredit)}
                  </strong>
                </span>
              </>
            )}
            <span className="text-[11px] text-slate-400 hidden xl:inline">
              (ดับเบิลคลิกที่แถวเพื่อดูรายละเอียดหรือเจาะลึกข้อมูล)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {page} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-border/50">
          <span className="text-[11px] text-slate-500">
            F1-F5: สลับโหมดสอบถาม | F6: รีเฟรช | F12: ย้อนกลับ
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={showAnalytics ? "default" : "outline"}
              onClick={() => setShowAnalytics((v) => !v)}
              className={cn(
                "h-7 px-3 text-xs gap-1",
                showAnalytics && "bg-emerald-600 hover:bg-emerald-700 text-white"
              )}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              สรุปภาพรวม
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={fetchData}
              className="h-7 px-3 text-xs gap-1"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              รีเฟรช (F6)
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={exporting || total === 0}
              onClick={handleExportExcel}
              className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? "กำลังส่งออก..." : "ส่งออก Excel"}
            </Button>
            {navHistory.length > 0 ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handlePopHistory}
                  className="h-7 px-3 text-xs border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-700 font-semibold gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  ย้อนกลับ ({navHistory[navHistory.length - 1].label}) (F12)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/gl")}
                  className="h-7 px-3 text-xs gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ออก
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => router.push("/gl")}
                className="h-7 px-3 text-xs gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                ออก (F12)
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Shared F4 Lookup Modals */}
      <GlAccountLookupModal
        open={accountLookupOpen}
        onOpenChange={setAccountLookupOpen}
        companyCode={companyCode}
        detailOnly={true}
        onSelect={(item) => {
          setAccountCode(item.full_account_code || formatGlAccountCode(item.account_code))
          setPage(1)
          setHighlightedRowKey(null)
          setAccountLookupOpen(false)
        }}
      />
      <GlPrefixLookupModal
        open={prefixLookupOpen}
        onOpenChange={setPrefixLookupOpen}
        companyCode={companyCode}
        onSelect={(item) => {
          setPrefixCode(item.prefix_code)
          setPage(1)
          setHighlightedRowKey(null)
          setPrefixLookupOpen(false)
        }}
      />
      <GlDocCodeLookupModal
        open={docCodeLookupOpen}
        onOpenChange={setDocCodeLookupOpen}
        onSelect={(item) => {
          setDocCode(item.code.slice(0, 3).toUpperCase())
          setPage(1)
          setHighlightedRowKey(null)
          setDocCodeLookupOpen(false)
        }}
      />

      {/* Shared Detail Modals */}
      <GlVoucherDetailModal
        open={voucherModal.open}
        onOpenChange={(o) => setVoucherModal((prev) => ({ ...prev, open: o }))}
        docCode={voucherModal.docCode}
        docNo={voucherModal.docNo}
        companyCode={companyCode}
        branchCode={voucherModal.branchCode}
        year={normalizeYear2(year)}
      />
      <GlAccountDetailModal
        open={accountModal.open}
        onOpenChange={(o) => setAccountModal((prev) => ({ ...prev, open: o }))}
        accountCode={accountModal.accountCode}
        companyCode={companyCode}
        year={normalizeYear2(year)}
      />
    </div>
  )
}
