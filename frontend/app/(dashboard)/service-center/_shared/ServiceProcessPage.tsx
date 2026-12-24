"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, Eye, Loader2, Lock, Play, Printer,
} from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  ServiceOptions, fmtMoney, getCurrentMmYyyy, getTodayCeDmy, isValidDmy,
} from "./service-utils"
import {
  ProcessApEntry, ProcessArEntry, ProcessGlLine, ServiceProcessPrintModal,
} from "./ServiceProcessPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

interface ProcessResult {
  preview: boolean
  mode_label: string
  org_name?: string
  doc_code?: string
  doc_code_name?: string
  period_from?: string
  period_to?: string
  is_balanced?: boolean
  unmapped_count?: number
  already_posted_count?: number
  locked_branches?: string[]
  unmapped_vendors?: string[]
  total_dr: number
  total_cr: number
  total_ar?: number
  total_ap?: number
  gl_vouchers: ProcessGlLine[]
  ar_entries: ProcessArEntry[]
  ap_entries: ProcessApEntry[]
}

interface Props {
  prog: "mrp110" | "mrp120" | "mrp130" | "mrp140"
  title: string
}

function isValidMmYyyy(raw: string): boolean {
  const t = (raw || "").trim()
  const m = /^(\d{2})\/(\d{2}|\d{4})$/.exec(t)
  if (m) {
    const mo = Number(m[1])
    return mo >= 1 && mo <= 12
  }
  const d = t.replace(/\D/g, "")
  if (d.length === 4 || d.length === 6) {
    const mo = Number(d.slice(0, 2))
    return mo >= 1 && mo <= 12
  }
  return false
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
  const [selectOpt, setSelectOpt] = useState("1")
  const [reportType, setReportType] = useState("1")
  const [updateGl, setUpdateGl] = useState(false)

  const [loading, setLoading] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [dateInvalid, setDateInvalid] = useState(false)
  const [result, setResult] = useState<ProcessResult | null>(null)

  const mountedRef = useRef(false)
  const docDateRef = useRef(docDate)
  const monthYearRef = useRef(monthYear)
  docDateRef.current = docDate
  monthYearRef.current = monthYear

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/service-center/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const runProcess = useCallback(async (
    isPreview: boolean,
    overrides?: {
      companyCode?: string
      branchCode?: string
      selectOpt?: string
      reportType?: string
      updateGl?: boolean
      docDate?: string
      monthYear?: string
    },
  ) => {
    const cmp = overrides?.companyCode ?? companyCode
    const brn = overrides?.branchCode ?? branchCode
    const sel = overrides?.selectOpt ?? selectOpt
    const rpt = overrides?.reportType ?? reportType
    const ugl = overrides?.updateGl ?? updateGl
    const dtVal = (overrides?.docDate ?? docDateRef.current).trim()
    const myVal = (overrides?.monthYear ?? monthYearRef.current).trim()

    if (isDaily) {
      if (!isValidDmy(dtVal)) {
        setDateInvalid(true)
        setErrorMsg("กรุณาระบุวันที่เอกสารให้ถูกต้อง (วว/ดด/ปป)")
        setConfirmOpen(false)
        return
      }
    } else if (!isValidMmYyyy(myVal)) {
      setDateInvalid(true)
      setErrorMsg("กรุณาระบุเดือน/ปีให้ถูกต้อง (เช่น 01/2026 หรือ 01/69)")
      setConfirmOpen(false)
      return
    }

    setDateInvalid(false)
    setLoading(true)
    setErrorMsg(null)
    try {
      const body: Record<string, unknown> = {
        company_code: cmp,
        branch_code: brn === "ALL" ? null : brn,
        report_type: rpt,
        preview: isPreview,
      }
      if (isDaily) body.doc_date = dtVal
      else body.month_year = myVal
      if (prog !== "mrp140") body.select = sel
      if (prog === "mrp130") body.update_gl = ugl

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
  }, [prog, isDaily, companyCode, branchCode, selectOpt, reportType, updateGl])

  // Initial mount only — never re-fire on every keystroke in date/monthYear
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      runProcess(true)
    }
  }, [runProcess])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "Escape") {
        if (confirmOpen) {
          e.preventDefault()
          setConfirmOpen(false)
        } else if (printOpen) {
          e.preventDefault()
          setPrintOpen(false)
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExit()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [confirmOpen, printOpen, handleExit])


  const companyLabel = options.companies.find((c) => c.code === companyCode)?.name || companyCode
  const periodLabel = isDaily ? `วันที่ ${docDate}` : `ประจำเดือน ${monthYear}`
  const hasPrintableData = Boolean(
    result && (
      (result.gl_vouchers?.length || 0) > 0 ||
      (result.ar_entries?.length || 0) > 0 ||
      (result.ap_entries?.length || 0) > 0
    )
  )
  const arEntries = result?.ar_entries || []
  const apEntries = result?.ap_entries || []
  const sumBef = (prog === "mrp110" ? arEntries : apEntries).reduce((s, x) => s + (x.before_vat || 0), 0)
  const sumVat = (prog === "mrp110" ? arEntries : apEntries).reduce((s, x) => s + (x.vat_amt || 0), 0)
  const sumTot = (prog === "mrp110" ? arEntries : apEntries).reduce((s, x) => s + (x.total_amt || 0), 0)
  const isImbalanced = result?.is_balanced === false
  const invalidCls = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700 dark:!bg-rose-950/50 dark:!border-rose-700 dark:text-rose-200"

  const onInputEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      runProcess(true)
    }
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h1>
          {result && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
              result.preview
                ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
            }`}>
              {result.preview ? `ตรวจสอบก่อนโอน (${result.mode_label})` : `ประมวลผลสำเร็จ (${result.mode_label})`}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => {
                const val = e.target.value
                setCompanyCode(val)
                setBranchCode("ALL")
                runProcess(true, { companyCode: val, branchCode: "ALL" })
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
            >
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => {
                const val = e.target.value
                setBranchCode(val)
                runProcess(true, { branchCode: val })
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
            >
              <option value="ALL">ทุกสาขา</option>
              {options.branches.filter((b) => !b.company_code || b.company_code === companyCode).map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>

          {isDaily ? (
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่เอกสาร</label>
              <AS400DatePicker
                value={docDate}
                onChange={(v) => { setDocDate(v); if (dateInvalid) setDateInvalid(false) }}
                onKeyDown={onInputEnter}
                maxLength={10}
                className="flex-1 min-w-0"
                inputClassName={`h-7 w-full text-xs font-mono ${dateInvalid ? invalidCls : ""}`}
              />
            </div>
          ) : (
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประจำเดือน/ปี</label>
              <input
                type="text"
                value={monthYear}
                maxLength={7}
                onFocus={(e) => e.target.select()}
                onChange={(e) => { setMonthYear(e.target.value); if (dateInvalid) setDateInvalid(false) }}
                onKeyDown={onInputEnter}
                className={`h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-xs ${dateInvalid ? invalidCls : ""}`}
              />
            </div>
          )}

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทรายงาน</label>
            <select
              value={reportType}
              onChange={(e) => {
                const val = e.target.value
                setReportType(val)
                runProcess(true, { reportType: val })
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
            >
              <option value="1">1 — ภาษาไทย</option>
              <option value="2">2 — ภาษาอังกฤษ</option>
              <option value="3">3 — ทั้งสองภาษา</option>
            </select>
          </div>

          {prog !== "mrp140" && (
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทรายการ</label>
              <select
                value={selectOpt}
                onChange={(e) => {
                  const val = e.target.value
                  setSelectOpt(val)
                  runProcess(true, { selectOpt: val })
                }}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
              >
                <option value="1">อะไหล่</option>
                <option value="2">บริการ</option>
                {prog === "mrp110" && <option value="3">ตั้งลูกหนี้ขายเชื่อ</option>}
                <option value="ALL">ทั้งหมด</option>
              </select>
            </div>
          )}

          {prog === "mrp130" && (
            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-bold text-rose-600 dark:text-rose-400 shrink-0 whitespace-nowrap">ลงบัญชีแยกประเภท</label>
              <select
                value={updateGl ? "Y" : "N"}
                onChange={(e) => {
                  const next = e.target.value === "Y"
                  setUpdateGl(next)
                  runProcess(true, { updateGl: next })
                }}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-rose-400 dark:border-rose-700 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold text-xs"
              >
                <option value="N">ไม่ลงบัญชีแยกประเภท (N)</option>
                <option value="Y">ลงบัญชีแยกประเภทด้วย (Y)</option>
              </select>
            </div>
          )}

          <div className={`${prog === "mrp140" ? "md:col-span-12" : prog === "mrp130" ? "md:col-span-3" : "md:col-span-8"} flex items-center justify-end`}>
            <button
              type="button"
              disabled={loading}
              onClick={() => runProcess(true)}
              className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>ตรวจสอบรายการ</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {isImbalanced && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>ยอดเดบิต ({fmtMoney(result?.total_dr || 0)}) ไม่เท่ากับยอดเครดิต ({fmtMoney(result?.total_cr || 0)}) กรุณาตรวจสอบข้อมูลต้นทางก่อนบันทึก</span>
        </div>
      )}
      {(result?.locked_branches?.length || 0) > 0 && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>สาขา {result!.locked_branches!.join(", ")} มีการตัดจ่ายหรือตั้งเบิกเจ้าหนี้งวดนี้แล้ว ระบบจะข้ามการแก้ไขเจ้าหนี้ของสาขาดังกล่าว</span>
        </div>
      )}
      {((result?.unmapped_vendors?.length || 0) > 0 || (result?.unmapped_count || 0) > 0) && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            {(result?.unmapped_vendors?.length || 0) > 0
              ? `พบรหัสผู้ขายที่ยังไม่จับคู่ (${result!.unmapped_vendors!.join(", ")}) ระบบจะไม่บันทึกเจ้าหนี้สำหรับรายการที่ยังไม่จับคู่`
              : `พบรหัสลูกค้าที่ยังไม่จับคู่จำนวน ${result?.unmapped_count || 0} รายการ กรุณาจับคู่รหัสลูกค้าก่อนโอนบัญชี`}
          </span>
        </div>
      )}
      {result && !result.preview && (
        <div className="shrink-0 mx-4 mt-2 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>ประมวลผลโอนข้อมูลเข้าสู่ระบบบัญชีหลักเรียบร้อยแล้ว</span>
        </div>
      )}


      <div className="flex-1 overflow-auto p-3 space-y-3">
        {loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-blue-600" />
            กำลังคำนวณและตรวจสอบข้อมูล...
          </div>
        ) : (
          <>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex justify-between">
                <span>รายการใบสำคัญบัญชีแยกประเภท ({result?.gl_vouchers?.length || 0} บรรทัด)</span>
                <span className={`font-mono ${isImbalanced ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-300"}`}>
                  เดบิต: {fmtMoney(result?.total_dr || 0)} | เครดิต: {fmtMoney(result?.total_cr || 0)}
                </span>
              </div>
              <div className="overflow-auto max-h-[42vh]">
                <table className="w-full text-xs border-collapse text-slate-900 dark:text-slate-100">
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-1.5 px-2 text-left">เลขที่เอกสาร</th>
                      <th className="py-1.5 px-2 text-center">วันที่</th>
                      <th className="py-1.5 px-2 text-center">สาขา</th>
                      <th className="py-1.5 px-2 text-left">คำอธิบาย</th>
                      <th className="py-1.5 px-2 text-center">ลำดับ</th>
                      <th className="py-1.5 px-2 text-center">รหัสย่อย</th>
                      <th className="py-1.5 px-2 text-left">รหัสบัญชี</th>
                      <th className="py-1.5 px-2 text-left">ชื่อบัญชี</th>
                      <th className="py-1.5 px-2 text-left">รหัสคู่ค้า / อ้างอิง</th>
                      <th className="py-1.5 px-2 text-right">เดบิต</th>
                      <th className="py-1.5 px-2 text-right">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(result?.gl_vouchers || []).length === 0 ? (
                      <tr><td colSpan={11} className="py-6 text-center text-slate-400 dark:text-slate-500">ไม่มีรายการโอนบัญชีแยกประเภทในช่วงที่เลือก</td></tr>
                    ) : (result?.gl_vouchers || []).map((g, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="py-1.5 px-2 font-mono font-semibold text-amber-700 dark:text-amber-300">{g.doc_no}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{g.doc_date}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{g.branch_code}</td>
                        <td className="py-1.5 px-2">{g.narration}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{g.seq}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{g.prefix_display || g.prefix}</td>
                        <td className="py-1.5 px-2 font-mono">{g.account_code}</td>
                        <td className="py-1.5 px-2">{g.account_name || "-"}</td>
                        <td className="py-1.5 px-2 font-mono text-slate-600 dark:text-slate-400">{g.ref_code || "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{g.dr_amt ? fmtMoney(g.dr_amt) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{g.cr_amt ? fmtMoney(g.cr_amt) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {prog === "mrp110" && arEntries.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex justify-between">
                  <span>รายการตั้งลูกหนี้ขายเชื่อ ({arEntries.length} รายการ)</span>
                  <span className="font-mono text-slate-600 dark:text-slate-300">รวมสุทธิ: {fmtMoney(sumTot)}</span>
                </div>
                <div className="overflow-auto max-h-[38vh]">
                  <table className="w-full text-xs border-collapse text-slate-900 dark:text-slate-100">
                    <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-1.5 px-2 text-center">งาน</th>
                        <th className="py-1.5 px-2 text-center">สาขา</th>
                        <th className="py-1.5 px-2 text-left">เลขที่เอกสาร</th>
                        <th className="py-1.5 px-2 text-center">วันที่</th>
                        <th className="py-1.5 px-2 text-left">รหัสลูกค้าเดิม</th>
                        <th className="py-1.5 px-2 text-left">รหัสลูกค้า</th>
                        <th className="py-1.5 px-2 text-left">ชื่อลูกค้า</th>
                        <th className="py-1.5 px-2 text-left">ใบกำกับอ้างอิง</th>
                        <th className="py-1.5 px-2 text-center">สถานะ</th>
                        <th className="py-1.5 px-2 text-right">ก่อนภาษี</th>
                        <th className="py-1.5 px-2 text-right">ภาษี</th>
                        <th className="py-1.5 px-2 text-right">รวมสุทธิ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {arEntries.map((it, idx) => (
                        <tr key={idx} className={it.is_unmapped ? "bg-amber-50/60 dark:bg-amber-950/20" : "hover:bg-slate-50/70 dark:hover:bg-slate-800/50"}>
                          <td className="py-1.5 px-2 text-center">{it.section}</td>
                          <td className="py-1.5 px-2 text-center font-mono">{it.branch_code}</td>
                          <td className="py-1.5 px-2 font-mono">{it.doc_no}</td>
                          <td className="py-1.5 px-2 text-center font-mono">{it.doc_date}</td>
                          <td className="py-1.5 px-2 font-mono text-slate-600 dark:text-slate-400">{it.mirai_cust || "-"}</td>
                          <td className="py-1.5 px-2 font-mono text-blue-700 dark:text-blue-400">{it.obss_cust || "ยังไม่จับคู่"}</td>
                          <td className="py-1.5 px-2">{it.cust_name}</td>
                          <td className="py-1.5 px-2 font-mono">{it.ref_inv || "-"}</td>
                          <td className="py-1.5 px-2 text-center">
                            {it.already_posted
                              ? <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">โอนแล้ว</span>
                              : it.is_unmapped
                                ? <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">ยังไม่จับคู่</span>
                                : <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">รายการใหม่</span>}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(it.before_vat)}</td>
                          <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(it.vat_amt)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-semibold">{fmtMoney(it.total_amt)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-600 font-bold">
                      <tr>
                        <td colSpan={9} className="py-1.5 px-2 text-right">รวมทั้งสิ้น ({arEntries.length} รายการ)</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(sumBef)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(sumVat)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(sumTot)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {prog === "mrp130" && apEntries.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex justify-between">
                  <span>รายการตั้งเจ้าหนี้ ({apEntries.length} รายการ)</span>
                  <span className="font-mono text-slate-600 dark:text-slate-300">รวมสุทธิ: {fmtMoney(sumTot)}</span>
                </div>
                <div className="overflow-auto max-h-[38vh]">
                  <table className="w-full text-xs border-collapse text-slate-900 dark:text-slate-100">
                    <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-1.5 px-2 text-center">งาน</th>
                        <th className="py-1.5 px-2 text-center">สาขา</th>
                        <th className="py-1.5 px-2 text-left">เลขที่เอกสาร</th>
                        <th className="py-1.5 px-2 text-center">วันที่ใบกำกับ</th>
                        <th className="py-1.5 px-2 text-left">เลขที่อ้างอิง</th>
                        <th className="py-1.5 px-2 text-center">วันที่รับ</th>
                        <th className="py-1.5 px-2 text-left">รหัสผู้ขายเดิม</th>
                        <th className="py-1.5 px-2 text-left">รหัสเจ้าหนี้</th>
                        <th className="py-1.5 px-2 text-left">ชื่อเจ้าหนี้</th>
                        <th className="py-1.5 px-2 text-center">สถานะ</th>
                        <th className="py-1.5 px-2 text-right">ก่อนภาษี</th>
                        <th className="py-1.5 px-2 text-right">ภาษี</th>
                        <th className="py-1.5 px-2 text-right">รวมสุทธิ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {apEntries.map((it, idx) => (
                        <tr key={idx} className={it.is_locked ? "bg-rose-50/50 dark:bg-rose-950/20" : it.is_unmapped ? "bg-amber-50/60 dark:bg-amber-950/20" : "hover:bg-slate-50/70 dark:hover:bg-slate-800/50"}>
                          <td className="py-1.5 px-2 text-center">{it.section}</td>
                          <td className="py-1.5 px-2 text-center font-mono">{it.branch_code}</td>
                          <td className="py-1.5 px-2 font-mono">{it.doc_no}</td>
                          <td className="py-1.5 px-2 text-center font-mono">{it.inv_date}</td>
                          <td className="py-1.5 px-2 font-mono">{it.ref_no || "-"}</td>
                          <td className="py-1.5 px-2 text-center font-mono">{it.rec_date}</td>
                          <td className="py-1.5 px-2 font-mono text-slate-600 dark:text-slate-400">{it.mirai_vendor || "-"}</td>
                          <td className="py-1.5 px-2 font-mono text-blue-700 dark:text-blue-400">{it.obss_vendor || "ยังไม่จับคู่"}</td>
                          <td className="py-1.5 px-2">{it.vendor_name}</td>
                          <td className="py-1.5 px-2 text-center">
                            {it.is_locked
                              ? <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[10px] font-semibold">ล็อกงวด</span>
                              : it.is_unmapped
                                ? <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">ยังไม่จับคู่</span>
                                : <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">พร้อมโอน</span>}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(it.before_vat)}</td>
                          <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(it.vat_amt)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-semibold">{fmtMoney(it.total_amt)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-600 font-bold">
                      <tr>
                        <td colSpan={10} className="py-1.5 px-2 text-right">รวมทั้งสิ้น ({apEntries.length} รายการ)</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(sumBef)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(sumVat)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtMoney(sumTot)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">ตรวจสอบรายการก่อนกดยืนยันประมวลผลโอนข้อมูลเข้าสู่ระบบบัญชีหลัก</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasPrintableData}
            onClick={() => setPrintOpen(true)}
            className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์รายงาน</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => setConfirmOpen(true)}
            className="h-8 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" />
            <span>ประมวลผลโอนบัญชี</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="h-8 px-3.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 font-bold text-sm text-amber-900 dark:text-amber-200">
              ยืนยันการประมวลผลโอนข้อมูล
            </div>
            <div className="p-4 text-slate-700 dark:text-slate-300 space-y-1">
              <p>ต้องการประมวลผล <strong>{title}</strong> ({periodLabel}) และบันทึกลงระบบบัญชีจริงใช่หรือไม่?</p>
            </div>
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer">ยกเลิก</button>
              <button type="button" disabled={loading} onClick={() => runProcess(false)} className="h-7 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">ยืนยันประมวลผล</button>
            </div>
          </div>
        </div>
      )}

      <ServiceProcessPrintModal
        open={printOpen}
        title={title}
        companyLabel={`${companyCode} — ${companyLabel}`}
        orgName={result?.org_name}
        docCode={result?.doc_code}
        docCodeName={result?.doc_code_name}
        periodFrom={result?.period_from}
        periodTo={result?.period_to}
        periodLabel={periodLabel}
        modeLabel={result?.mode_label || "ปกติ"}
        reportType={reportType}
        glVouchers={result?.gl_vouchers || []}
        arEntries={result?.ar_entries || []}
        apEntries={result?.ap_entries || []}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
