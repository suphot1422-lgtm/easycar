"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  PackageCheck,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { ConfirmProcessModal, ConfirmRollbackModal } from "./Icp120Modals"
import type {
  ClosedPeriodRow,
  Icp120PreviewResponse,
  Icp120StockRow,
  Icp120Summary,
  LookupOption,
} from "./types"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const MONTH_OPTIONS = [
  { value: "01", label: "01 — มกราคม" },
  { value: "02", label: "02 — กุมภาพันธ์" },
  { value: "03", label: "03 — มีนาคม" },
  { value: "04", label: "04 — เมษายน" },
  { value: "05", label: "05 — พฤษภาคม" },
  { value: "06", label: "06 — มิถุนายน" },
  { value: "07", label: "07 — กรกฎาคม" },
  { value: "08", label: "08 — สิงหาคม" },
  { value: "09", label: "09 — กันยายน" },
  { value: "10", label: "10 — ตุลาคม" },
  { value: "11", label: "11 — พฤศจิกายน" },
  { value: "12", label: "12 — ธันวาคม" },
]

const EMPTY_SUMMARY: Icp120Summary = {
  total_rows: 0,
  total_qty1: 0,
  total_qty2: 0,
  total_cost1: 0,
  total_cost2: 0,
  transit_rows: 0,
  transit_cost: 0,
  transit_breakdown: [],
  already_closed: false,
  im6_rows: 0,
  im5_rows: 0,
}

export default function InventoryMonthEndClosingPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [years, setYears] = useState<string[]>(["26", "25"])

  const [companyCode, setCompanyCode] = useState("99")
  const [month, setMonth] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"))
  const [year, setYear] = useState(() => String(new Date().getFullYear() % 100).padStart(2, "0"))
  const [warehouse, setWarehouse] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [activeTab, setActiveTab] = useState<"PREVIEW" | "CLOSED" | "HISTORY">("PREVIEW")

  const [loading, setLoading] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [periodLabel, setPeriodLabel] = useState("")
  const [nextPeriodLabel, setNextPeriodLabel] = useState("")
  const [summary, setSummary] = useState<Icp120Summary>(EMPTY_SUMMARY)
  const [items, setItems] = useState<Icp120StockRow[]>([])
  const [closedItems, setClosedItems] = useState<Icp120StockRow[]>([])
  const [closedPeriods, setClosedPeriods] = useState<ClosedPeriodRow[]>([])
  const [filteredTotal, setFilteredTotal] = useState(0)

  const [confirmProcessOpen, setConfirmProcessOpen] = useState(false)
  const [rollbackTarget, setRollbackTarget] = useState<{ month: number; year: number; label: string } | null>(null)

  const companyLabel = useMemo(() => {
    const found = companies.find((c) => c.code === companyCode)
    return found ? `${found.code} — ${found.name}` : companyCode
  }, [companies, companyCode])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/inv/icp120c/options?company_code=${encodeURIComponent(companyCode)}`)
        if (!res.ok) return
        const data = await res.json()
        if (!active) return
        if (Array.isArray(data.companies) && data.companies.length > 0) setCompanies(data.companies)
        if (Array.isArray(data.warehouses)) setWarehouses(data.warehouses)
        if (Array.isArray(data.years) && data.years.length > 0) setYears(data.years)
        if (Array.isArray(data.closed_periods)) setClosedPeriods(data.closed_periods)
      } catch {
        // ignore initial lookup error
      }
    })()
    return () => {
      active = false
    }
  }, [companyCode])

  const loadPreview = useCallback(async () => {
    setLoading(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        month: String(parseInt(month, 10) || 1),
        year: String(parseInt(year, 10) || 26),
        limit: "300",
        offset: "0",
      })
      if (warehouse && warehouse !== "ALL") qs.set("warehouse", warehouse)
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/inv/icp120c/preview?${qs.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถดึงข้อมูลตรวจสอบก่อนปิดสิ้นเดือนได้")
        return
      }
      const typed = data as Icp120PreviewResponse
      setPeriodLabel(typed.period_label)
      setNextPeriodLabel(typed.next_period_label)
      setSummary(typed.summary)
      setItems(typed.items || [])
      setClosedItems(typed.closed_items || [])
      setClosedPeriods(typed.closed_periods || [])
      setFilteredTotal(typed.filtered_total || 0)
    } catch {
      setFormError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง")
    } finally {
      setLoading(false)
    }
  }, [companyCode, month, year, warehouse, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => {
      void loadPreview()
    }, 150)
    return () => clearTimeout(t)
  }, [loadPreview])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        void loadPreview()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [loadPreview, router])

  const handleConfirmProcess = async () => {
    setProcessing(true)
    setFormError(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${API_BASE}/api/v1/inv/icp120c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          month: parseInt(month, 10),
          year: parseInt(year, 10),
          force_overwrite: summary.already_closed,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ประมวลผลปิดสิ้นเดือนไม่สำเร็จ")
        return
      }
      setConfirmProcessOpen(false)
      setSuccessMsg(data.message || "ปิดสิ้นเดือนสินค้าคงคลังเรียบร้อยแล้ว")
      setActiveTab("CLOSED")
      await loadPreview()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อระหว่างปิดสิ้นเดือน")
    } finally {
      setProcessing(false)
    }
  }

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return
    setProcessing(true)
    setFormError(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${API_BASE}/api/v1/inv/icp120c/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          month: rollbackTarget.month,
          year: rollbackTarget.year,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ยกเลิกการปิดงวดไม่สำเร็จ")
        return
      }
      setRollbackTarget(null)
      setSuccessMsg(data.message || "ยกเลิกการปิดสิ้นเดือนเรียบร้อยแล้ว")
      await loadPreview()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อระหว่างยกเลิกการปิดงวด")
    } finally {
      setProcessing(false)
    }
  }

  const displayedRows = activeTab === "CLOSED" ? closedItems : items

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] p-3 gap-2.5 overflow-hidden">
      {/* หัวหน้าจอ (ไม่มีปุ่มด้านบน) */}
      <div className="flex items-center justify-between border-b pb-2 shrink-0">
        <div className="flex items-center gap-2">
          <PackageCheck className="w-5 h-5 text-emerald-600" />
          <div>
            <h1 className="text-base font-bold leading-tight">ปิดสิ้นเดือนและยกยอดสินค้าคงคลัง</h1>
            <p className="text-xs text-muted-foreground">
              ตรวจสอบยอดคงเหลือปลายงวดและสร้างยอดยกมาสำหรับเดือนถัดไปโดยไม่กระทบรายการเคลื่อนไหวประจำวัน
            </p>
          </div>
        </div>
        <div className="text-xs text-muted-foreground font-medium">
          งวดที่เลือก: <span className="text-foreground font-bold">{periodLabel || `${month}/${year}`}</span>
          {nextPeriodLabel && (
            <>
              {" "}→ ยกมางวด <span className="text-emerald-700 dark:text-emerald-400 font-bold">{nextPeriodLabel}</span>
            </>
          )}
        </div>
      </div>

      {/* การ์ดเงื่อนไขและตัวกรอง */}
      <div className="rounded-lg border bg-card p-2.5 shrink-0 space-y-2">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="w-full h-7 rounded border border-input bg-background px-2 text-xs"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">เดือนที่ปิด</label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full h-7 rounded border border-input bg-background px-2 text-xs"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">ปี</label>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full h-7 rounded border border-input bg-background px-2 text-xs"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">กรองคลังสินค้า</label>
            <select
              value={warehouse}
              onChange={(e) => setWarehouse(e.target.value)}
              className="w-full h-7 rounded border border-input bg-background px-2 text-xs"
            >
              <option value="ALL">ทุกคลังสินค้า</option>
              {warehouses.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">ค้นหารหัส/ชื่อ/เลขตัวถัง</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหา..."
                className="h-7 pl-7 text-xs"
              />
            </div>
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {summary.transit_rows > 0 && (
          <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>พบสินค้าค้างรับในคลังระหว่างทาง {summary.transit_rows.toLocaleString("th-TH")} รายการ (มูลค่า {formatCurrency(summary.transit_cost)} บาท):</span>
            </div>
            {summary.transit_breakdown.map((t) => (
              <span key={t.warehouse} className="inline-flex items-center rounded bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 text-[11px] font-medium">
                {t.label} ({t.warehouse}): {t.row_count} รายการ
              </span>
            ))}
          </div>
        )}
      </div>

      {/* การ์ดสรุป 4 ใบ */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 shrink-0">
        <div className="rounded-lg border bg-card px-3 py-2">
          <div className="text-[11px] text-muted-foreground">รายการคงเหลือทั้งหมด</div>
          <div className="text-base font-bold">{summary.total_rows.toLocaleString("th-TH")} รายการ</div>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2">
          <div className="text-[11px] text-muted-foreground">ปริมาณคงเหลือรวม (หน่วยหลัก)</div>
          <div className="text-base font-bold">{summary.total_qty1.toLocaleString("th-TH")}</div>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2">
          <div className="text-[11px] text-muted-foreground">มูลค่าทุนคงเหลือรวม</div>
          <div className="text-base font-bold text-blue-700 dark:text-blue-400">{formatCurrency(summary.total_cost1)} บาท</div>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2">
          <div className="text-[11px] text-muted-foreground">สถานะงวด {periodLabel || `${month}/${year}`}</div>
          <div className={cn("text-base font-bold", summary.already_closed ? "text-emerald-700 dark:text-emerald-400" : "text-amber-600")}>
            {summary.already_closed
              ? `ปิดงวดแล้ว (${summary.im5_rows.toLocaleString("th-TH")} รายการ)`
              : "ยังไม่ปิดสิ้นเดือน"}
          </div>
        </div>
      </div>

      {/* แท็บและตาราง */}
      <div className="flex-1 min-h-0 flex flex-col rounded-lg border bg-card overflow-hidden">
        <div className="flex items-center justify-between border-b px-2.5 pt-1.5 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("PREVIEW")}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-t border-b-2 transition-colors",
                activeTab === "PREVIEW"
                  ? "border-blue-600 text-blue-700 dark:text-blue-400 bg-background"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              รายการคงเหลือที่จะยกยอด ({filteredTotal.toLocaleString("th-TH")})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("CLOSED")}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-t border-b-2 transition-colors",
                activeTab === "CLOSED"
                  ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-background"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              ยอดยกมาที่ปิดงวดแล้ว ({summary.im5_rows.toLocaleString("th-TH")})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("HISTORY")}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-t border-b-2 transition-colors",
                activeTab === "HISTORY"
                  ? "border-indigo-600 text-indigo-700 dark:text-indigo-400 bg-background"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              ประวัติงวดที่ปิดแล้ว ({closedPeriods.length})
            </button>
          </div>
          {loading && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground pb-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>กำลังโหลด...</span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto">
          {activeTab === "HISTORY" ? (
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-900 z-10">
                <TableRow className="text-xs">
                  <TableHead className="w-28">งวดที่ปิด</TableHead>
                  <TableHead className="w-28">ยกมางวด</TableHead>
                  <TableHead className="text-right">ยอดปลายงวด (รายการ)</TableHead>
                  <TableHead className="text-right">ยอดยกมา (รายการ)</TableHead>
                  <TableHead className="text-right">ปริมาณรวม</TableHead>
                  <TableHead className="text-right">มูลค่าทุนรวม</TableHead>
                  <TableHead className="w-36 text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {closedPeriods.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                      ยังไม่มีประวัติการปิดสิ้นเดือนสินค้าคงคลังสำหรับบริษัทนี้
                    </TableCell>
                  </TableRow>
                ) : (
                  closedPeriods.map((cp) => (
                    <TableRow key={cp.mmyy} className="text-xs">
                      <TableCell className="font-semibold">{cp.period_label}</TableCell>
                      <TableCell className="text-emerald-700 dark:text-emerald-400 font-semibold">{cp.next_period_label}</TableCell>
                      <TableCell className="text-right">{cp.im6_rows.toLocaleString("th-TH")}</TableCell>
                      <TableCell className="text-right">{cp.im5_rows.toLocaleString("th-TH")}</TableCell>
                      <TableCell className="text-right">{cp.total_qty1.toLocaleString("th-TH")}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(cp.total_cost1)}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-[11px] text-rose-700 border-rose-300 hover:bg-rose-50"
                          onClick={() =>
                            setRollbackTarget({ month: cp.month, year: cp.year, label: cp.period_label })
                          }
                        >
                          <RotateCcw className="w-3 h-3 mr-1" />
                          ยกเลิกงวดนี้
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-900 z-10">
                <TableRow className="text-xs">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="w-24">คลังสินค้า</TableHead>
                  <TableHead className="w-36">รหัสสินค้า</TableHead>
                  <TableHead>ชื่อสินค้า</TableHead>
                  <TableHead className="w-16">สี</TableHead>
                  <TableHead className="w-40">เลขตัวถัง</TableHead>
                  <TableHead className="w-24 text-right">ปริมาณ 1</TableHead>
                  <TableHead className="w-24 text-right">ปริมาณ 2</TableHead>
                  <TableHead className="w-32 text-right">มูลค่าทุน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                      {activeTab === "CLOSED"
                        ? "ยังไม่มีข้อมูลยอดยกมาสำหรับงวดที่เลือก"
                        : "ไม่พบรายการสินค้าคงเหลือตามเงื่อนไขที่เลือก"}
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedRows.map((row, idx) => (
                    <TableRow
                      key={`${row.warehouse}-${row.item_code}-${row.color_code}-${row.serial_no}-${idx}`}
                      className={cn("text-xs", row.is_transit && "bg-amber-50/50 dark:bg-amber-950/20")}
                    >
                      <TableCell className="text-center text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="font-semibold">
                        <span>{row.warehouse}</span>
                        {row.is_transit && (
                          <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-400">(ระหว่างทาง)</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-[11px]">{row.item_code}</TableCell>
                      <TableCell className="truncate max-w-[260px]" title={row.item_name}>
                        {row.item_name || "-"}
                      </TableCell>
                      <TableCell>{row.color_code || "-"}</TableCell>
                      <TableCell className="font-mono text-[11px]">{row.serial_no || "-"}</TableCell>
                      <TableCell className="text-right">{row.qty1.toLocaleString("th-TH")}</TableCell>
                      <TableCell className="text-right">{row.qty2.toLocaleString("th-TH")}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(row.cost1)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* แถบปุ่มด้านล่าง */}
      <div className="flex items-center justify-between border-t pt-2 shrink-0">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setConfirmProcessOpen(true)}
            disabled={loading || processing || summary.total_rows === 0}
            className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
          >
            <Play className="w-3.5 h-3.5 mr-1.5" />
            {summary.already_closed ? "ประมวลผลปิดสิ้นเดือนทับใหม่" : "เริ่มประมวลผลปิดสิ้นเดือน"}
          </Button>
          {summary.already_closed && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setRollbackTarget({
                  month: parseInt(month, 10),
                  year: parseInt(year, 10),
                  label: periodLabel || `${month}/${year}`,
                })
              }
              disabled={loading || processing}
              className="h-8 text-xs text-rose-700 border-rose-300 hover:bg-rose-50"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              ยกเลิกการปิดงวดนี้
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void loadPreview()} disabled={loading} className="h-8 text-xs">
            <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          <Button size="sm" variant="outline" onClick={() => router.push("/inventory")} className="h-8 text-xs">
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <ConfirmProcessModal
        open={confirmProcessOpen}
        onOpenChange={setConfirmProcessOpen}
        companyLabel={companyLabel}
        periodLabel={periodLabel || `${month}/${year}`}
        nextPeriodLabel={nextPeriodLabel}
        summary={summary}
        processing={processing}
        onConfirm={() => void handleConfirmProcess()}
      />

      <ConfirmRollbackModal
        open={rollbackTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRollbackTarget(null)
        }}
        companyLabel={companyLabel}
        periodLabel={rollbackTarget?.label || ""}
        processing={processing}
        onConfirm={() => void handleConfirmRollback()}
      />
    </div>
  )
}
