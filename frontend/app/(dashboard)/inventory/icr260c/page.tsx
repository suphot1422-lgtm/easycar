"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { LookupOption } from "../_shared/report-utils"
import { Icr260FilterBar } from "./Icr260FilterBar"
import { Icr260Item, Icr260PrintModal } from "./Icr260PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr260YearEndBalancePage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [selectTypes, setSelectTypes] = useState<LookupOption[]>([
    { code: "1", name: "1 — ยอดคงเหลือปลายงวด (สรุปตามรหัสสินค้า)" },
    { code: "2", name: "2 — ต้นทุนต่อหน่วยปลายงวด" },
    { code: "3", name: "3 — สรุปแยกตามกลุ่มสินค้าและคลัง" },
  ])

  const [companyCode, setCompanyCode] = useState("99")
  const [monthYear, setMonthYear] = useState("")
  const [selectType, setSelectType] = useState("2")
  const [lot, setLot] = useState("N")
  const [warehouseFrom, setWarehouseFrom] = useState("ALL")
  const [warehouseTo, setWarehouseTo] = useState("ALL")
  const [itemCode, setItemCode] = useState("")
  const [frameNo, setFrameNo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Icr260Item[]>([])
  const [resolvedMonth, setResolvedMonth] = useState("")
  const [totalQty, setTotalQty] = useState(0)
  const [totalQty2, setTotalQty2] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [classTotals, setClassTotals] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr260/options`)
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
      if (itemCode.trim()) qs.set("item_code", itemCode.trim())
      if (warehouseFrom !== "ALL") qs.set("warehouse_from", warehouseFrom)
      if (warehouseTo !== "ALL") qs.set("warehouse_to", warehouseTo)
      if (frameNo.trim()) qs.set("frame_no", frameNo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr260?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลสินค้าคงเหลือปลายงวดต่อปีได้")
      const d = await res.json()
      setItems(Array.isArray(d.items) ? d.items : [])
      setResolvedMonth(d.month_year || monthYear)
      setTotalQty(Number(d.total_qty || 0))
      setTotalQty2(Number(d.total_qty2 || 0))
      setTotalAmount(Number(d.total_amount || 0))
      setClassTotals(d.class_totals || {})
      setSelectedIdx(null)
      setPage(1)
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, monthYear, selectType, lot, itemCode, warehouseFrom, warehouseTo, frameNo, searchQuery])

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
    exportReportToExcel({
      reportCode: "คงเหลือปลายงวดต่อปี",
      reportTitle: "รายงานสินค้าคงเหลือปลายงวดต่อปี",
      params: { "บริษัท": companyLabel, "งวดเดือน/ปี": resolvedMonth || "ล่าสุด", "รูปแบบ": selectType },
      headers: [
        "ลำดับ", "รหัสสินค้า", "ชื่อสินค้า", "กลุ่ม", "สี", "คลัง",
        ...(lot === "Y" ? ["เลขตัวถัง", "เลขเครื่องยนต์", "Lot"] : []),
        "หน่วย #1", "จำนวน #1", "หน่วย #2", "จำนวน #2",
        ...(selectType === "2" ? ["ต้นทุน/หน่วย #1", "ต้นทุน/หน่วย #2"] : []),
        "มูลค่าคงเหลือ",
      ],
      rows: items.map((r, i) => [
        i + 1, r.item_code, r.item_name, r.item_class, r.color_code, r.warehouse,
        ...(lot === "Y" ? [r.frame_no, r.engine_no, r.lot_no] : []),
        r.unit, r.qty, r.unit2, r.qty2,
        ...(selectType === "2" ? [r.unit_cost, r.unit_cost2] : []),
        r.total_amount,
      ]),
      summary: { "จำนวนรายการ": `${items.length} รายการ`, "มูลค่ารวม": formatCurrency(totalAmount) },
    })
  }, [items, lot, selectType, companyLabel, resolvedMonth, totalAmount])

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

  const colCount = 8 + (lot === "Y" ? 1 : 0) + (selectType === "3" ? 1 : 0) + (selectType === "2" ? 2 : 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs select-none">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600"><CalendarRange className="w-4 h-4" /></div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">คงเหลือปลายงวดต่อปี</h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · จำนวน #1 รวม {totalQty.toLocaleString()} · มูลค่าคงเหลือรวม{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)} บาท</span>
              {selectType === "3" &&
                ` · [กลุ่ม 1: ${formatCurrency(Number(classTotals["1"] || 0))} | กลุ่ม 2: ${formatCurrency(Number(classTotals["2"] || 0))} | กลุ่ม 3: ${formatCurrency(Number(classTotals["3"] || 0))} | กลุ่ม 4: ${formatCurrency(Number(classTotals["4"] || 0))}]`}
            </p>
          </div>
        </div>
      </div>

      <Icr260FilterBar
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
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /><span>{errorMsg}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-b border-border text-[11px] text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
              <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[160px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-20">สี</th>
              <th className="py-2 px-2 text-center font-semibold w-14">คลัง</th>
              {lot === "Y" && <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง / Lot</th>}
              {selectType === "3" && <th className="py-2 px-2 text-center font-semibold w-14">กลุ่ม</th>}
              <th className="py-2 px-2 text-center font-semibold w-20">หน่วย #1/#2</th>
              <th className="py-2 px-2 text-right font-semibold w-20">จำนวน #1</th>
              <th className="py-2 px-2 text-right font-semibold w-20">จำนวน #2</th>
              {selectType === "2" && (
                <>
                  <th className="py-2 px-2 text-right font-semibold w-24">ต้นทุน/หน่วย #1</th>
                  <th className="py-2 px-2 text-right font-semibold w-24">ต้นทุน/หน่วย #2</th>
                </>
              )}
              <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าคงเหลือ (บาท)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr><td colSpan={colCount + 1} className="py-12 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />กำลังโหลดข้อมูล...</td></tr>
            ) : pagedItems.length === 0 ? (
              <tr><td colSpan={colCount + 1} className="py-12 text-center text-slate-400">ไม่พบข้อมูลตามเงื่อนไขที่ระบุ</td></tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isSel = selectedIdx === actualIdx
                return (
                  <tr
                    key={`${r.item_code}-${r.warehouse}-${r.frame_no}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn("cursor-pointer transition-colors", isSel ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium" : "hover:bg-blue-50/40 dark:hover:bg-slate-800/40")}
                  >
                    <td className="py-1.5 px-2 text-center font-mono text-slate-500">{actualIdx + 1}</td>
                    <td className="py-1.5 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[200px]" title={r.item_name}>{r.item_name || "-"}</td>
                    <td className="py-1.5 px-2 truncate max-w-[90px]">{r.color_code ? `${r.color_code}${r.color_name ? ` ${r.color_name}` : ""}` : "-"}</td>
                    <td className="py-1.5 px-2 text-center font-mono">{r.warehouse}</td>
                    {lot === "Y" && (
                      <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                        {r.frame_no || "-"}{r.lot_no ? ` (${r.lot_no})` : ""}
                      </td>
                    )}
                    {selectType === "3" && <td className="py-1.5 px-2 text-center font-mono">{r.item_class || "-"}</td>}
                    <td className="py-1.5 px-2 text-center text-slate-600">{r.unit || "-"}{r.unit2 ? ` / ${r.unit2}` : ""}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{r.qty.toLocaleString()}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-600">{r.qty2.toLocaleString()}</td>
                    {selectType === "2" && (
                      <>
                        <td className="py-1.5 px-2 text-right font-mono">{formatCurrency(r.unit_cost)}</td>
                        <td className="py-1.5 px-2 text-right font-mono text-slate-600">{formatCurrency(r.unit_cost2)}</td>
                      </>
                    )}
                    <td className="py-1.5 px-2 text-right font-mono font-semibold text-emerald-700">{formatCurrency(r.total_amount)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={6 + (lot === "Y" ? 1 : 0) + (selectType === "3" ? 1 : 0)} className="py-2 px-2 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งหมด ({items.length.toLocaleString()} รายการ):
                </td>
                <td className="py-2 px-2 text-right font-mono">{totalQty.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono">{totalQty2.toLocaleString()}</td>
                {selectType === "2" && (
                  <>
                    <td className="py-2 px-2 text-right">-</td>
                    <td className="py-2 px-2 text-right">-</td>
                  </>
                )}
                <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</td>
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

      <Icr260PrintModal
        open={printOpen} onClose={() => setPrintOpen(false)}
        companyLabel={companyLabel} monthYear={resolvedMonth} selectType={selectType} lot={lot}
        items={items} totalQty={totalQty} totalQty2={totalQty2} totalAmount={totalAmount} classTotals={classTotals}
      />
    </div>
  )
}
