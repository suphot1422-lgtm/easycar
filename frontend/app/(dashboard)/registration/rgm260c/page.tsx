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
import { useNavigationGuard } from "@/lib/navigation-guard"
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

const PAGE_SIZE = 10

export default function RGM260CPage() {
  const router = useRouter()
  const { setActiveProgram, clearGuard } = useNavigationGuard()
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
  const [department, setDepartment] = useState("ALL")
  const [paymentMethod, setPaymentMethod] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [searchText, setSearchText] = useState("")

  const [rows, setRows] = useState<Rgm260ReceiptRow[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [activeCount, setActiveCount] = useState(0)
  const [cancelledCount, setCancelledCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [lastViewedKey, setLastViewedKey] = useState("")
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  const [detailModal, setDetailModal] = useState<Rgm260ReceiptDetail | null>(null)
  const [printModal, setPrintModal] = useState<Rgm260ReceiptDetail | null>(null)
  const [editDetail, setEditDetail] = useState<Rgm260ReceiptDetail | null>(null)

  useEffect(() => {
    setActiveProgram({ code: "RGM260C", title: "บันทึก/แก้ไข เงินรับแทนทะเบียน" })
    return () => clearGuard()
  }, [setActiveProgram, clearGuard])

  useEffect(() => {
    fetch("/api/v1/registration/rgm260c/options")
      .then((r) => r.json())
      .then((d) => setOptions(d))
      .catch(() => {})
  }, [])

  const fetchReceipts = useCallback(async (preservePage = false) => {
    setLoading(true)
    setBanner(null)
    try {
      const sp = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        department,
        payment_method: paymentMethod,
        status: statusFilter,
        action_filter: actionFilter,
        from_date: dateFrom,
        to_date: dateTo,
        limit: "500",
      })
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgm260c/receipts?${sp.toString()}`)
      const data = await res.json()
      const items: Rgm260ReceiptRow[] = data.items || []
      setRows(items)
      setTotalAmount(data.total_amount || 0)
      setActiveCount(data.active_count || 0)
      setCancelledCount(data.cancelled_count || 0)
      if (!preservePage) {
        setPage(1)
        setSelectedIdx(0)
      }
    } catch {
      setBanner({ type: "err", text: "ไม่สามารถโหลดรายการใบรับเงินแทนทะเบียนได้" })
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, department, paymentMethod, statusFilter, actionFilter, dateFrom, dateTo, searchText])

  useEffect(() => {
    if (screen === "list") fetchReceipts()
  }, [screen, fetchReceipts])

  const rowKey = (r: Rgm260ReceiptRow) => `${r.yar}-${r.company_code}-${r.branch_code}-${r.doc_no}`

  const loadDetail = useCallback(async (r: Rgm260ReceiptRow, mode: "view" | "print" | "edit") => {
    setLastViewedKey(rowKey(r))
    const res = await fetch(`/api/v1/registration/rgm260c/receipts/${r.yar}/${r.company_code}/${r.branch_code}/${r.doc_no}`)
    const data = await res.json()
    if (!res.ok) return setBanner({ type: "err", text: data.detail || "ไม่พบรายละเอียดใบรับเงินแทน" })
    if (mode === "view") setDetailModal(data)
    else if (mode === "print") setPrintModal(data)
    else if (data.can_edit) { setEditDetail(data); setScreen("entry") }
    else setDetailModal(data)
  }, [])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const pagedRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const selectedRow = pagedRows[selectedIdx] || pagedRows[0] || null
  const branchChoices = options.branches.filter((b) => companyCode === "ALL" || b.company_code === companyCode)

  useEffect(() => {
    setSelectedIdx(0)
  }, [page])

  useEffect(() => {
    if (screen !== "list" || detailModal || printModal) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setEditDetail(null)
        setScreen("entry")
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5" && selectedRow) {
        e.preventDefault()
        loadDetail(selectedRow, selectedRow.can_edit ? "edit" : "view")
      } else if (e.key === "F8" && selectedRow) {
        e.preventDefault()
        loadDetail(selectedRow, "print")
      } else if (e.key === "ArrowDown" && pagedRows.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(pagedRows.length - 1, i + 1))
      } else if (e.key === "ArrowUp" && pagedRows.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter" && selectedRow && (e.target as HTMLElement)?.tagName !== "INPUT") {
        e.preventDefault()
        loadDetail(selectedRow, "view")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [screen, detailModal, printModal, selectedRow, pagedRows.length, handleExit, loadDetail])

  if (screen === "entry") {
    return (
      <Rgm260EntryView
        options={options}
        editDetail={editDetail}
        onCancel={() => { setEditDetail(null); setScreen("list") }}
        onSaved={(msg) => { setEditDetail(null); setScreen("list"); setBanner({ type: "ok", text: msg }); fetchReceipts(false) }}
      />
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden text-xs bg-slate-50/40">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h1 className="text-base font-bold text-slate-900">บันทึก/แก้ไข เงินรับแทนทะเบียน</h1>
          <p className="text-[11px] text-slate-500">
            รับเงินค่าจดทะเบียน ตัดยอดค้างรับ รับเงินล่วงหน้า พิมพ์ใบรับเงินแทน และตรวจสอบการลงบัญชี
          </p>
        </div>
        <span className="text-[11px] text-slate-500">
          ปกติ <strong className="text-emerald-700">{activeCount}</strong> · ยกเลิก <strong className="text-rose-600">{cancelledCount}</strong> · ยอดสุทธิ <strong className="font-mono text-slate-900">{fmtMoney(totalAmount)}</strong> บาท
        </span>
      </div>

      {banner && (
        <div className={`mx-4 mt-2 rounded border px-3 py-1.5 text-xs font-semibold flex items-center gap-2 shrink-0 ${banner.type === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-rose-300 bg-rose-50 text-rose-700"}`}>
          {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      <div className="mx-4 mt-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-sm shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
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
          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">แผนก</label>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              {options.departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ช่วงวันที่</label>
            <div className="flex-1 min-w-0"><AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full h-7" /></div>
            <span className="text-slate-400 shrink-0">–</span>
            <div className="flex-1 min-w-0"><AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full h-7" /></div>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วิธีรับ</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="1">เงินสด</option>
              <option value="2">โอนเงิน</option>
              <option value="3">เช็ค</option>
              <option value="4">บัตรเครดิต</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานะเอกสาร</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="ACTIVE">ปกติ</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">การจัดการ</label>
            <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="EDITABLE">แก้ไขได้</option>
              <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchReceipts(false)}
              placeholder="เลขที่เอกสาร / ลูกค้า / เลขเช็ค..."
              className="h-7 flex-1 min-w-0 text-xs"
            />
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs shrink-0" onClick={() => fetchReceipts(false)}>
              <Search className="w-3.5 h-3.5" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 shrink-0"
              onClick={() => { setDateFrom(getMonthStartDmy()); setDateTo(getTodayDmy()); setSearchText(""); setStatusFilter("ALL"); setActionFilter("ALL"); setDepartment("ALL"); setPaymentMethod("ALL") }}
              title="รีเซ็ตตัวกรอง"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-4 mt-1.5 mb-0.5 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
        <span>รายการใบรับเงินแทนทะเบียน (ดับเบิลคลิกที่แถวเพื่อดูรายละเอียด)</span>
        <span>กด ↑↓ เลือกแถว · Enter ดูรายละเอียด · F5 แก้ไข · F8 พิมพ์ซ้ำ</span>
      </div>

      <div className="mx-4 mb-2 bg-white border border-slate-200 rounded-xl shadow-sm flex-1 min-h-0 overflow-auto">
        <Table className="w-full text-xs">
          <TableHeader className="bg-slate-100 sticky top-0 z-10">
            <TableRow className="text-xs">
              <TableHead className="w-10 text-center py-1.5">#</TableHead>
              <TableHead className="w-20 py-1.5">สถานะ</TableHead>
              <TableHead className="w-16 py-1.5">สาขา</TableHead>
              <TableHead className="w-24 py-1.5">เลขที่เอกสาร</TableHead>
              <TableHead className="w-24 py-1.5">วันที่รับเงิน</TableHead>
              <TableHead className="py-1.5">ลูกค้า</TableHead>
              <TableHead className="py-1.5">วิธีรับเงิน / บัญชี</TableHead>
              <TableHead className="text-right py-1.5">จำนวนเงิน (บาท)</TableHead>
              <TableHead className="text-right py-1.5 w-28">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs">
            {loading ? (
              <TableRow><TableCell colSpan={9} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
            ) : pagedRows.length === 0 ? (
              <TableRow><TableCell colSpan={9} className="text-center py-8 text-slate-400">ไม่พบข้อมูลในช่วงวันที่ที่เลือก</TableCell></TableRow>
            ) : pagedRows.map((r, idx) => {
              const k = rowKey(r)
              const isSelected = idx === selectedIdx
              const isLastViewed = lastViewedKey === k
              return (
                <TableRow
                  key={k}
                  onClick={() => setSelectedIdx(idx)}
                  onDoubleClick={() => loadDetail(r, "view")}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]"
                      : isLastViewed
                        ? "!bg-amber-100/70"
                        : r.is_cancelled
                          ? "bg-rose-50/40 text-slate-400"
                          : "hover:bg-slate-50"
                  }`}
                >
                  <TableCell className="text-center font-mono text-slate-500 py-1.5">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                  <TableCell className="py-1.5">
                    <Badge variant="outline" className={r.is_cancelled ? "border-rose-300 bg-rose-50 text-rose-700 text-[11px]" : "border-emerald-300 bg-emerald-50 text-emerald-700 text-[11px]"}>
                      {r.status_text || r.status_label}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono py-1.5">{r.company_code}-{r.branch_code}</TableCell>
                  <TableCell className="font-mono font-semibold py-1.5">{r.doc_no_fmt}</TableCell>
                  <TableCell className="font-mono py-1.5">{r.receipt_date}</TableCell>
                  <TableCell className="py-1.5 truncate max-w-[240px]">{r.customer_code} — {r.customer_name}</TableCell>
                  <TableCell className="py-1.5">{r.payment_method_label} {r.bank_code ? `(${r.bank_code})` : ""}</TableCell>
                  <TableCell className="text-right font-mono font-semibold py-1.5">{fmtMoney(r.amount)}</TableCell>
                  <TableCell className="text-right space-x-1 whitespace-nowrap py-1">
                    <Button size="sm" variant="outline" className="h-6 px-1.5" onClick={(e) => { e.stopPropagation(); loadDetail(r, "view") }} title="ดูรายละเอียด"><Eye className="w-3 h-3" /></Button>
                    <Button size="sm" variant="outline" className="h-6 px-1.5" onClick={(e) => { e.stopPropagation(); loadDetail(r, "print") }} title="พิมพ์ซ้ำ"><Printer className="w-3 h-3" /></Button>
                    {r.can_edit && (
                      <Button size="sm" variant="outline" className="h-6 px-1.5" onClick={(e) => { e.stopPropagation(); loadDetail(r, "edit") }} title="แก้ไข"><Edit2 className="w-3 h-3" /></Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <div className="bg-white border-t border-slate-200 shrink-0">
        <div className="px-4 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
          <span>ทั้งหมด <strong>{rows.length}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว) · ยอดรับเงินสุทธิสะสม <strong className="font-mono text-emerald-700">{fmtMoney(totalAmount)}</strong> บาท</span>
          <div className="flex items-center gap-1.5">
            <span>หน้า {page} / {totalPages}</span>
            <Button size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="w-3.5 h-3.5" /></Button>
          </div>
        </div>
        <div className="px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!selectedRow || !selectedRow.can_edit} onClick={() => selectedRow && loadDetail(selectedRow, "edit")}>
              <Edit2 className="w-3.5 h-3.5 mr-1" /> แก้ไข (F5)
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!selectedRow} onClick={() => selectedRow && loadDetail(selectedRow, "print")}>
              <Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์ซ้ำ (F8)
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => { setEditDetail(null); setScreen("entry") }}>
              <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มใบรับเงินแทนใหม่ (F1)
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleExit}>
              <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {detailModal && (
        <Rgm260DetailModal
          detail={detailModal}
          onClose={() => setDetailModal(null)}
          onEdit={(d) => { setDetailModal(null); setEditDetail(d); setScreen("entry") }}
          onPrint={(d) => { setDetailModal(null); setPrintModal(d) }}
          onCancelled={() => { setDetailModal(null); setBanner({ type: "ok", text: "ยกเลิกใบรับเงินแทนทะเบียนเรียบร้อยแล้ว" }); fetchReceipts(true) }}
        />
      )}
      {printModal && <Rgm260PrintModal detail={printModal} isReprint={true} onClose={() => setPrintModal(null)} />}
    </div>
  )
}
