"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Link2,
  Loader2, RefreshCw, Search,
} from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  ServiceOptions, fmtMoney, getMonthStartCeDmy, getStatusBadgeClass,
  getStatusLabel, getTodayCeDmy,
} from "../_shared/service-utils"
import { Mrm250EntryView } from "./Mrm250EntryView"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface HistoryRow {
  status: string
  year: number
  company_code: string
  branch_code: string
  department_code: string
  department_name: string
  match_doc_no: string
  match_doc_no_int: number
  seq: number
  match_date: string
  customer_code: string
  customer_name: string
  cn_doc_no: string
  inv_doc_no: string
  inv_date: string
  matched_amount: number
  currency_amount: number
}

export default function MRM250CreditNoteMatchPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [view, setView] = useState<"history" | "entry">("history")
  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartCeDmy)
  const [dateTo, setDateTo] = useState(getTodayCeDmy)
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<HistoryRow[]>([])
  const [totalMatched, setTotalMatched] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchHistory = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}/api/v1/service-center/mrm250/history?${qs.toString()}`)
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setTotalMatched(Number(data.total_matched_amount) || 0)
      setPage(1)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, search])

  useEffect(() => {
    const t = setTimeout(fetchHistory, 150)
    return () => clearTimeout(t)
  }, [fetchHistory])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    if (view !== "history") return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") { e.preventDefault(); setView("entry") }
      else if (e.key === "F3") { e.preventDefault(); handleExit() }
      else if (e.key === "F5") { e.preventDefault(); fetchHistory() }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [view, handleExit, fetchHistory])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  if (view === "entry") {
    return (
      <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
        <Mrm250EntryView
          options={options}
          initialCompany={companyCode !== "ALL" ? companyCode : "99"}
          initialBranch={branchCode !== "ALL" ? branchCode : "00"}
          onBack={() => setView("history")}
          onMatched={(docNo) => {
            setView("history")
            setToastMsg(docNo ? `จับคู่ตัดยอดเครดิตโน้ตเลขที่ ${docNo} เรียบร้อยแล้ว` : "จับคู่ตัดยอดเครดิตโน้ตเรียบร้อยแล้ว")
            fetchHistory()
          }}
        />
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">รับเงินเครดิตโน้ตล่วงหน้า</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{items.length.toLocaleString()}</strong> รายการ • ยอดตัดรวม{" "}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">{fmtMoney(totalMatched)}</strong> บาท
          </span>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
            <select value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("ALL") }} className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
              <option value="ALL">ทุกบริษัท</option>
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100">
              <option value="ALL">ทุกสาขา</option>
              {options.branches
                .filter((b) => companyCode === "ALL" || !b.company_code || b.company_code === companyCode)
                .map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">จากวันที่</label>
            <div className="flex-1 min-w-0"><AS400DatePicker value={dateFrom} onChange={setDateFrom} placeholder="" maxLength={8} inputClassName="h-7 font-mono" /></div>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ถึงวันที่</label>
            <div className="flex-1 min-w-0"><AS400DatePicker value={dateTo} onChange={setDateTo} placeholder="" maxLength={8} inputClassName="h-7 font-mono" /></div>
          </div>
          <div className="md:col-span-9 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ค้นหา</label>
            <div className="relative flex-1 min-w-0 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100" />
            </div>
          </div>
          <div className="md:col-span-3 flex items-center justify-end">
            <button type="button" onClick={fetchHistory} className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>ดึงข้อมูล (F5)</span>
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="shrink-0 mx-3 mt-2 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="text-[11px] underline cursor-pointer">ปิด</button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 px-2.5 text-center w-10">#</th>
                <th className="py-2 px-2.5 text-center w-20">สถานะ</th>
                <th className="py-2 px-2.5 text-left w-24">เลขที่ตัดยอด</th>
                <th className="py-2 px-2.5 text-center w-24">วันที่ตัดยอด</th>
                <th className="py-2 px-2.5 text-left w-28">แผนก</th>
                <th className="py-2 px-2.5 text-left">ลูกค้า</th>
                <th className="py-2 px-2.5 text-left w-36">เลขที่เครดิตโน้ต</th>
                <th className="py-2 px-2.5 text-left w-36">เลขที่ใบแจ้งหนี้</th>
                <th className="py-2 px-2.5 text-right w-28">ยอดตัดชำระ (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-400">ไม่พบประวัติการจับคู่ตัดยอดเครดิตโน้ตในช่วงวันที่ที่เลือก</td></tr>
              ) : (
                pagedItems.map((row, idx) => (
                  <tr key={`${row.year}-${row.company_code}-${row.branch_code}-${row.match_doc_no_int}-${row.seq}`} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/60">
                    <td className="py-1.5 px-2.5 text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                    <td className="py-1.5 px-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${getStatusBadgeClass(row.status)}`}>
                        {getStatusLabel(row.status)}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 font-mono font-bold text-red-700 dark:text-red-400">{row.match_doc_no}</td>
                    <td className="py-1.5 px-2.5 text-center font-mono text-slate-800 dark:text-slate-200">{row.match_date || "-"}</td>
                    <td className="py-1.5 px-2.5 text-slate-800 dark:text-slate-200">{row.department_code} {row.department_name !== row.department_code ? row.department_name : ""}</td>
                    <td className="py-1.5 px-2.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{row.customer_name || "-"}</div>
                      <div className="text-[10.5px] text-slate-400 font-mono">{row.customer_code} (บ.{row.company_code} ส.{row.branch_code})</div>
                    </td>
                    <td className="py-1.5 px-2.5 font-mono text-emerald-700 dark:text-emerald-400">{row.cn_doc_no}</td>
                    <td className="py-1.5 px-2.5 font-mono text-blue-700 dark:text-blue-400">{row.inv_doc_no}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">{fmtMoney(row.matched_amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs">
        <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
          <span>หน้า <strong className="text-slate-900 dark:text-slate-100">{page}</strong> / {totalPages} (รวม {items.length.toLocaleString()} รายการ)</span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        <div className="px-4 py-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setView("entry")}
            className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>จับคู่ตัดยอด (F1)</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="h-7 px-3.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>
    </div>
  )
}
