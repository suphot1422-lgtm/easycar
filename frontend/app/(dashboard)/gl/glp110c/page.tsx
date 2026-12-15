"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LogOut,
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
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"

interface FiscalWindow {
  found: boolean
  company_code: string
  input_year: string
  end_period: string
  fiscal_year: string
  start_date_formatted: string
  end_date_formatted: string
  active_end_date_formatted?: string
  reup?: string
}

interface Glp110Summary {
  blank_bf_clear_count: number
  closing_999_clear_count: number
  will_clear_closing_999: boolean
  tyy_reset_count: number
  active_tx_count: number
  active_debit_sum: number
  active_credit_sum: number
  diff_amount: number
  is_balanced: boolean
  target_delete_count: number
  all_fiscal_count: number
  all_debit_sum: number
  all_credit_sum: number
}

interface Glp110Row {
  status: string
  status_text?: string
  year: number
  period: number
  branch_code: string
  doc_code: string
  doc_no: number
  doc_no_formatted?: string
  seq_no: number
  doc_date_formatted: string
  prefix_code: string
  account_code: string
  account_name?: string
  dcr: string
  debit?: number
  credit?: number
  amount: number
  narration: string
}

const PAGE_SIZE = 10
const PERIOD_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"))
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glp110cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [years, setYears] = useState<string[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [year, setYear] = useState(() => String(new Date().getFullYear()).slice(-2))
  const [endPeriod, setEndPeriod] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"))
  const [reup, setReup] = useState<"N" | "Y">("N")
  const [searchQuery, setSearchQuery] = useState("")
  const [activeTab, setActiveTab] = useState<"ALL" | "TARGET">("ALL")
  const [page, setPage] = useState(1)

  const [windowInfo, setWindowInfo] = useState<FiscalWindow | null>(null)
  const [summary, setSummary] = useState<Glp110Summary>({
    blank_bf_clear_count: 0,
    closing_999_clear_count: 0,
    will_clear_closing_999: false,
    tyy_reset_count: 0,
    active_tx_count: 0,
    active_debit_sum: 0,
    active_credit_sum: 0,
    diff_amount: 0,
    is_balanced: true,
    target_delete_count: 0,
    all_fiscal_count: 0,
    all_debit_sum: 0,
    all_credit_sum: 0,
  })
  const [targetRows, setTargetRows] = useState<Glp110Row[]>([])
  const [fiscalRows, setFiscalRows] = useState<Glp110Row[]>([])

  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    fetchGlCompanies().then((list) => {
      if (list.length > 0) {
        setCompanies(list)
        setCompanyCode((prev) => (list.some((c) => c.code === prev) ? prev : list[0].code))
      }
    })
  }, [])

  useEffect(() => {
    fetchGlYears(companyCode).then((yrs) => {
      if (yrs.length > 0) {
        setYears(yrs)
        setYear((prev) => (yrs.includes(prev) ? prev : yrs[0]))
      }
    })
  }, [companyCode])

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        year,
        end_period: endPeriod,
        reup,
        limit: "500",
      })
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())
      const res = await fetch(`${GL_API_BASE}/glp110c/preview?${qs.toString()}`)
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(d, "ไม่สามารถโหลดข้อมูลตรวจสอบก่อนประมวลผลได้"))
      }
      setWindowInfo(d.window || null)
      if (d.summary) {
        setSummary({
          blank_bf_clear_count: Number(d.summary.blank_bf_clear_count ?? d.summary.target_delete_count ?? 0),
          closing_999_clear_count: Number(d.summary.closing_999_clear_count ?? 0),
          will_clear_closing_999: Boolean(d.summary.will_clear_closing_999),
          tyy_reset_count: Number(d.summary.tyy_reset_count ?? 0),
          active_tx_count: Number(d.summary.active_tx_count ?? 0),
          active_debit_sum: Number(d.summary.active_debit_sum ?? 0),
          active_credit_sum: Number(d.summary.active_credit_sum ?? 0),
          diff_amount: Number(d.summary.diff_amount ?? 0),
          is_balanced: d.summary.is_balanced !== false,
          target_delete_count: Number(d.summary.target_delete_count ?? 0),
          all_fiscal_count: Number(d.summary.all_fiscal_count ?? 0),
          all_debit_sum: Number(d.summary.all_debit_sum ?? 0),
          all_credit_sum: Number(d.summary.all_credit_sum ?? 0),
        })
      }
      setTargetRows(Array.isArray(d.target_rows) ? d.target_rows : [])
      setFiscalRows(Array.isArray(d.fiscal_rows) ? d.fiscal_rows : Array.isArray(d.items) ? d.items : [])
    } catch (e: unknown) {
      setErrorMsg(extractApiError(e, "เกิดข้อผิดพลาดในการโหลดข้อมูล"))
    } finally {
      setLoading(false)
    }
  }, [companyCode, year, endPeriod, reup, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => {
      fetchPreview()
    }, 180)
    return () => clearTimeout(t)
  }, [fetchPreview])

  const handleRunProcess = useCallback(async () => {
    if (processing) return
    setProcessing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${GL_API_BASE}/glp110c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          year,
          end_period: endPeriod,
          reup,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(d, "ไม่สามารถประมวลผลลงงบทดลองได้"))
      }
      setConfirmOpen(false)
      setSuccessMsg(d.message || "ประมวลผลลงงบทดลองเรียบร้อยแล้ว")
      await fetchPreview()
    } catch (e: unknown) {
      setConfirmOpen(false)
      setErrorMsg(extractApiError(e, "เกิดข้อผิดพลาดระหว่างประมวลผล"))
    } finally {
      setProcessing(false)
    }
  }, [processing, companyCode, year, endPeriod, reup, fetchPreview])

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

  const totalPages = Math.max(1, Math.ceil(displayRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(
    () => displayRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [displayRows, safePage]
  )

  const companyName = companies.find((c) => c.code === companyCode)?.name || companyCode

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2">
        <h1 className="text-sm font-bold text-foreground">
          ประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง
        </h1>
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden">
        <div className="shrink-0 bg-card border border-border rounded-lg px-3.5 py-2 shadow-xs space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>บริษัท</label>
              <select
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value)
                  setPage(1)
                  setSuccessMsg(null)
                }}
                className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-input bg-background font-semibold text-foreground"
              >
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className={LBL}>ปีบัญชี</label>
              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value)
                  setPage(1)
                  setSuccessMsg(null)
                }}
                className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-input bg-background font-mono font-bold"
              >
                {(years.length > 0 ? years : [year]).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className={LBL}>ถึงงวดที่</label>
              <select
                value={endPeriod}
                onChange={(e) => {
                  setEndPeriod(e.target.value)
                  setPage(1)
                  setSuccessMsg(null)
                }}
                className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-input bg-background font-mono font-bold"
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    งวด {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>ประมวลผลรวมรายการปิดบัญชีสิ้นปี</label>
              <div className="flex flex-1 min-w-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setReup("N")
                    setSuccessMsg(null)
                  }}
                  className={cn(
                    "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                    reup === "N"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                  )}
                >
                  ไม่รวม
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReup("Y")
                    setSuccessMsg(null)
                  }}
                  className={cn(
                    "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                    reup === "Y"
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                  )}
                >
                  รวม
                </button>
              </div>
            </div>

            <div className="md:col-span-10 flex items-center gap-2 min-w-0">
              <label className={LBL}>ค้นหา</label>
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหารหัสบัญชี, ชื่อบัญชี, เลขที่เอกสาร, คำอธิบายรายการ..."
                  className="h-7 pl-7 pr-2 text-xs bg-background"
                />
              </div>
            </div>

            <div className="md:col-span-2 flex items-center justify-end min-w-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={fetchPreview}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-500", loading && "animate-spin")} />
                รีเฟรช (F5)
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold">
              <CalendarRange className="w-3.5 h-3.5" />
              {windowInfo?.found
                ? `รอบบัญชีปี ${windowInfo.fiscal_year}: ${windowInfo.start_date_formatted} ถึง ${windowInfo.end_date_formatted} (ประมวลถึง ${windowInfo.active_end_date_formatted || windowInfo.end_date_formatted})`
                : "ไม่พบตารางรอบบัญชีสำหรับเงื่อนไขที่เลือก"}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-muted/40 text-foreground font-semibold">
              1. ล้างยอดยกมาเดิม: {summary.blank_bf_clear_count.toLocaleString("en-US")}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold",
                reup === "Y"
                  ? "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
                  : "border-slate-200 dark:border-slate-700 bg-muted/40 text-muted-foreground"
              )}
            >
              2. ล้างปิดบัญชีสิ้นปี: {reup === "Y" ? `${summary.closing_999_clear_count.toLocaleString("en-US")} รายการ` : "ข้าม"}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-muted/40 text-foreground font-semibold">
              3. รีเซ็ตงบทดลอง: {summary.tyy_reset_count.toLocaleString("en-US")} บัญชี
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold">
              4-5. คำนวณงวด 01-{endPeriod}: {summary.active_tx_count.toLocaleString("en-US")} รายการ (เดบิต{" "}
              {formatCurrency(summary.active_debit_sum)} / เครดิต {formatCurrency(summary.active_credit_sum)})
            </span>
            {!summary.is_balanced && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold">
                ผลต่างเดบิต-เครดิต: {formatCurrency(summary.diff_amount)} บาท
              </span>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="shrink-0 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="shrink-0 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab("ALL")
              setPage(1)
            }}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold border transition-colors",
              activeTab === "ALL"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "bg-card border-border text-muted-foreground hover:bg-muted"
            )}
          >
            รายการบัญชีแยกประเภทในรอบบัญชี ({summary.all_fiscal_count.toLocaleString("en-US")})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("TARGET")
              setPage(1)
            }}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold border transition-colors",
              activeTab === "TARGET"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "bg-card border-border text-muted-foreground hover:bg-muted"
            )}
          >
            รายการยอดยกมาเดิมที่รอสร้างใหม่ ({summary.blank_bf_clear_count.toLocaleString("en-US")})
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead className="w-20 text-center whitespace-nowrap">สถานะ</TableHead>
                <TableHead className="w-24 text-center whitespace-nowrap">วันที่</TableHead>
                <TableHead className="w-14 text-center whitespace-nowrap">งวด</TableHead>
                <TableHead className="w-16 text-center whitespace-nowrap">สาขา</TableHead>
                <TableHead className="w-20 text-center whitespace-nowrap">ประเภท</TableHead>
                <TableHead className="w-24 text-center whitespace-nowrap">เลขที่เอกสาร</TableHead>
                <TableHead className="w-32 whitespace-nowrap">รหัสบัญชี</TableHead>
                <TableHead className="min-w-[160px]">คำอธิบายรายการ</TableHead>
                <TableHead className="w-28 text-right whitespace-nowrap">เดบิต (บาท)</TableHead>
                <TableHead className="w-28 text-right whitespace-nowrap">เครดิต (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-emerald-600" />
                    กำลังตรวจสอบข้อมูลบัญชีแยกประเภท...
                  </TableCell>
                </TableRow>
              ) : pagedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-xs text-muted-foreground">
                    {activeTab === "TARGET"
                      ? "ไม่มีรายการยอดยกมาเดิมที่รอสร้างใหม่ในรอบบัญชีนี้"
                      : "ไม่พบรายการบัญชีแยกประเภทในรอบบัญชีที่เลือก"}
                  </TableCell>
                </TableRow>
              ) : (
                pagedRows.map((r, idx) => {
                  const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1
                  const docNoText =
                    r.doc_no_formatted || (r.doc_no ? String(r.doc_no).padStart(6, "0") : "-")
                  return (
                    <TableRow
                      key={`${r.doc_code}-${r.doc_no}-${r.seq_no}-${idx}`}
                      className="h-8 text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <TableCell className="text-center font-mono text-slate-400 py-1">{rowNum}</TableCell>
                      <TableCell className="text-center py-1">
                        <GlStatusBadge status={r.status} statusText={r.status_text} />
                      </TableCell>
                      <TableCell className="text-center font-mono py-1 whitespace-nowrap">{r.doc_date_formatted}</TableCell>
                      <TableCell className="text-center font-mono py-1">{String(r.period).padStart(2, "0")}</TableCell>
                      <TableCell className="text-center font-mono py-1">{r.branch_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{r.doc_code || "(ยอดยกมา)"}</TableCell>
                      <TableCell className="text-center font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1">
                        {docNoText}
                      </TableCell>
                      <TableCell className="font-mono font-semibold py-1 whitespace-nowrap">{r.account_code}</TableCell>
                      <TableCell className="text-muted-foreground py-1 max-w-[240px] truncate">
                        {r.narration || r.account_name || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1 whitespace-nowrap">
                        {r.dcr === "D" ? formatCurrency(r.amount) : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1 whitespace-nowrap">
                        {r.dcr === "C" ? formatCurrency(r.amount) : ""}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground pt-0.5">
          <span>
            แสดง {pagedRows.length > 0 ? (safePage - 1) * PAGE_SIZE + 1 : 0} -{" "}
            {Math.min(safePage * PAGE_SIZE, displayRows.length)} จากทั้งหมด{" "}
            {displayRows.length.toLocaleString("en-US")} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono px-2">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ระบบบัญชีแยกประเภทพร้อมใช้งาน</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">
            F5: รีเฟรช | F10: ประมวลผลลงงบทดลอง | F3: ออก
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={processing || !windowInfo?.found}
            onClick={() => setConfirmOpen(true)}
            className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Play className="h-3.5 w-3.5 mr-1.5" />
            {processing ? "กำลังประมวลผล..." : "ประมวลผลลงงบทดลอง (F10)"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/gl")}
            className="h-7 px-3 text-xs font-medium border-slate-300 dark:border-slate-700"
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
            ออก (F3)
          </Button>
        </div>
      </footer>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              ยืนยันการประมวลผลระบบบัญชีแยกประเภทลงงบทดลอง
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 space-y-1">
              <span className="block">
                บริษัท: <strong>{companyCode} — {companyName}</strong>
              </span>
              <span className="block">
                รอบบัญชีปี <strong>{windowInfo?.fiscal_year || year}</strong> ถึงงวดที่{" "}
                <strong>{endPeriod}</strong> ({windowInfo?.start_date_formatted} ถึง{" "}
                {windowInfo?.active_end_date_formatted || windowInfo?.end_date_formatted})
              </span>
              <span className="block">
                รายการปิดบัญชีสิ้นปี:{" "}
                <strong>{reup === "Y" ? "รวม (ล้างและคำนวณใหม่)" : "ไม่รวม"}</strong>
              </span>
              <span className="block text-amber-700 dark:text-amber-400 font-semibold">
                ระบบจะล้างยอดยกมาเดิม รีเซ็ตยอดเคลื่อนไหวในงบทดลอง (คงยอดยกมาต้นปี) และคำนวณงวดที่ 01 ถึง {endPeriod} ใหม่ทั้งหมด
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
