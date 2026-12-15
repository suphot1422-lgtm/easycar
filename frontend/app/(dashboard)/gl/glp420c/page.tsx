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
  Info,
  LogOut,
  Play,
  RefreshCw,
  Search,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import {
  compactGlAccountCode,
  CompanyOption,
  ERROR_INPUT_CLASS,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlAccountLookupModal } from "../_shared/GlLookupModals"
import { Glp420AccountRow, Glp420PreviewResponse } from "./types"
import { Glp420PreviewTable } from "./Glp420PreviewTable"

const PAGE_SIZE = 10
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glp420cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [years, setYears] = useState<string[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [year, setYear] = useState(() => String(new Date().getFullYear()).slice(-2))
  const [plAccount, setPlAccount] = useState("999000")
  const [retainedAccount, setRetainedAccount] = useState("750000")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [lookupTarget, setLookupTarget] = useState<"PL" | "RETAINED" | null>(null)
  const [preview, setPreview] = useState<Glp420PreviewResponse | null>(null)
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
        pl_account: compactGlAccountCode(plAccount) || "999000",
        retained_account: compactGlAccountCode(retainedAccount) || "750000",
      })
      const res = await fetch(`${GL_API_BASE}/glp420c/preview?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถคำนวณข้อมูลปิดบัญชีสิ้นปีได้"))
      }
      const rawItems: Glp420AccountRow[] = Array.isArray(json.items) ? json.items : []
      const sum = json.summary || {}
      const netVal = Number(sum.wpl ?? json.net_amount ?? 0)
      const valErrors: string[] = Array.isArray(json.validation_errors) ? json.validation_errors : []
      setPreview({
        company_code: String(json.company_code || companyCode),
        year: String(json.year || year),
        closing_date_formatted: String(json.closing_date_formatted || "-"),
        pl_account: String(json.pl_account || plAccount),
        pl_account_name: json.pl_account_name,
        pl_account_valid: json.pl_account_valid !== false,
        retained_account: String(json.retained_account || retainedAccount),
        retained_account_name: json.retained_account_name,
        retained_account_valid: json.retained_account_valid !== false,
        account_count: Number(sum.row_count ?? json.account_count ?? rawItems.length),
        existing_closing_count: Number(json.existing_999_count ?? json.existing_closing_count ?? 0),
        net_amount: netVal,
        net_result_label: sum.net_result_label,
        is_profit:
          sum.net_result_type === "PROFIT"
            ? true
            : sum.net_result_type === "LOSS"
              ? false
              : netVal < 0,
        can_execute:
          typeof json.can_execute === "boolean"
            ? json.can_execute
            : valErrors.length === 0 && rawItems.length > 0,
        validation_errors: valErrors,
        total_debit: Number(sum.total_debit ?? json.total_debit ?? 0),
        total_credit: Number(sum.total_credit ?? json.total_credit ?? 0),
        items: rawItems,
      })
      if (valErrors.length > 0) {
        setErrorMsg(valErrors.join(" / "))
      }
    } catch (err) {
      setErrorMsg(extractApiError(err, "ไม่สามารถคำนวณข้อมูลปิดบัญชีสิ้นปีได้"))
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }, [companyCode, year, plAccount, retainedAccount])

  useEffect(() => {
    const t = setTimeout(fetchPreview, 200)
    return () => clearTimeout(t)
  }, [fetchPreview])

  const canExecute = Boolean(preview?.can_execute)

  const handleExecute = useCallback(async () => {
    if (processing || !canExecute) return
    setProcessing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${GL_API_BASE}/glp420c/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          year,
          pl_account: compactGlAccountCode(plAccount),
          retained_account: compactGlAccountCode(retainedAccount),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถประมวลผลปิดบัญชีสิ้นปีได้"))
      }
      setConfirmOpen(false)
      setSuccessMsg(json.message || "ประมวลผลโอนปิดบัญชีรายได้และค่าใช้จ่ายเรียบร้อยแล้ว")
      await fetchPreview()
    } catch (err) {
      setConfirmOpen(false)
      setErrorMsg(extractApiError(err, "ไม่สามารถประมวลผลปิดบัญชีสิ้นปีได้"))
    } finally {
      setProcessing(false)
    }
  }, [processing, canExecute, companyCode, year, plAccount, retainedAccount, fetchPreview])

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
      if (lookupTarget || confirmOpen) {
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
  }, [lookupTarget, confirmOpen, processing, canExecute, router, fetchPreview])

  const companyName = companies.find((c) => c.code === companyCode)?.name || companyCode
  const absNet = Math.abs(preview?.net_amount || 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2">
        <h1 className="text-sm font-bold text-foreground">
          โอนบัญชีรายได้และค่าใช้จ่ายเข้าบัญชีกำไร(ขาดทุน)สะสม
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

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className={LBL}>บัญชีกำไรขาดทุน</label>
              <div className="flex flex-1 min-w-0 gap-1">
                <Input
                  value={plAccount}
                  maxLength={7}
                  onChange={(e) => {
                    setPlAccount(e.target.value.toUpperCase())
                    setSuccessMsg(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "F4") {
                      e.preventDefault()
                      setLookupTarget("PL")
                    }
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono font-bold",
                    preview?.pl_account_valid === false && ERROR_INPUT_CLASS
                  )}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setLookupTarget("PL")}
                  className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  title="ค้นหารหัสบัญชีกำไรขาดทุน"
                >
                  <Search className="h-3 w-3 mr-0.5" />
                  F4
                </Button>
              </div>
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className={LBL}>บัญชีกำไร(ขาดทุน)สะสม</label>
              <div className="flex flex-1 min-w-0 gap-1">
                <Input
                  value={retainedAccount}
                  maxLength={7}
                  onChange={(e) => {
                    setRetainedAccount(e.target.value.toUpperCase())
                    setSuccessMsg(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "F4") {
                      e.preventDefault()
                      setLookupTarget("RETAINED")
                    }
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono font-bold",
                    preview?.retained_account_valid === false && ERROR_INPUT_CLASS
                  )}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setLookupTarget("RETAINED")}
                  className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  title="ค้นหารหัสบัญชีกำไรสะสม"
                >
                  <Search className="h-3 w-3 mr-0.5" />
                  F4
                </Button>
              </div>
            </div>

            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className={LBL}>ค้นหา</label>
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหารหัสบัญชี, ชื่อบัญชี, รหัสหน่วยงาน..."
                  className="h-7 pl-7 pr-2 text-xs bg-background"
                />
              </div>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0 text-[11px] text-muted-foreground truncate">
              {preview?.pl_account_name && (
                <span className="truncate">กำไรขาดทุน: {preview.pl_account_name}</span>
              )}
              {preview?.retained_account_name && (
                <span className="truncate">| สะสม: {preview.retained_account_name}</span>
              )}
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
            <span
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border font-bold",
                preview?.is_profit
                  ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                  : "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300"
              )}
            >
              {preview?.is_profit ? "กำไรสุทธิ" : "ขาดทุนสุทธิ"}: {formatCurrency(absNet)} บาท
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold">
              วันที่ปิดบัญชี: {preview?.closing_date_formatted || "-"}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-muted/40 text-foreground font-semibold">
              บัญชีรายได้/ค่าใช้จ่าย: {(preview?.account_count ?? 0).toLocaleString("en-US")} รายการ
            </span>
            {(preview?.existing_closing_count ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold">
                มีรายการปิดบัญชีเดิม {(preview?.existing_closing_count ?? 0).toLocaleString("en-US")} บรรทัด (จะเขียนทับใหม่)
              </span>
            )}
          </div>
        </div>

        <div className="shrink-0 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-3 py-1.5 text-[11px] text-blue-800 dark:text-blue-200 font-medium flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>
            คำแนะนำ: หลังประมวลผลโอนปิดบัญชีสิ้นปีเรียบร้อยแล้ว กรุณารันหน้าจอประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลองอีกครั้งก่อนทำการโอนยอดยกมาของปีถัดไป
          </span>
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

        <Glp420PreviewTable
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
            F4: ค้นหาผังบัญชี | F5: รีเฟรช | F10: ประมวลผลปิดบัญชีสิ้นปี | F3: ออก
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
            {processing ? "กำลังประมวลผล..." : "ประมวลผลปิดบัญชีสิ้นปี (F10)"}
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

      <GlAccountLookupModal
        open={lookupTarget !== null}
        onOpenChange={(open) => {
          if (!open) setLookupTarget(null)
        }}
        companyCode={companyCode}
        detailOnly={false}
        onSelect={(item) => {
          if (lookupTarget === "PL") {
            setPlAccount(compactGlAccountCode(item.account_code))
          } else if (lookupTarget === "RETAINED") {
            setRetainedAccount(compactGlAccountCode(item.account_code))
          }
          setSuccessMsg(null)
        }}
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              ยืนยันการโอนปิดบัญชีรายได้และค่าใช้จ่ายสิ้นปี
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 space-y-1">
              <span className="block">
                บริษัท: <strong>{companyCode} — {companyName}</strong>
              </span>
              <span className="block">
                ปีบัญชี: <strong>{year}</strong> (วันที่ปิดบัญชี{" "}
                <strong>{preview?.closing_date_formatted || "-"}</strong>)
              </span>
              <span className="block">
                บัญชีกำไรขาดทุน: <strong className="font-mono">{plAccount}</strong> ·
                บัญชีกำไรสะสม: <strong className="font-mono">{retainedAccount}</strong>
              </span>
              <span className="block font-semibold text-emerald-700 dark:text-emerald-400">
                {preview?.is_profit ? "กำไรสุทธิ" : "ขาดทุนสุทธิ"}ที่จะโอนเข้ากำไรสะสม:{" "}
                {formatCurrency(absNet)} บาท ({(preview?.account_count ?? 0).toLocaleString("en-US")} บัญชี)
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
              {processing ? "กำลังประมวลผล..." : "ยืนยันปิดบัญชีสิ้นปี"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
