"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  LogOut,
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
import { useNavigationGuard } from "@/lib/navigation-guard"
import { cn } from "@/lib/utils"
import { Rgm280CancelModal } from "./Rgm280CancelModal"
import {
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  Rgm280Options,
  Rgm280VoucherDetail,
  Rgm280VoucherRow,
} from "./types"

const PAGE_SIZE = 10

export default function RGM280CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [options, setOptions] = useState<Rgm280Options>({
    companies: [],
    branches: [],
    reg_types: [
      { code: "1", name: "บริษัทจ่าย" },
      { code: "2", name: "ลูกค้าจ่าย" },
    ],
    lock_date: "",
  })

  const [companyCode, setCompanyCode] = useState("ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [regType, setRegType] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [searchText, setSearchText] = useState("")

  const [rows, setRows] = useState<Rgm280VoucherRow[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null)
  const [selectedDetail, setSelectedDetail] = useState<Rgm280VoucherDetail | null>(null)

  useEffect(() => {
    fetch("/api/v1/registration/rgm280c/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setOptions(d) })
      .catch(() => {})
  }, [])

  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    try {
      const sp = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        reg_type: regType,
        from_date: dateFrom,
        to_date: dateTo,
        status: statusFilter,
        action_mode: actionMode,
      })
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgm280c/vouchers?${sp.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setBanner({ type: "err", text: data.detail || "ไม่สามารถโหลดรายการใบเบิกเงินทดรองจ่ายได้" })
        return
      }
      setRows(data.items || [])
      setTotalAmount(Number(data.total_amount) || 0)
    } catch {
      setBanner({ type: "err", text: "ไม่สามารถโหลดรายการใบเบิกเงินทดรองจ่ายได้" })
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, regType, statusFilter, actionMode, dateFrom, dateTo, searchText])

  useEffect(() => {
    const t = setTimeout(() => fetchVouchers(), 180)
    return () => clearTimeout(t)
  }, [fetchVouchers])

  const openDetail = useCallback(async (r: Rgm280VoucherRow) => {
    try {
      const res = await fetch(`/api/v1/registration/rgm280c/vouchers/${r.yar}/${r.company_code}/${r.branch_code}/${r.doc_no}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return setBanner({ type: "err", text: data.detail || "ไม่พบรายละเอียดใบเบิก" })
      setSelectedDetail(data)
    } catch {
      setBanner({ type: "err", text: "เกิดข้อผิดพลาดในการโหลดรายละเอียดใบเบิก" })
    }
  }, [])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const pagedRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const branchChoices = options.branches.filter((b) => companyCode === "ALL" || b.company_code === companyCode)

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  useEffect(() => {
    setSelectedIdx(0)
  }, [page, rows])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (selectedDetail) return
      const tag = (e.target as HTMLElement)?.tagName
      const isInput = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA"
      if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        const cur = pagedRows[selectedIdx]
        if (cur) openDetail(cur)
        else fetchVouchers()
      } else if (!isInput && e.key === "ArrowDown" && pagedRows.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(pagedRows.length - 1, i + 1))
      } else if (!isInput && e.key === "ArrowUp" && pagedRows.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (!isInput && e.key === "Enter" && pagedRows[selectedIdx]) {
        e.preventDefault()
        openDetail(pagedRows[selectedIdx])
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [selectedDetail, pagedRows, selectedIdx, handleExit, openDetail, fetchVouchers])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800 text-xs">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center gap-2.5">
        <div className="p-1.5 rounded-lg bg-rose-50 text-rose-700"><Ban className="w-4 h-4" /></div>
        <h1 className="text-base font-bold text-slate-900">ยกเลิก เบิกเงินทดรองจ่าย</h1>
      </div>

      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท:</label>
            <select value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("ALL"); setPage(1) }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา:</label>
            <select value={branchCode} onChange={(e) => { setBranchCode(e.target.value); setPage(1) }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              {branchChoices.map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภท:</label>
            <select value={regType} onChange={(e) => { setRegType(e.target.value); setPage(1) }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="1">1 — บริษัทจ่าย</option>
              <option value="2">2 — ลูกค้าจ่าย</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ช่วงวันที่:</label>
            <div className="w-24"><AS400DatePicker value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1) }} className="w-full h-7 text-xs" /></div>
            <span className="text-slate-400">ถึง</span>
            <div className="w-24"><AS400DatePicker value={dateTo} onChange={(v) => { setDateTo(v); setPage(1) }} className="w-full h-7 text-xs" /></div>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานะเอกสาร:</label>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="ACTIVE">ปกติ</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">การจัดการ:</label>
            <select value={actionMode} onChange={(e) => { setActionMode(e.target.value); setPage(1) }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="cancellable">ยกเลิกได้</option>
              <option value="readonly">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={searchText} onChange={(e) => { setSearchText(e.target.value); setPage(1) }} placeholder="ค้นหาเลขที่ใบเบิก เลขคัสซี ลูกค้า..." className="h-7 pl-7 text-xs bg-white border-slate-300" />
            </div>
            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs shrink-0 gap-1" onClick={fetchVouchers} disabled={loading}>
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> รีเฟรช
            </Button>
          </div>
        </div>

        {banner && (
          <div className={cn("rounded border px-3 py-1.5 text-xs font-semibold flex items-center gap-2", banner.type === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-rose-300 bg-rose-50 text-rose-700")}>
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-10 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">สถานะ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">เลขที่ใบเบิก</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่เบิก</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">บริษัท/สาขา</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ประเภท</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า / เลขตัวถัง</TableHead>
                <TableHead className="w-16 text-center font-bold text-slate-700">จำนวนคัน</TableHead>
                <TableHead className="w-28 text-right font-bold text-slate-700">รวมขอเบิก</TableHead>
                <TableHead className="w-40 text-center font-bold text-slate-700">การจัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={10} className="h-32 text-center text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
              ) : pagedRows.length === 0 ? (
                <TableRow><TableCell colSpan={10} className="h-32 text-center text-slate-400">ไม่พบรายการใบเบิกในช่วงวันที่ที่เลือก</TableCell></TableRow>
              ) : pagedRows.map((r, idx) => (
                <TableRow
                  key={`${r.yar}-${r.company_code}-${r.branch_code}-${r.doc_no}`}
                  onClick={() => setSelectedIdx(idx)}
                  onDoubleClick={() => openDetail(r)}
                  className={cn(
                    "cursor-pointer border-b border-slate-100 hover:bg-blue-50/70",
                    selectedIdx === idx && "bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]",
                    r.is_cancelled && "text-slate-400"
                  )}
                >
                  <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant="outline" className={cn("text-[10px]", r.is_cancelled ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-700")}>
                      {r.status_text || (r.is_cancelled ? "ยกเลิก" : "ปกติ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center font-mono font-bold text-slate-900">{r.doc_no_fmt}</TableCell>
                  <TableCell className="text-center font-mono">{r.doc_date}</TableCell>
                  <TableCell className="text-center font-mono">{r.company_code}/{r.branch_code}</TableCell>
                  <TableCell className="text-center">{r.reg_type_label}</TableCell>
                  <TableCell className="max-w-[240px] truncate">{r.customer_preview} <span className="text-slate-500 font-mono">({r.chassis_preview})</span></TableCell>
                  <TableCell className="text-center font-mono font-semibold">{r.vehicle_count}</TableCell>
                  <TableCell className="text-right font-mono font-bold text-slate-900">{fmtMoney(r.total_amount)}</TableCell>
                  <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                    {r.can_edit_cancel ? (
                      <Button type="button" size="sm" variant="destructive" className="h-6 px-2 text-xs gap-1" onClick={() => openDetail(r)}>
                        <Ban className="w-3 h-3" /> ตรวจสอบและยกเลิก
                      </Button>
                    ) : (
                      <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs gap-1" onClick={() => openDetail(r)}>
                        <Eye className="w-3 h-3" /> ดูข้อมูล
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 select-none">
        <div className="flex items-center justify-between text-slate-600">
          <div className="flex items-center gap-4">
            <span>ทั้งหมด <strong className="text-slate-900 font-mono">{rows.length}</strong> รายการ (แสดงหน้าละ 10 แถว)</span>
            <span>ยอดรวมสะสม <strong className="text-slate-900 font-mono">{fmtMoney(totalAmount)}</strong> บาท</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="w-3.5 h-3.5" /></Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}><ChevronRight className="w-3.5 h-3.5" /></Button>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 whitespace-nowrap">
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700" onClick={handleExit}>
            <LogOut className="w-3.5 h-3.5" /> ออก (F3)
          </Button>
        </div>
      </div>

      {selectedDetail && (
        <Rgm280CancelModal
          detail={selectedDetail}
          onClose={() => setSelectedDetail(null)}
          onCancelled={(msg) => { setSelectedDetail(null); setBanner({ type: "ok", text: msg }); fetchVouchers() }}
        />
      )}
    </div>
  )
}
