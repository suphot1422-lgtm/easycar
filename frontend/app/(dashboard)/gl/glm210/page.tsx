"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { BookOpen } from "lucide-react"
import { as400SortCompare } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
  formatGlAccountCode,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlDocCodeLookupModal } from "../_shared/GlLinkingLookups"
import { Glm210ListStep } from "./Glm210ListStep"
import { Glm210EntryStep } from "./Glm210EntryStep"
import {
  createBlankLine,
  getCurrentMonthRange,
  getTodayDmy,
  Glm210BranchOption,
  Glm210HeaderForm,
  Glm210LineForm,
  Glm210MetaResponse,
  Glm210SubLedgerPayload,
  Glm210VoucherSummary,
  SubLedgerLinkType,
} from "./types"

const PAGE_SIZE = 10

export default function Glm210Page() {
  const router = useRouter()
  const initRange = useMemo(() => getCurrentMonthRange(), [])
  const fallbackYear = String(new Date().getFullYear()).slice(-2)

  const [step, setStep] = useState<1 | 2>(1)

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [branches, setBranches] = useState<Glm210BranchOption[]>([])
  const [years, setYears] = useState<string[]>([fallbackYear])
  const [lockDateDmy, setLockDateDmy] = useState("")

  // Screen 1 filters
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [docCode, setDocCode] = useState("")
  const [yearFilter, setYearFilter] = useState("")
  const [periodFilter, setPeriodFilter] = useState("")
  const [dateFrom, setDateFrom] = useState(initRange.from)
  const [dateTo, setDateTo] = useState(initRange.to)
  const [statusFilter, setStatusFilter] = useState("")
  const [actionModeFilter, setActionModeFilter] = useState("")
  const [search, setSearch] = useState("")

  const [vouchers, setVouchers] = useState<Glm210VoucherSummary[]>([])
  const [totalDebit, setTotalDebit] = useState(0)
  const [totalCredit, setTotalCredit] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)
  const [listDocLookupOpen, setListDocLookupOpen] = useState(false)

  // Screen 2 state
  const [entryKey, setEntryKey] = useState(0)
  const [entryHeader, setEntryHeader] = useState<Glm210HeaderForm | null>(null)
  const [entryLines, setEntryLines] = useState<Glm210LineForm[]>([])

  const loadMeta = useCallback(async (cmpCode: string) => {
    try {
      const qs = new URLSearchParams({ company_code: cmpCode || "99" })
      const res = await fetch(`${GL_API_BASE}/glm210/meta?${qs.toString()}`)
      if (res.ok) {
        const meta: Glm210MetaResponse = await res.json()
        if (Array.isArray(meta.companies) && meta.companies.length > 0) {
          setCompanies(meta.companies)
        } else {
          const fallbackCmps = await fetchGlCompanies()
          if (fallbackCmps.length > 0) setCompanies(fallbackCmps)
        }
        if (Array.isArray(meta.branches)) {
          setBranches(meta.branches)
        }
        if (Array.isArray(meta.years) && meta.years.length > 0) {
          setYears(meta.years)
        } else {
          const fallbackYrs = await fetchGlYears(cmpCode)
          setYears(fallbackYrs)
        }
        setLockDateDmy(meta.lock_date_dmy || "")
        return
      }
      const [fallbackCmps, fallbackYrs] = await Promise.all([
        fetchGlCompanies(),
        fetchGlYears(cmpCode),
      ])
      if (fallbackCmps.length > 0) setCompanies(fallbackCmps)
      if (fallbackYrs.length > 0) setYears(fallbackYrs)
    } catch {
      const [fallbackCmps, fallbackYrs] = await Promise.all([
        fetchGlCompanies(),
        fetchGlYears(cmpCode),
      ])
      if (fallbackCmps.length > 0) setCompanies(fallbackCmps)
      if (fallbackYrs.length > 0) setYears(fallbackYrs)
    }
  }, [])

  useEffect(() => {
    loadMeta(companyCode)
  }, [companyCode, loadMeta])

  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        limit: "500",
        offset: "0",
      })
      if (branchCode) qs.set("branch_code", branchCode)
      if (docCode.trim()) qs.set("doc_code", docCode.trim().toUpperCase())
      if (yearFilter) qs.set("year", yearFilter)
      if (periodFilter) qs.set("period", periodFilter)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (statusFilter) qs.set("status", statusFilter)
      if (actionModeFilter) qs.set("action_mode", actionModeFilter)
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`${GL_API_BASE}/glm210/vouchers?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          extractApiError(json, "ไม่สามารถโหลดรายการใบสำคัญประจำวันได้")
        )
      }
      setVouchers(Array.isArray(json?.items) ? json.items : [])
      setTotalDebit(Number(json?.total_debit || 0))
      setTotalCredit(Number(json?.total_credit || 0))
    } catch (err) {
      setPageError(
        extractApiError(err, "ไม่สามารถโหลดรายการใบสำคัญประจำวันได้")
      )
      setVouchers([])
      setTotalDebit(0)
      setTotalCredit(0)
    } finally {
      setLoading(false)
    }
  }, [
    companyCode,
    branchCode,
    docCode,
    yearFilter,
    periodFilter,
    dateFrom,
    dateTo,
    statusFilter,
    actionModeFilter,
    search,
  ])

  const autoPostRanRef = useRef<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(fetchVouchers, 120)
    return () => clearTimeout(timer)
  }, [fetchVouchers])

  useEffect(() => {
    if (companyCode !== "99") return
    if (autoPostRanRef.current === companyCode) return
    autoPostRanRef.current = companyCode
    fetch(`${GL_API_BASE}/glm210/auto-post-prepaid?company_code=99`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Number(data.posted_count || 0) > 0) {
          setPageMsg(
            `ระบบตัดจ่ายค่าใช้จ่ายจ่ายล่วงหน้าอัตโนมัติ (เอกสาร 435) จำนวน ${data.posted_count} รายการเรียบร้อยแล้ว`
          )
          fetchVouchers()
        }
      })
      .catch(() => {})
  }, [companyCode, fetchVouchers])

  const sortedVouchers = useMemo(() => {
    return [...vouchers].sort((a, b) => {
      if (a.doc_date !== b.doc_date) return (b.doc_date || 0) - (a.doc_date || 0)
      const c1 = as400SortCompare(a.doc_code, b.doc_code)
      if (c1 !== 0) return c1
      return (b.doc_no || 0) - (a.doc_no || 0)
    })
  }, [vouchers])

  const totalPages = Math.max(1, Math.ceil(sortedVouchers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedVouchers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return sortedVouchers.slice(start, start + PAGE_SIZE)
  }, [sortedVouchers, safePage])

  const handleCreateNew = useCallback(() => {
    setPageError(null)
    setPageMsg(null)
    const now = new Date()
    const defaultBrn = branchCode || branches[0]?.code || "00"
    const cmpObj = companies.find((c) => c.code === companyCode)
    const brnObj = branches.find((b) => b.code === defaultBrn)
    const yrNum = parseInt(yearFilter || years[0] || fallbackYear, 10) || (now.getFullYear() % 100)
    const prdNum = parseInt(periodFilter, 10) || now.getMonth() + 1

    setEntryHeader({
      company_code: companyCode,
      company_name: cmpObj?.name || companyCode,
      branch_code: defaultBrn,
      branch_name: brnObj?.name || brnObj?.thai_name || defaultBrn,
      year: yrNum,
      period: prdNum,
      batch_no: 1,
      batch_amount: 0,
      doc_code: docCode.trim().toUpperCase(),
      doc_name: "",
      doc_no: 0,
      doc_date: getTodayDmy(),
      ref_code: "",
      ref_name: "",
      narration: "",
      status: "A",
      in_daily_file: true,
      is_locked_by_date: false,
      is_editable: true,
      is_cancellable: false,
      is_edit: false,
    })
    setEntryLines([createBlankLine(1), createBlankLine(2)])
    setEntryKey((k) => k + 1)
    setStep(2)
  }, [
    branchCode,
    branches,
    companies,
    companyCode,
    yearFilter,
    years,
    fallbackYear,
    periodFilter,
    docCode,
  ])

  const handleOpenVoucher = useCallback(async (v: Glm210VoucherSummary) => {
    setPageError(null)
    setPageMsg(null)
    try {
      const qs = new URLSearchParams()
      if (v.year) qs.set("year", String(v.year))
      const url = `${GL_API_BASE}/glm210/vouchers/${encodeURIComponent(v.company_code)}/${encodeURIComponent(v.branch_code)}/${encodeURIComponent(v.doc_code)}/${v.doc_no}?${qs.toString()}`
      const res = await fetch(url)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโหลดรายละเอียดใบสำคัญได้"))
      }

      const rawLines: Record<string, unknown>[] = Array.isArray(json.lines)
        ? json.lines
        : []
      const mappedLines: Glm210LineForm[] = rawLines.map((ln, idx) => {
        const acc = String(ln.account_code || "")
        return {
          id: `loaded-${idx}-${ln.seq_no || idx + 1}`,
          seq_no: Number(ln.seq_no || idx + 1),
          prefix_code: String(ln.prefix_code || ""),
          prefix_name: String(ln.prefix_name || ""),
          account_code: acc,
          full_account_code: String(
            ln.full_account_code || formatGlAccountCode(acc)
          ),
          account_name: String(ln.account_name || ""),
          narration: String(ln.narration || ""),
          cheque_no: String(ln.cheque_no || ""),
          debit: Number(ln.debit || 0),
          credit: Number(ln.credit || 0),
          status:
            String(ln.status || "A").toUpperCase() === "I" ? "I" : "A",
          link_type: (String(ln.link_type || "N").trim().toUpperCase() ||
            "N") as SubLedgerLinkType,
          ref_code: String(ln.ref_code || ""),
          ref_doc_code: String(ln.ref_doc_code || ""),
          ref_doc_no: String(ln.ref_doc_no || ""),
          ref_date_formatted: String(ln.ref_date_formatted || ""),
          sub_ledger:
            ln.sub_ledger && typeof ln.sub_ledger === "object"
              ? (ln.sub_ledger as Glm210SubLedgerPayload)
              : null,
        }
      })

      setEntryHeader({
        company_code: String(json.company_code || v.company_code),
        company_name: String(json.company_name || v.company_code),
        branch_code: String(json.branch_code || v.branch_code),
        branch_name: String(json.branch_name || v.branch_code),
        year: Number(json.year || v.year),
        period: Number(json.period || v.period),
        batch_no: Number(json.batch_no || v.batch_no || 0),
        batch_amount: Number(json.batch_amount || v.batch_amount || 0),
        doc_code: String(json.doc_code || v.doc_code),
        doc_name: String(json.doc_name || v.doc_name || ""),
        doc_no: Number(json.doc_no || v.doc_no),
        doc_date: String(json.doc_date_formatted || v.doc_date_formatted || ""),
        ref_code: String(json.ref_code || v.ref_code || ""),
        ref_name: "",
        narration: String(json.narration || v.narration || ""),
        status: String(json.status || "A").toUpperCase() === "I" ? "I" : "A",
        in_daily_file: Boolean(json.in_daily_file),
        is_locked_by_date: Boolean(json.is_locked_by_date),
        is_editable: Boolean(json.is_editable),
        is_cancellable: Boolean(json.is_cancellable),
        is_edit: true,
      })
      setEntryLines(
        mappedLines.length > 0
          ? mappedLines
          : [createBlankLine(1), createBlankLine(2)]
      )
      if (json.lock_date_dmy) setLockDateDmy(String(json.lock_date_dmy))
      setEntryKey((k) => k + 1)
      setStep(2)
    } catch (err) {
      setPageError(extractApiError(err, "ไม่สามารถโหลดรายละเอียดใบสำคัญได้"))
    }
  }, [])

  useEffect(() => {
    if (step !== 1 || listDocLookupOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleCreateNew()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, listDocLookupOpen, handleCreateNew, router])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Top Header (ZERO buttons, pure Thai) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 flex items-center gap-3">
        <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
          <BookOpen className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
            บันทึกการลงบัญชีประจำวัน
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {step === 1
              ? "รายการใบสำคัญลงบัญชีประจำวัน ตรวจสอบสถานะ ค้นหา และเลือกเอกสารเพื่อแก้ไขหรือดูข้อมูล"
              : "บันทึก แก้ไข ตรวจสอบสมดุลเดบิต-เครดิต เชื่อมระบบย่อย และสั่งพิมพ์ใบสำคัญ"}
          </p>
        </div>
      </div>

      {step === 1 && (
        <Glm210ListStep
          companies={companies}
          branches={branches}
          years={years}
          lockDateDmy={lockDateDmy}
          companyCode={companyCode}
          onCompanyChange={(c) => {
            setCompanyCode(c)
            setBranchCode("")
            setPage(1)
          }}
          branchCode={branchCode}
          onBranchChange={(b) => {
            setBranchCode(b)
            setPage(1)
          }}
          docCode={docCode}
          onDocCodeChange={(d) => {
            setDocCode(d)
            setPage(1)
          }}
          onOpenDocCodeLookup={() => setListDocLookupOpen(true)}
          year={yearFilter}
          onYearChange={(y) => {
            setYearFilter(y)
            setPage(1)
          }}
          period={periodFilter}
          onPeriodChange={(p) => {
            setPeriodFilter(p)
            setPage(1)
          }}
          dateFrom={dateFrom}
          onDateFromChange={(d) => {
            setDateFrom(d)
            setPage(1)
          }}
          dateTo={dateTo}
          onDateToChange={(d) => {
            setDateTo(d)
            setPage(1)
          }}
          onClearDates={() => {
            setDateFrom("")
            setDateTo("")
            setPage(1)
          }}
          statusFilter={statusFilter}
          onStatusFilterChange={(s) => {
            setStatusFilter(s)
            setPage(1)
          }}
          actionModeFilter={actionModeFilter}
          onActionModeFilterChange={(m) => {
            setActionModeFilter(m)
            setPage(1)
          }}
          search={search}
          onSearchChange={(s) => {
            setSearch(s)
            setPage(1)
          }}
          vouchers={pagedVouchers}
          totalCount={sortedVouchers.length}
          totalDebit={totalDebit}
          totalCredit={totalCredit}
          loading={loading}
          page={safePage}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          selectedKey={selectedKey}
          onSelectKey={setSelectedKey}
          onPageChange={setPage}
          onOpenVoucher={handleOpenVoucher}
          onCreateNew={handleCreateNew}
          onExit={() => router.push("/gl")}
          pageError={pageError}
          pageMsg={pageMsg}
        />
      )}

      {step === 2 && entryHeader && (
        <Glm210EntryStep
          key={entryKey}
          initialHeader={entryHeader}
          initialLines={entryLines}
          companies={companies}
          branches={branches}
          years={years}
          lockDateDmy={lockDateDmy}
          onCompanyChange={(cmp) => loadMeta(cmp)}
          onBack={() => setStep(1)}
          onSaved={(msg) => {
            setPageMsg(msg)
            setStep(1)
            fetchVouchers()
          }}
          onCancelled={(msg) => {
            setPageMsg(msg)
            setStep(1)
            fetchVouchers()
          }}
        />
      )}

      <GlDocCodeLookupModal
        open={listDocLookupOpen}
        onOpenChange={setListDocLookupOpen}
        onSelect={(item) => {
          setDocCode(item.code.slice(0, 3).toUpperCase())
          setPage(1)
          setListDocLookupOpen(false)
        }}
      />
    </div>
  )
}
