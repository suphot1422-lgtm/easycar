"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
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
  AlertCircle,
  CheckCircle2,
  LogOut,
  Play,
  RefreshCw,
  Search,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
  GL_API_BASE,
} from "../_shared/glUtils"
import { Glp430AccountRow, Glp430PreviewResponse } from "./types"
import { Glp430PreviewTable } from "./Glp430PreviewTable"

const PAGE_SIZE = 10
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glp430cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [years, setYears] = useState<string[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [year, setYear] = useState(() => String(new Date().getFullYear()).slice(-2))
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [preview, setPreview] = useState<Glp430PreviewResponse | null>(null)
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

  const computedNextYear = useMemo(() => {
    const n = parseInt(year, 10)
    if (Number.isNaN(n)) return ""
    return String((n + 1) % 100).padStart(2, "0")
  }, [year])

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        year,
      })
      const res = await fetch(`${GL_API_BASE}/glp430c/preview?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถตรวจสอบข้อมูลโอนยอดยกมาปีถัดไปได้"))
      }
      const rawItems: Glp430AccountRow[] = Array.isArray(json.items) ? json.items : []
      const sum = json.summary || {}
      setPreview({
        company_code: String(json.company_code || companyCode),
        year: String(json.source_year || json.year || year),
        next_year: String(json.target_year || json.next_year || computedNextYear),
        row_count: Number(sum.row_count ?? json.row_count ?? rawItems.length),
        existing_next_year_count: Number(json.existing_next_year_count ?? 0),
        total_debit_bf: Number(sum.total_debit_bf ?? json.total_debit_bf ?? 0),
        total_credit_bf: Number(sum.total_credit_bf ?? json.total_credit_bf ?? 0),
        items: rawItems,
      })
    } catch (err) {
      setErrorMsg(extractApiError(err, "ไม่สามารถตรวจสอบข้อมูลโอนยอดยกมาปีถัดไปได้"))
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }, [companyCode, year, computedNextYear])

  useEffect(() => {
    fetchPreview()
  }, [fetchPreview])

  const canExecute = Boolean(preview) && (preview?.row_count ?? 0) > 0

  const handleExecute = useCallback(async () => {
    if (processing || !canExecute) return
    setProcessing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${GL_API_BASE}/glp430c/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          year,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโอนยอดยกมาปีถัดไปได้"))
      }
      setConfirmOpen(false)
      setSuccessMsg(json.message || "โอนยอดยกมาของปีถัดไปเรียบร้อยแล้ว")
      await fetchPreview()
    } catch (err) {
      setConfirmOpen(false)
      setErrorMsg(extractApiError(err, "ไม่สามารถโอนยอดยกมาปีถัดไปได้"))
    } finally {
      setProcessing(false)
    }
  }, [processing, canExecute, companyCode, year, fetchPreview])

  const filteredItems = useMemo(() => {
    const list = preview?.items || []
    if (!search.trim()) return list
    const q = search.trim().toLowerCase()
    return list.filter(
      (r) =>
        (r.account_code || "").toLowerCase().includes(q) ||
        (r.full_account_code || "").toLowerCase().includes(q) ||
        (r.account_name || "").toLowerCase().includes(q) ||
        (r.prefix_code || "").toLowerCase().includes(q)
    )
  }, [preview, search])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredItems, safePage]
  )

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
      } else if (e.key === "F10" && !processing && canExecute) {
        e.preventDefault()
        setConfirmOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmOpen, processing, canExecute, router, fetchPreview])

  const companyName = companies.find((c) => c.code === companyCode)?.name || companyCode
  const targetYear = preview?.next_year || computedNextYear
  const diff = Math.abs((preview?.total_debit_bf || 0) - (preview?.total_credit_bf || 0))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2">
        <h1 className="text-sm font-bold text-foreground">
          โอนเข้ายอดยกมาของปีถัดไป
        </h1>
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-2.5 p-3 overflow-hidden">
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
              <label className={LBL}>ปีบัญชีต้นทาง</label>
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
              <label className={LBL}>โอนไปยังปีถัดไป</label>
              <Input
                value={targetYear || "-"}
                disabled
                className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center text-red-700 dark:text-red-400 bg-muted/50 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className={LBL}>ค้นหา</label>
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหารหัสบัญชี, ชื่อบัญชี, หน่วยงาน..."
                  className="h-7 pl-7 pr-2 text-xs bg-background"
                />
              </div>
            </div>

            <div className="md:col-span-1 flex items-center justify-end min-w-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={fetchPreview}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 text-slate-500", loading && "animate-spin")} />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-muted/40 text-foreground font-semibold">
              บัญชีงบดุลที่โอนยอดยกมา: {(preview?.row_count ?? 0).toLocaleString("en-US")} รายการ
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold">
              ยอดยกมาเดบิตรวม: {formatCurrency(preview?.total_debit_bf || 0)} บาท
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold">
              ยอดยกมาเครดิตรวม: {formatCurrency(preview?.total_credit_bf || 0)} บาท
            </span>
            {diff >= 0.01 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold">
                ผลต่างเดบิต-เครดิต: {formatCurrency(diff)} บาท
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

        <Glp430PreviewTable
          rows={pagedItems}
          totalFiltered={filteredItems.length}
          loading={loading}
          page={safePage}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ระบบบัญชีแยกประเภทพร้อมใช้งาน</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">
            F5: รีเฟรช | F10: โอนยอดยกมาปีถัดไป | F3: ออก
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={processing || !canExecute}
            onClick={() => setConfirmOpen(true)}
            className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Play className="h-3.5 w-3.5 mr-1.5" />
            {processing ? "กำลังประมวลผล..." : "โอนยอดยกมาปีถัดไป (F10)"}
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
              ยืนยันการโอนยอดยกมาของปีถัดไป
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 space-y-1">
              <span className="block">
                บริษัท: <strong>{companyCode} — {companyName}</strong>
              </span>
              <span className="block">
                โอนจากปีบัญชีต้นทาง <strong>{year}</strong> ไปยังปีบัญชีถัดไป{" "}
                <strong>{targetYear}</strong>
              </span>
              <span className="block">
                จำนวนบัญชีงบดุลที่จะโอน:{" "}
                <strong>{(preview?.row_count ?? 0).toLocaleString("en-US")} รายการ</strong>
              </span>
              <span className="block text-amber-700 dark:text-amber-400 font-semibold">
                ระบบจะล้างยอดยกมาเดิมและยอดเคลื่อนไหวของปี {targetYear} แล้วบันทึกยอดยกมาใหม่ทั้งหมดจากปลายปี {year}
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
              onClick={handleExecute}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {processing ? "กำลังประมวลผล..." : "ยืนยันโอนยอดยกมา"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
