"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  Scale,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  CHECK_COLUMN_LABELS,
  CheckTypeOption,
  Icr120Options,
  LookupOption,
  ReconciliationItem,
} from "./types"
import { Icr120FilterBar } from "./Icr120FilterBar"
import { Icr120PrintModal } from "./Icr120PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

export default function Icr120CrossCheckPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [checkTypes, setCheckTypes] = useState<CheckTypeOption[]>([
    { code: "1", name: "คงเหลือหลัก เทียบ เคลื่อนไหวหลัก" },
    { code: "2", name: "คงเหลือล็อต เทียบ เคลื่อนไหวล็อต" },
    { code: "3", name: "คงเหลือหลัก เทียบ คงเหลือล็อต" },
    { code: "4", name: "เคลื่อนไหวหลัก เทียบ เคลื่อนไหวล็อต" },
    { code: "ALL", name: "เปรียบเทียบทั้งหมด (ทั้ง 4 คู่แฟ้ม)" },
  ])

  const [companyCode, setCompanyCode] = useState("99")
  const [checkType, setCheckType] = useState("1")
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<ReconciliationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/inv/icr120/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Icr120Options | null) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.warehouses)) setWarehouses(d.warehouses)
        if (Array.isArray(d.check_types) && d.check_types.length > 0) setCheckTypes(d.check_types)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        check_type: checkType,
        status_filter: statusFilter,
        limit: "2000",
      })
      if (warehouseFilter !== "ALL") qs.set("warehouse", warehouseFilter)
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icr120?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลเปรียบเทียบแฟ้มสินค้าได้")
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
  }, [companyCode, checkType, warehouseFilter, statusFilter, searchQuery])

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

  const varianceCount = useMemo(
    () => items.filter((i) => i.audit_status === "VARIANCE").length,
    [items]
  )
  const balancedCount = items.length - varianceCount
  const totalLeftQty = useMemo(() => items.reduce((s, x) => s + (x.left_qty1 || 0), 0), [items])
  const totalLeftCost = useMemo(() => items.reduce((s, x) => s + (x.left_cost || 0), 0), [items])
  const totalRightQty = useMemo(() => items.reduce((s, x) => s + (x.right_qty1 || 0), 0), [items])
  const totalRightCost = useMemo(() => items.reduce((s, x) => s + (x.right_cost || 0), 0), [items])
  const totalDiffQty = useMemo(() => items.reduce((s, x) => s + (x.diff_qty1 || 0), 0), [items])
  const totalDiffCost = useMemo(() => items.reduce((s, x) => s + (x.diff_cost || 0), 0), [items])

  const colLabels = CHECK_COLUMN_LABELS[checkType] || CHECK_COLUMN_LABELS["1"]
  const isAll = checkType === "ALL"

  const companyLabel = useMemo(() => {
    if (companyCode === "ALL") return "ทุกบริษัท"
    const found = companies.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companyCode, companies])

  const warehouseLabel = useMemo(() => {
    if (warehouseFilter === "ALL") return "ทุกคลังสินค้า"
    const found = warehouses.find((w) => w.code === warehouseFilter)
    return found ? `${found.code} — ${found.name}` : warehouseFilter
  }, [warehouseFilter, warehouses])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/inventory")
  }, [clearGuard, router])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "เปรียบเทียบแฟ้มต่างๆ",
      reportTitle: "รายงานเปรียบเทียบแฟ้มต่างๆในระบบสินค้า",
      params: {
        "บริษัท": companyLabel,
        "คู่แฟ้มเปรียบเทียบ": colLabels.title,
        "คลังสินค้า": warehouseLabel,
        "ผลการตรวจ": statusFilter === "VARIANCE" ? "เฉพาะที่มีผลต่าง" : statusFilter === "BALANCED" ? "เฉพาะที่ตรงกัน" : "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "คู่แฟ้ม",
        "รหัสสินค้า",
        "ชื่อสินค้า",
        "สี",
        "เลขตัวถัง",
        "คลังสินค้า",
        `${colLabels.leftTitle} (จำนวน#1)`,
        `${colLabels.leftTitle} (จำนวน#2)`,
        `${colLabels.leftTitle} (มูลค่า)`,
        `${colLabels.rightTitle} (จำนวน#1)`,
        `${colLabels.rightTitle} (จำนวน#2)`,
        `${colLabels.rightTitle} (มูลค่า)`,
        "ผลต่างจำนวน",
        "ผลต่างมูลค่า",
        "ผลการตรวจ",
      ],
      rows: items.map((r, idx) => [
        idx + 1,
        r.check_label,
        r.item_code,
        r.item_name,
        r.color_name || r.color_code || "-",
        r.frame_no || "-",
        `${r.warehouse}${r.warehouse_name ? ` (${r.warehouse_name})` : ""}`,
        r.left_qty1,
        r.left_qty2,
        r.left_cost,
        r.right_qty1,
        r.right_qty2,
        r.right_cost,
        r.diff_qty1,
        r.diff_cost,
        r.audit_status === "VARIANCE" ? "มีผลต่าง" : "ตรงกัน",
      ]),
      summary: {
        "จำนวนทั้งหมด": `${items.length} รายการ`,
        "รายการที่มีผลต่าง": `${varianceCount} รายการ`,
        "รายการที่ตรงกัน": `${balancedCount} รายการ`,
        "ผลต่างจำนวนรวม": totalDiffQty,
        "ผลต่างมูลค่ารวม": formatCurrency(totalDiffCost),
      },
    })
  }, [companyLabel, colLabels, warehouseLabel, statusFilter, items, varianceCount, balancedCount, totalDiffQty, totalDiffCost])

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
            <Scale className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              เปรียบเทียบแฟ้มต่างๆ
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length.toLocaleString()} รายการ · มีผลต่าง{" "}
              <span className={cn("font-bold", varianceCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-700")}>
                {varianceCount.toLocaleString()} รายการ
              </span>{" "}
              · ตรงกัน {balancedCount.toLocaleString()} รายการ · ผลต่างมูลค่ารวม{" "}
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                {formatCurrency(totalDiffCost)} บาท
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Criteria Bar */}
      <Icr120FilterBar
        companies={companies}
        warehouses={warehouses}
        checkTypes={checkTypes}
        companyCode={companyCode}
        onCompanyChange={setCompanyCode}
        checkType={checkType}
        onCheckTypeChange={setCheckType}
        warehouseFilter={warehouseFilter}
        onWarehouseChange={setWarehouseFilter}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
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
              {isAll && <th className="py-2 px-2 text-left font-semibold w-44">คู่แฟ้ม</th>}
              <th className="py-2 px-2 text-left font-semibold w-24">รหัสสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[140px]">ชื่อสินค้า</th>
              <th className="py-2 px-2 text-left font-semibold w-20">สี</th>
              <th className="py-2 px-2 text-left font-semibold w-36">เลขตัวถัง / แชสซี</th>
              <th className="py-2 px-2 text-left font-semibold w-28">คลังสินค้า</th>
              <th className="py-2 px-2 text-right font-semibold w-24 bg-slate-200/50 dark:bg-slate-800/50">
                {colLabels.leftTitle} (จำนวน)
              </th>
              <th className="py-2 px-2 text-right font-semibold w-28 bg-slate-200/50 dark:bg-slate-800/50">
                {colLabels.leftTitle} (มูลค่า)
              </th>
              <th className="py-2 px-2 text-right font-semibold w-24 bg-blue-50/70 dark:bg-blue-950/30">
                {colLabels.rightTitle} (จำนวน)
              </th>
              <th className="py-2 px-2 text-right font-semibold w-28 bg-blue-50/70 dark:bg-blue-950/30">
                {colLabels.rightTitle} (มูลค่า)
              </th>
              <th className="py-2 px-2 text-right font-semibold w-20 bg-amber-50/70 dark:bg-amber-950/30">ผลต่างจำนวน</th>
              <th className="py-2 px-2 text-right font-semibold w-24 bg-amber-50/70 dark:bg-amber-950/30">ผลต่างมูลค่า</th>
              <th className="py-2 px-2 text-center font-semibold w-24">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr>
                <td colSpan={isAll ? 14 : 13} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                  กำลังเปรียบเทียบข้อมูลระหว่างแฟ้มสินค้า...
                </td>
              </tr>
            ) : pagedItems.length === 0 ? (
              <tr>
                <td colSpan={isAll ? 14 : 13} className="py-12 text-center text-slate-400">
                  ไม่พบรายการเปรียบเทียบตามเงื่อนไขที่ระบุ
                </td>
              </tr>
            ) : (
              pagedItems.map((r, idx) => {
                const actualIdx = (page - 1) * PAGE_SIZE + idx
                const isVar = r.audit_status === "VARIANCE"
                const isSelected = selectedIdx === actualIdx
                return (
                  <tr
                    key={`${r.check_type}-${r.item_code}-${r.color_code}-${r.frame_no}-${r.warehouse}-${actualIdx}`}
                    onClick={() => setSelectedIdx(actualIdx)}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isVar
                        ? "bg-rose-50/60 dark:bg-rose-950/20 hover:bg-rose-50 dark:hover:bg-rose-950/35"
                        : isSelected
                        ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium"
                        : "hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
                    )}
                  >
                    <td className="py-1.5 px-2 text-center text-slate-500 font-mono">{actualIdx + 1}</td>
                    {isAll && <td className="py-1.5 px-2 text-[11px] text-slate-700 dark:text-slate-300">{r.check_label}</td>}
                    <td className="py-1.5 px-2 font-mono font-bold text-slate-900 dark:text-white">{r.item_code}</td>
                    <td className="py-1.5 px-2 truncate max-w-[160px] text-slate-700 dark:text-slate-200" title={r.item_name}>
                      {r.item_name || "-"}
                    </td>
                    <td className="py-1.5 px-2 truncate max-w-[90px] text-slate-600 dark:text-slate-400" title={r.color_name}>
                      {r.color_name || r.color_code || "-"}
                    </td>
                    <td className="py-1.5 px-2 font-mono text-blue-700 dark:text-blue-400 truncate max-w-[145px]" title={r.frame_no}>
                      {r.frame_no || "-"}
                    </td>
                    <td className="py-1.5 px-2 truncate max-w-[120px]" title={r.warehouse_name}>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{r.warehouse}</span>
                      {r.warehouse_name && r.warehouse_name !== r.warehouse ? ` (${r.warehouse_name})` : ""}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono bg-slate-50/60 dark:bg-slate-900/30 whitespace-nowrap">
                      {r.left_qty1.toLocaleString()}
                      {r.left_qty2 !== 0 && ` / ${r.left_qty2.toLocaleString()}`}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono bg-slate-50/60 dark:bg-slate-900/30">
                      {formatCurrency(r.left_cost)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold bg-blue-50/30 dark:bg-blue-950/15 whitespace-nowrap">
                      {r.right_qty1.toLocaleString()}
                      {r.right_qty2 !== 0 && ` / ${r.right_qty2.toLocaleString()}`}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono bg-blue-50/30 dark:bg-blue-950/15">
                      {formatCurrency(r.right_cost)}
                    </td>
                    <td className={cn("py-1.5 px-2 text-right font-mono font-bold bg-amber-50/30 dark:bg-amber-950/15", isVar ? "text-rose-700 dark:text-rose-400" : "text-slate-600")}>
                      {r.diff_qty1 > 0 ? `+${r.diff_qty1.toLocaleString()}` : r.diff_qty1.toLocaleString()}
                      {r.diff_qty2 !== 0 && ` / ${r.diff_qty2 > 0 ? `+${r.diff_qty2}` : r.diff_qty2}`}
                    </td>
                    <td className={cn("py-1.5 px-2 text-right font-mono font-bold bg-amber-50/30 dark:bg-amber-950/15", isVar ? "text-rose-700 dark:text-rose-400" : "text-slate-600")}>
                      {formatCurrency(r.diff_cost)}
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      {isVar ? (
                        <Badge className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          <AlertTriangle className="w-3 h-3 mr-1 inline" /> มีผลต่าง
                        </Badge>
                      ) : (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          <CheckCircle2 className="w-3 h-3 mr-1 inline" /> ตรงกัน
                        </Badge>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={isAll ? 7 : 6} className="py-2 px-3 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)
                </td>
                <td className="py-2 px-2 text-right font-mono">{totalLeftQty.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono">{formatCurrency(totalLeftCost)}</td>
                <td className="py-2 px-2 text-right font-mono text-blue-700 dark:text-blue-400">{totalRightQty.toLocaleString()}</td>
                <td className="py-2 px-2 text-right font-mono text-blue-700 dark:text-blue-400">{formatCurrency(totalRightCost)}</td>
                <td className={cn("py-2 px-2 text-right font-mono", totalDiffQty !== 0 ? "text-rose-700 dark:text-rose-400" : "")}>
                  {totalDiffQty > 0 ? `+${totalDiffQty.toLocaleString()}` : totalDiffQty.toLocaleString()}
                </td>
                <td className={cn("py-2 px-2 text-right font-mono", Math.abs(totalDiffCost) >= 0.01 ? "text-rose-700 dark:text-rose-400" : "")}>
                  {formatCurrency(totalDiffCost)}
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

      <Icr120PrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        companyLabel={companyLabel}
        checkType={checkType}
        warehouseLabel={warehouseLabel}
        items={items}
      />
    </div>
  )
}
