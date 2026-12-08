"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Package,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { LookupOption, getCurrentMmyy } from "../_shared/report-utils"
import { Icr210FilterBar } from "./Icr210FilterBar"
import { Icr210Item, Icr210PrintModal } from "./Icr210PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr210StockOnHandPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [selectTypes, setSelectTypes] = useState<LookupOption[]>([
    { code: "1", name: "1 — เรียงตามรหัสสินค้า" },
    { code: "2", name: "2 — เรียงตามคลังสินค้า" },
    { code: "3", name: "3 — เรียงตามเลขตัวถัง" },
    { code: "4", name: "4 — เรียงตามคลัง / ใบสั่งขาย" },
  ])

  const [companyCode, setCompanyCode] = useState("99")
  const [monthYear, setMonthYear] = useState(getCurrentMmyy)
  const [selectType, setSelectType] = useState("2")
  const [lot, setLot] = useState("N")
  const [warehouseFrom, setWarehouseFrom] = useState("ALL")
  const [warehouseTo, setWarehouseTo] = useState("ALL")
  const [itemCode, setItemCode] = useState("")
  const [frameNo, setFrameNo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr210Item[]>([])
  const [classTotals, setClassTotals] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr210/options`)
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
      const qs = new URLSearchParams({
        company_code: companyCode,
        select_type: selectType,
        lot,
        limit: "2000",
      })
      if (monthYear.trim()) qs.set("month_year", monthYear.trim())
      if (warehouseFrom !== "ALL") qs.set("warehouse_from", warehouseFrom)
      if (warehouseTo !== "ALL") qs.set("warehouse_to", warehouseTo)
      if (itemCode.trim()) qs.set("item_code", itemCode.trim())
      if (frameNo.trim()) qs.set("frame_no", frameNo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr210?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลสินค้าคงเหลือได้")
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setClassTotals(data.class_totals || {})
      setSelectedIdx(null)
      setPage(1)
    } catch (err) {
      setItems([])
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, monthYear, selectType, lot, warehouseFrom, warehouseTo, itemCode, frameNo, searchQuery])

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

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "สินค้าคงเหลือ",
      reportTitle: "รายงานสินค้าคงเหลือ",
      params: { "บริษัท": companyLabel, "งวดเดือน": monthYear || "-", "รูปแบบ": selectType, "ล็อต": lot === "Y" ? "แยกล็อต" : "ไม่แยกล็อต" },
      headers: ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า", "สี", "เลขตัวถัง", "เลขเครื่อง", "คลัง", "ล็อต", "จำนวน#1", "จำนวน#2", "หน่วย", "ต้นทุน/หน่วย", "มูลค่าทุน (บาท)", "วันที่รับ"],
      rows: items.map((r, i) => [
        i + 1, r.item_code, r.item_name, r.color_name || r.color_code || "-", r.frame_no || "-", r.engine_no || "-",
        r.warehouse, r.lot_no || "-", r.qty, r.qty2, r.unit, r.unit_cost, r.total_amount, r.rec_date || "-",
      ]),
      summary: { "จำนวนรายการ": `${items.length} รายการ`, "จำนวนรวม": totalQty.toLocaleString(), "มูลค่ารวม": formatCurrency(totalAmount) },
    })
  }, [companyLabel, monthYear, selectType, lot, items, totalQty, totalAmount])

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
            <Package className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">สินค้าคงเหลือ</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · จำนวนรวม {totalQty.toLocaleString()} หน่วย · มูลค่าทุนรวม{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)} บาท</span>
            </p>
          </div>
        </div>
      </div>

      <Icr210FilterBar
        companies={companies} warehouses={warehouses} selectTypes={selectTypes}
        companyCode={companyCode} onCompanyChange={setCompanyCode}
        monthYear={monthYear} onMonthYearChange={setMonthYear}
        selectType={selectType} onSelectTypeChange={setSelectType}
        lot={lot} onLotChange={setLot}
        warehouseFrom={warehouseFrom} onWarehouseFromChange={setWarehouseFrom}
        warehouseTo={warehouseTo} onWarehouseToChange={setWarehouseTo}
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
              <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-20">สี</th>
              <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง / แชสซี</th>
              <th className="py-2 px-2 text-left font-semibold w-24">เลขเครื่องยนต์</th>
              <th className="py-2 px-2 text-left font-semibold w-24">คลังสินค้า</th>
              {lot === "Y" && <th className="py-2 px-2 text-center font-semibold w-16">ล็อต</th>}
              {selectType === "2" && <th className="py-2 px-2 text-right font-semibold w-24">ต้นทุน/หน่วย</th>}
              <th className="py-2 px-2 text-right font-semibold w-24">จำนวนคงเหลือ</th>
              <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าทุน (บาท)</th>
              <th className="py-2 px-2 text-center font-semibold w-20">วันที่รับเข้า</th>
              {selectType === "4" && <th className="py-2 px-2 text-left font-semibold min-w-[160px]">ใบสั่งขาย / ลูกค้า / พนักงานขาย</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr>
                <td colSpan={12} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                  กำลังโหลดรายงานสินค้าคงเหลือ...
                </td>
              </tr>
            ) : pagedItems.length === 0 ? (
              <tr><td colSpan={12} className="py-12 text-center text-slate-400">ไม่พบข้อมูลสินค้าคงเหลือตามเงื่อนไขที่ระบุ</td></tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isSelected = selectedIdx === actualIdx
                return (
                  <tr
                    key={`${r.item_code}-${r.frame_no}-${r.warehouse}-${r.lot_no}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn("cursor-pointer transition-colors", isSelected ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium" : "hover:bg-blue-50/40 dark:hover:bg-blue-950/20")}
                  >
                    <td className="py-1.5 px-2 text-center text-slate-500 font-mono">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 font-mono font-bold text-slate-900 dark:text-white">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[160px] text-slate-700 dark:text-slate-200" title={r.item_name}>{r.item_name || "-"}</td>
                    <td className="py-1.5 px-2 truncate max-w-[90px] text-slate-600 dark:text-slate-400">{r.color_name || r.color_code || "-"}</td>
                    <td className="py-1.5 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400 truncate max-w-[145px]" title={r.frame_no}>{r.frame_no || "-"}</td>
                    <td className="py-1.5 px-2 font-mono text-slate-700 dark:text-slate-300">{r.engine_no || "-"}</td>
                    <td className="py-1.5 px-2 font-mono" title={r.warehouse_name}><span className="font-semibold">{r.warehouse}</span></td>
                    {lot === "Y" && <td className="py-1.5 px-2 text-center font-mono">{r.lot_no || "-"}</td>}
                    {selectType === "2" && <td className="py-1.5 px-2 text-right font-mono text-slate-700 dark:text-slate-300">{formatCurrency(r.unit_cost)}</td>}
                    <td className="py-1.5 px-2 text-right font-mono font-bold whitespace-nowrap">
                      {r.qty.toLocaleString()} {r.unit}
                      {r.qty2 !== 0 && ` / ${r.qty2.toLocaleString()} ${r.unit2}`}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(r.total_amount)}</td>
                    <td className="py-1.5 px-2 text-center font-mono text-slate-600 dark:text-slate-400">{r.rec_date || "-"}</td>
                    {selectType === "4" && (
                      <td className="py-1.5 px-2 text-[11px] truncate max-w-[190px]" title={r.cust_name}>
                        {r.so_no ? `${r.so_no} (${r.so_date}) ${r.cust_name}` : "-"}
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={7 + (lot === "Y" ? 1 : 0) + (selectType === "2" ? 1 : 0)} className="py-2 px-3 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)
                </td>
                <td className="py-2 px-2 text-right font-mono text-blue-700 dark:text-blue-400">
                  {totalQty.toLocaleString()}{totalQty2 !== 0 ? ` / ${totalQty2.toLocaleString()}` : ""}
                </td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</td>
                <td colSpan={selectType === "4" ? 2 : 1} />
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

      <Icr210PrintModal
        open={printOpen} onClose={() => setPrintOpen(false)} companyLabel={companyLabel} monthYear={monthYear}
        selectType={selectType} lot={lot} items={items} totalQty={totalQty} totalQty2={totalQty2} totalAmount={totalAmount} classTotals={classTotals}
      />
    </div>
  )
}
