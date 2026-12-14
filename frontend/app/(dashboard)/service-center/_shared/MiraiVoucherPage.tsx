"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Loader2, Lock, Plus, RefreshCw, Search } from "lucide-react"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ServiceOptions, fmtMoney, getMonthStartCeDmy, getTodayCeDmy } from "./service-utils"
import { MiraiVoucherItem, MiraiVoucherModal } from "./MiraiVoucherModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface Props {
  prog: "mrm210" | "mrm220" | "mrm230" | "mrm240"
  title: string
}

export function MiraiVoucherPage({ prog, title }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const isSales = prog === "mrm210" || prog === "mrm220"
  const isSingleDate = prog === "mrm210"

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [dateFrom, setDateFrom] = useState(() => (isSingleDate ? getTodayCeDmy() : getMonthStartCeDmy()))
  const [dateTo, setDateTo] = useState(getTodayCeDmy)
  const [saleType, setSaleType] = useState("1")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<MiraiVoucherItem[]>([])
  const [summary, setSummary] = useState({ active_count: 0, before_vat: 0, vat_amt: 0, total_amt: 0, cost_amt: 0 })
  const [isLocked, setIsLocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<MiraiVoucherItem | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode })
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (!isSingleDate && dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (isSales) qs.set("sale_type", saleType)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}/api/v1/service-center/${prog}?${qs.toString()}`)
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setSummary(data.summary || { active_count: 0, before_vat: 0, vat_amt: 0, total_amt: 0, cost_amt: 0 })
      setIsLocked(Boolean(data.is_gl_locked))
      setPage(1)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [prog, companyCode, branchCode, dateFrom, dateTo, isSingleDate, isSales, saleType, search])

  useEffect(() => {
    const t = setTimeout(fetchList, 150)
    return () => clearTimeout(t)
  }, [fetchList])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && !isLocked) {
        e.preventDefault()
        setEditTarget(null)
        setModalOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        if (modalOpen) setModalOpen(false)
        else handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchList()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isLocked, modalOpen, handleExit, fetchList])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  const handleExport = () => {
    exportReportToExcel({
      reportCode: title,
      reportTitle: title,
      params: { บริษัท: companyCode, สาขา: branchCode, วันที่: isSingleDate ? dateFrom : `${dateFrom} - ${dateTo}` },
      headers: ["ลำดับ", "สถานะ", "เลขที่เอกสาร", "วันที่", isSales ? "ลูกค้า" : "ผู้จำหน่าย", "อ้างอิง", "ก่อนภาษี", "ภาษี", "รวมสุทธิ"],
      rows: items.map((r, i) => [
        i + 1, r.status === "A" ? "ปกติ" : "ยกเลิก", r.doc_no, r.doc_date, r.party_name, r.ref_no, r.before_vat, r.vat_amt, r.total_amt,
      ]),
      summary: { ยอดก่อนภาษีรวม: fmtMoney(summary.before_vat), ภาษีรวม: fmtMoney(summary.vat_amt), ยอดสุทธิรวม: fmtMoney(summary.total_amt) },
    })
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900">{title}</h1>
          <span className="text-[11px] text-slate-500">
            ทั้งหมด <strong>{items.length.toLocaleString()}</strong> รายการ (ปกติ {summary.active_count.toLocaleString()} รายการ)
          </span>
          {isLocked && (
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-semibold flex items-center gap-1">
              <Lock className="w-3 h-3" />
              งวดนี้โอนบัญชีแล้ว
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
        </select>
        <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          <option value="ALL">ทุกสาขา</option>
          {options.branches.filter((b) => !b.company_code || b.company_code === companyCode).map((b) => (
            <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
          ))}
        </select>
        {isSales && (
          <select value={saleType} onChange={(e) => setSaleType(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
            <option value="1">1 — เงินสด</option>
            <option value="2">2 — เงินเชื่อ</option>
          </select>
        )}
        <input type="text" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="วว/ดด/ปป" className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
        {!isSingleDate && (
          <>
            <span className="text-slate-400">ถึง</span>
            <input type="text" value={dateTo} onChange={(e) => setDateTo(e.target.value)} placeholder="วว/ดด/ปป" className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
          </>
        )}
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาเลขที่เอกสาร, ชื่อ..." className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 text-xs" />
        </div>
        <button type="button" onClick={fetchList} className="h-7 px-2.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>ดึงข้อมูล (F5)</span>
        </button>
      </div>

      <div className="shrink-0 px-4 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-5 text-[11px]">
        <span>ก่อนภาษีรวม: <strong className="font-mono">{fmtMoney(summary.before_vat)}</strong> บาท</span>
        <span>ภาษีมูลค่าเพิ่มรวม: <strong className="font-mono">{fmtMoney(summary.vat_amt)}</strong> บาท</span>
        <span>ยอดสุทธิรวม: <strong className="font-mono text-blue-700">{fmtMoney(summary.total_amt)}</strong> บาท</span>
        {prog === "mrm210" && <span>ต้นทุนรวม: <strong className="font-mono">{fmtMoney(summary.cost_amt)}</strong> บาท</span>}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="py-2 px-2 text-center w-10">#</th>
                <th className="py-2 px-2 text-center w-20">สถานะ</th>
                <th className="py-2 px-2.5 text-left w-32">เลขที่เอกสาร</th>
                <th className="py-2 px-2 text-center w-24">วันที่</th>
                <th className="py-2 px-2.5 text-left">{isSales ? "ลูกค้า" : "ผู้จำหน่าย"}</th>
                <th className="py-2 px-2.5 text-left w-36">{prog === "mrm240" ? "เลขที่ใบสั่งซ่อม" : "เลขที่ใบกำกับอ้างอิง"}</th>
                <th className="py-2 px-2.5 text-right w-24">ก่อนภาษี</th>
                <th className="py-2 px-2.5 text-right w-24">ภาษี</th>
                <th className="py-2 px-2.5 text-right w-28">รวมสุทธิ</th>
                {prog === "mrm210" && <th className="py-2 px-2.5 text-right w-24">ต้นทุน</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={prog === "mrm210" ? 10 : 9} className="py-10 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={prog === "mrm210" ? 10 : 9} className="py-10 text-center text-slate-400">ไม่พบเอกสารตามเงื่อนไขที่กำหนด</td></tr>
              ) : (
                pagedItems.map((r, idx) => (
                  <tr
                    key={`${r.year}-${r.branch_code}-${r.doc_no}-${idx}`}
                    onDoubleClick={() => { setEditTarget(r); setModalOpen(true) }}
                    className={`hover:bg-blue-50/40 cursor-pointer ${r.status !== "A" ? "bg-rose-50/40 text-rose-700" : ""}`}
                  >
                    <td className="py-1.5 px-2 text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                    <td className="py-1.5 px-2 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${r.status === "A" ? "bg-emerald-50 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {r.status === "A" ? "ปกติ" : "ยกเลิก"}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 font-mono font-bold text-red-700">{r.doc_no}</td>
                    <td className="py-1.5 px-2 text-center font-mono">{r.doc_date || "-"}</td>
                    <td className="py-1.5 px-2.5">
                      <div className="font-medium">{r.party_name || "-"}</div>
                      {r.party_code && <div className="text-[10.5px] text-slate-400 font-mono">{r.party_code}</div>}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono">{r.ref_no || "-"}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.before_vat)}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.vat_amt)}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-semibold">{fmtMoney(r.total_amt)}</td>
                    {prog === "mrm210" && <td className="py-1.5 px-2.5 text-right font-mono">{fmtMoney(r.cost_amt)}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600">
          <span>หน้า <strong>{page}</strong> / {totalPages} (ดับเบิลคลิกแถวเพื่อแก้ไข)</span>
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={items.length === 0} onClick={handleExport} className="h-8 px-3 rounded border border-emerald-600 bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </button>
          <button type="button" disabled={isLocked} onClick={() => { setEditTarget(null); setModalOpen(true) }} className="h-8 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายการ (F1)</span>
          </button>
          <button type="button" onClick={handleExit} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <MiraiVoucherModal
        open={modalOpen} prog={prog} companyCode={companyCode} branchCode={branchCode}
        defaultDate={dateFrom} defaultSaleType={saleType} isLocked={isLocked} editItem={editTarget}
        onClose={() => setModalOpen(false)} onSaved={() => { setModalOpen(false); fetchList() }}
      />
    </div>
  )
}
