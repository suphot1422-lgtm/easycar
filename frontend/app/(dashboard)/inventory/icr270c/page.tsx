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
  Printer,
  RefreshCw,
  TrendingUp,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { LookupOption } from "../_shared/report-utils"
import { Icr270FilterBar } from "./Icr270FilterBar"
import { Icr270Item, Icr270PrintModal, Icr270ProductTotal } from "./Icr270PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr270AnnualTrackingPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [companyCode, setCompanyCode] = useState("99")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [productFrom, setProductFrom] = useState("")
  const [productTo, setProductTo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr270Item[]>([])
  const [productTotals, setProductTotals] = useState<Icr270ProductTotal[]>([])
  const [summary, setSummary] = useState({
    totalVehicles: 0,
    totalAmount: 0,
    soldCount: 0,
    inW00Count: 0,
    inW01Count: 0,
    inGd1OnlyCount: 0,
  })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr270/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, limit: "2000" })
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (productFrom.trim()) qs.set("product_from", productFrom.trim())
      if (productTo.trim()) qs.set("product_to", productTo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr270?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลยอดรับและเบิกประจำปีได้")
      const d = await res.json()
      setItems(Array.isArray(d.items) ? d.items : [])
      setProductTotals(Array.isArray(d.product_totals) ? d.product_totals : [])
      setSummary({
        totalVehicles: Number(d.total_vehicles || 0),
        totalAmount: Number(d.total_amount || 0),
        soldCount: Number(d.sold_count || 0),
        inW00Count: Number(d.in_w00_count || 0),
        inW01Count: Number(d.in_w01_count || 0),
        inGd1OnlyCount: Number(d.in_gd1_only_count || 0),
      })
      setSelectedIdx(null)
      setPage(1)
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, dateFrom, dateTo, productFrom, productTo, searchQuery])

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
    if (companyCode === "ALL") return "ทุกบริษัท"
    const f = companies.find((c) => c.code === companyCode)
    return f ? `${f.code} — ${f.name}` : companyCode
  }, [companies, companyCode])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "ยอดรับและเบิกประจำปี",
      reportTitle: "รายงานยอดรับและเบิกประจำปี",
      params: { "บริษัท": companyLabel, "รับเข้าตั้งแต่": dateFrom || "ทั้งหมด", "ถึงวันที่": dateTo || "ทั้งหมด" },
      headers: ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า", "สี", "เลขตัวถัง", "เลขเครื่องยนต์", "มูลค่าทุน", "รับเข้า GD1", "โอนเข้า W00", "โอนเข้า W01", "วันที่ขาย"],
      rows: items.map((r, i) => [
        i + 1, r.item_code, r.item_name, r.color_code ? `${r.color_code} ${r.color_name}` : "-",
        r.frame_no, r.engine_no, r.amount, r.gd1_date_formatted, r.w00_date_formatted, r.w01_date_formatted, r.sales_date_formatted,
      ]),
      summary: { "จำนวนรถทั้งหมด": `${summary.totalVehicles} คัน`, "มูลค่าทุนรวม": formatCurrency(summary.totalAmount) },
    })
  }, [items, companyLabel, dateFrom, dateTo, summary])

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

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs select-none">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-teal-50 dark:bg-teal-950/40 text-teal-600"><TrendingUp className="w-4 h-4" /></div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">ยอดรับและเบิกประจำปี</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {summary.totalVehicles.toLocaleString()} คัน · มูลค่าทุนรวม{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(summary.totalAmount)} บาท</span>
              {` · [ค้าง GD1: ${summary.inGd1OnlyCount.toLocaleString()} | โอน W00: ${summary.inW00Count.toLocaleString()} | โอน W01: ${summary.inW01Count.toLocaleString()} | ขายแล้ว: ${summary.soldCount.toLocaleString()}]`}
            </p>
          </div>
        </div>
      </div>

      <Icr270FilterBar
        companies={companies}
        companyCode={companyCode} onCompanyChange={setCompanyCode}
        dateFrom={dateFrom} onDateFromChange={setDateFrom}
        dateTo={dateTo} onDateToChange={setDateTo}
        productFrom={productFrom} onProductFromChange={setProductFrom}
        productTo={productTo} onProductToChange={setProductTo}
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
            <tr>
              <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
              <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[150px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-24">สี</th>
              <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง</th>
              <th className="py-2 px-2 text-left font-semibold w-30">เลขเครื่องยนต์</th>
              <th className="py-2 px-2 text-right font-semibold w-26">มูลค่าทุน</th>
              <th className="py-2 px-2 text-center font-semibold w-22">รับเข้า GD1</th>
              <th className="py-2 px-2 text-center font-semibold w-22">โอนเข้า W00</th>
              <th className="py-2 px-2 text-center font-semibold w-22">โอนเข้า W01</th>
              <th className="py-2 px-2 text-center font-semibold w-22">วันที่ขาย</th>
            </tr>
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
                return (
                  <tr
                    key={`${r.item_code}-${r.frame_no}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn("cursor-pointer transition-colors", isSel ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium" : "hover:bg-blue-50/40 dark:hover:bg-slate-800/40")}
                  >
                    <td className="py-1.5 px-2 text-center font-mono text-slate-500">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[200px]" title={r.item_name}>{r.item_name || "-"}</td>
                    <td className="py-1.5 px-2 truncate max-w-[100px]">{r.color_code ? `${r.color_code}${r.color_name ? ` ${r.color_name}` : ""}` : "-"}</td>
                    <td className="py-1.5 px-2 font-mono font-semibold whitespace-nowrap">{r.frame_no || "-"}</td>
                    <td className="py-1.5 px-2 font-mono text-slate-600 whitespace-nowrap">{r.engine_no || "-"}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold text-emerald-700">{formatCurrency(r.amount)}</td>
                    <td className="py-1.5 px-2 text-center font-mono text-slate-700">{r.gd1_date_formatted || "-"}</td>
                    <td className="py-1.5 px-2 text-center font-mono text-blue-700">{r.w00_date_formatted || "-"}</td>
                    <td className="py-1.5 px-2 text-center font-mono text-indigo-700">{r.w01_date_formatted || "-"}</td>
                    <td className="py-1.5 px-2 text-center font-mono font-semibold text-rose-700">{r.sales_date_formatted || "-"}</td>
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={6} className="py-2 px-2 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งหมด ({summary.totalVehicles.toLocaleString()} คัน):
                </td>
                <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(summary.totalAmount)}</td>
                <td colSpan={4} className="py-2 px-2"></td>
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

      <Icr270PrintModal
        open={printOpen} onClose={() => setPrintOpen(false)}
        companyLabel={companyLabel} dateFrom={dateFrom} dateTo={dateTo}
        items={items} productTotals={productTotals}
        totalVehicles={summary.totalVehicles} totalAmount={summary.totalAmount}
      />
    </div>
  )
}
