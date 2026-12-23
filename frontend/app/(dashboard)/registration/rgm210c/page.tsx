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
import { Rgm210DetailModal } from "./Rgm210DetailModal"
import { Rgm210EntryView } from "./Rgm210EntryView"
import { Rgm210PrintModal } from "./Rgm210PrintModal"
import {
  AdvanceVoucherDetail,
  AdvanceVoucherRow,
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  Rgm210Options,
} from "./types"

const PAGE_SIZE = 12

export default function RGM210CPage() {
  const router = useRouter()
  const [screen, setScreen] = useState<"list" | "entry">("list")
  const [options, setOptions] = useState<Rgm210Options>({
    companies: [{ code: "88", name: "บัญชีผู้บริหาร" }, { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [],
    departments: [],
    banks: [],
    reg_types: [{ code: "1", name: "บริษัทจ่าย" }, { code: "2", name: "ลูกค้าจ่าย" }],
    places: [{ code: "1", name: "ระยอง" }, { code: "2", name: "ชลบุรี" }, { code: "3", name: "กรุงเทพ" }],
    lock_date: "",
  })

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [regType, setRegType] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [searchText, setSearchText] = useState("")

  const [rows, setRows] = useState<AdvanceVoucherRow[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [cancellableCnt, setCancellableCnt] = useState(0)
  const [clearedCnt, setClearedCnt] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  const [detailModal, setDetailModal] = useState<AdvanceVoucherDetail | null>(null)
  const [printModal, setPrintModal] = useState<AdvanceVoucherDetail | null>(null)
  const [editDetail, setEditDetail] = useState<AdvanceVoucherDetail | null>(null)

  useEffect(() => {
    fetch("/api/v1/registration/rgm210c/options")
      .then((r) => r.json())
      .then((d) => setOptions(d))
      .catch(() => {})
  }, [])

  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    setBanner(null)
    try {
      const sp = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        reg_type: regType,
        status: statusFilter,
        from_date: dateFrom,
        to_date: dateTo,
      })
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgm210c/vouchers?${sp.toString()}`)
      const data = await res.json()
      setRows(data.items || [])
      setTotalAmount(data.total_amount || 0)
      setCancellableCnt(data.cancellable_count || 0)
      setClearedCnt(data.cleared_count || 0)
      setPage(1)
    } catch {
      setBanner({ type: "err", text: "ไม่สามารถโหลดรายการใบเบิกเงินทดรองจ่ายได้" })
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, regType, statusFilter, dateFrom, dateTo, searchText])

  useEffect(() => {
    if (screen === "list") fetchVouchers()
  }, [screen, fetchVouchers])

  const loadDetail = async (r: AdvanceVoucherRow, mode: "view" | "print" | "edit") => {
    const res = await fetch(`/api/v1/registration/rgm210c/vouchers/${r.yar}/${r.company_code}/${r.branch_code}/${r.doc_no}`)
    const data = await res.json()
    if (!res.ok) return setBanner({ type: "err", text: data.detail || "ไม่พบรายละเอียดใบเบิก" })
    if (mode === "view") setDetailModal(data)
    else if (mode === "print") setPrintModal(data)
    else { setEditDetail(data); setScreen("entry") }
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const pagedRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const branchChoices = options.branches.filter((b) => companyCode === "ALL" || b.company_code === companyCode)

  if (screen === "entry") {
    return (
      <Rgm210EntryView
        options={options}
        editDetail={editDetail}
        onCancel={() => { setEditDetail(null); setScreen("list") }}
        onSaved={(msg) => { setEditDetail(null); setScreen("list"); setBanner({ type: "ok", text: msg }); fetchVouchers() }}
      />
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        <div className="border-b border-slate-200 pb-2.5">
          <h1 className="text-lg font-bold text-slate-900">บันทึก/แก้ไข เบิกเงินทดรองจ่าย</h1>
          <p className="text-xs text-slate-500">จัดทำใบขอเบิกเงินทดรองจ่ายค่าจดทะเบียน แยกตามบริษัทจ่ายหรือลูกค้าจ่าย พิมพ์ใบขออนุมัติ และสั่งพิมพ์เช็คจ่าย</p>
        </div>

        {banner && (
          <div className={`rounded border px-3 py-1.5 text-xs font-semibold flex items-center gap-2 ${banner.type === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-rose-300 bg-rose-50 text-rose-700"}`}>
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
              <select value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("ALL") }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="ALL">ทั้งหมด</option>
                {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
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
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภท</label>
              <select value={regType} onChange={(e) => setRegType(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="ALL">ทุกประเภท</option>
                <option value="1">บริษัทจ่าย</option>
                <option value="2">ลูกค้าจ่าย</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานะ</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="ALL">ทั้งหมด</option>
                <option value="ACTIVE">ใช้งาน</option>
                <option value="CANCELLED">ยกเลิกแล้ว</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เริ่ม</label>
              <div className="flex-1 min-w-0"><AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full h-7" /></div>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ถึงวันที่</label>
              <div className="flex-1 min-w-0"><AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full h-7" /></div>
            </div>
            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา</label>
              <Input value={searchText} onChange={(e) => setSearchText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && fetchVouchers()} placeholder="เลขที่ใบเบิก เลขคัสซี ลูกค้า..." className="h-7 flex-1 min-w-0 text-xs" />
              <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs shrink-0" onClick={fetchVouchers}><Search className="w-3.5 h-3.5 mr-1" /> ค้นหา</Button>
              <Button size="sm" variant="outline" className="h-7 px-2 shrink-0" onClick={() => { setDateFrom(getMonthStartDmy()); setDateTo(getTodayDmy()); setSearchText("") }}><RefreshCw className="w-3.5 h-3.5" /></Button>
            </div>
          </div>
        </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ใบเบิกทั้งหมด</span><div className="text-lg font-bold text-slate-900">{rows.length} ฉบับ</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">รอเคลียร์ (แก้ไขได้)</span><div className="text-lg font-bold text-amber-700">{cancellableCnt} ฉบับ</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ดำเนินการ/เคลียร์แล้ว</span><div className="text-lg font-bold text-emerald-700">{clearedCnt} ฉบับ</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><span className="text-slate-500">ยอดเบิกรวม</span><div className="text-lg font-bold text-slate-900">{fmtMoney(totalAmount)} บาท</div></div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow className="text-xs">
              <TableHead>สาขา</TableHead>
              <TableHead>เลขที่ใบเบิก</TableHead>
              <TableHead>วันที่เบิก</TableHead>
              <TableHead>ประเภทค่าใช้จ่าย</TableHead>
              <TableHead className="text-center">จำนวนรถ</TableHead>
              <TableHead>ตัวอย่างลูกค้า / คัสซี</TableHead>
              <TableHead className="text-right">รวมขอเบิก (บาท)</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs">
            {loading ? (
              <TableRow><TableCell colSpan={9} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
            ) : pagedRows.length === 0 ? (
              <TableRow><TableCell colSpan={9} className="text-center py-8 text-slate-400">ไม่พบข้อมูลใบเบิกในช่วงวันที่ที่เลือก</TableCell></TableRow>
            ) : pagedRows.map((r) => (
              <TableRow key={`${r.yar}-${r.company_code}-${r.branch_code}-${r.doc_no}`} className={r.is_cancelled ? "bg-rose-50/40 text-slate-400" : ""}>
                <TableCell className="font-mono">{r.company_code}-{r.branch_code}</TableCell>
                <TableCell className="font-mono font-semibold">{r.doc_no_fmt}</TableCell>
                <TableCell>{r.doc_date}</TableCell>
                <TableCell>{r.reg_type_label}</TableCell>
                <TableCell className="text-center">{r.vehicle_count} คัน</TableCell>
                <TableCell className="max-w-[220px] truncate">{r.customer_preview} ({r.chassis_preview})</TableCell>
                <TableCell className="text-right font-semibold">{fmtMoney(r.total_amount)}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={r.is_cancelled ? "border-rose-300 bg-rose-50 text-rose-700" : r.can_edit_cancel ? "border-amber-300 bg-amber-50 text-amber-700" : "border-emerald-300 bg-emerald-50 text-emerald-700"}>
                    {r.status_label}
                  </Badge>
                </TableCell>
                <TableCell className="text-right space-x-1 whitespace-nowrap">
                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => loadDetail(r, "view")} title="ดูรายละเอียด"><Eye className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => loadDetail(r, "print")} title="พิมพ์ใบเบิก/เช็ค"><Printer className="w-3.5 h-3.5" /></Button>
                  {r.can_edit_cancel && (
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
        <Rgm210DetailModal
          detail={detailModal}
          onClose={() => setDetailModal(null)}
          onEdit={(d) => { setDetailModal(null); setEditDetail(d); setScreen("entry") }}
          onPrint={(d) => { setDetailModal(null); setPrintModal(d) }}
        />
      )}
      {printModal && <Rgm210PrintModal detail={printModal} options={options} onClose={() => setPrintModal(null)} />}
      </div>
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">ทั้งหมด {rows.length} รายการ · หน้า {page}/{totalPages}</span>
        <div className="flex items-center gap-2">
          <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => { setEditDetail(null); setScreen("entry") }}>
            <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มใบเบิก (F1)
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => router.push("/registration")}>
            <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
