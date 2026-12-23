"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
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
import { Rgm260DetailModal } from "./Rgm260DetailModal"
import { Rgm260EntryView } from "./Rgm260EntryView"
import { Rgm260PrintModal } from "./Rgm260PrintModal"
import {
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  Rgm260Options,
  Rgm260ReceiptDetail,
  Rgm260ReceiptRow,
} from "./types"

const PAGE_SIZE = 12

export default function RGM260CPage() {
  const router = useRouter()
  const [screen, setScreen] = useState<"list" | "entry">("list")
  const [options, setOptions] = useState<Rgm260Options>({
    companies: [{ code: "88", name: "บัญชีผู้บริหาร" }, { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [],
    departments: [],
    banks: [],
    receipt_types: [],
    lock_date: "",
    cash_bank_by_branch: {},
  })

  const [companyCode, setCompanyCode] = useState("88")
  const [branchCode, setBranchCode] = useState("ALL")
  const [paymentMethod, setPaymentMethod] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [searchText, setSearchText] = useState("")

  const [rows, setRows] = useState<Rgm260ReceiptRow[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [activeCount, setActiveCount] = useState(0)
  const [cancelledCount, setCancelledCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  const [detailModal, setDetailModal] = useState<Rgm260ReceiptDetail | null>(null)
  const [printModal, setPrintModal] = useState<Rgm260ReceiptDetail | null>(null)
  const [editDetail, setEditDetail] = useState<Rgm260ReceiptDetail | null>(null)

  useEffect(() => {
    fetch("/api/v1/registration/rgm260c/options")
      .then((r) => r.json())
      .then((d) => setOptions(d))
      .catch(() => {})
  }, [])

  const fetchReceipts = useCallback(async () => {
    setLoading(true)
    setBanner(null)
    try {
      const sp = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        payment_method: paymentMethod,
        status: statusFilter,
        from_date: dateFrom,
        to_date: dateTo,
        limit: "500",
      })
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgm260c/receipts?${sp.toString()}`)
      const data = await res.json()
      setRows(data.items || [])
      setTotalAmount(data.total_amount || 0)
      setActiveCount(data.active_count || 0)
      setCancelledCount(data.cancelled_count || 0)
      setPage(1)
    } catch {
      setBanner({ type: "err", text: "ไม่สามารถโหลดรายการใบรับเงินแทนทะเบียนได้" })
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, paymentMethod, statusFilter, dateFrom, dateTo, searchText])

  useEffect(() => {
    if (screen === "list") fetchReceipts()
  }, [screen, fetchReceipts])

  const loadDetail = async (r: Rgm260ReceiptRow, mode: "view" | "print" | "edit") => {
    const res = await fetch(`/api/v1/registration/rgm260c/receipts/${r.yar}/${r.company_code}/${r.branch_code}/${r.doc_no}`)
    const data = await res.json()
    if (!res.ok) return setBanner({ type: "err", text: data.detail || "ไม่พบรายละเอียดใบรับเงินแทน" })
    if (mode === "view") setDetailModal(data)
    else if (mode === "print") setPrintModal(data)
    else { setEditDetail(data); setScreen("entry") }
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const pagedRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const branchChoices = options.branches.filter((b) => companyCode === "ALL" || b.company_code === companyCode)

  if (screen === "entry") {
    return (
      <Rgm260EntryView
        options={options}
        editDetail={editDetail}
        onCancel={() => { setEditDetail(null); setScreen("list") }}
        onSaved={(msg) => { setEditDetail(null); setScreen("list"); setBanner({ type: "ok", text: msg }); fetchReceipts() }}
      />
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">บันทึก/แก้ไข เงินรับแทนทะเบียน</h1>
        <p className="text-xs text-slate-500 mt-0.5">รับเงินค่าจดทะเบียน ตัดยอดค้างรับ รับเงินล่วงหน้า พิมพ์ใบรับเงินแทน และตรวจสอบการลงบัญชี</p>
      </div>

      {banner && (
        <div className={`rounded border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${banner.type === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-rose-300 bg-rose-50 text-rose-700"}`}>
          {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm space-y-2 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
            <select value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("ALL") }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
              <option value="ALL">ทั้งหมด</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</label>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทุกสาขา</option>
              {branchChoices.map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เริ่มต้น</label>
            <div className="flex-1 min-w-0"><AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full h-7" /></div>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ถึงวันที่</label>
            <div className="flex-1 min-w-0"><AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full h-7" /></div>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วิธีรับเงิน</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทุกวิธี</option>
              <option value="1">เงินสด</option>
              <option value="2">โอนเงิน</option>
              <option value="3">เช็ค</option>
              <option value="4">บัตรเครดิต</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานะ</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="ACTIVE">บันทึกแล้ว</option>
              <option value="CANCELLED">ยกเลิกแล้ว</option>
            </select>
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา</label>
            <Input value={searchText} onChange={(e) => setSearchText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && fetchReceipts()} placeholder="เลขที่เอกสาร รหัส/ชื่อลูกค้า เลขที่เช็ค..." className="h-7 flex-1 min-w-0 text-xs" />
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs shrink-0" onClick={fetchReceipts}>
              <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2 shrink-0" onClick={() => { setDateFrom(getMonthStartDmy()); setDateTo(getTodayDmy()); setSearchText("") }}>
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ทั้งหมดในรายการ</span><div className="text-lg font-bold text-slate-900">{rows.length} ฉบับ</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">รายการปกติ</span><div className="text-lg font-bold text-emerald-700">{activeCount} ฉบับ</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ยกเลิกแล้ว</span><div className="text-lg font-bold text-rose-600">{cancelledCount} ฉบับ</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ยอดรับเงินสุทธิรวม</span><div className="text-lg font-bold text-slate-900">{fmtMoney(totalAmount)} บาท</div></div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow className="text-xs">
              <TableHead>สาขา</TableHead>
              <TableHead>เลขที่เอกสาร</TableHead>
              <TableHead>วันที่รับเงิน</TableHead>
              <TableHead>ลูกค้า</TableHead>
              <TableHead>วิธีรับเงิน / บัญชี</TableHead>
              <TableHead className="text-right">จำนวนเงิน (บาท)</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs">
            {loading ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
            ) : pagedRows.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8 text-slate-400">ไม่พบข้อมูลในช่วงวันที่ที่เลือก</TableCell></TableRow>
            ) : pagedRows.map((r) => (
              <TableRow key={`${r.yar}-${r.company_code}-${r.branch_code}-${r.doc_no}`} className={r.is_cancelled ? "bg-rose-50/40 text-slate-400" : ""}>
                <TableCell className="font-mono">{r.company_code}-{r.branch_code}</TableCell>
                <TableCell className="font-mono font-semibold">{r.doc_no_fmt}</TableCell>
                <TableCell>{r.receipt_date}</TableCell>
                <TableCell>{r.customer_code} — {r.customer_name}</TableCell>
                <TableCell>{r.payment_method_label} {r.bank_code ? `(${r.bank_code})` : ""}</TableCell>
                <TableCell className="text-right font-semibold">{fmtMoney(r.amount)}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={r.is_cancelled ? "border-rose-300 bg-rose-50 text-rose-700" : "border-emerald-300 bg-emerald-50 text-emerald-700"}>
                    {r.status_label}
                  </Badge>
                </TableCell>
                <TableCell className="text-right space-x-1 whitespace-nowrap">
                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => loadDetail(r, "view")} title="ดูรายละเอียด"><Eye className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => loadDetail(r, "print")} title="พิมพ์"><Printer className="w-3.5 h-3.5" /></Button>
                  {!r.is_cancelled && (
                    <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => loadDetail(r, "edit")} title="แก้ไข"><Edit2 className="w-3.5 h-3.5" /></Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span>หน้า {page} จาก {totalPages} (ทั้งหมด {rows.length} รายการ)</span>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" className="h-7 px-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" className="h-7 px-2" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="w-3.5 h-3.5" /></Button>
          </div>
        </div>
      </div>

      {detailModal && (
        <Rgm260DetailModal
          detail={detailModal}
          onClose={() => setDetailModal(null)}
          onEdit={(d) => { setDetailModal(null); setEditDetail(d); setScreen("entry") }}
          onPrint={(d) => { setDetailModal(null); setPrintModal(d) }}
          onCancelled={() => { setDetailModal(null); setBanner({ type: "ok", text: "ยกเลิกใบรับเงินแทนทะเบียนเรียบร้อยแล้ว" }); fetchReceipts() }}
        />
      )}
      {printModal && <Rgm260PrintModal detail={printModal} onClose={() => setPrintModal(null)} />}

      <div className="sticky bottom-0 z-20 -mx-6 mt-4 px-6 py-2 bg-white/95 backdrop-blur border-t border-slate-200 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">ทั้งหมด {rows.length} รายการ · แสดงหน้า {page}/{totalPages}</span>
        <div className="flex items-center gap-2">
          <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => { setEditDetail(null); setScreen("entry") }}>
            <Plus className="w-3.5 h-3.5 mr-1" /> บันทึกใบรับเงินแทนใหม่
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => router.push("/registration")}>
            <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
