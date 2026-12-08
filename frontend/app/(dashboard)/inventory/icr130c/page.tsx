"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  BranchOption,
  DailyMovementItem,
  Icr130Options,
  LookupOption,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Icr130FilterBar } from "./Icr130FilterBar"
import { Icr130PrintModal } from "./Icr130PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr130DailyMovementPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<BranchOption[]>([
    { company_code: "99", code: "00", name: "สำนักงานใหญ่" },
  ])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [docCodes, setDocCodes] = useState<LookupOption[]>([
    { code: "220", name: "รับสินค้าระหว่างคลัง" },
    { code: "221", name: "โอนสินค้าระหว่างคลัง" },
  ])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [sortBy, setSortBy] = useState<"1" | "2">("1")
  const [fromWhFrom, setFromWhFrom] = useState("ALL")
  const [fromWhTo, setFromWhTo] = useState("ALL")
  const [toWhFrom, setToWhFrom] = useState("ALL")
  const [toWhTo, setToWhTo] = useState("ALL")
  const [docCode, setDocCode] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<DailyMovementItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr130/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Icr130Options | null) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setBranches(d.branches)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.doc_codes) && d.doc_codes.length > 0) setDocCodes(d.doc_codes)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        sort_by: sortBy,
        limit: "1000",
      })
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (fromWhFrom !== "ALL") qs.set("from_wh_from", fromWhFrom)
      if (fromWhTo !== "ALL") qs.set("from_wh_to", fromWhTo)
      if (toWhFrom !== "ALL") qs.set("to_wh_from", toWhFrom)
      if (toWhTo !== "ALL") qs.set("to_wh_to", toWhTo)
      if (docCode !== "ALL") qs.set("doc_code", docCode)
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr130?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลการเคลื่อนไหวประจำวันได้")
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setSelectedIdx(null)
      setPage(1)
    } catch (err) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, sortBy, fromWhFrom, fromWhTo, toWhFrom, toWhTo, docCode, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => {
      fetchReport()
    }, 150)
    return () => clearTimeout(t)
  }, [fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const totalQty = useMemo(() => items.reduce((s, x) => s + (x.qty || 0), 0), [items])
  const totalQty2 = useMemo(() => items.reduce((s, x) => s + (x.qty2 || 0), 0), [items])
  const totalAmount = useMemo(() => items.reduce((s, x) => s + (x.total_amount || 0), 0), [items])

  const companyLabel = useMemo(() => {
    if (companyCode === "ALL") return "ทุกบริษัท"
    const found = companies.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companyCode, companies])

  const branchLabel = useMemo(() => {
    if (branchCode === "ALL") return "ทุกสาขา"
    const found = branches.find((b) => b.code === branchCode && (companyCode === "ALL" || b.company_code === companyCode))
    return found ? `${found.code} — ${found.name}` : branchCode
  }, [branchCode, branches, companyCode])

  const periodLabel = useMemo(() => {
    if (dateFrom.trim() && dateTo.trim()) return `ช่วงวันที่ ${dateFrom} ถึง ${dateTo}`
    if (dateFrom.trim()) return `ตั้งแต่วันที่ ${dateFrom}`
    if (dateTo.trim()) return `ถึงวันที่ ${dateTo}`
    return "ทุกวันที่ (ข้อมูลทั้งหมด)"
  }, [dateFrom, dateTo])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "การเคลื่อนไหวประจำวัน",
      reportTitle: "รายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า",
      params: {
        "บริษัท": companyLabel,
        "สาขา": branchLabel,
        "ช่วงเวลา": periodLabel,
        "การจัดเรียง": sortBy === "1" ? "ตามคลังสินค้า" : "ตามเลขที่เอกสาร",
        "ประเภทเอกสาร": docCode === "ALL" ? "ทุกประเภท" : docCode,
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "รหัสเอกสาร",
        "เลขที่เอกสาร",
        "การเคลื่อนไหว",
        "รหัสสินค้า",
        "ชื่อสินค้า",
        "สี",
        "เลขเครื่องยนต์",
        "เลขตัวถัง / แชสซี",
        "คลังต้นทาง",
        "คลังปลายทาง",
        "จำนวน #1",
        "จำนวน #2",
        "หน่วย",
        "ต้นทุน/หน่วย",
        "มูลค่าทุน (บาท)",
        "รายละเอียด",
      ],
      rows: items.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        r.doc_code,
        r.doc_no,
        `${r.mov_type} — ${r.mov_name}`,
        r.item_code,
        r.item_name,
        r.color_name || r.color_code || "-",
        r.engine_no || "-",
        r.frame_no || "-",
        `${r.from_whs}${r.from_wh_name ? ` (${r.from_wh_name})` : ""}`,
        r.to_whs ? `${r.to_whs}${r.to_wh_name ? ` (${r.to_wh_name})` : ""}` : "-",
        r.qty,
        r.qty2,
        r.unit,
        r.cost,
        r.total_amount,
        r.description || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "รวมจำนวน #1": `${totalQty.toLocaleString()}`,
        "รวมจำนวน #2": `${totalQty2.toLocaleString()}`,
        "มูลค่ารวมทั้งสิ้น": formatCurrency(totalAmount),
      },
    })
  }, [companyLabel, branchLabel, periodLabel, sortBy, docCode, items, totalQty, totalQty2, totalAmount])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F6") {
        e.preventDefault()
        if (items.length > 0) handleExportExcel()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (items.length > 0) setPrintOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, handleExit, fetchReport, handleExportExcel, items.length])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs select-none">
      {/* Zero-Action Header */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              การเคลื่อนไหวประจำวัน
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · รวมจำนวน {totalQty.toLocaleString()} หน่วย · มูลค่าทุนรวม{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(totalAmount)} บาท
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Criteria Bar */}
      <Icr130FilterBar
        companies={companies}
        branches={branches}
        warehouses={warehouses}
        docCodes={docCodes}
        companyCode={companyCode}
        onCompanyChange={(v) => {
          setCompanyCode(v)
          setBranchCode("ALL")
        }}
        branchCode={branchCode}
        onBranchChange={setBranchCode}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        onClearDates={() => {
          setDateFrom("")
          setDateTo("")
        }}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        fromWhFrom={fromWhFrom}
        onFromWhFromChange={setFromWhFrom}
        fromWhTo={fromWhTo}
        onFromWhToChange={setFromWhTo}
        toWhFrom={toWhFrom}
        onToWhFromChange={setToWhFrom}
        toWhTo={toWhTo}
        onToWhToChange={setToWhTo}
        docCode={docCode}
        onDocCodeChange={setDocCode}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bounded Table with Sticky Header & Sticky Footer Totals */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-b border-border text-[11px] text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
              <th className="py-2 px-2 text-center font-semibold w-20">วันที่</th>
              <th className="py-2 px-2 text-left font-semibold w-24">รหัส/เลขที่</th>
              <th className="py-2 px-2 text-left font-semibold w-36">การเคลื่อนไหว</th>
              <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-20">สี</th>
              <th className="py-2 px-2 text-left font-semibold w-28">
                {sortBy === "1" ? "เลขเครื่องยนต์" : "หน่วยนับ / อัตราแปลง"}
              </th>
              <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง / แชสซี</th>
              <th className="py-2 px-2 text-left font-semibold w-28">คลัง (ต้นทาง ➔ ปลายทาง)</th>
              <th className="py-2 px-2 text-right font-semibold w-20">จำนวน</th>
              <th className="py-2 px-2 text-right font-semibold w-24">ต้นทุน/หน่วย</th>
              <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าทุน (บาท)</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[120px]">รายละเอียด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr>
                <td colSpan={14} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                  กำลังโหลดรายงานการเคลื่อนไหวประจำวัน...
                </td>
              </tr>
            ) : pagedItems.length === 0 ? (
              <tr>
                <td colSpan={14} className="py-12 text-center text-slate-400">
                  ไม่พบรายการเคลื่อนไหวตามเงื่อนไขที่ระบุ
                  {(dateFrom || dateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFrom("")
                        setDateTo("")
                      }}
                      className="ml-2 text-blue-600 hover:underline font-medium"
                    >
                      ดูข้อมูลทุกวันที่
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isSelected = selectedIdx === actualIdx
                return (
                  <tr
                    key={`${r.company_code}-${r.branch_code}-${r.doc_code}-${r.doc_no}-${r.seq_no}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isSelected
                        ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium"
                        : "hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
                    )}
                  >
                    <td className="py-1.5 px-2 text-center text-slate-500 font-mono">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 text-center font-mono text-slate-600 dark:text-slate-400">{r.doc_date_formatted}</td>
                    <td className="py-1.5 px-2 font-mono">
                      <span className="font-bold text-blue-700 dark:text-blue-400">{r.doc_code}</span>
                      <span className="text-slate-400 mx-0.5">/</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{r.doc_no}</span>
                    </td>
                    <td className="py-1.5 px-2 truncate max-w-[140px]" title={`${r.mov_type} — ${r.mov_name}`}>
                      <Badge variant="outline" className="px-1 py-0 text-[10px] font-mono mr-1">
                        {r.mov_type}
                      </Badge>
                      <span className="text-slate-700 dark:text-slate-300">{r.mov_name}</span>
                    </td>
                    <td className="py-1.5 px-2 font-mono font-bold text-slate-900 dark:text-white">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[160px] text-slate-700 dark:text-slate-200" title={r.item_name}>
                      {r.item_name || "-"}
                    </td>
                    <td className="py-1.5 px-2 truncate max-w-[90px] text-slate-600 dark:text-slate-400" title={r.color_name}>
                      {r.color_name || r.color_code || "-"}
                    </td>
                    <td className="py-1.5 px-2 font-mono text-slate-700 dark:text-slate-300">
                      {sortBy === "1"
                        ? r.engine_no || "-"
                        : `${r.unit}${r.unit2 ? ` / ${r.unit2}` : ""}${r.cvt_qty > 1 ? ` (×${r.cvt_qty})` : ""}`}
                    </td>
                    <td className="py-1.5 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400 truncate max-w-[145px]" title={r.frame_no}>
                      {r.frame_no || "-"}
                    </td>
                    <td className="py-1.5 px-2 whitespace-nowrap font-mono">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{r.from_whs}</span>
                      {r.to_whs && (
                        <>
                          <ArrowRight className="inline-block w-3 h-3 mx-1 text-slate-400" />
                          <span className="font-semibold text-blue-700 dark:text-blue-400">{r.to_whs}</span>
                        </>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {r.qty.toLocaleString()} {r.unit}
                      {r.qty2 !== 0 && ` / ${r.qty2.toLocaleString()} ${r.unit2}`}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-700 dark:text-slate-300">{formatCurrency(r.cost)}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(r.total_amount)}</td>
                    <td className="py-1.5 px-2 truncate max-w-[140px] text-slate-500" title={r.description}>
                      {r.description || "-"}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={10} className="py-2 px-3 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)
                </td>
                <td className="py-2 px-2 text-right font-mono text-blue-700 dark:text-blue-400">
                  {totalQty.toLocaleString()}
                  {totalQty2 !== 0 ? ` / ${totalQty2.toLocaleString()}` : ""}
                </td>
                <td className="py-2 px-2" />
                <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(totalAmount)}
                </td>
                <td className="py-2 px-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination Bar */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-1.5 flex items-center justify-between gap-2">
        <div className="text-[11px] text-slate-600 dark:text-slate-400">
          แสดง {items.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด{" "}
          <b>{items.length.toLocaleString()}</b> รายการ (หน้าละ {PAGE_SIZE} แถว)
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">
            หน้า {page} / {totalPages}
          </span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Single-Row Sticky Footer Bar */}
      <div className="shrink-0 bg-slate-50 dark:bg-slate-950 border-t border-border px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" className="h-7 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => setPrintOpen(true)} disabled={items.length === 0}>
            <Printer className="w-3.5 h-3.5" /> พิมพ์รายงาน (F8)
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={handleExportExcel} disabled={items.length === 0}>
            <Download className="w-3.5 h-3.5 text-emerald-600" /> ส่งออก Excel (F6)
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={fetchReport} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
          </Button>
        </div>
        <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5 shrink-0" onClick={handleExit}>
          <ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)
        </Button>
      </div>

      <Icr130PrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        companyLabel={companyLabel}
        branchLabel={branchLabel}
        periodLabel={periodLabel}
        sortBy={sortBy}
        items={items}
        totalQty={totalQty}
        totalQty2={totalQty2}
        totalAmount={totalAmount}
      />
    </div>
  )
}
