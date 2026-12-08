"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { BranchOption, LookupOption } from "../_shared/report-utils"
import { Icr240FilterBar } from "./Icr240FilterBar"
import { Icr240Item, Icr240PrintModal } from "./Icr240PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr240MaterialUsagePage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [branches, setBranches] = useState<BranchOption[]>([{ company_code: "99", code: "00", name: "สำนักงานใหญ่" }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [selectTypes, setSelectTypes] = useState<LookupOption[]>([
    { code: "1", name: "1 — โอนย้ายสินค้าระหว่างคลัง (รายเดือน / สะสม YTD)" },
    { code: "2", name: "2 — เบิกใช้วัตถุดิบตามเลขตัวถัง" },
  ])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [monthYear, setMonthYear] = useState("")
  const [selectType, setSelectType] = useState("1")
  const [fromWhFrom, setFromWhFrom] = useState("ALL")
  const [fromWhTo, setFromWhTo] = useState("ALL")
  const [toWhFrom, setToWhFrom] = useState("ALL")
  const [toWhTo, setToWhTo] = useState("ALL")
  const [frameFrom, setFrameFrom] = useState("")
  const [frameTo, setFrameTo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr240Item[]>([])
  const [resolvedMonth, setResolvedMonth] = useState("")
  const [totals, setTotals] = useState({ curAmt: 0, lastMAmt: 0, curYtd: 0, lastYAmt: 0, qty: 0 })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr240/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setBranches(d.branches)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.select_types) && d.select_types.length > 0) setSelectTypes(d.select_types)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode, select_type: selectType, limit: "2000" })
      if (monthYear.trim()) qs.set("month_year", monthYear.trim())
      if (fromWhFrom !== "ALL") qs.set("from_wh_from", fromWhFrom)
      if (fromWhTo !== "ALL") qs.set("from_wh_to", fromWhTo)
      if (toWhFrom !== "ALL") qs.set("to_wh_from", toWhFrom)
      if (toWhTo !== "ALL") qs.set("to_wh_to", toWhTo)
      if (frameFrom.trim()) qs.set("frame_from", frameFrom.trim())
      if (frameTo.trim()) qs.set("frame_to", frameTo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr240?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลเบิกวัตถุดิบ/ตัวถังได้")
      const d = await res.json()
      setItems(Array.isArray(d.items) ? d.items : [])
      setResolvedMonth(d.month_year || monthYear)
      setTotals({
        curAmt: Number(d.total_amount || 0),
        lastMAmt: Number(d.total_last_month_amt || 0),
        curYtd: Number(d.total_cur_ytd_amt || 0),
        lastYAmt: Number(d.total_last_year_amt || 0),
        qty: Number(d.total_qty || 0),
      })
      setSelectedIdx(null)
      setPage(1)
    } catch (err) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, monthYear, selectType, fromWhFrom, fromWhTo, toWhFrom, toWhTo, frameFrom, frameTo, searchQuery])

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

  const handleExit = useCallback(() => { clearGuard(); router.push("/inventory") }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "เบิกวัตถุดิบ/ตัวถัง",
      reportTitle: "รายงานการโอนย้ายคลังและเบิกวัตถุดิบตามตัวถัง",
      params: { "บริษัท": companyLabel, "งวดเดือน": resolvedMonth || "-", "รูปแบบ": selectType },
      headers: selectType === "1"
        ? ["ลำดับ", "คลังต้นทาง", "คลังปลายทาง", "รหัสสินค้า", "ชื่อสินค้า", "จำนวนเดือนนี้", "มูลค่าเดือนนี้", "มูลค่าเดือนก่อน", "% เทียบเดือนก่อน", "สะสม YTD", "มูลค่าปีก่อน", "% เทียบปีก่อน", "สะสมปีก่อน"]
        : ["ลำดับ", "เลขตัวถัง", "รุ่นรถ", "รหัสสินค้า", "ชื่อสินค้า", "สี", "หน่วย", "จำนวน#1", "จำนวน#2", "มูลค่าทุน"],
      rows: items.map((r, i) => selectType === "1"
        ? [i + 1, r.from_wh, r.to_wh, r.item_code, r.item_name, r.cur_qty1, r.cur_amt, r.last_m_amt, r.mom_pct, r.cur_ytd_amt, r.last_y_amt, r.yoy_pct, r.last_y_ytd_amt]
        : [i + 1, r.frame_no, r.style_name, r.item_code, r.item_name, r.color_name, r.unit, r.qty1, r.qty2, r.total_amount]
      ),
      summary: { "จำนวนรายการ": `${items.length} รายการ`, "มูลค่ารวม": formatCurrency(totals.curAmt) },
    })
  }, [companyLabel, resolvedMonth, selectType, items, totals])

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
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600"><Layers className="w-4 h-4" /></div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">เบิกวัตถุดิบ/ตัวถัง</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · จำนวนรวม {totals.qty.toLocaleString()} หน่วย · มูลค่ารวม{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totals.curAmt)} บาท</span>
              {selectType === "1" && ` · สะสม YTD ${formatCurrency(totals.curYtd)} บาท`}
            </p>
          </div>
        </div>
      </div>

      <Icr240FilterBar
        companies={companies} branches={branches} warehouses={warehouses} selectTypes={selectTypes}
        companyCode={companyCode} onCompanyChange={(v) => { setCompanyCode(v); setBranchCode("ALL") }}
        branchCode={branchCode} onBranchChange={setBranchCode}
        monthYear={monthYear} onMonthYearChange={setMonthYear}
        selectType={selectType} onSelectTypeChange={setSelectType}
        fromWhFrom={fromWhFrom} onFromWhFromChange={setFromWhFrom}
        fromWhTo={fromWhTo} onFromWhToChange={setFromWhTo}
        toWhFrom={toWhFrom} onToWhFromChange={setToWhFrom}
        toWhTo={toWhTo} onToWhToChange={setToWhTo}
        frameFrom={frameFrom} onFrameFromChange={setFrameFrom}
        frameTo={frameTo} onFrameToChange={setFrameTo}
        searchQuery={searchQuery} onSearchChange={setSearchQuery}
      />

      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /><span>{errorMsg}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-b border-border text-[11px] text-slate-600 dark:text-slate-300">
            {selectType === "1" ? (
              <tr>
                <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
                <th className="py-2 px-2 text-left font-semibold w-28">คลัง (ต้น ➔ ปลาย)</th>
                <th className="py-2 px-2 text-left font-semibold w-22">รหัสสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
                <th className="py-2 px-2 text-right font-semibold w-18">จำนวนเดือนนี้</th>
                <th className="py-2 px-2 text-right font-semibold w-26">มูลค่าเดือนนี้</th>
                <th className="py-2 px-2 text-right font-semibold w-24">มูลค่าเดือนก่อน</th>
                <th className="py-2 px-2 text-right font-semibold w-16">% เทียบ</th>
                <th className="py-2 px-2 text-right font-semibold w-26">สะสม YTD</th>
                <th className="py-2 px-2 text-right font-semibold w-24">ปีก่อนเดือนนี้</th>
                <th className="py-2 px-2 text-right font-semibold w-16">% ปีก่อน</th>
              </tr>
            ) : (
              <tr>
                <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
                <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง</th>
                <th className="py-2 px-2 text-left font-semibold min-w-[120px]">รุ่น / แบบรถ</th>
                <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold w-20">สี</th>
                <th className="py-2 px-2 text-center font-semibold w-16">หน่วย</th>
                <th className="py-2 px-2 text-right font-semibold w-18">จำนวน#1</th>
                <th className="py-2 px-2 text-right font-semibold w-18">จำนวน#2</th>
                <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าทุน (บาท)</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr><td colSpan={11} className="py-12 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />กำลังโหลดข้อมูล...</td></tr>
            ) : pagedItems.length === 0 ? (
              <tr><td colSpan={11} className="py-12 text-center text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่ระบุ</td></tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isSel = selectedIdx === actualIdx
                return selectType === "1" ? (
                  <tr key={`${r.from_wh}-${r.to_wh}-${r.item_code}-${actualIdx}`} onClick={() => setSelectedIdx(actualIdx)} className={cn("cursor-pointer transition-colors", isSel ? "bg-blue-50/80 font-medium" : "hover:bg-blue-50/40")}>
                    <td className="py-1.5 px-2 text-center font-mono text-slate-500">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                      <span className="font-semibold">{r.from_wh}</span>
                      <ArrowRight className="inline w-3 h-3 mx-1 text-slate-400" />
                      <span className="font-semibold text-blue-700">{r.to_wh}</span>
                    </td>
                    <td className="py-1.5 px-2 font-mono font-bold">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[160px]" title={r.item_name}>{r.item_name || "-"}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold">{r.cur_qty1.toLocaleString()} {r.unit}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(r.cur_amt)}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-600">{formatCurrency(r.last_m_amt)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{r.mom_pct.toFixed(1)}%</td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">{formatCurrency(r.cur_ytd_amt)}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-600">{formatCurrency(r.last_y_amt)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{r.yoy_pct.toFixed(1)}%</td>
                  </tr>
                ) : (
                  <tr key={`${r.frame_no}-${r.item_code}-${actualIdx}`} onClick={() => setSelectedIdx(actualIdx)} className={cn("cursor-pointer transition-colors", isSel ? "bg-blue-50/80 font-medium" : "hover:bg-blue-50/40")}>
                    <td className="py-1.5 px-2 text-center font-mono text-slate-500">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 font-mono font-bold text-blue-700">{r.frame_no || "-"}</td>
                    <td className="py-1.5 px-2">{r.style_name || "-"}</td>
                    <td className="py-1.5 px-2 font-mono font-bold">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[160px]">{r.item_name || "-"}</td>
                    <td className="py-1.5 px-2">{r.color_name || "-"}</td>
                    <td className="py-1.5 px-2 text-center">{r.unit}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold">{r.qty1.toLocaleString()}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{r.qty2.toLocaleString()}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold">{formatCurrency(r.total_amount)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              {selectType === "1" ? (
                <tr>
                  <td colSpan={4} className="py-2 px-3 text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)</td>
                  <td className="py-2 px-2 text-right font-mono text-blue-700">{totals.qty.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right font-mono text-emerald-700">{formatCurrency(totals.curAmt)}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatCurrency(totals.lastMAmt)}</td>
                  <td />
                  <td className="py-2 px-2 text-right font-mono text-blue-700">{formatCurrency(totals.curYtd)}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatCurrency(totals.lastYAmt)}</td>
                  <td />
                </tr>
              ) : (
                <tr>
                  <td colSpan={7} className="py-2 px-3 text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)</td>
                  <td className="py-2 px-2 text-right font-mono text-blue-700">{totals.qty.toLocaleString()}</td>
                  <td />
                  <td className="py-2 px-2 text-right font-mono text-emerald-700">{formatCurrency(totals.curAmt)}</td>
                </tr>
              )}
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

      <Icr240PrintModal open={printOpen} onClose={() => setPrintOpen(false)} companyLabel={companyLabel} monthLabel={resolvedMonth} selectType={selectType} items={items} totals={totals} />
    </div>
  )
}
