"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, Loader2, Play, Printer } from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ServiceOptions, fmtMoney, getCurrentMmYyyy, getTodayCeDmy } from "./service-utils"
import { ServiceProcessPrintModal } from "./ServiceProcessPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

interface Props {
  prog: "mrp110" | "mrp120" | "mrp130" | "mrp140"
  title: string
}

export function ServiceProcessPage({ prog, title }: Props) {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const isDaily = prog === "mrp110"

  const [options, setOptions] = useState<ServiceOptions>({ companies: [], branches: [], banks: [], departments: [] })
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [docDate, setDocDate] = useState(getTodayCeDmy)
  const [monthYear, setMonthYear] = useState(getCurrentMmYyyy)
  const [selectOpt, setSelectOpt] = useState("ALL")
  const [updateGl, setUpdateGl] = useState(true)

  const [loading, setLoading] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [result, setResult] = useState<{
    preview: boolean
    mode_label: string
    total_dr: number
    total_cr: number
    gl_vouchers: any[]
    ar_entries: any[]
    ap_entries: any[]
  } | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const runProcess = useCallback(async (isPreview: boolean) => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const body: Record<string, unknown> = {
        company_code: companyCode,
        branch_code: branchCode === "ALL" ? null : branchCode,
        preview: isPreview,
      }
      if (isDaily) body.doc_date = docDate.trim()
      else body.month_year = monthYear.trim()
      if (prog !== "mrp140") body.select = selectOpt
      if (prog === "mrp130") body.update_gl = updateGl

      const res = await fetch(`${API_BASE}/api/v1/service-center/${prog}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถประมวลผลได้")
      setResult(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setLoading(false)
      setConfirmOpen(false)
    }
  }, [prog, isDaily, companyCode, branchCode, docDate, monthYear, selectOpt, updateGl])

  useEffect(() => {
    runProcess(true)
  }, [runProcess])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else handleExit()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [printOpen, handleExit])

  const companyLabel = options.companies.find((c) => c.code === companyCode)?.name || companyCode
  const periodLabel = isDaily ? `วันที่ ${docDate}` : `ประจำเดือน ${monthYear}`

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900">{title}</h1>
          {result && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${result.preview ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}>
              {result.preview ? `ตรวจสอบก่อนโอน (${result.mode_label})` : `ประมวลผลสำเร็จ (${result.mode_label})`}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2.5 text-xs">
        <div className="flex items-center gap-1">
          <label className="text-[11px] font-semibold text-slate-600">บริษัท:</label>
          <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
            {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <label className="text-[11px] font-semibold text-slate-600">สาขา:</label>
          <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
            <option value="ALL">ทุกสาขา</option>
            {options.branches.filter((b) => !b.company_code || b.company_code === companyCode).map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>
        {isDaily ? (
          <div className="flex items-center gap-1">
            <label className="text-[11px] font-semibold text-slate-600">วันที่เอกสาร:</label>
            <input type="text" value={docDate} onChange={(e) => setDocDate(e.target.value)} className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <label className="text-[11px] font-semibold text-slate-600">ประจำเดือน/ปี:</label>
            <input type="text" value={monthYear} onChange={(e) => setMonthYear(e.target.value)} placeholder="ดด/ปปปป" className="h-7 w-24 px-2 rounded border border-slate-300 font-mono text-xs" />
          </div>
        )}
        {prog !== "mrp140" && (
          <div className="flex items-center gap-1">
            <label className="text-[11px] font-semibold text-slate-600">ประเภทรายการ:</label>
            <select value={selectOpt} onChange={(e) => setSelectOpt(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
              <option value="ALL">ทั้งหมด</option>
              <option value="1">อะไหล่</option>
              <option value="2">บริการ</option>
              {prog === "mrp110" && <option value="3">ตั้งลูกหนี้ขายเชื่อ</option>}
            </select>
          </div>
        )}
        {prog === "mrp130" && (
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={updateGl} onChange={(e) => setUpdateGl(e.target.checked)} />
            <span>ลงบัญชีแยกประเภทด้วย</span>
          </label>
        )}
        <button type="button" disabled={loading} onClick={() => runProcess(true)} className="h-7 px-3 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer">
          <Eye className="w-3.5 h-3.5" />
          <span>ตรวจสอบรายการ</span>
        </button>
      </div>

      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {result && !result.preview && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>ประมวลผลโอนข้อมูลเข้าสู่ระบบบัญชีหลักเรียบร้อยแล้ว</span>
        </div>
      )}

      <div className="flex-1 overflow-auto p-3 space-y-3">
        {loading ? (
          <div className="bg-white border rounded p-10 text-center text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-blue-600" />
            กำลังคำนวณและตรวจสอบข้อมูล...
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b text-xs font-bold flex justify-between">
                <span>รายการใบสำคัญบัญชีแยกประเภท ({result?.gl_vouchers?.length || 0} บรรทัด)</span>
                <span className="font-mono text-slate-600">
                  เดบิต: {fmtMoney(result?.total_dr || 0)} | เครดิต: {fmtMoney(result?.total_cr || 0)}
                </span>
              </div>
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 border-b">
                  <tr>
                    <th className="py-1.5 px-2 text-left">เลขที่ใบสำคัญ</th>
                    <th className="py-1.5 px-2 text-center">วันที่</th>
                    <th className="py-1.5 px-2 text-center">สาขา</th>
                    <th className="py-1.5 px-2 text-left">คำอธิบาย</th>
                    <th className="py-1.5 px-2 text-center">รหัสย่อย</th>
                    <th className="py-1.5 px-2 text-left">รหัสบัญชี</th>
                    <th className="py-1.5 px-2 text-left">ชื่อบัญชี</th>
                    <th className="py-1.5 px-2 text-right">เดบิต</th>
                    <th className="py-1.5 px-2 text-right">เครดิต</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(result?.gl_vouchers || []).length === 0 ? (
                    <tr><td colSpan={9} className="py-6 text-center text-slate-400">ไม่มีรายการโอนบัญชีแยกประเภทในช่วงที่เลือก</td></tr>
                  ) : (result?.gl_vouchers || []).map((g, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-2 font-mono font-semibold text-red-700">{g.doc_no}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{g.doc_date}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{g.branch_code}</td>
                      <td className="py-1.5 px-2">{g.narration}</td>
                      <td className="py-1.5 px-2 text-center font-mono">{g.prefix}</td>
                      <td className="py-1.5 px-2 font-mono">{g.account_code}</td>
                      <td className="py-1.5 px-2">{g.account_name || "-"}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{g.dr_amt ? fmtMoney(g.dr_amt) : "-"}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{g.cr_amt ? fmtMoney(g.cr_amt) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {((result?.ar_entries?.length || 0) > 0 || (result?.ap_entries?.length || 0) > 0) && (
              <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b text-xs font-bold">
                  {prog === "mrp110"
                    ? `รายการตั้งลูกหนี้ขายเชื่อ (${result?.ar_entries?.length || 0} รายการ)`
                    : `รายการตั้งเจ้าหนี้ (${result?.ap_entries?.length || 0} รายการ)`}
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-100 border-b">
                    <tr>
                      <th className="py-1.5 px-2 text-center">งาน</th>
                      <th className="py-1.5 px-2 text-center">สาขา</th>
                      <th className="py-1.5 px-2 text-left">เลขที่เอกสาร</th>
                      <th className="py-1.5 px-2 text-left">รหัสระบบบัญชี</th>
                      <th className="py-1.5 px-2 text-left">ชื่อ</th>
                      <th className="py-1.5 px-2 text-right">ก่อนภาษี</th>
                      <th className="py-1.5 px-2 text-right">ภาษี</th>
                      <th className="py-1.5 px-2 text-right">รวมสุทธิ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(prog === "mrp110" ? result?.ar_entries || [] : result?.ap_entries || []).map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center">{it.section}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{it.branch_code}</td>
                        <td className="py-1.5 px-2 font-mono">{it.doc_no}</td>
                        <td className="py-1.5 px-2 font-mono text-blue-700">{it.obss_cust || it.obss_vendor || "-"}</td>
                        <td className="py-1.5 px-2">{it.cust_name || it.vendor_name}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(it.before_vat)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(it.vat_amt)}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold">{fmtMoney(it.total_amt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
        <span className="text-[11px] text-slate-500">ตรวจสอบรายการก่อนกดยืนยันประมวลผลโอนข้อมูลเข้าสู่ระบบบัญชีหลัก</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={!result || (result.gl_vouchers?.length || 0) === 0} onClick={() => setPrintOpen(true)} className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์ใบสำคัญ</span>
          </button>
          <button type="button" disabled={loading} onClick={() => setConfirmOpen(true)} className="h-8 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
            <Play className="w-3.5 h-3.5" />
            <span>ประมวลผลโอนบัญชี</span>
          </button>
          <button type="button" onClick={handleExit} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 font-bold text-sm text-amber-900">
              ยืนยันการประมวลผลโอนข้อมูล
            </div>
            <div className="p-4 text-slate-700 space-y-1">
              <p>ต้องการประมวลผล <strong>{title}</strong> ({periodLabel}) และบันทึกลงระบบบัญชีจริงใช่หรือไม่?</p>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold cursor-pointer">ยกเลิก</button>
              <button type="button" disabled={loading} onClick={() => runProcess(false)} className="h-7 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">ยืนยันประมวลผล</button>
            </div>
          </div>
        </div>
      )}

      <ServiceProcessPrintModal
        open={printOpen} title={title} companyLabel={`${companyCode} — ${companyLabel}`}
        periodLabel={periodLabel} modeLabel={result?.mode_label || "ปกติ"}
        glVouchers={result?.gl_vouchers || []} onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
