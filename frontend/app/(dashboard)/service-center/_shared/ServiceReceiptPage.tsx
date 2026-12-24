"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Eye,
  Loader2, Pencil, Plus, Printer, RefreshCw, Search, Trash2,
} from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  ServiceOptions, fmtMoney, getMonthStartCeDmy, getStatusBadgeClass,
  getStatusLabel, getTodayCeDmy,
} from "./service-utils"
import { ServiceReceiptDetailModal } from "./ServiceReceiptDetailModal"
import { ServiceReceiptEntryForm } from "./ServiceReceiptEntryForm"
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
  is_editable?: boolean
  is_cancellable?: boolean
}

interface Props {
  mode: "mrm130" | "mrm260"
  title: string
}

function rowKeyOf(r: { year: number; company_code: string; branch_code: string; receipt_no_int: number }): string {
  return `${r.year}-${r.company_code}-${r.branch_code}-${r.receipt_no_int}`
}

export function ServiceReceiptPage({ mode, title }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const is415 = mode === "mrm260"
  const endpoint = is415 ? "/api/v1/service-center/mrm260" : "/api/v1/service-center/mrm130"

  const [view, setView] = useState<"list" | "entry">("list")
  const [editDetail, setEditDetail] = useState<ReceiptDetail | null>(null)

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState(is415 ? "88" : "ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartCeDmy)
  const [dateTo, setDateTo] = useState(getTodayCeDmy)
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<ReceiptRow[]>([])
  const [totalActiveAmount, setTotalActiveAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState("")
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const preservePageRef = useRef(false)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<ReceiptDetail | null>(null)
  const [printDetail, setPrintDetail] = useState<ReceiptDetail | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async (keepPage = false) => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (!is415 && companyCode !== "ALL") qs.set("company_code", companyCode)
      if (is415) qs.set("company_code", "88")
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (actionFilter !== "ALL") qs.set("action_filter", actionFilter)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${API_BASE}${endpoint}?${qs.toString()}`)
      const data = await res.json()
      const nextItems: ReceiptRow[] = Array.isArray(data.items) ? data.items : []
      setItems(nextItems)
      setTotalActiveAmount(Number(data.total_active_amount) || 0)
      if (!keepPage && !preservePageRef.current) {
        setPage(1)
      } else {
        const maxPg = Math.max(1, Math.ceil(nextItems.length / PAGE_SIZE))
        setPage((p) => Math.min(p, maxPg))
      }
      preservePageRef.current = false
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [is415, companyCode, branchCode, statusFilter, actionFilter, dateFrom, dateTo, search, endpoint])

  useEffect(() => {
    const t = setTimeout(() => fetchList(false), 150)
    return () => clearTimeout(t)
  }, [fetchList])

  const loadDetail = async (row: ReceiptRow): Promise<ReceiptDetail | null> => {
    try {
      const res = await fetch(
        `${API_BASE}${endpoint}/${row.year}/${encodeURIComponent(row.company_code)}/${encodeURIComponent(row.branch_code)}/${row.receipt_no_int}`,
      )
      if (!res.ok) return null
      return await res.json()
    } catch {
      return null
    }
  }

  const openView = async (row: ReceiptRow) => {
    setSelectedKey(rowKeyOf(row))
    const d = await loadDetail(row)
    if (d) {
      setSelectedDetail(d)
      setDetailModalOpen(true)
    }
  }

  const openEditRow = async (row: ReceiptRow) => {
    setSelectedKey(rowKeyOf(row))
    const d = await loadDetail(row)
    if (d) {
      setEditDetail(d)
      setView("entry")
    }
  }

  const openPrintRow = async (row: ReceiptRow) => {
    setSelectedKey(rowKeyOf(row))
    const d = await loadDetail(row)
    if (d) setPrintDetail(d)
  }

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    if (view !== "list" || detailModalOpen || printDetail) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setEditDetail(null)
        setView("entry")
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchList(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [view, detailModalOpen, printDetail, handleExit, fetchList])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  if (view === "entry") {
    return (
      <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
        <ServiceReceiptEntryForm
          mode={mode}
          title={title}
          options={options}
          editDetail={editDetail}
          onBack={() => { setView("list"); setEditDetail(null) }}
          onSaved={(saved) => {
            setSelectedKey(rowKeyOf(saved))
            setEditDetail(null)
            setView("list")
            setToastMsg(`บันทึกใบรับเงินเลขที่ ${saved.print_no} เรียบร้อยแล้ว`)
            preservePageRef.current = true
            fetchList(true)
          }}
        />
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{items.length.toLocaleString()}</strong> รายการ • ยอดรับปกติรวม{" "}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">{fmtMoney(totalActiveAmount)}</strong> บาท
          </span>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          {!is415 && (
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
              <select
                value={companyCode}
                onChange={(e) => { setCompanyCode(e.target.value); setPage(1) }}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">ทุกบริษัท</option>
                {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
              </select>
            </div>
          )}

          <div className={`${is415 ? "md:col-span-3" : "md:col-span-3"} flex items-center gap-2 min-w-0`}>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => { setBranchCode(e.target.value); setPage(1) }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">ทุกสาขา</option>
              {options.branches
                .filter((b) => (is415 ? b.company_code === "88" : companyCode === "ALL" || !b.company_code || b.company_code === companyCode))
                .map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สถานะเอกสาร:</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">การจัดการ:</label>
            <select
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1) }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="EDITABLE">แก้ไขได้</option>
              <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">จากวันที่</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1) }} placeholder="" maxLength={8} inputClassName="h-7 font-mono" />
            </div>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ถึงวันที่</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker value={dateTo} onChange={(v) => { setDateTo(v); setPage(1) }} placeholder="" maxLength={8} inputClassName="h-7 font-mono" />
            </div>
          </div>

          <div className={`${is415 ? "md:col-span-7" : "md:col-span-4"} flex items-center gap-2 min-w-0`}>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => fetchList(true)}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
            >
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
                <th className="py-2 px-2 text-center w-10">#</th>
                <th className="py-2 px-2 text-center w-18">สถานะ</th>
                <th className="py-2 px-2 text-left w-24">เลขที่ใบเสร็จ</th>
                <th className="py-2 px-2 text-center w-20">วันที่รับ</th>
                <th className="py-2 px-2 text-left w-32">ประเภทเงินรับ</th>
                <th className="py-2 px-2 text-left">ชื่อลูกค้า</th>
                <th className="py-2 px-2 text-center w-20">วิธีชำระ</th>
                <th className="py-2 px-2 text-left w-28">ธนาคาร/เช็ค</th>
                <th className="py-2 px-2 text-right w-24">จำนวนเงิน</th>
                <th className="py-2 px-2 text-center w-44">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={10} className="py-10 text-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />กำลังโหลดข้อมูล...</td></tr>
              ) : pagedItems.length === 0 ? (
                <tr><td colSpan={10} className="py-10 text-center text-slate-400">ไม่พบรายการใบรับเงิน</td></tr>
              ) : (
                pagedItems.map((r, idx) => {
                  const rk = rowKeyOf(r)
                  const isSel = selectedKey === rk
                  const canEdit = r.status === "A" && Boolean(r.is_editable)
                  return (
                    <tr
                      key={rk}
                      onClick={() => setSelectedKey(rk)}
                      onDoubleClick={() => openView(r)}
                      className={`cursor-pointer ${
                        isSel
                          ? "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-inset ring-blue-300 dark:ring-blue-700"
                          : "hover:bg-blue-50/40 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <td className="py-1.5 px-2 text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                      <td className="py-1.5 px-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${getStatusBadgeClass(r.status)}`}>
                          {getStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 font-mono font-bold text-red-700 dark:text-red-400">{r.print_no}</td>
                      <td className="py-1.5 px-2 text-center font-mono text-slate-800 dark:text-slate-200">{r.receipt_date || "-"}</td>
                      <td className="py-1.5 px-2 text-slate-800 dark:text-slate-200">{r.pay_type_label}</td>
                      <td className="py-1.5 px-2">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{r.customer_name || "-"}</div>
                        <div className="text-[10.5px] text-slate-400 font-mono">{r.customer_code} (บ.{r.company_code} ส.{r.branch_code})</div>
                      </td>
                      <td className="py-1.5 px-2 text-center text-slate-800 dark:text-slate-200">{r.pay_method_label}</td>
                      <td className="py-1.5 px-2 font-mono text-slate-700 dark:text-slate-300">{[r.bank_code, r.cheque_no].filter(Boolean).join(" ") || "-"}</td>
                      <td className="py-1.5 px-2 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">{fmtMoney(r.amount)}</td>
                      <td className="py-1.5 px-2 text-center">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {canEdit && (
                            <button type="button" title="แก้ไข" onClick={() => openEditRow(r)} className="h-6 px-1.5 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer">
                              <Pencil className="w-3 h-3" /><span>แก้ไข</span>
                            </button>
                          )}
                          <button type="button" title="ดูข้อมูล" onClick={() => openView(r)} className="h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer">
                            <Eye className="w-3 h-3" /><span>ดู</span>
                          </button>
                          {r.status === "A" && (
                            <button type="button" title="พิมพ์" onClick={() => openPrintRow(r)} className="h-6 px-1.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer">
                              <Printer className="w-3 h-3" /><span>พิมพ์</span>
                            </button>
                          )}
                          {canEdit && (
                            <button type="button" title="ยกเลิก" onClick={() => openView(r)} className="h-6 px-1.5 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs">
        <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
          <span>หน้า <strong className="text-slate-900 dark:text-slate-100">{page}</strong> / {totalPages} (รวม {items.length.toLocaleString()} รายการ • ดับเบิลคลิกแถวเพื่อดูรายละเอียด)</span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        <div className="px-4 py-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => { setEditDetail(null); setView("entry") }}
            className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มใบรับเงิน (F1)</span>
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

      <ServiceReceiptDetailModal
        open={detailModalOpen}
        mode={mode}
        detail={selectedDetail}
        onClose={() => setDetailModalOpen(false)}
        onEdit={(d) => { setDetailModalOpen(false); setEditDetail(d); setView("entry") }}
        onOpenPrint={(d) => setPrintDetail(d)}
        onCancelled={(d) => {
          setSelectedDetail(d)
          setToastMsg(`ยกเลิกใบรับเงินเลขที่ ${d.print_no} เรียบร้อยแล้ว`)
          preservePageRef.current = true
          fetchList(true)
        }}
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
