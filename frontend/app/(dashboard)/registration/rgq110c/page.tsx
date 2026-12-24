"use client"

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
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
import { exportReportToExcel } from "@/lib/report-exporter"
import { Rgq110DetailModal } from "./Rgq110DetailModal"
import { fmtMoney, Rgq110Item, Rgq110Summary } from "./types"

const PAGE_SIZE = 10

interface ChassisLookupRow {
  chassis_no: string
  model_name: string
  customer_name: string
  engine_no: string
}

interface GroupedRgqRow {
  item: Rgq110Item
  groupKey: string
  groupIndex: number
  isFirstOfGroup: boolean
  isLastOfGroup: boolean
  groupNetDiff: number
}

function RGQ110CContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { clearGuard } = useNavigationGuard()

  const initialChassis = useMemo(() => {
    const raw = (searchParams.get("chassis") || "").trim().toUpperCase()
    if (!raw) return ""
    return raw.length >= 17 ? raw.slice(11, 17) : raw
  }, [searchParams])

  const [companyCode, setCompanyCode] = useState("88")
  const [companyName, setCompanyName] = useState("บัญชีผู้บริหาร")
  const [branches, setBranches] = useState<{ code: string; name: string }[]>([])
  const [branchCode, setBranchCode] = useState("ALL")
  const [payerType, setPayerType] = useState("ALL")
  const [chassisSuffix, setChassisSuffix] = useState(initialChassis)
  const [searchText, setSearchText] = useState("")

  useEffect(() => {
    if (initialChassis) {
      setChassisSuffix(initialChassis)
      setPage(1)
      setSelectedIdx(0)
    }
  }, [initialChassis])

  const [items, setItems] = useState<Rgq110Item[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [summary, setSummary] = useState<Rgq110Summary>({
    total_customer_paid: 0,
    total_company_paid: 0,
    cleared_count: 0,
    pending_count: 0,
    total_receipt_amt: 0,
    total_actual_amt: 0,
  })
  const [loading, setLoading] = useState(false)
  const [detailItem, setDetailItem] = useState<Rgq110Item | null>(null)

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  useEffect(() => {
    fetch("/api/v1/registration/rgq110c/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setBranches(d.branches || [])
        if (d.company_code) setCompanyCode(d.company_code)
        if (d.company_name) setCompanyName(d.company_name)
      })
      .catch(() => {})
  }, [])

  const fetchChassisOptions = useCallback(async (q: string): Promise<AS400LiveSearchOption<ChassisLookupRow>[]> => {
    const qs = new URLSearchParams({ limit: "20" })
    if (q.trim()) qs.set("q", q.trim())
    const res = await fetch(`/api/v1/registration/lookups/chassis?${qs.toString()}`)
    if (!res.ok) return []
    const data = await res.json()
    return (data.items || []).map((c: ChassisLookupRow) => ({
      key: c.chassis_no,
      code: c.chassis_no.length >= 17 ? c.chassis_no.slice(11, 17) : c.chassis_no.slice(-6),
      label: c.chassis_no,
      sublabel: c.customer_name || c.model_name || undefined,
      raw: c,
    }))
  }, [])

  const handleSearch = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const sp = new URLSearchParams({
        branch_code: branchCode,
        payer_type: payerType,
        limit: "500",
      })
      if (chassisSuffix.trim()) sp.set("chassis_suffix", chassisSuffix.trim())
      if (searchText.trim()) sp.set("search", searchText.trim())
      const res = await fetch(`/api/v1/registration/rgq110c/search?${sp.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setItems([])
        setTotalCount(0)
        setErrorMsg(data.detail || "ไม่สามารถดึงข้อมูลสถานะการจดทะเบียนได้")
        return
      }
      const list: Rgq110Item[] = data.items || []
      setItems(list)
      setTotalCount(typeof data.total === "number" ? data.total : list.length)
      if (data.summary) setSummary(data.summary)
    } catch {
      setItems([])
      setTotalCount(0)
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setLoading(false)
    }
  }, [branchCode, payerType, chassisSuffix, searchText])

  useEffect(() => {
    const t = setTimeout(() => {
      handleSearch()
    }, 180)
    return () => clearTimeout(t)
  }, [handleSearch])

  const handleReset = useCallback(() => {
    setChassisSuffix("")
    setSearchText("")
    setBranchCode("ALL")
    setPayerType("ALL")
    setPage(1)
    setSelectedIdx(0)
  }, [])

  const groupedRows = useMemo<GroupedRgqRow[]>(() => {
    const ordered = [...items].sort((a, b) => {
      const ka = a.chassis_no || `_${a.branch_code}_${a.doc_no_fmt}`
      const kb = b.chassis_no || `_${b.branch_code}_${b.doc_no_fmt}`
      if (ka !== kb) return ka.localeCompare(kb)
      return b.doc_date_num - a.doc_date_num || b.doc_no - a.doc_no
    })
    const groupTotals = new Map<string, number>()
    for (const it of ordered) {
      const k = it.chassis_no || `_${it.branch_code}_${it.doc_no_fmt}`
      groupTotals.set(k, (groupTotals.get(k) || 0) + (it.amount - it.actual_amount))
    }
    const res: GroupedRgqRow[] = []
    let gIdx = -1
    let prevKey = ""
    for (let i = 0; i < ordered.length; i++) {
      const it = ordered[i]
      const k = it.chassis_no || `_${it.branch_code}_${it.doc_no_fmt}`
      const nextKey = i + 1 < ordered.length ? (ordered[i + 1].chassis_no || `_${ordered[i + 1].branch_code}_${ordered[i + 1].doc_no_fmt}`) : ""
      if (k !== prevKey) gIdx += 1
      res.push({
        item: it,
        groupKey: k,
        groupIndex: gIdx,
        isFirstOfGroup: k !== prevKey,
        isLastOfGroup: k !== nextKey,
        groupNetDiff: groupTotals.get(k) || 0,
      })
      prevKey = k
    }
    return res
  }, [items])

  const totalPages = Math.max(1, Math.ceil(groupedRows.length / PAGE_SIZE))
  useEffect(() => {
    setPage((p) => Math.min(p, totalPages))
  }, [totalPages])

  const pagedRows = useMemo(
    () => groupedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [groupedRows, page]
  )

  useEffect(() => {
    setSelectedIdx((idx) => (pagedRows.length === 0 ? 0 : Math.min(idx, pagedRows.length - 1)))
  }, [pagedRows.length, page])

  const selectedRow = pagedRows[selectedIdx]?.item || null

  const handleExportExcel = useCallback(() => {
    if (groupedRows.length === 0) return
    exportReportToExcel({
      reportCode: "สอบถามสถานะงานจดทะเบียน",
      reportTitle: `สอบถามข้อมูล สถานะข้อมูลการจดทะเบียน — ${companyCode} ${companyName}`,
      params: {
        "บริษัท": `${companyCode} — ${companyName}`,
        "สาขา": branchCode === "ALL" ? "ทุกสาขา" : branchCode,
        "ผู้จ่าย": payerType === "ALL" ? "ทั้งหมด" : payerType === "171" ? "ลูกค้าจ่าย" : "บริษัทจ่าย",
        "เลขคัสซี": chassisSuffix || "ทั้งหมด",
      },
      headers: [
        "ลำดับ", "เลขตัวถัง", "เลขเครื่อง", "สาขา", "ผู้จ่าย", "ใบเสร็จ/ใบสั่งซื้อ", "วันที่",
        "ใบกำกับภาษี", "รหัสลูกค้า", "ชื่อลูกค้า", "จำนวนเงินรับ", "ใบเคลียร์/รับของ",
        "วันที่เคลียร์", "เลขทะเบียน", "จังหวัด", "ใบเสร็จขนส่ง", "ป้ายแดง", "ยอดจดทะเบียนจริง", "ส่วนต่างสุทธิ",
      ],
      rows: groupedRows.map((g, i) => [
        i + 1,
        g.item.chassis_no,
        g.item.engine_no,
        g.item.branch_code,
        g.item.payer_label,
        g.item.doc_no_fmt,
        g.item.doc_date,
        g.item.tax_inv_no ? String(g.item.tax_inv_no).padStart(6, "0") : "",
        g.item.customer_code,
        g.item.customer_name,
        g.item.amount,
        g.item.clear_doc_no,
        g.item.clear_date,
        g.item.license_plate,
        g.item.province_name,
        g.item.dlt_receipt_no,
        g.item.red_plate,
        g.item.actual_amount,
        g.isLastOfGroup ? g.groupNetDiff : "",
      ]),
    })
  }, [groupedRows, companyCode, companyName, branchCode, payerType, chassisSuffix])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (detailItem) return
      const tag = (e.target as HTMLElement)?.tagName
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
      if (e.key === "ArrowDown" && pagedRows.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(pagedRows.length - 1, i + 1))
      } else if (e.key === "ArrowUp" && pagedRows.length > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter" && !inInput && selectedRow) {
        e.preventDefault()
        setDetailItem(selectedRow)
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExitProgram()
      } else if (e.key === "F5" && selectedRow) {
        e.preventDefault()
        setDetailItem(selectedRow)
      } else if (e.key === "F8") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F12") {
        e.preventDefault()
        handleReset()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [detailItem, pagedRows.length, selectedRow, handleExitProgram, handleExportExcel, handleReset])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              สอบถามข้อมูล สถานะข้อมูลการจดทะเบียน
            </h1>
            <p className="text-[11px] text-slate-500">
              ตรวจสอบสถานะจากเลขที่คัสซี 6 หลักท้าย ใบเสร็จรับเงิน/ใบสั่งซื้อ ใบเคลียร์ ทะเบียนรถ ใบเสร็จขนส่ง และป้ายแดง
            </p>
          </div>
        </div>
        <Badge variant="outline" className="bg-slate-50 border-slate-300 text-slate-700 text-xs font-semibold">
          บริษัท: {companyCode} — {companyName}
        </Badge>
      </div>

      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 space-y-2 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขคัสซี (6 หลักท้าย)</label>
            <AS400LiveSearchInput<ChassisLookupRow>
              value={chassisSuffix}
              onChange={(v) => { setChassisSuffix(v.toUpperCase()); setPage(1); setSelectedIdx(0) }}
              onSelect={(opt) => { setChassisSuffix(opt.code); setPage(1); setSelectedIdx(0) }}
              fetchOptions={fetchChassisOptions}
              uppercase
              maxLength={17}
              minChars={1}
              debounceMs={150}
              buttonStyle="none"
              placeholder="กรอกเลขคัสซี 6 หลักท้ายหรือเลขตัวถัง..."
              wrapperClassName="flex-1 min-w-0"
              inputClassName="h-7 font-mono font-bold text-emerald-700 text-xs bg-white border-slate-300"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => { setBranchCode(e.target.value); setPage(1); setSelectedIdx(0) }}
              className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs"
            >
              <option value="ALL">ทุกสาขา</option>
              {branches.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ผู้จ่าย</label>
            <select
              value={payerType}
              onChange={(e) => { setPayerType(e.target.value); setPage(1); setSelectedIdx(0) }}
              className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="171">ลูกค้าจ่าย</option>
              <option value="502">บริษัทจ่าย</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchText}
                onChange={(e) => { setSearchText(e.target.value); setPage(1); setSelectedIdx(0) }}
                placeholder="ชื่อลูกค้า, ทะเบียน, เลขใบเสร็จ, ป้ายแดง..."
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
      </div>

      <div className="shrink-0 px-3 pt-2.5 grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
          <span className="text-slate-500">พบทั้งหมด</span>
          <strong className="font-mono text-sm text-slate-900">{totalCount} คัน</strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
          <span className="text-slate-500">ลูกค้าจ่าย</span>
          <strong className="font-mono text-sm text-blue-700">{summary.total_customer_paid} คัน</strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
          <span className="text-slate-500">บริษัทจ่าย</span>
          <strong className="font-mono text-sm text-indigo-700">{summary.total_company_paid} คัน</strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
          <span className="text-slate-500">เคลียร์แล้ว</span>
          <strong className="font-mono text-sm text-emerald-700">{summary.cleared_count} คัน</strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
          <span className="text-slate-500">รอเคลียร์</span>
          <strong className="font-mono text-sm text-amber-700">{summary.pending_count} คัน</strong>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs border-collapse">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-10 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">สถานะ</TableHead>
                <TableHead className="w-40 font-bold text-slate-700">เลขตัวถัง / เครื่อง</TableHead>
                <TableHead className="w-12 text-center font-bold text-slate-700">สาขา</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ใบเสร็จ / ใบสั่งซื้อ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">ใบกำกับภาษี</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า / โทรศัพท์</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">ผู้จ่าย</TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700">เงินรับ/สั่งซื้อ</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ใบเคลียร์ / รับของ</TableHead>
                <TableHead className="w-28 font-bold text-slate-700">ทะเบียน / จังหวัด</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ใบเสร็จขนส่ง</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">ป้ายแดง</TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700">ยอดจ่ายจริง</TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700">สุทธิกลุ่ม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังค้นหาสถานะการจดทะเบียน...
                  </TableCell>
                </TableRow>
              ) : pagedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลการจดทะเบียนตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                pagedRows.map((row, idx) => {
                  const it = row.item
                  const showGroupLabel = row.isFirstOfGroup || idx === 0
                  const isEvenGroup = row.groupIndex % 2 === 0
                  const isSelected = idx === selectedIdx
                  return (
                    <TableRow
                      key={`${it.doc_code}-${it.branch_code}-${it.doc_no}-${idx}`}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => setDetailItem(it)}
                      className={cn(
                        "cursor-pointer border-b border-slate-100 hover:bg-blue-50/70",
                        isEvenGroup ? "bg-white" : "bg-rose-50/70",
                        row.isFirstOfGroup && idx > 0 && "border-t-2 border-slate-300",
                        isSelected && "!bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            it.is_cleared
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          )}
                        >
                          {it.is_cleared ? "เคลียร์แล้ว" : "รอเคลียร์"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono">
                        {showGroupLabel ? (
                          <div>
                            <div className="font-bold text-slate-900">{it.chassis_no || "-"}</div>
                            {it.engine_no && <div className="text-[10px] text-slate-500">{it.engine_no}</div>}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-center font-mono">{it.branch_code}</TableCell>
                      <TableCell className="text-center font-mono">
                        <div className="font-semibold text-slate-900">{it.doc_no_fmt}</div>
                        <div className="text-[10px] text-slate-500">{it.doc_date || "-"}</div>
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {it.tax_inv_no ? (
                          <>
                            <div className="text-slate-900">{String(it.tax_inv_no).padStart(6, "0")}</div>
                            <div className="text-[10px] text-slate-500">{it.tax_inv_date || "-"}</div>
                          </>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[200px]">
                        <div className="font-medium text-slate-800 truncate" title={`${it.customer_code} ${it.customer_name}`}>
                          {it.customer_code}{it.customer_name !== it.customer_code ? ` — ${it.customer_name}` : ""}
                        </div>
                        {it.customer_phone && <div className="text-[10px] text-slate-500">โทร. {it.customer_phone}</div>}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            it.doc_code === "171"
                              ? "border-blue-300 bg-blue-50 text-blue-700"
                              : "border-indigo-300 bg-indigo-50 text-indigo-700"
                          )}
                        >
                          {it.payer_label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-slate-900">{fmtMoney(it.amount)}</TableCell>
                      <TableCell className="text-center font-mono">
                        {it.clear_doc_no ? (
                          <>
                            <div className="font-semibold text-emerald-700">{it.clear_doc_no}</div>
                            <div className="text-[10px] text-slate-500">{it.clear_date || "-"}</div>
                          </>
                        ) : (
                          <span className="text-amber-600">รอเคลียร์</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-slate-900">{it.license_plate || "-"}</div>
                        {it.province_name && <div className="text-[10px] text-slate-500">{it.province_name}</div>}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {it.dlt_receipt_no ? (
                          <>
                            <div className="text-slate-900">{it.dlt_receipt_no}</div>
                            <div className="text-[10px] text-slate-500">{it.dlt_receipt_date || "-"}</div>
                          </>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-rose-700">{it.red_plate || "-"}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-700">{fmtMoney(it.actual_amount)}</TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {row.isLastOfGroup ? (
                          <span className={row.groupNetDiff < 0 ? "text-rose-700" : "text-emerald-700"}>
                            {fmtMoney(row.groupNetDiff)}
                          </span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex items-center justify-between text-slate-600">
          <div className="flex items-center gap-4">
            <span>ทั้งหมด <strong className="text-slate-900 font-mono">{totalCount}</strong> รายการ (แสดงหน้าละ 10 แถว)</span>
            <span>ยอดรับรวม <strong className="text-slate-900 font-mono">{fmtMoney(summary.total_receipt_amt)}</strong> บาท</span>
            <span>ยอดจ่ายจริงรวม <strong className="text-emerald-700 font-mono">{fmtMoney(summary.total_actual_amt)}</strong> บาท</span>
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
              onClick={() => selectedRow && setDetailItem(selectedRow)}
            >
              <Eye className="w-3.5 h-3.5" />
              ดูรายละเอียด (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              disabled={groupedRows.length === 0}
              onClick={handleExportExcel}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              ส่งออก Excel (F8)
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1 border-slate-300" onClick={handleReset}>
              <RotateCcw className="w-3.5 h-3.5" />
              ล้างเงื่อนไข (F12)
            </Button>
          </div>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700 shrink-0" onClick={handleExitProgram}>
            <LogOut className="w-3.5 h-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <Rgq110DetailModal
        open={!!detailItem}
        onOpenChange={(v) => !v && setDetailItem(null)}
        item={detailItem}
        companyCode={companyCode}
        companyName={companyName}
      />
    </div>
  )
}

export default function RGQ110CPage() {
  return (
    <Suspense fallback={null}>
      <RGQ110CContent />
    </Suspense>
  )
}
