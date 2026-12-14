"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Plus, RefreshCw, Search } from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ServiceOptions, fmtMoney } from "./service-utils"
import { ServiceReceiptModal } from "./ServiceReceiptModal"
import { ReceiptDetail, ServiceReceiptPrintModal } from "./ServiceReceiptPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface ReceiptRow {
  year: number
  company_code: string
  branch_code: string
  receipt_no: string
  receipt_no_int: number
  print_no: string
  receipt_date: string
  pay_type_label: string
  customer_code: string
  customer_name: string
  pay_method_label: string
  bank_code: string
  cheque_no: string
  amount: number
  status: string
}

interface Props {
  mode: "mrm130" | "mrm260"
  title: string
}

export function ServiceReceiptPage({ mode, title }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const is415 = mode === "mrm260"
  const endpoint = is415 ? "/api/v1/service-center/mrm260" : "/api/v1/service-center/mrm130"

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState(is415 ? "88" : "ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<ReceiptRow[]>([])
  const [totalActiveAmount, setTotalActiveAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<ReceiptDetail | null>(null)
  const [printDetail, setPrintDetail] = useState<ReceiptDetail | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (!is415 && companyCode !== "ALL") qs.set("company_code", companyCode)
      if (is415) qs.set("company_code", "88")
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}${endpoint}?${qs.toString()}`)
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setTotalActiveAmount(Number(data.total_active_amount) || 0)
      setPage(1)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [is415, companyCode, branchCode, statusFilter, dateFrom, dateTo, search, endpoint])

  useEffect(() => {
    const t = setTimeout(fetchList, 150)
    return () => clearTimeout(t)
  }, [fetchList])

  const openDetail = async (row: ReceiptRow) => {
    try {
      const res = await fetch(
        `${API_BASE}${endpoint}/${row.year}/${encodeURIComponent(row.company_code)}/${encodeURIComponent(row.branch_code)}/${row.receipt_no_int}`
      )
      if (!res.ok) return
      const d = await res.json()
      setSelectedDetail(d)
      setModalOpen(true)
    } catch {}
  }

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setSelectedDetail(null)
        setModalOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        if (printDetail) setPrintDetail(null)
        else if (modalOpen) setModalOpen(false)
        else handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchList()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [printDetail, modalOpen, handleExit, fetchList])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900">{title}</h1>
          <span className="text-[11px] text-slate-500">
            ทั้งหมด <strong className="text-slate-700">{items.length.toLocaleString()}</strong> รายการ • ยอดรับปกติรวม{" "}
            <strong className="font-mono text-emerald-700">{fmtMoney(totalActiveAmount)}</strong> บาท
          </span>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        {!is415 && (
          <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
            <option value="ALL">ทุกบริษัท</option>
            {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
          </select>
        )}
        <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          <option value="ALL">ทุกสาขา</option>
          {options.branches
            .filter((b) => (is415 ? b.company_code === "88" : companyCode === "ALL" || !b.company_code || b.company_code === companyCode))
            .map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
          <option value="ALL">สถานะ: ทั้งหมด</option>
          <option value="A">ปกติ</option>
          <option value="I">ยกเลิก</option>
        </select>
        <input type="text" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="ตั้งแต่ วว/ดด/ปป" className="h-7 w-28 px-2 rounded border border-slate-300 font-mono text-xs" />
        <input type="text" value={dateTo} onChange={(e) => setDateTo(e.target.value)} placeholder="ถึง วว/ดด/ปป" className="h-7 w-28 px-2 rounded border border-slate-300 font-mono text-xs" />
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาเลขที่, ชื่อลูกค้า, เลขเช็ค..." className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 text-xs" />
        </div>
        <button type="button" onClick={fetchList} className="h-7 px-2.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>ดึงข้อมูล (F5)</span>
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="py-2 px-2.5 text-center w-10">#</th>
                <th className="py-2 px-2.5 text-center w-20">สถานะ</th>
                <th className="py-2 px-2.5 text-left w-28">เลขที่ใบเสร็จ</th>
                <th className="py-2 px-2.5 text-center w-24">วันที่รับเงิน</th>
                <th className="py-2 px-2.5 text-left w-36">ประเภทเงินรับ</th>
                <th className="py-2 px-2.5 text-left">ชื่อลูกค้า</th>
                <th className="py-2 px-2.5 text-center w-24">วิธีชำระ</th>
                <th className="py-2 px-2.5 text-left w-32">ธนาคาร / เลขเช็ค</th>
                <th className="py-2 px-2.5 text-right w-28">จำนวนเงิน (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-400">ไม่พบรายการใบรับเงิน</td></tr>
              ) : (
                pagedItems.map((r, idx) => (
                  <tr
                    key={`${r.year}-${r.company_code}-${r.branch_code}-${r.receipt_no_int}`}
                    onDoubleClick={() => openDetail(r)}
                    title="ดับเบิลคลิกเพื่อดูรายละเอียด พิมพ์ หรือยกเลิก"
                    className="hover:bg-blue-50/40 cursor-pointer"
                  >
                    <td className="py-1.5 px-2.5 text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                    <td className="py-1.5 px-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${r.status === "A" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                        {r.status === "A" ? "ปกติ" : "ยกเลิก"}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 font-mono font-bold text-red-700">{r.print_no}</td>
                    <td className="py-1.5 px-2.5 text-center font-mono">{r.receipt_date || "-"}</td>
                    <td className="py-1.5 px-2.5">{r.pay_type_label}</td>
                    <td className="py-1.5 px-2.5">
                      <div className="font-medium text-slate-900">{r.customer_name || "-"}</div>
                      <div className="text-[10.5px] text-slate-400 font-mono">{r.customer_code} (บ.{r.company_code} ส.{r.branch_code})</div>
                    </td>
                    <td className="py-1.5 px-2.5 text-center">{r.pay_method_label}</td>
                    <td className="py-1.5 px-2.5 font-mono">{[r.bank_code, r.cheque_no].filter(Boolean).join(" ") || "-"}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-semibold">{fmtMoney(r.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600">
          <span>หน้า <strong>{page}</strong> / {totalPages} (ดับเบิลคลิกแถวเพื่อดูรายละเอียด/พิมพ์/ยกเลิก)</span>
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => { setSelectedDetail(null); setModalOpen(true) }} className="h-8 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>บันทึกใบรับเงิน (F1)</span>
          </button>
          <button type="button" onClick={handleExit} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <ServiceReceiptModal
        open={modalOpen}
        mode={mode}
        options={options}
        detail={selectedDetail}
        onClose={() => setModalOpen(false)}
        onSaved={(saved) => {
          setSelectedDetail(saved)
          fetchList()
        }}
        onOpenPrint={(d) => setPrintDetail(d)}
      />

      <ServiceReceiptPrintModal
        open={Boolean(printDetail)}
        detail={printDetail}
        title={title}
        onClose={() => setPrintDetail(null)}
      />
    </div>
  )
}
