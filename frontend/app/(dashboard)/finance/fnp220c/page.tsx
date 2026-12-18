"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Copy, CheckCircle2, RefreshCw, LogOut, AlertCircle } from "lucide-react"
import { FnConfirmModal } from "../components/FnConfirmModal"

interface CompanyItem {
  code: string
  name: string
}

interface CopyResult {
  year: number
  period: number
  company_code: string
  company_name: string
  copied_count: number
  message: string
}

export default function FNP220CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [companyCode, setCompanyCode] = useState("")
  const [year, setYear] = useState("26")
  const [period, setPeriod] = useState(1)
  const [loading, setLoading] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [result, setResult] = useState<CopyResult | null>(null)

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const res = await fetch("/api/v1/finance/companies")
        if (res.ok) {
          const list = await res.json()
          if (Array.isArray(list)) setCompanies(list)
        }
      } catch {
        // ignore
      }
    }
    loadCompanies()
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, confirmOpen])

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault()
    const yrNum = parseInt(year, 10)
    if (isNaN(yrNum) || yrNum < 0 || yrNum > 99) {
      setErrorMsg("กรุณาระบุปีบัญชี 2 หลักให้ถูกต้อง (เช่น 26)")
      return
    }
    setErrorMsg(null)
    setConfirmOpen(true)
  }

  const handleCopy = async () => {
    setLoading(true)
    setErrorMsg(null)
    setResult(null)
    try {
      const yrNum = parseInt(year, 10)
      const params = new URLSearchParams({
        year: String(yrNum),
        period: String(period),
      })
      if (companyCode) params.set("company_code", companyCode)
      const res = await fetch(`/api/v1/finance/working-paper/copy?${params.toString()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: yrNum,
          period,
          company_code: companyCode || null,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถคัดลอกงบทดลองเข้ากระดาษทำการได้")
      setResult(json)
      setConfirmOpen(false)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการคัดลอกข้อมูล")
      setConfirmOpen(false)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
          คัดลอกงบทดลองจริงไปยังกระดาษทำการ
        </h1>
        <p className="text-[11px] text-slate-500 mt-0.5">
          คัดลอกยอดคงเหลือประจำปีและยอดยกมาจากบัญชีแยกประเภทเข้าสู่แฟ้มกระดาษทำการ
        </p>
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-6">
        <div className="max-w-2xl mx-auto space-y-4">
          <Card className="border-slate-200 shadow-sm bg-white dark:bg-slate-900">
            <CardHeader className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 py-3 px-4">
              <CardTitle className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Copy className="h-4 w-4 text-rose-600" />
                <span>กำหนดเงื่อนไขการคัดลอกข้อมูลงบทดลอง</span>
              </CardTitle>
              <CardDescription className="text-[11px] text-slate-500">
                ระบุปีบัญชี งวดบัญชี และบริษัท (เลือกทั้งหมดเพื่อคัดลอกทุกบริษัทพร้อมกัน)
              </CardDescription>
            </CardHeader>

            <CardContent className="p-4">
              <form onSubmit={handleOpenConfirm} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      ปีบัญชี (2 หลัก)
                    </label>
                    <Input
                      value={year}
                      onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 2))}
                      maxLength={2}
                      placeholder="26"
                      className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center"
                    />
                  </div>

                  <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                      งวดบัญชี (01-12)
                    </label>
                    <select
                      value={period}
                      onChange={(e) => setPeriod(Number(e.target.value))}
                      className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-mono font-semibold"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          {String(m).padStart(2, "0")} — งวดที่ {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                      บริษัท
                    </label>
                    <select
                      value={companyCode}
                      onChange={(e) => setCompanyCode(e.target.value)}
                      className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-medium"
                    >
                      <option value="">ทั้งหมด (คัดลอกทุกบริษัท)</option>
                      {companies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {result && (
                  <div className="space-y-2 pt-1">
                    <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{result.message}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="border border-slate-200 rounded p-2.5 bg-slate-50/70">
                        <div className="text-[10px] text-slate-500">ขอบเขตบริษัท</div>
                        <div className="font-semibold text-slate-900 mt-0.5 truncate">{result.company_name}</div>
                      </div>
                      <div className="border border-slate-200 rounded p-2.5 bg-slate-50/70">
                        <div className="text-[10px] text-slate-500">ปี / งวดบัญชี</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {String(result.year).padStart(2, "0")} / {String(result.period).padStart(2, "0")}
                        </div>
                      </div>
                      <div className="border border-slate-200 rounded p-2.5 bg-slate-50/70">
                        <div className="text-[10px] text-slate-500">จำนวนรายการที่คัดลอก</div>
                        <div className="font-mono font-bold text-emerald-700 mt-0.5">
                          {result.copied_count.toLocaleString()} รายการ
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    disabled={loading}
                    className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
                  >
                    {loading ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                    เริ่มการคัดลอกงบทดลองเข้ากระดาษทำการ
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <span className="text-[11px] text-slate-500">
          ขั้นตอนที่ 2: คัดลอกงบทดลองจริงสู่กระดาษทำการ
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>

      <FnConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="ยืนยันการคัดลอกงบทดลองเข้ากระดาษทำการ"
        description={`ระบบจะล้างข้อมูลกระดาษทำการเดิม${companyCode ? ` ของบริษัท ${companyCode}` : " (ทุกบริษัท)"} และคัดลอกยอดงบทดลองปี ${year.padStart(2, "0")} งวดที่ ${String(period).padStart(2, "0")} ใหม่ทั้งหมด ยืนยันหรือไม่?`}
        confirmLabel="ยืนยันคัดลอก"
        variant="primary"
        loading={loading}
        onConfirm={handleCopy}
      />
    </div>
  )
}
