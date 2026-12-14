"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, CheckCircle2, Download, RefreshCw, Upload, ArrowRight } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse } from "../_shared/kb-utils"
import { getKickbackApiBase } from "@/lib/system-visibility"

interface SummaryRow {
  year_yy: number
  period_mm: number
  branch_code: string
  doc_code: string
  doc_label: string
  app_flag: string
  row_count: number
  total_amount: number
  missing_vehicle_count: number
  w01_branch_mismatch_count: number
}

interface SummaryResp {
  summary: {
    pending_count: number
    pending_amount: number
    processed_count: number
    processed_amount: number
    missing_vehicle_total: number
    w01_mismatch_total: number
  }
  items: SummaryRow[]
}

export default function Kbp110Page() {
  const router = useRouter()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [yearYy, setYearYy] = useState("")
  const [periodMm, setPeriodMm] = useState("")
  const [data, setData] = useState<SummaryResp | null>(null)
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode })
      if (yearYy) qs.set("year", yearYy)
      if (periodMm) qs.set("period", periodMm)
      const res = await kbFetch<SummaryResp>(`/kbp110/summary?${qs.toString()}`)
      setData(res)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถโหลดสรุปข้อมูลได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, yearYy, periodMm])

  useEffect(() => {
    kbFetch<KbOptionsResponse>("/options").then(setOpts).catch(() => null)
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/kickback")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])

  const handleImport = async () => {
    if (!file) {
      setErrorMsg("กรุณาเลือกไฟล์ CSV หรือ Excel ก่อนกดโอนข้อมูล")
      return
    }
    setUploading(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const buf = await file.arrayBuffer()
      const bytes = new Uint8Array(buf)
      let bin = ""
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
      const contentBase64 = btoa(bin)
      const res = await kbFetch<any>("/kbp110/import", {
        method: "POST",
        body: JSON.stringify({
          filename: file.name,
          content_base64: contentBase64,
          company_code: companyCode,
          year: yearYy ? Number(yearYy) : null,
          period: periodMm ? Number(periodMm) : null,
        }),
      })
      setSuccessMsg(
        `โอนเข้าสำเร็จ: เพิ่มใหม่ ${res.inserted} รายการ, ปรับปรุง ${res.updated} รายการ, ข้ามที่ประมวลผลแล้ว ${res.skipped_locked} รายการ, จับคู่รถ ${res.enriched_vehicle_count} รายการ`
      )
      setFile(null)
      loadSummary()
    } catch (e: any) {
      setErrorMsg(e.message || "เกิดข้อผิดพลาดในการนำเข้าไฟล์")
    } finally {
      setUploading(false)
    }
  }

  const handleSync = async () => {
    setSyncing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await kbFetch<any>("/kbp110/sync", {
        method: "POST",
        body: JSON.stringify({
          company_code: companyCode,
          year: yearYy ? Number(yearYy) : null,
          period: periodMm ? Number(periodMm) : null,
        }),
      })
      setSuccessMsg(
        `จับคู่เลขตัวถัง/เลขเครื่อง ${res.enriched_vehicle_count} รายการ และจัดสาขาปลวกแดง ${res.normalized_branch_count} รายการ`
      )
      loadSummary()
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถปรับปรุงข้อมูลได้")
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-bold text-slate-900">โอนข้อมูลระบบเงินจ่ายคืนเข้าระบบ</h1>
          <Link href="/kickback/kbm110" className="text-xs font-semibold text-amber-700 hover:underline flex items-center gap-1">
            ไปหน้าบันทึก/แก้ไขข้อมูลการโอน <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">บริษัท</span>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              {(opts?.companies || [{ code: "99", name_th: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name_th}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ปี (2 หลัก)</span>
            <Input value={yearYy} onChange={(e) => setYearYy(e.target.value)} placeholder="ทั้งหมด" maxLength={2} className="h-7 w-16 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">งวดเดือน</span>
            <Input value={periodMm} onChange={(e) => setPeriodMm(e.target.value)} placeholder="1–12" maxLength={2} className="h-7 w-14 text-xs text-center font-mono" />
          </div>
          <Button size="sm" variant="outline" onClick={loadSummary} disabled={loading} className="h-7 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100 text-xs">
          <Input
            type="file"
            accept=".csv,.xlsx,.xlsm"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="h-7 w-72 text-xs file:text-xs file:font-semibold"
          />
          <Button size="sm" onClick={handleImport} disabled={uploading} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
            <Upload className="w-3.5 h-3.5 mr-1" />
            {uploading ? "กำลังโอนเข้า..." : "นำเข้าไฟล์เงินจ่ายคืน"}
          </Button>
          <Button size="sm" onClick={handleSync} disabled={syncing} className="h-7 text-xs bg-slate-900 text-white">
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${syncing ? "animate-spin" : ""}`} />
            จับคู่เลขตัวถังและปรับสาขาอัตโนมัติ
          </Button>
          <a
            href={`${getKickbackApiBase()}/kickback/kbp110/template`}
            className="h-7 px-2.5 border rounded inline-flex items-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5 mr-1" />
            ดาวน์โหลดแม่แบบ CSV
          </a>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border rounded p-3">
            <p className="text-[11px] text-slate-500">รอประมวลผลตั้งลูกหนี้/บัญชี</p>
            <p className="text-base font-bold font-mono text-amber-700 mt-0.5">{data?.summary.pending_count || 0} รายการ</p>
            <p className="text-xs font-mono text-slate-600">{fmtMoney(data?.summary.pending_amount)} บาท</p>
          </div>
          <div className="bg-white border rounded p-3">
            <p className="text-[11px] text-slate-500">ประมวลผลแล้ว</p>
            <p className="text-base font-bold font-mono text-emerald-700 mt-0.5">{data?.summary.processed_count || 0} รายการ</p>
            <p className="text-xs font-mono text-slate-600">{fmtMoney(data?.summary.processed_amount)} บาท</p>
          </div>
          <div className="bg-white border rounded p-3">
            <p className="text-[11px] text-slate-500">รายการที่ยังขาดเลขตัวถัง/เครื่อง</p>
            <p className="text-base font-bold font-mono text-rose-600 mt-0.5">{data?.summary.missing_vehicle_total || 0} รายการ</p>
          </div>
          <div className="bg-white border rounded p-3">
            <p className="text-[11px] text-slate-500">รอจัดสาขาคลังปลวกแดง</p>
            <p className="text-base font-bold font-mono text-slate-700 mt-0.5">{data?.summary.w01_mismatch_total || 0} รายการ</p>
          </div>
        </div>

        <div className="bg-white border rounded-md shadow-xs overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 border-b text-slate-700 font-bold">
              <tr>
                <th className="text-center px-2.5 py-2">งวด (ดด/ปป)</th>
                <th className="text-center px-2.5 py-2">สาขา</th>
                <th className="text-left px-2.5 py-2">ประเภทเงินจ่ายคืน</th>
                <th className="text-center px-2.5 py-2">สถานะ</th>
                <th className="text-right px-2.5 py-2">จำนวนรายการ</th>
                <th className="text-right px-2.5 py-2">ยอดเงินรวม (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {!data || data.items.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8 text-slate-400">ไม่พบข้อมูลในระบบ</td></tr>
              ) : (
                data.items.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="px-2.5 py-1.5 text-center font-mono">{String(r.period_mm).padStart(2, "0")}/{String(r.year_yy).padStart(2, "0")}</td>
                    <td className="px-2.5 py-1.5 text-center font-mono">{r.branch_code}</td>
                    <td className="px-2.5 py-1.5">{r.doc_label}</td>
                    <td className="px-2.5 py-1.5 text-center">
                      <Badge variant="outline" className={r.app_flag === "Y" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
                        {r.app_flag === "Y" ? "ประมวลผลแล้ว" : "รอประมวลผล"}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono">{r.row_count}</td>
                    <td className="px-2.5 py-1.5 text-right font-mono font-semibold">{fmtMoney(r.total_amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 flex items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
