"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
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
import { LookupOption } from "../_shared/report-utils"
import { Icr230FilterBar } from "./Icr230FilterBar"
import { Icr230Item, Icr230PrintModal, MovSummaryGroup } from "./Icr230PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr230StockCardPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [selectTypes, setSelectTypes] = useState<LookupOption[]>([
    { code: "1", name: "1 — เรียงตามรหัสสินค้า" },
    { code: "2", name: "2 — เรียงตามคลังสินค้า" },
    { code: "3", name: "3 — เรียงตามเลขตัวถัง" },
  ])

  const [companyCode, setCompanyCode] = useState("99")
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [monthYear, setMonthYear] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [selectType, setSelectType] = useState("2")
  const [lot, setLot] = useState("N")
  const [itemCode, setItemCode] = useState("")
  const [frameNo, setFrameNo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr230Item[]>([])
  const [summaryTotals, setSummaryTotals] = useState({ trQ: 0, inQ: 0, inC: 0, outQ: 0, outC: 0, balQ: 0, balC: 0 })
  const [vehSummary, setVehSummary] = useState<MovSummaryGroup | null>(null)
  const [othSummary, setOthSummary] = useState<MovSummaryGroup | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr230/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.select_types) && d.select_types.length > 0) setSelectTypes(d.select_types)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, select_type: selectType, lot, limit: "2000" })
      if (warehouseFilter !== "ALL") qs.set("warehouse", warehouseFilter)
      if (monthYear.trim()) qs.set("month_year", monthYear.trim())
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (itemCode.trim()) qs.set("item_code", itemCode.trim())
      if (frameNo.trim()) qs.set("frame_no", frameNo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr230?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลความเคลื่อนไหวประจำเดือนได้")
      const d = await res.json()
      setItems(Array.isArray(d.items) ? d.items : [])
      setSummaryTotals({
        trQ: Number(d.total_transfer_qty || 0),
        inQ: Number(d.total_in_qty || 0),
        inC: Number(d.total_in_cost || 0),
        outQ: Number(d.total_out_qty || 0),
        outC: Number(d.total_out_cost || 0),
        balQ: Number(d.total_balance_qty || 0),
        balC: Number(d.total_balance_cost || 0),
      })
      setVehSummary(d.vehicle_mov_summary || null)
      setOthSummary(d.other_mov_summary || null)
      setSelectedIdx(null)
      setPage(1)
    } catch (err) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, warehouseFilter, monthYear, dateFrom, dateTo, selectType, lot, itemCode, frameNo, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => { fetchReport() }, 150)
    return () => clearTimeout(t)
  }, [fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const companyLabel = useMemo(() => {
    if (companyCode === "ALL") return "ทุกบริษัท"
    const found = companies.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companyCode, companies])

  const periodLabel = useMemo(() => {
    if (monthYear.trim()) return `งวดเดือน ${monthYear.trim()}`
    if (dateFrom.trim() || dateTo.trim()) return `ช่วงวันที่ ${dateFrom || "-"} ถึง ${dateTo || "-"}`
    return "ทุกงวด / ทุกวันที่"
  }, [monthYear, dateFrom, dateTo])

  const handleExit = useCallback(() => { clearGuard(); router.push("/inventory") }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "เคลื่อนไหวประจำเดือน",
      reportTitle: "รายงานความเคลื่อนไหวสินค้าประจำเดือน",
      params: { "บริษัท": companyLabel, "คลังสินค้า": warehouseFilter, "ช่วงเวลา": periodLabel, "รูปแบบ": selectType },
      headers: ["ลำดับ", "วันที่", "รหัส/เลขที่", "เคลื่อนไหว", "รหัสสินค้า", "ชื่อสินค้า", "เลขตัวถัง", "คลังต้นทาง", "คลังปลายทาง", "โอนย้าย", "รับเข้า", "มูลค่ารับ", "เบิกออก", "มูลค่าเบิก", "คงเหลือ", "มูลค่าคงเหลือ"],
      rows: items.map((r, i) => [
        i + 1, r.doc_date_formatted, `${r.doc_code}/${r.doc_no}`, `${r.mov_type} ${r.mov_name}`, r.item_code, r.item_name,
        r.frame_no || "-", r.from_wh || "-", r.to_wh || "-", r.transfer_qty1, r.in_qty, r.in_cost, r.out_qty, r.out_cost, r.balance_qty, r.balance_cost,
      ]),
      summary: { "จำนวนรายการ": `${items.length} รายการ`, "คงเหลือสุทธิ": summaryTotals.balQ, "มูลค่าคงเหลือสุทธิ": formatCurrency(summaryTotals.balC) },
    })
  }, [companyLabel, warehouseFilter, periodLabel, selectType, items, summaryTotals])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") { e.preventDefault(); if (printOpen) setPrintOpen(false); else handleExit() }
      else if (e.key === "F5") { e.preventDefault(); fetchReport() }
      else if (e.key === "F6") { e.preventDefault(); if (items.length > 0) handleExportExcel() }
      else if (e.key === "F8") { e.preventDefault(); if (items.length > 0) setPrintOpen(true) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, handleExit, fetchReport, handleExportExcel, items.length])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs select-none">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">เคลื่อนไหวประจำเดือน</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · รับเข้า {summaryTotals.inQ.toLocaleString()} · เบิกออก {summaryTotals.outQ.toLocaleString()} · คงเหลือสุทธิ {summaryTotals.balQ.toLocaleString()} หน่วย · มูลค่าคงเหลือ{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(summaryTotals.balC)} บาท</span>
            </p>
          </div>
        </div>
      </div>

      <Icr230FilterBar
        companies={companies} warehouses={warehouses} selectTypes={selectTypes}
        companyCode={companyCode} onCompanyChange={setCompanyCode}
        warehouseFilter={warehouseFilter} onWarehouseChange={setWarehouseFilter}
        monthYear={monthYear} onMonthYearChange={setMonthYear}
        dateFrom={dateFrom} onDateFromChange={setDateFrom}
        dateTo={dateTo} onDateToChange={setDateTo}
        onClearDates={() => { setMonthYear(""); setDateFrom(""); setDateTo("") }}
        selectType={selectType} onSelectTypeChange={setSelectType}
        lot={lot} onLotChange={setLot}
        itemCode={itemCode} onItemCodeChange={setItemCode}
        frameNo={frameNo} onFrameNoChange={setFrameNo}
        searchQuery={searchQuery} onSearchChange={setSearchQuery}
      />

      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-b border-border text-[11px] text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
              <th className="py-2 px-2 text-center font-semibold w-18">วันที่</th>
              <th className="py-2 px-2 text-left font-semibold w-22">เอกสาร</th>
              <th className="py-2 px-2 text-left font-semibold w-36">การเคลื่อนไหว</th>
              <th className="py-2 px-2 text-left font-semibold w-22">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[130px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-34">เลขตัวถัง</th>
              <th className="py-2 px-2 text-center font-semibold w-20">{selectType === "2" ? "คลัง/คู่โอน" : "คลัง"}</th>
              {selectType !== "2" && <th className="py-2 px-2 text-right font-semibold w-16">โอนย้าย</th>}
              <th className="py-2 px-2 text-right font-semibold w-16 text-emerald-700">รับเข้า</th>
              <th className="py-2 px-2 text-right font-semibold w-22 text-emerald-700">มูลค่ารับ</th>
              <th className="py-2 px-2 text-right font-semibold w-16 text-rose-700">เบิกออก</th>
              <th className="py-2 px-2 text-right font-semibold w-22 text-rose-700">มูลค่าเบิก</th>
              <th className="py-2 px-2 text-right font-semibold w-16">คงเหลือ</th>
              <th className="py-2 px-2 text-right font-semibold w-24">มูลค่าคงเหลือ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr><td colSpan={15} className="py-12 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />กำลังโหลดความเคลื่อนไหวประจำเดือน...</td></tr>
            ) : pagedItems.length === 0 ? (
              <tr><td colSpan={15} className="py-12 text-center text-slate-400">ไม่พบรายการเคลื่อนไหวตามเงื่อนไขที่ระบุ</td></tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isSelected = selectedIdx === actualIdx
                return (
                  <tr
                    key={`${r.doc_code}-${r.doc_no}-${r.seq_no}-${r.item_code}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn("cursor-pointer transition-colors", isSelected ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium" : "hover:bg-blue-50/40 dark:hover:bg-blue-950/20")}
                  >
                    <td className="py-1.5 px-2 text-center text-slate-500 font-mono">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 text-center font-mono text-slate-600 dark:text-slate-400">{r.doc_date_formatted}</td>
                    <td className="py-1.5 px-2 font-mono">{r.doc_code}/{r.doc_no}</td>
                    <td className="py-1.5 px-2 truncate max-w-[140px]" title={r.mov_name}>
                      <Badge variant="outline" className="px-1 py-0 text-[10px] font-mono mr-1">{r.mov_type}</Badge>
                      <span>{r.mov_name}</span>
                    </td>
                    <td className="py-1.5 px-2 font-mono font-bold text-slate-900 dark:text-white">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[150px]" title={r.item_name}>{r.item_name || "-"}</td>
                    <td className="py-1.5 px-2 font-mono text-blue-700 dark:text-blue-400 truncate max-w-[140px]" title={r.frame_no}>{r.frame_no || "-"}</td>
                    <td className="py-1.5 px-2 text-center font-mono">
                      {selectType === "2" ? `${r.from_wh}${r.to_wh ? `➔${r.to_wh}` : ""}` : r.from_wh || r.to_wh || "-"}
                    </td>
                    {selectType !== "2" && <td className="py-1.5 px-2 text-right font-mono">{r.transfer_qty1 || 0}</td>}
                    <td className="py-1.5 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{r.in_qty || 0}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(r.in_cost)}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-rose-700 dark:text-rose-400">{r.out_qty || 0}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-rose-700 dark:text-rose-400">{formatCurrency(r.out_cost)}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{r.balance_qty.toLocaleString()}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(r.balance_cost)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={8} className="py-2 px-3 text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)</td>
                {selectType !== "2" && <td className="py-2 px-2 text-right font-mono">{summaryTotals.trQ.toLocaleString()}</td>}
                <td className="py-2 px-2 text-right font-mono text-emerald-700">{summaryTotals.inQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700">{formatCurrency(summaryTotals.inC)}</td>
                <td className="py-2 px-2 text-right font-mono text-rose-700">{summaryTotals.outQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-rose-700">{formatCurrency(summaryTotals.outC)}</td>
                <td className="py-2 px-2 text-right font-mono text-blue-700">{summaryTotals.balQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700">{formatCurrency(summaryTotals.balC)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="shrink-0 bg-card border-t border-border px-4 py-1.5 flex items-center justify-between gap-2">
        <div className="text-[11px] text-slate-600 dark:text-slate-400">
          แสดง {items.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด <b>{items.length.toLocaleString()}</b> รายการ (หน้าละ {PAGE_SIZE} แถว)
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">หน้า {page} / {totalPages}</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="w-3.5 h-3.5" /></Button>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}><ChevronRight className="w-3.5 h-3.5" /></Button>
        </div>
      </div>

      <div className="shrink-0 bg-slate-50 dark:bg-slate-950 border-t border-border px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" className="h-7 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => setPrintOpen(true)} disabled={items.length === 0}><Printer className="w-3.5 h-3.5" /> พิมพ์รายงาน (F8)</Button>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={handleExportExcel} disabled={items.length === 0}><Download className="w-3.5 h-3.5 text-emerald-600" /> ส่งออก Excel (F6)</Button>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={fetchReport} disabled={loading}><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)</Button>
        </div>
        <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5 shrink-0" onClick={handleExit}><ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)</Button>
      </div>

      <Icr230PrintModal open={printOpen} onClose={() => setPrintOpen(false)} companyLabel={companyLabel} periodLabel={periodLabel} selectType={selectType} items={items} totals={summaryTotals} vehSummary={vehSummary} othSummary={othSummary} />
    </div>
  )
}
