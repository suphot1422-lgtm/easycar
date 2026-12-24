"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Lock,
  Plus,
  Search,
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  ServiceOptions,
  fmtMoney,
  getMonthStartCeDmy,
  getStatusBadgeClass,
  getStatusLabel,
  getTodayCeDmy,
} from "./service-utils"
import {
  MiraiProgramConfig,
  MiraiSavedInfo,
  MiraiVoucherItem,
  MiraiVoucherModal,
  getVoucherKey,
} from "./MiraiVoucherModal"

export type { MiraiProgramConfig, MiraiVoucherItem }

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface SummaryState {
  active_count: number
  before_vat: number
  vat_amt: number
  total_amt: number
  cost_amt: number
  parts_cost?: number
  acc_cost?: number
}

const EMPTY_SUMMARY: SummaryState = {
  active_count: 0,
  before_vat: 0,
  vat_amt: 0,
  total_amt: 0,
  cost_amt: 0,
  parts_cost: 0,
  acc_cost: 0,
}

interface Props {
  config: MiraiProgramConfig
}

const LBL_CLS = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const CTRL_CLS = "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"

export function MiraiVoucherPage({ config }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const isSingleDate = config.dateFilterMode === "single"

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [dateFrom, setDateFrom] = useState(() => (isSingleDate ? getTodayCeDmy() : getMonthStartCeDmy()))
  const [dateTo, setDateTo] = useState(getTodayCeDmy)
  const [saleType, setSaleType] = useState("1")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<MiraiVoucherItem[]>([])
  const [summary, setSummary] = useState<SummaryState>(EMPTY_SUMMARY)
  const [isLocked, setIsLocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<MiraiVoucherItem | null>(null)
  const pendingFocusKeyRef = useRef<string | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async (opts?: { resetPage?: boolean; locateKey?: string | null }) => {
    setLoading(true)
    setListError(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode })
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (!isSingleDate && dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (config.hasSaleTypeFilter) qs.set("sale_type", saleType)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}/api/v1/service-center/${config.prog}?${qs.toString()}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.detail || "ไม่สามารถโหลดข้อมูลเอกสารได้")
      const rows: MiraiVoucherItem[] = Array.isArray(data.items) ? data.items : []
      setItems(rows)
      setSummary({ ...EMPTY_SUMMARY, ...(data.summary || {}) })
      setIsLocked(Boolean(config.hasGlLock && data.is_gl_locked))

      const locate = opts?.locateKey ?? pendingFocusKeyRef.current
      if (locate) {
        pendingFocusKeyRef.current = null
        setSelectedKey(locate)
        const idx = rows.findIndex((r) => getVoucherKey(r) === locate)
        if (idx >= 0) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
        } else {
          const maxPg = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
          setPage((p) => Math.min(p, maxPg))
        }
      } else if (opts?.resetPage) {
        setPage(1)
      } else {
        const maxPg = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
        setPage((p) => Math.min(p, maxPg))
      }
    } catch (err) {
      setItems([])
      setSummary(EMPTY_SUMMARY)
      setListError(err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลเอกสารได้")
    } finally {
      setLoading(false)
    }
  }, [config.prog, config.hasSaleTypeFilter, config.hasGlLock, companyCode, branchCode, dateFrom, dateTo, isSingleDate, saleType, statusFilter, search])

  useEffect(() => {
    const t = setTimeout(() => fetchList({ resetPage: true }), 150)
    return () => clearTimeout(t)
  }, [fetchList])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  const openAdd = useCallback(() => {
    if (isLocked) return
    setEditTarget(null)
    setModalOpen(true)
  }, [isLocked])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return
      if (e.key === "F1" || e.key === "F2") {
        e.preventDefault()
        openAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchList({ resetPage: false })
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [modalOpen, openAdd, handleExit, fetchList])


  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  const colCount = useMemo(() => {
    let n = 8 // #, status, doc_no, party, ref_no, bef, vat, total
    if (config.showDocDateColumn) n += 1
    if (config.showRecDateColumn) n += 1
    if (config.costFieldMode === "single") n += 1
    return n
  }, [config.showDocDateColumn, config.showRecDateColumn, config.costFieldMode])

  const handleSaved = useCallback((info: MiraiSavedInfo) => {
    setModalOpen(false)
    const key = getVoucherKey({
      year: info.year,
      company_code: info.company_code,
      branch_code: info.branch_code,
      doc_no: info.doc_no,
      seq: info.seq,
    })
    setSelectedKey(key)
    if (info.mode === "create") {
      pendingFocusKeyRef.current = key
      fetchList({ resetPage: false, locateKey: key })
    } else {
      fetchList({ resetPage: false })
    }
  }, [fetchList])

  const handleExport = () => {
    const headers: string[] = ["ลำดับ", "สถานะ", config.docNoColumnLabel]
    if (config.showDocDateColumn) headers.push(config.docDateColumnLabel)
    if (config.showRecDateColumn) headers.push(config.recDateColumnLabel)
    headers.push(`รหัส${config.partyLabel}`, config.partyLabel, config.refNoColumnLabel, "ก่อนภาษี", "ภาษี", "รวมสุทธิ")
    if (config.costFieldMode === "single") headers.push(config.singleCostLabel)
    if (config.costFieldMode === "split") headers.push(config.partsCostLabel, config.accCostLabel)

    const rows = items.map((r, idx) => {
      const row: (string | number)[] = [idx + 1, getStatusLabel(r.status), r.doc_no]
      if (config.showDocDateColumn) row.push(r.doc_date || "-")
      if (config.showRecDateColumn) row.push(r.rec_date || "-")
      row.push(r.party_code || "", r.party_name || "", r.ref_no || "", r.before_vat, r.vat_amt, r.total_amt)
      if (config.costFieldMode === "single") row.push(r.cost_amt)
      if (config.costFieldMode === "split") row.push(r.parts_cost, r.acc_cost)
      return row
    })

    const expSummary: Record<string, string> = {
      ยอดก่อนภาษีรวม: fmtMoney(summary.before_vat),
      ภาษีรวม: fmtMoney(summary.vat_amt),
      ยอดสุทธิรวม: fmtMoney(summary.total_amt),
    }
    if (config.costFieldMode === "single") expSummary[`${config.singleCostLabel}รวม`] = fmtMoney(summary.cost_amt)
    if (config.costFieldMode === "split") {
      expSummary[`${config.partsCostLabel}รวม`] = fmtMoney(summary.parts_cost || 0)
      expSummary[`${config.accCostLabel}รวม`] = fmtMoney(summary.acc_cost || 0)
    }

    exportReportToExcel({
      reportCode: config.title,
      reportTitle: config.title,
      params: {
        บริษัท: companyCode,
        สาขา: branchCode === "ALL" ? "ทุกสาขา" : branchCode,
        [config.dateFilterLabel]: isSingleDate ? dateFrom : `${dateFrom} - ${dateTo}`,
      },
      headers,
      rows,
      summary: expSummary,
    })
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Header Bar */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{config.title}</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            ทั้งหมด <strong>{items.length.toLocaleString()}</strong> รายการ (ปกติ {summary.active_count.toLocaleString()})
          </span>
          {isLocked && (
            <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap">
              <Lock className="w-3 h-3 shrink-0" />
              งวดนี้โอนบัญชีแล้ว
            </span>
          )}
        </div>
      </div>

      {/* Inline Horizontal Criteria Bar */}
      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>บริษัท:</label>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className={CTRL_CLS}>
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>สาขา:</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className={CTRL_CLS}>
              <option value="ALL">ทุกสาขา</option>
              {options.branches.filter((b) => !b.company_code || b.company_code === companyCode).map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          {config.hasSaleTypeFilter && (
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>ประเภท:</label>
              <select value={saleType} onChange={(e) => setSaleType(e.target.value)} className={CTRL_CLS}>
                <option value="1">1 — เงินสด</option>
                <option value="2">2 — เงินเชื่อ</option>
              </select>
            </div>
          )}
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>สถานะเอกสาร:</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={CTRL_CLS}>
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className={`${isSingleDate ? "md:col-span-4" : "md:col-span-6"} flex items-center gap-2 min-w-0`}>
            <label className={LBL_CLS}>{config.dateFilterLabel}:</label>
            <div className="flex-1 min-w-0 max-w-[140px]">
              <AS400DatePicker value={dateFrom} onChange={setDateFrom} inputClassName="font-mono" />
            </div>
            {!isSingleDate && (
              <>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">ถึง</span>
                <div className="flex-1 min-w-0 max-w-[140px]">
                  <AS400DatePicker value={dateTo} onChange={setDateTo} inputClassName="font-mono" />
                </div>
              </>
            )}
          </div>

          <div className={`${isSingleDate ? "md:col-span-8" : "md:col-span-6"} flex items-center gap-2 min-w-0`}>
            <label className={LBL_CLS}>ค้นหา:</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`เลขที่เอกสาร, ชื่อ${config.partyLabel}, อ้างอิง`}
                className={`${CTRL_CLS} w-full pl-7`}
              />
            </div>
          </div>
        </div>
        {listError && (
          <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{listError}</span>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 px-2 text-center w-10">#</th>
                <th className="py-2 px-2 text-center w-20">สถานะ</th>
                <th className="py-2 px-2.5 text-left w-36">{config.docNoColumnLabel}</th>
                {config.showDocDateColumn && <th className="py-2 px-2 text-center w-24">{config.docDateColumnLabel}</th>}
                {config.showRecDateColumn && <th className="py-2 px-2 text-center w-24">{config.recDateColumnLabel}</th>}
                <th className="py-2 px-2.5 text-left">{config.partyLabel}</th>
                <th className="py-2 px-2.5 text-left w-36">{config.refNoColumnLabel}</th>
                <th className="py-2 px-2.5 text-right w-24">ก่อนภาษี</th>
                <th className="py-2 px-2.5 text-right w-24">ภาษี</th>
                <th className="py-2 px-2.5 text-right w-28">รวมสุทธิ</th>
                {config.costFieldMode === "single" && <th className="py-2 px-2.5 text-right w-24">{config.singleCostLabel}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={colCount} className="py-10 text-center text-slate-500 dark:text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={colCount} className="py-10 text-center text-slate-400 dark:text-slate-500">ไม่พบเอกสารตามเงื่อนไขที่กำหนด</td></tr>
              ) : (
                pagedItems.map((r, idx) => {
                  const rowKey = getVoucherKey(r)
                  const isSelected = selectedKey === rowKey
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => setSelectedKey(rowKey)}
                      onDoubleClick={() => { setSelectedKey(rowKey); setEditTarget(r); setModalOpen(true) }}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-inset ring-blue-300 dark:ring-blue-700"
                          : r.status !== "A"
                            ? "bg-rose-50/40 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <td className="py-1.5 px-2 text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                      <td className="py-1.5 px-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${getStatusBadgeClass(r.status)}`}>
                          {getStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5 font-mono font-bold text-red-700 dark:text-red-400">{r.doc_no}</td>
                      {config.showDocDateColumn && <td className="py-1.5 px-2 text-center font-mono">{r.doc_date || "-"}</td>}
                      {config.showRecDateColumn && <td className="py-1.5 px-2 text-center font-mono">{r.rec_date || "-"}</td>}
                      <td className="py-1.5 px-2.5">
                        <div className="font-medium">{r.party_name || "-"}</div>
                        {r.party_code && <div className="text-[10.5px] text-slate-400 font-mono">{r.party_code}</div>}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono">{r.ref_no || "-"}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.before_vat)}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.vat_amt)}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono font-semibold">{fmtMoney(r.total_amt)}</td>
                      {config.costFieldMode === "single" && <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.cost_amt)}</td>}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2-Tier Fixed Footer */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs">
        {/* Tier 1: Summary + Pagination */}
        <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
            <span>ก่อนภาษี: <strong className="font-mono text-slate-900 dark:text-slate-100">{fmtMoney(summary.before_vat)}</strong></span>
            <span>ภาษี: <strong className="font-mono text-slate-900 dark:text-slate-100">{fmtMoney(summary.vat_amt)}</strong></span>
            <span>รวมสุทธิ: <strong className="font-mono text-blue-700 dark:text-blue-400">{fmtMoney(summary.total_amt)}</strong></span>
            {config.costFieldMode === "single" && (
              <span>{config.singleCostLabel}: <strong className="font-mono text-slate-900 dark:text-slate-100">{fmtMoney(summary.cost_amt)}</strong></span>
            )}
            {config.costFieldMode === "split" && (
              <>
                <span>{config.partsCostLabel}: <strong className="font-mono text-slate-900 dark:text-slate-100">{fmtMoney(summary.parts_cost || 0)}</strong></span>
                <span>{config.accCostLabel}: <strong className="font-mono text-slate-900 dark:text-slate-100">{fmtMoney(summary.acc_cost || 0)}</strong></span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
            <span>หน้า <strong>{page}</strong> / {totalPages}</span>
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>

        {/* Tier 2: Action Buttons + Exit pinned right */}
        <div className="px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden xl:inline shrink-0">
            ดับเบิลคลิกแถวเพื่อแก้ไข • F1/F2 เพิ่มรายการ • F5 รีเฟรช • F3 ออก
          </span>
          <div className="flex items-center gap-2 ml-auto shrink-0">
            <button type="button" disabled={items.length === 0} onClick={handleExport} className="h-7 px-3 rounded border border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0">
              <Download className="w-3.5 h-3.5" />
              <span>ส่งออก Excel</span>
            </button>
            <button type="button" disabled={isLocked} onClick={openAdd} className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0">
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มรายการ (F1)</span>
            </button>
            <button type="button" onClick={handleExit} className="h-7 px-3.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ออก (F3)</span>
            </button>
          </div>
        </div>
      </div>

      <MiraiVoucherModal
        open={modalOpen}
        config={config}
        options={options}
        defaultCompanyCode={companyCode}
        defaultBranchCode={branchCode}
        defaultDate={dateFrom}
        defaultSaleType={saleType}
        isLocked={isLocked}
        editItem={editTarget}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  )
}
