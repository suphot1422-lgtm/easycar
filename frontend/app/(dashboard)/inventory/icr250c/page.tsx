"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { getTodayDmy, LookupOption } from "../_shared/report-utils"
import { Icr250FilterBar } from "./Icr250FilterBar"
import { Icr250Item, Icr250PrintModal } from "./Icr250PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr250AgingPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [asOfDate, setAsOfDate] = useState(() => getTodayDmy())
  const [periodDays, setPeriodDays] = useState(30)
  const [lot, setLot] = useState("N")
  const [stockMode, setStockMode] = useState("1")
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [bucketFilter, setBucketFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr250Item[]>([])
  const [bucketsSummary, setBucketsSummary] = useState({
    b1_qty: 0, b1_cost: 0, b2_qty: 0, b2_cost: 0,
    b3_qty: 0, b3_cost: 0, b4_qty: 0, b4_cost: 0,
  })
  const [totalQty, setTotalQty] = useState(0)
  const [totalCost, setTotalCost] = useState(0)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr250/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        as_of_date: asOfDate.trim(),
        period_days: String(periodDays || 30),
        lot,
        stock_mode: stockMode,
        bucket_filter: bucketFilter,
        limit: "2000",
      })
      if (warehouseFilter !== "ALL") qs.set("warehouse", warehouseFilter)
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr250?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลวิเคราะห์อายุสินค้าได้")
      const d = await res.json()
      setItems(Array.isArray(d.items) ? d.items : [])
      setBucketsSummary(
        d.buckets_summary || {
          b1_qty: 0, b1_cost: 0, b2_qty: 0, b2_cost: 0,
          b3_qty: 0, b3_cost: 0, b4_qty: 0, b4_cost: 0,
        },
      )
      setTotalQty(Number(d.total_qty || 0))
      setTotalCost(Number(d.total_cost || 0))
      setSelectedIdx(null)
      setPage(1)
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, asOfDate, periodDays, lot, stockMode, warehouseFilter, bucketFilter, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => fetchReport(), 220)
    return () => clearTimeout(t)
  }, [fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const companyLabel = useMemo(() => {
    const f = companies.find((c) => c.code === companyCode)
    return f ? `${f.code} — ${f.name}` : companyCode
  }, [companies, companyCode])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    const p = periodDays || 30
    exportReportToExcel({
      reportCode: "วิเคราะห์อายุสินค้า",
      reportTitle: "รายงานวิเคราะห์อายุสินค้าคงคลัง",
      params: { "บริษัท": companyLabel, "ณ วันที่": asOfDate || "-", "ช่วงวัน": `${p} วัน`, "แสดงล็อต": lot === "Y" ? "แยกล็อต" : "ไม่แยกล็อต" },
      headers: lot === "N"
        ? ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า", "สี", "คลัง", "วันที่รับ", "อายุ(วัน)", `จน.(0-${p})`, `มูลค่า(0-${p}วัน)`, `จน.(>${p})`, `มูลค่า(>${p}วัน)`, "มูลค่ารวม"]
        : ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า", "เลขตัวถัง", "คลัง", "Lot", "วันที่รับ", "อายุ(วัน)", `0-${p}วัน`, `${p + 1}-${p * 2}วัน`, `${p * 2 + 1}-${p * 3}วัน`, `>${p * 3}วัน`, "มูลค่ารวม"],
      rows: items.map((r, i) => lot === "N"
        ? [i + 1, r.item_code, r.item_name, r.color_code, r.warehouse, r.rec_date, r.age_days, r.b1_qty1, r.b1_cost, r.b2_qty1, r.b2_cost, r.total_cost]
        : [i + 1, r.item_code, r.item_name, r.frame_no, r.warehouse, r.lot_no, r.rec_date, r.age_days, r.b1_cost, r.b2_cost, r.b3_cost, r.b4_cost, r.total_cost]
      ),
      summary: { "จำนวนรายการ": `${items.length} รายการ`, "มูลค่าทุนรวม": formatCurrency(totalCost) },
    })
  }, [items, lot, periodDays, companyLabel, asOfDate, totalCost])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F9" && items.length > 0) {
        e.preventDefault()
        setPrintOpen(true)
      } else if (e.key === "F10" && items.length > 0) {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, handleExit, fetchReport, handleExportExcel, items.length])

  const pDays = periodDays || 30

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs select-none">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-600"><Clock className="w-4 h-4" /></div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">วิเคราะห์อายุสินค้า</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · จำนวนรวม {totalQty.toLocaleString()} · มูลค่าทุนรวม{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totalCost)} บาท</span>
              {lot === "N"
                ? ` · [0-${pDays} วัน: ${formatCurrency(bucketsSummary.b1_cost)} บ. | >${pDays} วัน: ${formatCurrency(bucketsSummary.b2_cost)} บ.]`
                : ` · [0-${pDays}ว: ${formatCurrency(bucketsSummary.b1_cost)} | ${pDays + 1}-${pDays * 2}ว: ${formatCurrency(bucketsSummary.b2_cost)} | ${pDays * 2 + 1}-${pDays * 3}ว: ${formatCurrency(bucketsSummary.b3_cost)} | >${pDays * 3}ว: ${formatCurrency(bucketsSummary.b4_cost)}]`}
            </p>
          </div>
        </div>
      </div>

      <Icr250FilterBar
        companies={companies} warehouses={warehouses}
        companyCode={companyCode} onCompanyChange={setCompanyCode}
        asOfDate={asOfDate} onAsOfDateChange={setAsOfDate}
        periodDays={periodDays} onPeriodDaysChange={setPeriodDays}
        lot={lot} onLotChange={(v) => { setLot(v); setBucketFilter("ALL") }}
        stockMode={stockMode} onStockModeChange={setStockMode}
        warehouseFilter={warehouseFilter} onWarehouseChange={setWarehouseFilter}
        bucketFilter={bucketFilter} onBucketFilterChange={setBucketFilter}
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
            {lot === "N" ? (
              <tr>
                <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
                <th className="py-2 px-2 text-left font-semibold w-22">รหัสสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold w-18">สี</th>
                <th className="py-2 px-2 text-center font-semibold w-14">คลัง</th>
                <th className="py-2 px-2 text-center font-semibold w-20">วันที่รับ</th>
                <th className="py-2 px-2 text-right font-semibold w-16">อายุ(วัน)</th>
                <th className="py-2 px-2 text-right font-semibold w-16">จน. ({`0-${pDays}`})</th>
                <th className="py-2 px-2 text-right font-semibold w-26">มูลค่า ({`0-${pDays} วัน`})</th>
                <th className="py-2 px-2 text-right font-semibold w-16">จน. ({`>${pDays}`})</th>
                <th className="py-2 px-2 text-right font-semibold w-26">มูลค่า ({`>${pDays} วัน`})</th>
                <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าทุนรวม</th>
              </tr>
            ) : (
              <tr>
                <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
                <th className="py-2 px-2 text-left font-semibold w-22">รหัสสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold min-w-[130px]">ชื่อสินค้า</th>
                <th className="py-2 px-2 text-left font-semibold w-34">เลขตัวถัง</th>
                <th className="py-2 px-2 text-center font-semibold w-14">คลัง/Lot</th>
                <th className="py-2 px-2 text-center font-semibold w-20">วันที่รับ</th>
                <th className="py-2 px-2 text-right font-semibold w-16">อายุ(วัน)</th>
                <th className="py-2 px-2 text-right font-semibold w-22">{`0-${pDays} วัน`}</th>
                <th className="py-2 px-2 text-right font-semibold w-22">{`${pDays + 1}-${pDays * 2} วัน`}</th>
                <th className="py-2 px-2 text-right font-semibold w-22">{`${pDays * 2 + 1}-${pDays * 3} วัน`}</th>
                <th className="py-2 px-2 text-right font-semibold w-22">{`> ${pDays * 3} วัน`}</th>
                <th className="py-2 px-2 text-right font-semibold w-26">รวมมูลค่าทุน</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr><td colSpan={12} className="py-12 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />กำลังโหลดข้อมูล...</td></tr>
            ) : pagedItems.length === 0 ? (
              <tr><td colSpan={12} className="py-12 text-center text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่ระบุ</td></tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isSel = selectedIdx === actualIdx
                return (
                  <tr
                    key={`${r.item_code}-${r.warehouse}-${r.frame_no}-${r.lot_no}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn("cursor-pointer transition-colors", isSel ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium" : "hover:bg-blue-50/40 dark:hover:bg-slate-800/40")}
                  >
                    <td className="py-1.5 px-2 text-center font-mono text-slate-500">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[180px]" title={r.item_name}>{r.item_name || "-"}</td>
                    {lot === "N" ? (
                      <>
                        <td className="py-1.5 px-2 truncate max-w-[90px]">{r.color_code ? `${r.color_code}${r.color_name ? ` ${r.color_name}` : ""}` : "-"}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{r.warehouse}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-slate-500">{r.rec_date || "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold text-amber-700">{r.age_days.toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{r.b1_qty1 ? r.b1_qty1.toLocaleString() : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{r.b1_cost ? formatCurrency(r.b1_cost) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{r.b2_qty1 ? r.b2_qty1.toLocaleString() : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono text-rose-700">{r.b2_cost ? formatCurrency(r.b2_cost) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold text-emerald-700">{formatCurrency(r.total_cost)}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-1.5 px-2 font-mono font-semibold whitespace-nowrap">{r.frame_no || "-"}</td>
                        <td className="py-1.5 px-2 text-center font-mono whitespace-nowrap">{r.warehouse}{r.lot_no ? `/${r.lot_no}` : ""}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-slate-500">{r.rec_date || "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold text-amber-700">{r.age_days.toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{r.b1_cost ? formatCurrency(r.b1_cost) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{r.b2_cost ? formatCurrency(r.b2_cost) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{r.b3_cost ? formatCurrency(r.b3_cost) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono text-rose-700">{r.b4_cost ? formatCurrency(r.b4_cost) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold text-emerald-700">{formatCurrency(r.total_cost)}</td>
                      </>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={7} className="py-2 px-2 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งหมด ({items.length.toLocaleString()} รายการ):
                </td>
                {lot === "N" ? (
                  <>
                    <td className="py-2 px-2 text-right font-mono">{bucketsSummary.b1_qty.toLocaleString()}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatCurrency(bucketsSummary.b1_cost)}</td>
                    <td className="py-2 px-2 text-right font-mono">{bucketsSummary.b2_qty.toLocaleString()}</td>
                    <td className="py-2 px-2 text-right font-mono text-rose-700">{formatCurrency(bucketsSummary.b2_cost)}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-2 text-right font-mono">{formatCurrency(bucketsSummary.b1_cost)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatCurrency(bucketsSummary.b2_cost)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatCurrency(bucketsSummary.b3_cost)}</td>
                    <td className="py-2 px-2 text-right font-mono text-rose-700">{formatCurrency(bucketsSummary.b4_cost)}</td>
                  </>
                )}
                <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalCost)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button size="sm" className="h-8 text-xs px-3 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => setPrintOpen(true)} disabled={items.length === 0}>
            <Printer className="w-3.5 h-3.5" /> พิมพ์รายงาน (F9)
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs px-3 gap-1.5" onClick={handleExportExcel} disabled={items.length === 0}>
            <Download className="w-3.5 h-3.5 text-emerald-600" /> ส่งออก Excel (F10)
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs px-3 gap-1.5" onClick={fetchReport} disabled={loading}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> โหลดใหม่ (F5)
          </Button>
        </div>
        <div className="flex items-center gap-3">
          {items.length > PAGE_SIZE && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Button variant="outline" size="sm" className="h-7 w-7 p-0" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="w-3.5 h-3.5" /></Button>
              <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
              <Button variant="outline" size="sm" className="h-7 w-7 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="w-3.5 h-3.5" /></Button>
            </div>
          )}
          <Button variant="outline" size="sm" className="h-8 text-xs px-3 gap-1.5 border-slate-300" onClick={handleExit}>
            <ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)
          </Button>
        </div>
      </div>

      <Icr250PrintModal
        open={printOpen} onClose={() => setPrintOpen(false)}
        companyLabel={companyLabel} asOfDate={asOfDate} periodDays={pDays} lot={lot}
        items={items} bucketsSummary={bucketsSummary} totalQty={totalQty} totalCost={totalCost}
      />
    </div>
  )
}
