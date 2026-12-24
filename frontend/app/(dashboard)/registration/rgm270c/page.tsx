"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ChequeDetailModal } from "./Rgm270Modals"
import { Rgm270EntryView } from "./Rgm270EntryView"
import {
  BranchOption,
  ChequeDetailResponse,
  ClearedChequeItem,
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  RegOptions,
} from "./types"

const PAGE_SIZE = 10

export default function RGM270CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [screen, setScreen] = useState<"list" | "entry">("list")
  const [options, setOptions] = useState<RegOptions>({
    companies: [
      { code: "88", name: "บัญชีผู้บริหาร" },
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    ],
    branches: [],
    banks: [],
  })

  const [companyCode, setCompanyCode] = useState("ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [bankCode, setBankCode] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<ClearedChequeItem[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailData, setDetailData] = useState<ChequeDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  useEffect(() => {
    fetch("/api/v1/registration/reports/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions((prev) => ({
          companies: d.companies?.length ? d.companies : prev.companies,
          branches: d.branches || [],
          banks: d.banks || [],
        }))
      })
      .catch(() => {})
  }, [])

  const fetchCleared = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (bankCode !== "ALL") qs.set("bank_code", bankCode)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`/api/v1/registration/rgm270c/cleared?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเช็คหักบัญชีได้")
      const data = await res.json()
      setItems(data.items || [])
      setTotalAmount(Number(data.total_amount) || 0)
    } catch (e: any) {
      setErrorMsg(e?.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, bankCode, dateFrom, dateTo, search])

  useEffect(() => {
    if (screen !== "list") return
    const t = setTimeout(() => fetchCleared(), 180)
    return () => clearTimeout(t)
  }, [screen, fetchCleared])

  const openDetail = useCallback(async (row: ClearedChequeItem) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetailData(null)
    try {
      const res = await fetch(
        `/api/v1/registration/rgm270c/cleared/${row.yar}/${encodeURIComponent(row.company_code)}/${encodeURIComponent(row.branch_code)}/${encodeURIComponent(row.doc_code)}/${row.doc_no_num}?seq_no=${row.seq_no}`
      )
      if (res.ok) setDetailData(await res.json())
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const visibleItems = useMemo(() => {
    return items.filter((it) => {
      if (statusFilter === "CLEARED" && it.status_label !== "หักบัญชีแล้ว") return false
      if (actionFilter === "VIEW_ONLY" && !it.doc_no) return false
      return true
    })
  }, [items, statusFilter, actionFilter])

  const totalPages = Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => visibleItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [visibleItems, page]
  )

  useEffect(() => {
    setPage((p) => Math.min(p, totalPages))
  }, [totalPages])

  useEffect(() => {
    setSelectedIdx((idx) => (pagedItems.length === 0 ? 0 : Math.min(idx, pagedItems.length - 1)))
  }, [pagedItems.length, page])

  const selectedRow = pagedItems[selectedIdx] || null

  const filteredBranches = useMemo<BranchOption[]>(() => {
    if (companyCode !== "ALL") {
      return options.branches.filter((b) => !b.company_code || b.company_code === companyCode)
    }
    const seen = new Set<string>()
    const dedup: BranchOption[] = []
    for (const b of options.branches) {
      if (!seen.has(b.code)) {
        seen.add(b.code)
        dedup.push(b)
      }
    }
    return dedup
  }, [options.branches, companyCode])

  useEffect(() => {
    if (screen !== "list") return
    const onKey = (e: KeyboardEvent) => {
      if (detailOpen) return
      const tag = (e.target as HTMLElement)?.tagName
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
      if (e.key === "ArrowDown" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(pagedItems.length - 1, i + 1))
      } else if (e.key === "ArrowUp" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter" && !inInput && selectedRow) {
        e.preventDefault()
        openDetail(selectedRow)
      } else if (e.key === "F1") {
        e.preventDefault()
        setSuccessMsg(null)
        setScreen("entry")
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExitProgram()
      } else if ((e.key === "F5" || e.key === "F8") && selectedRow) {
        e.preventDefault()
        openDetail(selectedRow)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [screen, detailOpen, pagedItems.length, selectedRow, openDetail, handleExitProgram])

  if (screen === "entry") {
    return (
      <Rgm270EntryView
        options={options}
        onBack={() => setScreen("list")}
        onExit={handleExitProgram}
        onSaved={(msg) => {
          setSuccessMsg(msg)
          setScreen("list")
          setPage(1)
          setSelectedIdx(0)
        }}
      />
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center gap-2.5">
        <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
          <CreditCard className="w-4 h-4" />
        </div>
        <h1 className="text-base font-bold text-slate-900">
          บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค
        </h1>
      </div>

      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">บริษัท:</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setBranchCode("ALL")
                setPage(1)
                setSelectedIdx(0)
              }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">สาขา:</label>
            <select
              value={branchCode}
              onChange={(e) => { setBranchCode(e.target.value); setPage(1); setSelectedIdx(0) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">ธนาคาร:</label>
            <select
              value={bankCode}
              onChange={(e) => { setBankCode(e.target.value); setPage(1); setSelectedIdx(0) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.banks.map((b) => (
                <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">ช่วงวันที่หักบัญชี:</label>
            <div className="w-28">
              <AS400DatePicker value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1); setSelectedIdx(0) }} placeholder="DD/MM/YY" className="h-7 text-xs" />
            </div>
            <span className="text-slate-400">ถึง</span>
            <div className="w-28">
              <AS400DatePicker value={dateTo} onChange={(v) => { setDateTo(v); setPage(1); setSelectedIdx(0) }} placeholder="DD/MM/YY" className="h-7 text-xs" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">สถานะเอกสาร:</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); setSelectedIdx(0) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="CLEARED">หักบัญชีแล้ว</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">การจัดการ:</label>
            <select
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); setSelectedIdx(0) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5 ml-auto">
            <div className="relative w-72">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); setSelectedIdx(0) }}
                placeholder="ค้นหาเลขเช็ค, เลขใบสำคัญ, ลูกค้า, ตัวถัง..."
                className="h-7 pl-7 text-xs bg-white border-slate-300"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-10 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">สถานะ</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">เลขที่เช็ค</TableHead>
                <TableHead className="text-center w-20 font-bold text-slate-700">วันที่หักบัญชี</TableHead>
                <TableHead className="text-center w-20 font-bold text-slate-700">วันที่เช็ค</TableHead>
                <TableHead className="text-center w-16 font-bold text-slate-700">ธนาคาร</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">ใบสำคัญจ่าย</TableHead>
                <TableHead className="text-center w-20 font-bold text-slate-700">วันที่เอกสาร</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า</TableHead>
                <TableHead className="font-bold text-slate-700 w-40">เลขตัวถัง</TableHead>
                <TableHead className="text-center w-20 font-bold text-slate-700">ใบสำคัญบัญชี</TableHead>
                <TableHead className="text-right w-24 font-bold text-slate-700">จำนวนเงิน</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">การจัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดข้อมูลเช็คหักบัญชี...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    ไม่พบรายการเช็คหักบัญชีในช่วงวันที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((it, idx) => (
                  <TableRow
                    key={`${it.yar}-${it.company_code}-${it.branch_code}-${it.doc_code}-${it.doc_no}-${it.seq_no}`}
                    onClick={() => setSelectedIdx(idx)}
                    onDoubleClick={() => openDetail(it)}
                    className={cn(
                      "cursor-pointer hover:bg-blue-50/70 border-b border-slate-100",
                      idx === selectedIdx && "bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]"
                    )}
                  >
                    <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                        {it.status_label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-900">{it.cheque_no}</TableCell>
                    <TableCell className="text-center font-mono">{it.clear_date || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{it.cheque_date || "-"}</TableCell>
                    <TableCell className="text-center" title={it.bank_name}>{it.bank_code}</TableCell>
                    <TableCell className="text-center font-mono">{it.doc_code}-{it.doc_no}</TableCell>
                    <TableCell className="text-center font-mono">{it.doc_date || "-"}</TableCell>
                    <TableCell className="font-medium text-slate-800 truncate max-w-[180px]" title={`${it.customer_code} — ${it.customer_name}`}>{it.customer_code} — {it.customer_name}</TableCell>
                    <TableCell className="font-mono text-slate-700">{it.chassis_no || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{it.gl_doc_no || "-"}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700">{fmtMoney(it.amount)}</TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-xs gap-1"
                        onClick={(e) => {
                          e.stopPropagation()
                          openDetail(it)
                        }}
                      >
                        <Eye className="w-3 h-3" />
                        ดูข้อมูล
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex items-center justify-between text-slate-600">
          <div className="flex items-center gap-4">
            <span>ทั้งหมด <strong className="text-slate-900 font-mono">{visibleItems.length}</strong> รายการ (แสดงหน้าละ 10 แถว)</span>
            <span>ยอดรวมสะสม <strong className="text-emerald-700 font-mono">{fmtMoney(totalAmount)}</strong> บาท</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedIdx(0) }}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => { setPage((p) => Math.min(totalPages, p + 1)); setSelectedIdx(0) }}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={!selectedRow}
              onClick={() => selectedRow && openDetail(selectedRow)}
            >
              <Eye className="w-3.5 h-3.5" />
              ดูรายละเอียด (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={!selectedRow}
              onClick={() => selectedRow && openDetail(selectedRow)}
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสำคัญ (F8)
            </Button>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
              onClick={() => {
                setSuccessMsg(null)
                setScreen("entry")
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              บันทึกหักบัญชีเช็ค (F1)
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700" onClick={handleExitProgram}>
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      <ChequeDetailModal open={detailOpen} onOpenChange={setDetailOpen} detail={detailData} loading={detailLoading} />
    </div>
  )
}
