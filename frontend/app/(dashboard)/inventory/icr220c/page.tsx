"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileBarChart2,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { LookupOption } from "../_shared/report-utils"
import { Icr220FilterBar } from "./Icr220FilterBar"
import { Icr220Item, Icr220PrintModal } from "./Icr220PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr220MonthlySummaryPage() {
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
  const [period, setPeriod] = useState("")
  const [selectType, setSelectType] = useState("2")
  const [lot, setLot] = useState("N")
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [itemCode, setItemCode] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr220Item[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr220/options`)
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
      if (period.trim()) qs.set("period", period.trim())
      if (warehouseFilter !== "ALL") qs.set("warehouse", warehouseFilter)
      if (itemCode.trim()) qs.set("item_code", itemCode.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr220?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลสรุปเคลื่อนไหวประจำเดือนได้")
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setExpandedKey(null)
      setPage(1)
    } catch (err) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, period, selectType, lot, warehouseFilter, itemCode, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => { fetchReport() }, 150)
    return () => clearTimeout(t)
  }, [fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const totals = useMemo(() => ({
    openQ: items.reduce((s, x) => s + (x.opening_qty || 0), 0),
    inQ: items.reduce((s, x) => s + (x.in_qty || 0), 0),
    outQ: items.reduce((s, x) => s + (x.out_qty || 0), 0),
    balQ: items.reduce((s, x) => s + (x.balance_qty || 0), 0),
    openC: items.reduce((s, x) => s + (x.opening_cost || 0), 0),
    inC: items.reduce((s, x) => s + (x.in_cost || 0), 0),
    outC: items.reduce((s, x) => s + (x.out_cost || 0), 0),
    balC: items.reduce((s, x) => s + (x.balance_cost || 0), 0),
  }), [items])

  const companyLabel = useMemo(() => {
    if (companyCode === "ALL") return "ทุกบริษัท"
    const found = companies.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companyCode, companies])

  const handleExit = useCallback(() => { clearGuard(); router.push("/inventory") }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "สรุปเคลื่อนไหวประจำเดือน",
      reportTitle: "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน",
      params: { "บริษัท": companyLabel, "งวดเดือน": period || "ทั้งหมด", "รูปแบบ": selectType },
      headers: ["ลำดับ", "คลัง", "เลขตัวถัง", "รหัสสินค้า", "ชื่อสินค้า", "สี", "หน่วย", "ยกมา", "มูลค่ายกมา", "รับเข้า", "มูลค่ารับ", "เบิกออก", "มูลค่าเบิก", "คงเหลือ", "มูลค่าคงเหลือ"],
      rows: items.map((r, i) => [
        i + 1, r.warehouse || "-", r.frame_no || "-", r.item_code, r.item_name, r.color_name || r.color_code || "-",
        r.unit, r.opening_qty, r.opening_cost, r.in_qty, r.in_cost, r.out_qty, r.out_cost, r.balance_qty, r.balance_cost,
      ]),
      summary: { "จำนวนรายการ": `${items.length} รายการ`, "คงเหลือรวม": totals.balQ.toLocaleString(), "มูลค่าคงเหลือรวม": formatCurrency(totals.balC) },
    })
  }, [companyLabel, period, selectType, items, totals])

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
            <FileBarChart2 className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">สรุปเคลื่อนไหวประจำเดือน</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · ยกมา {totals.openQ.toLocaleString()} · รับเข้า {totals.inQ.toLocaleString()} · เบิกออก {totals.outQ.toLocaleString()} · คงเหลือ {totals.balQ.toLocaleString()} หน่วย · มูลค่าคงเหลือ{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totals.balC)} บาท</span>
            </p>
          </div>
        </div>
      </div>

      <Icr220FilterBar
        companies={companies} warehouses={warehouses} selectTypes={selectTypes}
        companyCode={companyCode} onCompanyChange={setCompanyCode}
        period={period} onPeriodChange={setPeriod}
        selectType={selectType} onSelectTypeChange={setSelectType}
        lot={lot} onLotChange={setLot}
        warehouseFilter={warehouseFilter} onWarehouseChange={setWarehouseFilter}
        itemCode={itemCode} onItemCodeChange={setItemCode}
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
              {selectType === "2" && <th className="py-2 px-2 text-center font-semibold w-16">คลัง</th>}
              {selectType === "3" && <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง</th>}
              <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-20">สี</th>
              <th className="py-2 px-2 text-right font-semibold w-16">ยกมา</th>
              <th className="py-2 px-2 text-right font-semibold w-24">มูลค่ายกมา</th>
              <th className="py-2 px-2 text-right font-semibold w-16 text-emerald-700">รับเข้า</th>
              <th className="py-2 px-2 text-right font-semibold w-24 text-emerald-700">มูลค่ารับ</th>
              <th className="py-2 px-2 text-right font-semibold w-16 text-rose-700">เบิกออก</th>
              <th className="py-2 px-2 text-right font-semibold w-24 text-rose-700">มูลค่าเบิก</th>
              <th className="py-2 px-2 text-right font-semibold w-18">คงเหลือ</th>
              <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าคงเหลือ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr><td colSpan={14} className="py-12 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />กำลังโหลดสรุปเคลื่อนไหวประจำเดือน...</td></tr>
            ) : pagedItems.length === 0 ? (
              <tr><td colSpan={14} className="py-12 text-center text-slate-400">ไม่พบข้อมูลสรุปเคลื่อนไหวตามเงื่อนไขที่ระบุ</td></tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const rowKey = `${r.warehouse}-${r.frame_no}-${r.item_code}-${r.color_code}-${actualIdx}`
                const isOpen = expandedKey === rowKey
                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      onClick={() => setExpandedKey(isOpen ? null : rowKey)}
                      className={cn("cursor-pointer transition-colors", isOpen ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium" : "hover:bg-blue-50/40 dark:hover:bg-blue-950/20")}
                      title="คลิกเพื่อดูรายละเอียดแยกตามประเภทการเคลื่อนไหว"
                    >
                      <td className="py-1.5 px-2 text-center text-slate-500 font-mono">{actualIdx + 1}</td>
                      {selectType === "2" && <td className="py-1.5 px-2 text-center font-mono font-semibold">{r.warehouse}</td>}
                      {selectType === "3" && <td className="py-1.5 px-2 font-mono text-blue-700 dark:text-blue-400">{r.frame_no || "-"}</td>}
                      <td className="py-1.5 px-2 font-mono font-bold text-slate-900 dark:text-white">{r.item_code}</td>
                      <td className="py-1.5 px-2 truncate max-w-[160px]" title={r.item_name}>{r.item_name || "-"}</td>
                      <td className="py-1.5 px-2 truncate max-w-[85px] text-slate-600 dark:text-slate-400">{r.color_name || r.color_code || "-"}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{r.opening_qty.toLocaleString()}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{formatCurrency(r.opening_cost)}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{r.in_qty.toLocaleString()}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(r.in_cost)}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-rose-700 dark:text-rose-400">{r.out_qty.toLocaleString()}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-rose-700 dark:text-rose-400">{formatCurrency(r.out_cost)}</td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{r.balance_qty.toLocaleString()}</td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(r.balance_cost)}</td>
                    </tr>
                    {isOpen && r.movements.length > 0 && (
                      <tr className="bg-slate-50/80 dark:bg-slate-900/50">
                        <td colSpan={14} className="px-6 py-2">
                          <div className="text-[11px] font-semibold text-slate-600 mb-1">รายละเอียดแยกตามรหัสเคลื่อนไหว ({r.movements.length} รายการ)</div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {r.movements.map((mv, mi) => (
                              <div key={mi} className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 text-[11px]">
                                <span>
                                  <strong className="font-mono">[{mv.mov_type}]</strong> {mv.mov_name}
                                  {mv.frame_no ? ` · ${mv.frame_no}` : ""}
                                  {mv.warehouse ? ` · คลัง ${mv.warehouse}` : ""}
                                </span>
                                <span className={cn("font-mono font-semibold", mv.sign === "IN" ? "text-emerald-700" : "text-rose-700")}>
                                  {mv.sign === "IN" ? "+" : "-"}{mv.qty1.toLocaleString()} ({formatCurrency(mv.cost)} บ.)
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={selectType === "1" ? 4 : 5} className="py-2 px-3 text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)</td>
                <td className="py-2 px-2 text-right font-mono">{totals.openQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono">{formatCurrency(totals.openC)}</td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700">{totals.inQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700">{formatCurrency(totals.inC)}</td>
                <td className="py-2 px-2 text-right font-mono text-rose-700">{totals.outQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-rose-700">{formatCurrency(totals.outC)}</td>
                <td className="py-2 px-2 text-right font-mono text-blue-700 dark:text-blue-400">{totals.balQ.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totals.balC)}</td>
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

      <Icr220PrintModal open={printOpen} onClose={() => setPrintOpen(false)} companyLabel={companyLabel} period={period} selectType={selectType} items={items} totals={totals} />
    </div>
  )
}
