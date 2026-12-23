"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
import { Rgm280CancelModal } from "./Rgm280CancelModal"
import {
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  Rgm280Options,
  Rgm280VoucherDetail,
  Rgm280VoucherRow,
} from "./types"

const PAGE_SIZE = 12

export default function RGM280CPage() {
  const router = useRouter()
  const [options, setOptions] = useState<Rgm280Options>({
    companies: [],
    branches: [],
    reg_types: [{ code: "1", name: "บริษัทจ่าย" }, { code: "2", name: "ลูกค้าจ่าย" }],
    lock_date: "",
  })

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [regType, setRegType] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CANCELLABLE" | "CANCELLED">("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [searchText, setSearchText] = useState("")

  const [rows, setRows] = useState<Rgm280VoucherRow[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null)
  const [selectedDetail, setSelectedDetail] = useState<Rgm280VoucherDetail | null>(null)

  useEffect(() => {
    fetch("/api/v1/registration/rgm280c/options")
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
        from_date: dateFrom,
        to_date: dateTo,
        status: statusFilter === "CANCELLED" ? "CANCELLED" : "ALL",
        cancellable_only: statusFilter === "CANCELLABLE" ? "true" : "false",
      })
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgm280c/vouchers?${sp.toString()}`)
      const data = await res.json()
      setRows(data.items || [])
      setPage(1)
    } catch {
      setBanner({ type: "err", text: "ไม่สามารถโหลดรายการใบเบิกเงินทดรองจ่ายได้" })
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, regType, statusFilter, dateFrom, dateTo, searchText])

  useEffect(() => {
    fetchVouchers()
  }, [fetchVouchers])

  const openDetail = async (r: Rgm280VoucherRow) => {
    const res = await fetch(`/api/v1/registration/rgm280c/vouchers/${r.yar}/${r.company_code}/${r.branch_code}/${r.doc_no}`)
    const data = await res.json()
    if (!res.ok) return setBanner({ type: "err", text: data.detail || "ไม่พบรายละเอียดใบเบิก" })
    setSelectedDetail(data)
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const pagedRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const branchChoices = options.branches.filter((b) => companyCode === "ALL" || b.company_code === companyCode)

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        <div className="border-b border-slate-200 pb-2.5">
          <h1 className="text-lg font-bold text-slate-900">ยกเลิก เบิกเงินทดรองจ่าย</h1>
          <p className="text-xs text-slate-500">ตรวจสอบและยกเลิกใบเบิกเงินทดรองจ่ายค่าจดทะเบียนที่ยังไม่เคลียร์ เพื่อคืนสถานะรายการรถกลับเข้าสู่ระบบ</p>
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
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ALL" | "CANCELLABLE" | "CANCELLED")} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="ALL">ทั้งหมด</option>
                <option value="CANCELLABLE">เฉพาะรายการที่ยกเลิกได้</option>
                <option value="CANCELLED">เฉพาะรายการที่ยกเลิกแล้ว</option>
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

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow className="text-xs">
              <TableHead>สาขา</TableHead>
              <TableHead>เลขที่ใบเบิก</TableHead>
              <TableHead>วันที่เบิก</TableHead>
              <TableHead>ประเภท</TableHead>
              <TableHead className="text-center">จำนวนรถ</TableHead>
              <TableHead>ลูกค้า / คัสซี</TableHead>
              <TableHead className="text-right">รวมขอเบิก (บาท)</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="text-right">ดำเนินการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs">
            {loading ? (
              <TableRow><TableCell colSpan={9} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
            ) : pagedRows.length === 0 ? (
              <TableRow><TableCell colSpan={9} className="text-center py-8 text-slate-400">ไม่พบรายการใบเบิกในช่วงวันที่ที่เลือก</TableCell></TableRow>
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
                    {r.is_cancelled ? "ยกเลิกแล้ว" : r.can_edit_cancel ? "ยกเลิกได้" : "ดำเนินการแล้ว"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant={r.can_edit_cancel ? "destructive" : "outline"} className="h-7 text-xs" onClick={() => openDetail(r)}>
                    <Ban className="w-3.5 h-3.5 mr-1" /> {r.can_edit_cancel ? "ตรวจสอบและยกเลิก" : "ดูรายละเอียด"}
                  </Button>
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

      {selectedDetail && (
        <Rgm280CancelModal
          detail={selectedDetail}
          onClose={() => setSelectedDetail(null)}
          onCancelled={(msg) => { setSelectedDetail(null); setBanner({ type: "ok", text: msg }); fetchVouchers() }}
        />
      )}
      </div>
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">ทั้งหมด {rows.length} รายการ · หน้า {page}/{totalPages}</span>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => router.push("/registration")}>
          <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
