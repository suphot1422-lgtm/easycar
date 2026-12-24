"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Car,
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
import { cn } from "@/lib/utils"
import { Rgm220DetailModal } from "./Rgm220DetailModal"
import { Rgm220EntryView } from "./Rgm220EntryView"
import { Rgm220PrintModal } from "./Rgm220PrintModal"
import {
  ClearanceVoucherDetail,
  ClearanceVoucherRow,
  fmtMoney,
  getMonthStartDmy,
  getTodayDmy,
  Rgm220Options,
} from "./types"

const PAGE_SIZE = 10

export default function RGM220CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [screen, setScreen] = useState<"list" | "entry">("list")
  const [editDetail, setEditDetail] = useState<ClearanceVoucherDetail | null>(null)
  const [selectedIdx, setSelectedIdx] = useState(0)

  const [options, setOptions] = useState<Rgm220Options>({
    companies: [
      { code: "88", name: "บัญชีผู้บริหาร" },
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    ],
    branches: [],
    provinces: [],
    departments: [],
    banks: [],
  })

  const [companyCode, setCompanyCode] = useState("ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [regType, setRegType] = useState("ALL")
  const [placeCode, setPlaceCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<ClearanceVoucherRow[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailData, setDetailData] = useState<ClearanceVoucherDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch("/api/v1/registration/reports/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setOptions({
          companies: d.companies?.length ? d.companies : options.companies,
          branches: d.branches || [],
          provinces: (d.provinces || []).filter((p: { code: string; name: string }) => p.name && p.name.trim() !== ""),
          departments: d.departments || [],
          banks: d.banks || [],
        })
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (regType !== "ALL") qs.set("reg_type", regType)
      if (placeCode !== "ALL") qs.set("place_code", placeCode)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (actionMode !== "ALL") qs.set("action_mode", actionMode)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`/api/v1/registration/rgm220c/vouchers?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบเคลียร์เงินทะเบียนได้")
      const data = await res.json()
      setItems(data.items || [])
      setTotalAmount(Number(data.total_amount) || 0)
    } catch (e: any) {
      setErrorMsg(e?.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, regType, placeCode, statusFilter, actionMode, dateFrom, dateTo, search])

  useEffect(() => {
    if (screen !== "list") return
    const t = setTimeout(() => fetchVouchers(), 180)
    return () => clearTimeout(t)
  }, [screen, fetchVouchers])

  const loadVoucherDetail = async (row: ClearanceVoucherRow): Promise<ClearanceVoucherDetail | null> => {
    const res = await fetch(
      `/api/v1/registration/rgm220c/vouchers/${row.yar}/${encodeURIComponent(row.company_code)}/${encodeURIComponent(row.branch_code)}/${row.doc_no_num}`
    )
    if (!res.ok) return null
    return await res.json()
  }

  const handleOpenDetail = async (row: ClearanceVoucherRow, openPrintAfter = false) => {
    setDetailData(null)
    if (!openPrintAfter) setDetailOpen(true)
    setDetailLoading(true)
    try {
      const d = await loadVoucherDetail(row)
      setDetailData(d)
      if (openPrintAfter && d) setPrintOpen(true)
    } finally {
      setDetailLoading(false)
    }
  }

  const handleOpenEditRow = async (row: ClearanceVoucherRow) => {
    const d = await loadVoucherDetail(row)
    if (d) {
      setSuccessMsg(null)
      setEditDetail(d)
      setScreen("entry")
    }
  }

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const filteredBranches =
    companyCode === "ALL"
      ? options.branches.filter((b) => !b.company_code || b.company_code === "99")
      : options.branches.filter((b) => !b.company_code || b.company_code === companyCode)

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  useEffect(() => {
    setSelectedIdx(0)
  }, [page, items])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  useEffect(() => {
    if (screen !== "list") return
    const onKey = (e: KeyboardEvent) => {
      if (detailOpen || printOpen) return
      const tag = (e.target as HTMLElement)?.tagName
      const isInput = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA"
      if (e.key === "F1") {
        e.preventDefault()
        setSuccessMsg(null)
        setEditDetail(null)
        setScreen("entry")
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        const cur = pagedItems[selectedIdx]
        if (cur && cur.is_editable) handleOpenEditRow(cur)
        else fetchVouchers()
      } else if (e.key === "F8") {
        e.preventDefault()
        const cur = pagedItems[selectedIdx]
        if (cur) handleOpenDetail(cur, true)
      } else if (!isInput && e.key === "ArrowDown" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(pagedItems.length - 1, i + 1))
      } else if (!isInput && e.key === "ArrowUp" && pagedItems.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (!isInput && e.key === "Enter" && pagedItems[selectedIdx]) {
        e.preventDefault()
        handleOpenDetail(pagedItems[selectedIdx], false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [screen, detailOpen, printOpen, pagedItems, selectedIdx, handleExit, fetchVouchers])

  if (screen === "entry") {
    return (
      <Rgm220EntryView
        options={options}
        editDetail={editDetail}
        onBack={() => {
          setEditDetail(null)
          setScreen("list")
        }}
        onSaved={(msg) => {
          setSuccessMsg(msg)
          setEditDetail(null)
          setScreen("list")
          setPage(1)
        }}
      />
    )
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center gap-2.5">
        <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
          <Car className="w-4 h-4" />
        </div>
        <h1 className="text-base font-bold text-slate-900">
          บันทึก/แก้ไข เคลียร์เงินทะเบียน
        </h1>
      </div>

      {/* 2-Row Inline Horizontal Criteria Bar with Dual Status & Action Filters */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600">บริษัท:</label>
            <select
              value={companyCode}
              onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("ALL"); setPage(1) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600">สาขา:</label>
            <select
              value={branchCode}
              onChange={(e) => { setBranchCode(e.target.value); setPage(1) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600">ประเภท:</label>
            <select
              value={regType}
              onChange={(e) => { setRegType(e.target.value); setPage(1) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="1">1 — บริษัทจ่าย</option>
              <option value="2">2 — ลูกค้าจ่าย</option>
              <option value="3">3 — อื่นๆ</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600">สถานที่จดทะเบียน:</label>
            <select
              value={placeCode}
              onChange={(e) => { setPlaceCode(e.target.value); setPage(1) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="1">1 — ระยอง</option>
              <option value="2">2 — ชลบุรี</option>
              <option value="3">3 — กรุงเทพ</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600">ช่วงวันที่:</label>
            <div className="w-28">
              <AS400DatePicker value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1) }} placeholder="DD/MM/YY" className="h-7 text-xs" />
            </div>
            <span className="text-slate-400">ถึง</span>
            <div className="w-28">
              <AS400DatePicker value={dateTo} onChange={(v) => { setDateTo(v); setPage(1) }} placeholder="DD/MM/YY" className="h-7 text-xs" />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600">สถานะเอกสาร:</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600">การจัดการ:</label>
            <select
              value={actionMode}
              onChange={(e) => { setActionMode(e.target.value); setPage(1) }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="editable">แก้ไขได้</option>
              <option value="readonly">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                placeholder="ค้นหาเลขเอกสาร, ทะเบียน, ตัวถัง..."
                className="h-7 pl-7 text-xs bg-white border-slate-300"
              />
            </div>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={fetchVouchers} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช
            </Button>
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

      {/* Main Vouchers Table (1 voucher = 1 row) */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-11 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="text-center w-20 font-bold text-slate-700">สถานะ</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">เลขที่เอกสาร</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">วันที่เอกสาร</TableHead>
                <TableHead className="text-center w-28 font-bold text-slate-700">บริษัท / สาขา</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">ประเภท</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">สถานที่จด</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า / รถ</TableHead>
                <TableHead className="text-center w-16 font-bold text-slate-700">จำนวนคัน</TableHead>
                <TableHead className="text-right w-28 font-bold text-slate-700">รวมจ่ายจริง</TableHead>
                <TableHead className="text-right w-24 font-bold text-slate-700">ส่วนต่าง</TableHead>
                <TableHead className="text-center w-44 font-bold text-slate-700">การจัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดรายการใบเคลียร์เงินทะเบียน...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                    ไม่พบใบเคลียร์เงินทะเบียนในช่วงวันที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((it, idx) => (
                  <TableRow
                    key={`${it.yar}-${it.company_code}-${it.branch_code}-${it.doc_no}`}
                    onClick={() => setSelectedIdx(idx)}
                    onDoubleClick={() => handleOpenDetail(it, false)}
                    className={cn(
                      "cursor-pointer hover:bg-blue-50/70 border-b border-slate-100",
                      selectedIdx === idx && "bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]"
                    )}
                  >
                    <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className={
                          it.raw_status === "A"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                            : "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                        }
                      >
                        {it.status_label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-900">{it.doc_no}</TableCell>
                    <TableCell className="text-center font-mono">{it.doc_date || "-"}</TableCell>
                    <TableCell className="text-center">{it.company_code}/{it.branch_code}</TableCell>
                    <TableCell className="text-center">{it.reg_type_label}</TableCell>
                    <TableCell className="text-center">{it.place_label}</TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-800">{it.customer_preview}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{it.plate_preview} • {it.chassis_preview}</div>
                    </TableCell>
                    <TableCell className="text-center font-mono font-semibold">{it.unit_count}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700">{fmtMoney(it.total_amount)}</TableCell>
                    <TableCell className="text-right font-mono">{fmtMoney(it.total_margin)}</TableCell>
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        {it.is_editable ? (
                          <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs gap-1" onClick={() => handleOpenEditRow(it)}>
                            <Edit2 className="w-3 h-3" />
                            แก้ไข
                          </Button>
                        ) : (
                          <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs gap-1" onClick={() => handleOpenDetail(it, false)}>
                            <Eye className="w-3 h-3" />
                            ดูข้อมูล
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs gap-1" onClick={() => handleOpenDetail(it, true)}>
                          <Printer className="w-3 h-3" />
                          พิมพ์
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* 2-Tier Sticky Footer */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex items-center justify-between text-slate-600">
          <div className="flex items-center gap-4">
            <span>ทั้งหมด <strong className="text-slate-900 font-mono">{items.length}</strong> รายการ (แสดงหน้าละ 10 แถว)</span>
            <span>ยอดรวมสะสม <strong className="text-emerald-700 font-mono">{fmtMoney(totalAmount)}</strong> บาท</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
            onClick={() => {
              setSuccessMsg(null)
              setEditDetail(null)
              setScreen("entry")
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            เพิ่มใบเคลียร์เงิน (F1)
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700" onClick={handleExit}>
            <LogOut className="w-3.5 h-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <Rgm220DetailModal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        detail={detailData}
        loading={detailLoading}
        onPrint={() => setPrintOpen(true)}
        onEdit={(d) => {
          setSuccessMsg(null)
          setEditDetail(d)
          setScreen("entry")
        }}
        onCancelled={(msg) => {
          setSuccessMsg(msg)
          fetchVouchers()
        }}
      />

      <Rgm220PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        detail={detailData}
        options={options}
        onChequeSaved={async () => {
          if (!detailData) return
          const h = detailData.header
          const res = await fetch(
            `/api/v1/registration/rgm220c/vouchers/${h.yar}/${encodeURIComponent(h.company_code)}/${encodeURIComponent(h.branch_code)}/${h.doc_no_num}`
          )
          if (res.ok) setDetailData(await res.json())
        }}
      />
    </div>
  )
}
