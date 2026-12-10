"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  CalendarRange,
  CheckCircle2,
  Database,
  Loader2,
  Play,
  RefreshCw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"

interface LookupOption {
  code: string
  name: string
}

interface FiscalWindow {
  found: boolean
  company_code: string
  input_year: string
  end_period: string
  target_ymd: number
  target_ymd_formatted: string
  fiscal_year: string
  start_date: number
  start_date_formatted: string
  end_date: number
  end_date_formatted: string
}

interface Glp110Summary {
  target_delete_count: number
  target_debit_sum: number
  target_credit_sum: number
  all_fiscal_count: number
  all_debit_sum: number
  all_credit_sum: number
}

interface Glp110Row {
  status: string
  year: number
  period: number
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date_formatted: string
  prefix_code: string
  account_code: string
  dcr: string
  amount: number
  narration: string
}

const PERIOD_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"))

export default function Glp110cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [years, setYears] = useState<string[]>(["26", "25"])

  const [companyCode, setCompanyCode] = useState("99")
  const [year, setYear] = useState("26")
  const [endPeriod, setEndPeriod] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"))
  const [searchQuery, setSearchQuery] = useState("")
  const [activeTab, setActiveTab] = useState<"TARGET" | "ALL">("TARGET")

  const [windowInfo, setWindowInfo] = useState<FiscalWindow | null>(null)
  const [summary, setSummary] = useState<Glp110Summary>({
    target_delete_count: 0,
    target_debit_sum: 0,
    target_credit_sum: 0,
    all_fiscal_count: 0,
    all_debit_sum: 0,
    all_credit_sum: 0,
  })
  const [targetRows, setTargetRows] = useState<Glp110Row[]>([])
  const [fiscalRows, setFiscalRows] = useState<Glp110Row[]>([])

  const [loading, setLoading] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const res = await fetch("/api/v1/gl/glp110c/options")
        if (!res.ok) return
        const d = await res.json()
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.years) && d.years.length > 0) {
          setYears(d.years)
          setYear((prev) => (d.years.includes(prev) ? prev : d.years[0]))
        }
      } catch {
        // คงค่าเริ่มต้น
      }
    }
    loadOptions()
  }, [])

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        year,
        end_period: endPeriod,
        limit: "300",
      })
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())
      const res = await fetch(`/api/v1/gl/glp110c/preview?${qs.toString()}`)
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(d.detail || "ไม่สามารถโหลดข้อมูลตรวจสอบก่อนประมวลผลได้")
      }
      setWindowInfo(d.window || null)
      if (d.summary) setSummary(d.summary)
      setTargetRows(Array.isArray(d.target_rows) ? d.target_rows : [])
      setFiscalRows(Array.isArray(d.fiscal_rows) ? d.fiscal_rows : [])
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, year, endPeriod, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => {
      fetchPreview()
    }, 180)
    return () => clearTimeout(t)
  }, [fetchPreview])

  const handleRunProcess = useCallback(async () => {
    if (processing) return
    setProcessing(true)
    setErrorMsg("")
    setSuccessMsg("")
    try {
      const res = await fetch("/api/v1/gl/glp110c/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          year,
          end_period: endPeriod,
          reup: "N",
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(d.detail || "ไม่สามารถประมวลผลได้")
      }
      setConfirmOpen(false)
      setSuccessMsg(d.message || "ประมวลผลเรียบร้อยแล้ว")
      await fetchPreview()
    } catch (e: unknown) {
      setConfirmOpen(false)
      setErrorMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาดระหว่างประมวลผล")
    } finally {
      setProcessing(false)
    }
  }, [processing, companyCode, year, endPeriod, fetchPreview])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen) {
        if (e.key === "Escape") {
          e.preventDefault()
          setConfirmOpen(false)
        }
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchPreview()
      } else if (e.key === "F10" && !processing && windowInfo?.found) {
        e.preventDefault()
        setConfirmOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmOpen, processing, windowInfo, router, fetchPreview])

  const displayRows = useMemo(
    () => (activeTab === "TARGET" ? targetRows : fiscalRows),
    [activeTab, targetRows, fiscalRows]
  )

  const companyName = companies.find((c) => c.code === companyCode)?.name || companyCode

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* ส่วนหัวหน้าจอแบบ Zero-Action Header ภาษาไทยล้วน */}
      <div className="border-b bg-card px-4 py-2 shrink-0 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 text-blue-600" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              ประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง (รอบบัญชี)
            </h1>
            <p className="text-[11px] text-muted-foreground truncate">
              ตรวจสอบช่วงวันที่รอบบัญชีประจำปีและล้างรายการบัญชีแยกประเภทที่ไม่มีรหัสเอกสารในรอบบัญชีที่เลือก
            </p>
          </div>
        </div>
      </div>

      {/* พื้นที่หลัก */}
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 p-3 overflow-hidden">
        {/* แถบเงื่อนไขตามหน้าจอต้นฉบับ */}
        <div className="rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 min-w-[240px]">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                บริษัท
              </span>
              <select
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value)
                  setSuccessMsg("")
                }}
                className="h-7 flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs"
              >
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                ปี (ค.ศ.)
              </span>
              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value)
                  setSuccessMsg("")
                }}
                className="h-7 w-20 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-mono font-bold"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                งวดสิ้นสุด (01 - 12)
              </span>
              <select
                value={endPeriod}
                onChange={(e) => {
                  setEndPeriod(e.target.value)
                  setSuccessMsg("")
                }}
                className="h-7 w-24 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-mono font-bold"
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    งวด {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                โอนกำไรสะสมใหม่
              </span>
              <Input
                disabled
                value="N"
                className="h-7 w-12 text-center text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 disabled:opacity-100"
              />
            </div>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหารหัสบัญชี, เลขที่เอกสาร, คำอธิบาย..."
                className="h-7 pl-7 pr-2 text-xs bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          {/* แถบสรุปสถานะรอบบัญชี */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold text-[11px]">
              <CalendarRange className="w-3.5 h-3.5" />
              {windowInfo?.found
                ? `รอบบัญชีปี ${windowInfo.fiscal_year}: ${windowInfo.start_date_formatted} ถึง ${windowInfo.end_date_formatted}`
                : "ไม่พบตารางรอบบัญชีสำหรับเงื่อนไขที่เลือก"}
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold text-[11px]">
              รายการรอประมวลผล (รหัสเอกสารว่าง): {summary.target_delete_count.toLocaleString("en-US")} รายการ
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold text-[11px]">
              รายการทั้งหมดในรอบบัญชี: {summary.all_fiscal_count.toLocaleString("en-US")} รายการ (เดบิต{" "}
              {formatCurrency(summary.all_debit_sum)} / เครดิต {formatCurrency(summary.all_credit_sum)} บาท)
            </span>
          </div>

          {errorMsg && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* ตารางแสดงรายการ */}
        <div className="rounded-md border bg-card shadow-xs flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-3 py-1.5 border-b bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("TARGET")}
                className={cn(
                  "h-7 px-3 rounded text-xs font-semibold transition-colors",
                  activeTab === "TARGET"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                )}
              >
                1. รายการเข้าเงื่อนไขประมวลผล ({summary.target_delete_count})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ALL")}
                className={cn(
                  "h-7 px-3 rounded text-xs font-semibold transition-colors",
                  activeTab === "ALL"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                )}
              >
                2. รายการบัญชีแยกประเภททั้งหมดในรอบบัญชี ({summary.all_fiscal_count})
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95">
                <TableRow className="text-[11px] hover:bg-transparent">
                  <TableHead className="w-12 text-center py-2 font-bold">ลำดับ</TableHead>
                  <TableHead className="py-2 font-bold text-center">วันที่เอกสาร</TableHead>
                  <TableHead className="py-2 font-bold text-center">งวด</TableHead>
                  <TableHead className="py-2 font-bold text-center">สาขา</TableHead>
                  <TableHead className="py-2 font-bold text-center">ประเภท</TableHead>
                  <TableHead className="py-2 font-bold text-center">เลขที่เอกสาร</TableHead>
                  <TableHead className="py-2 font-bold">รหัสบัญชี</TableHead>
                  <TableHead className="py-2 font-bold">คำอธิบายรายการ</TableHead>
                  <TableHead className="py-2 font-bold text-right">เดบิต (บาท)</TableHead>
                  <TableHead className="py-2 font-bold text-right">เครดิต (บาท)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-600" />
                      กำลังตรวจสอบข้อมูลบัญชีแยกประเภท...
                    </TableCell>
                  </TableRow>
                ) : displayRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                      {activeTab === "TARGET"
                        ? "ไม่มีรายการที่รหัสเอกสารว่างในรอบบัญชีนี้"
                        : "ไม่พบรายการบัญชีแยกประเภทในรอบบัญชีที่เลือก"}
                    </TableCell>
                  </TableRow>
                ) : (
                  displayRows.map((r, idx) => (
                    <TableRow key={`${r.doc_code}-${r.doc_no}-${r.seq_no}-${idx}`} className="text-xs">
                      <TableCell className="py-1.5 text-center font-mono text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="py-1.5 text-center font-mono">{r.doc_date_formatted}</TableCell>
                      <TableCell className="py-1.5 text-center font-mono">{String(r.period).padStart(2, "0")}</TableCell>
                      <TableCell className="py-1.5 text-center font-mono">{r.branch_code || "-"}</TableCell>
                      <TableCell className="py-1.5 text-center font-mono">{r.doc_code || "(ว่าง)"}</TableCell>
                      <TableCell className="py-1.5 text-center font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {r.doc_no ? String(r.doc_no).padStart(6, "0") : "-"}
                      </TableCell>
                      <TableCell className="py-1.5 font-mono font-semibold">{r.account_code}</TableCell>
                      <TableCell className="py-1.5 text-muted-foreground max-w-[260px] truncate">
                        {r.narration || "-"}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono font-semibold">
                        {r.dcr === "D" ? formatCurrency(r.amount) : ""}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono font-semibold">
                        {r.dcr === "C" ? formatCurrency(r.amount) : ""}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่างตรึงติดขอบ */}
      <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={processing || !windowInfo?.found}
            onClick={() => setConfirmOpen(true)}
            className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {processing ? "กำลังประมวลผล..." : "ประมวลผลข้อมูล (F10)"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={fetchPreview}
            className="h-7 px-3 text-xs gap-1.5"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/gl")}
          className="h-7 px-3 text-xs gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          ออก (F3)
        </Button>
      </div>

      {/* กล่องยืนยันก่อนประมวลผล */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">ยืนยันการประมวลผลระบบบัญชีแยกประเภท</DialogTitle>
            <DialogDescription className="text-xs pt-1 space-y-1">
              <span className="block">
                บริษัท: <strong>{companyCode} — {companyName}</strong>
              </span>
              <span className="block">
                รอบบัญชีปี <strong>{windowInfo?.fiscal_year || year}</strong> ช่วงวันที่{" "}
                <strong>
                  {windowInfo?.start_date_formatted} ถึง {windowInfo?.end_date_formatted}
                </strong>
              </span>
              <span className="block text-amber-700 dark:text-amber-400 font-semibold">
                รายการที่เข้าเงื่อนไขล้างข้อมูล (รหัสเอกสารว่าง):{" "}
                {summary.target_delete_count.toLocaleString("en-US")} รายการ
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={processing}
              onClick={() => setConfirmOpen(false)}
              className="h-7 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={processing}
              onClick={handleRunProcess}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {processing ? "กำลังประมวลผล..." : "ยืนยันประมวลผล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
