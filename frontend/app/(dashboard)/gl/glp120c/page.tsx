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
  AlertTriangle,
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
import { Glp120PreviewResponse, Glp120RuleRow } from "./types"
import { Glp120PreviewTable } from "./Glp120PreviewTable"

const PAGE_SIZE = 10
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"))
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glp120cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [years, setYears] = useState<string[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [month, setMonth] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"))
  const [year, setYear] = useState(() => String(new Date().getFullYear()).slice(-2))
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [preview, setPreview] = useState<Glp120PreviewResponse | null>(null)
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

  const monthYear = `${month}/${year}`

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        month_year: monthYear,
      })
      const res = await fetch(`${GL_API_BASE}/glp120c/preview?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถตรวจสอบข้อมูลสินค้าคงเหลือปลายงวดได้"))
      }
      const rawRules: Glp120RuleRow[] = Array.isArray(json.rules) ? json.rules : []
      const stSum = json.stock_summary || {}
      setPreview({
        company_code: String(json.company_code || companyCode),
        month_year: String(json.month_year || monthYear),
        has_stock_data: Boolean(json.has_stock_data),
        stock_row_count: Number(stSum.total_rows ?? json.stock_row_count ?? 0),
        total_stock_amount: Number(stSum.total_amount ?? json.total_stock_amount ?? 0),
        rule_count: Number(json.rules_count ?? json.rule_count ?? rawRules.length),
        warning_message: json.warning_message || undefined,
        rules: rawRules,
      })
    } catch (err) {
      setErrorMsg(extractApiError(err, "ไม่สามารถตรวจสอบข้อมูลสินค้าคงเหลือปลายงวดได้"))
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }, [companyCode, monthYear])

  useEffect(() => {
    fetchPreview()
  }, [fetchPreview])

  const handleExecute = useCallback(async () => {
    if (processing || !preview?.has_stock_data) return
    setProcessing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`${GL_API_BASE}/glp120c/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          month_year: monthYear,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถประมวลผลข้อมูลสินค้าคงเหลือปลายงวดได้"))
      }
      setConfirmOpen(false)
      setSuccessMsg(json.message || "ประมวลผลข้อมูลสินค้าคงเหลือปลายงวดเรียบร้อยแล้ว")
      await fetchPreview()
    } catch (err) {
      setConfirmOpen(false)
      setErrorMsg(extractApiError(err, "ไม่สามารถประมวลผลข้อมูลสินค้าคงเหลือปลายงวดได้"))
    } finally {
      setProcessing(false)
    }
  }, [processing, preview?.has_stock_data, companyCode, monthYear, fetchPreview])

  const filteredRules = useMemo(() => {
    const list = preview?.rules || []
    if (!search.trim()) return list
    const q = search.trim().toLowerCase()
    return list.filter(
      (r) =>
        (r.item_type || "").toLowerCase().includes(q) ||
        (r.from_item || "").toLowerCase().includes(q) ||
        (r.to_item || "").toLowerCase().includes(q) ||
        (r.account1_code || "").toLowerCase().includes(q) ||
        (r.account1_name || "").toLowerCase().includes(q) ||
        (r.account2_code || "").toLowerCase().includes(q) ||
        (r.account2_name || "").toLowerCase().includes(q)
    )
  }, [preview, search])

  const totalPages = Math.max(1, Math.ceil(filteredRules.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRules = useMemo(
    () => filteredRules.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRules, safePage]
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
      } else if (e.key === "F10" && !processing && preview?.has_stock_data) {
        e.preventDefault()
        setConfirmOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmOpen, processing, preview?.has_stock_data, router, fetchPreview])

  const companyName = companies.find((c) => c.code === companyCode)?.name || companyCode

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2">
        <h1 className="text-sm font-bold text-foreground">
          ประมวลข้อมูลสินค้าคงเหลือปลายงวดไปงบทดลอง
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

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className={LBL}>เดือน/ปี</label>
              <select
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value)
                  setPage(1)
                  setSuccessMsg(null)
                }}
                className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-input bg-background font-mono font-bold"
              >
                {MONTH_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    เดือน {m}
                  </option>
                ))}
              </select>
              <span className="text-muted-foreground font-mono">/</span>
              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value)
                  setPage(1)
                  setSuccessMsg(null)
                }}
                className="h-7 w-20 px-2 text-xs rounded border border-input bg-background font-mono font-bold shrink-0"
              >
                {(years.length > 0 ? years : [year]).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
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
                  placeholder="ค้นหาประเภท, รหัสสินค้า, รหัสบัญชี..."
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
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold">
              เงื่อนไขผูกผังบัญชีสินค้าคงเหลือ: {(preview?.rule_count ?? 0).toLocaleString("en-US")} รายการ
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold">
              รายการยอดคงเหลือปลายงวด: {(preview?.stock_row_count ?? 0).toLocaleString("en-US")} รายการ (มูลค่ารวม{" "}
              {formatCurrency(preview?.total_stock_amount || 0)} บาท)
            </span>
          </div>
        </div>

        {!loading && preview && !preview.has_stock_data && (
          <div className="shrink-0 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {preview.warning_message ||
                `ยังไม่มีข้อมูลสรุปยอดสินค้าคงเหลือปลายงวดประจำเดือน ${monthYear} จึงยังไม่สามารถประมวลผลไปงบทดลองได้`}
            </span>
          </div>
        )}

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

        <Glp120PreviewTable
          rows={pagedRules}
          totalFiltered={filteredRules.length}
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
            F5: รีเฟรช | F10: ประมวลผลสินค้าคงเหลือ | F3: ออก
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={processing || !preview?.has_stock_data}
            onClick={() => setConfirmOpen(true)}
            className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Play className="h-3.5 w-3.5 mr-1.5" />
            {processing ? "กำลังประมวลผล..." : "ประมวลผลสินค้าคงเหลือ (F10)"}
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
              ยืนยันการประมวลผลสินค้าคงเหลือปลายงวดไปงบทดลอง
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 space-y-1">
              <span className="block">
                บริษัท: <strong>{companyCode} — {companyName}</strong>
              </span>
              <span className="block">
                ประจำเดือน/ปี: <strong>{monthYear}</strong>
              </span>
              <span className="block">
                มูลค่าสินค้าคงเหลือรวม:{" "}
                <strong>{formatCurrency(preview?.total_stock_amount || 0)} บาท</strong>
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
              {processing ? "กำลังประมวลผล..." : "ยืนยันประมวลผล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
