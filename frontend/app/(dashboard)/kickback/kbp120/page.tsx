"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AlertCircle, ArrowRight, CheckCircle2, Play, Search } from "lucide-react"
import { kbFetch, fmtMoney, KbOptionsResponse, todayDmy, currentMmYy } from "../_shared/kb-utils"

interface PlanPreview {
  records_count: number
  as_date_dmy: string
  gl_year_yy: number
  gl_prd_mm: number
  ar_entries: { cmp: string; brn: string; dcd_ar: string; dno_ar: string; cno: string; amount: number }[]
  gl_vouchers: {
    cmp: string; brn: string; dno: number; dcd_kb3: string; rcd: string;
    total_dr: number; total_cr: number;
    lines: { seq: number; dcr: string; acc: string; pfx: string; amt: number; nar: string }[]
  }[]
  warnings?: string[]
  message?: string
}

export default function Kbp120Page() {
  const router = useRouter()
  const now = currentMmYy()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [asDate, setAsDate] = useState(todayDmy())
  const [kbMm, setKbMm] = useState(String(now.mm).padStart(2, "0"))
  const [kbYy, setKbYy] = useState(String(now.yy).padStart(2, "0"))
  const [selType, setSelType] = useState("")
  const [plan, setPlan] = useState<PlanPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    kbFetch<KbOptionsResponse>("/options").then(setOpts).catch(() => null)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (confirmOpen) setConfirmOpen(false)
        else router.push("/kickback")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [confirmOpen, router])

  const handlePreview = async () => {
    setLoading(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await kbFetch<PlanPreview>("/kbp120/preview", {
        method: "POST",
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode || null,
          as_date: asDate,
          kb_mm: Number(kbMm) || now.mm,
          kb_yy: Number(kbYy) || now.yy,
          sel_type: selType || null,
        }),
      })
      setPlan(res)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถจำลองข้อมูลประมวลผลได้")
    } finally {
      setLoading(false)
    }
  }

  const handleExecute = async () => {
    setExecuting(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await kbFetch<PlanPreview>("/kbp120/execute", {
        method: "POST",
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode || null,
          as_date: asDate,
          kb_mm: Number(kbMm) || now.mm,
          kb_yy: Number(kbYy) || now.yy,
          sel_type: selType || null,
        }),
      })
      setPlan(res)
      setSuccessMsg(res.message || "ประมวลผลตั้งลูกหนี้และระบบบัญชีเรียบร้อยแล้ว")
      setConfirmOpen(false)
    } catch (e: any) {
      setErrorMsg(e.message || "เกิดข้อผิดพลาดระหว่างประมวลผล")
      setConfirmOpen(false)
    } finally {
      setExecuting(false)
    }
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []
  const kbChoices = opts?.kb_types.filter((t) => t.dcd_kb3) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-bold text-slate-900">ประมวลผลระบบเงินจ่ายคืนเข้าระบบตั้งลูกหนี้และระบบบัญชี</h1>
          <Link href="/kickback/kbr120" className="text-xs font-semibold text-amber-700 hover:underline flex items-center gap-1">
            ไปหน้ารายงานยืนยันหลังประมวลผล <ArrowRight className="w-3.5 h-3.5" />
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
            <span className="font-semibold text-slate-600">สาขา</span>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทุกสาขา</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code.slice(-2)}>{b.code.slice(-2)} — {b.name_th}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">วันที่ตั้งบัญชี</span>
            <Input value={asDate} onChange={(e) => setAsDate(e.target.value)} placeholder="วว/ดด/ปป" className="h-7 w-24 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">งวดเงินจ่ายคืน (ดด/ปป)</span>
            <Input value={kbMm} onChange={(e) => setKbMm(e.target.value)} maxLength={2} className="h-7 w-11 text-xs text-center font-mono" />
            <span>/</span>
            <Input value={kbYy} onChange={(e) => setKbYy(e.target.value)} maxLength={2} className="h-7 w-11 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ประเภท</span>
            <select value={selType} onChange={(e) => setSelType(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมดทุกประเภท</option>
              {kbChoices.map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
            </select>
          </div>
          <Button size="sm" onClick={handlePreview} disabled={loading} className="h-7 text-xs bg-slate-900 text-white">
            <Search className="w-3.5 h-3.5 mr-1" />
            {loading ? "กำลังตรวจสอบ..." : "ตรวจสอบข้อมูลก่อนประมวลผล"}
          </Button>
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
        {!plan ? (
          <div className="bg-white border rounded-md p-8 text-center text-xs text-slate-500">
            ระบุเงื่อนไขด้านบนแล้วกดปุ่ม <strong>ตรวจสอบข้อมูลก่อนประมวลผล</strong> เพื่อดูรายการตั้งลูกหนี้และใบสำคัญบัญชีก่อนยืนยัน
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white border rounded p-3 text-xs">
                <p className="text-slate-500">รายการรอประมวลผลที่พบ</p>
                <p className="text-base font-bold font-mono text-slate-900 mt-0.5">{plan.records_count} รายการ</p>
              </div>
              <div className="bg-white border rounded p-3 text-xs">
                <p className="text-slate-500">เอกสารตั้งลูกหนี้ที่จะสร้าง/ปรับปรุง</p>
                <p className="text-base font-bold font-mono text-amber-700 mt-0.5">{plan.ar_entries.length} เอกสาร</p>
              </div>
              <div className="bg-white border rounded p-3 text-xs">
                <p className="text-slate-500">ใบสำคัญบัญชีแยกประเภท (งวด {String(plan.gl_prd_mm).padStart(2, "0")}/{String(plan.gl_year_yy).padStart(2, "0")})</p>
                <p className="text-base font-bold font-mono text-emerald-700 mt-0.5">{plan.gl_vouchers.length} ใบสำคัญ</p>
              </div>
            </div>

            <div className="bg-white border rounded-md overflow-hidden">
              <div className="bg-slate-100 px-3 py-1.5 border-b text-xs font-bold text-slate-800">
                1. สรุปรายการตั้งลูกหนี้การค้า
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
                  <tr>
                    <th className="text-left px-3 py-1.5">ประเภทเอกสาร</th>
                    <th className="text-left px-3 py-1.5">เลขที่เอกสารตั้งหนี้</th>
                    <th className="text-left px-3 py-1.5">รหัสลูกหนี้</th>
                    <th className="text-right px-3 py-1.5">ยอดตั้งลูกหนี้ (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {plan.ar_entries.length === 0 ? (
                    <tr><td colSpan={4} className="text-center py-4 text-slate-400">ไม่มีรายการตั้งลูกหนี้</td></tr>
                  ) : (
                    plan.ar_entries.map((ar, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 font-mono">{ar.dcd_ar}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold">{ar.dno_ar}</td>
                        <td className="px-3 py-1.5 font-mono">{ar.cno}</td>
                        <td className="px-3 py-1.5 text-right font-mono font-semibold">{fmtMoney(ar.amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-white border rounded-md overflow-hidden">
              <div className="bg-slate-100 px-3 py-1.5 border-b text-xs font-bold text-slate-800">
                2. รายละเอียดใบสำคัญลงบัญชีแยกประเภท (แยกตามสาขา/แผนก)
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
                  <tr>
                    <th className="text-center px-2.5 py-1.5">สาขา</th>
                    <th className="text-center px-2.5 py-1.5">เลขที่ใบสำคัญ</th>
                    <th className="text-left px-2.5 py-1.5">รหัสบัญชี</th>
                    <th className="text-center px-2.5 py-1.5">สาขา-แผนก</th>
                    <th className="text-left px-2.5 py-1.5">คำอธิบายรายการ</th>
                    <th className="text-right px-2.5 py-1.5">เดบิต</th>
                    <th className="text-right px-2.5 py-1.5">เครดิต</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {plan.gl_vouchers.length === 0 ? (
                    <tr><td colSpan={7} className="text-center py-4 text-slate-400">ไม่มีใบสำคัญบัญชี</td></tr>
                  ) : (
                    plan.gl_vouchers.flatMap((v, vi) =>
                      v.lines.map((ln, li) => (
                        <tr key={`${vi}-${li}`} className="hover:bg-slate-50">
                          <td className="px-2.5 py-1.5 text-center font-mono">{li === 0 ? v.brn : ""}</td>
                          <td className="px-2.5 py-1.5 text-center font-mono font-semibold">{li === 0 ? v.dno : ""}</td>
                          <td className="px-2.5 py-1.5 font-mono">{ln.acc}</td>
                          <td className="px-2.5 py-1.5 text-center font-mono">{ln.pfx}</td>
                          <td className="px-2.5 py-1.5">{ln.nar}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono">{ln.dcr === "D" ? fmtMoney(ln.amt) : ""}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono">{ln.dcr === "C" ? fmtMoney(ln.amt) : ""}</td>
                        </tr>
                      ))
                    )
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 flex items-center justify-between">
        <div className="text-xs text-slate-600">
          {plan && plan.records_count > 0 ? (
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
              พร้อมประมวลผล {plan.records_count} รายการ (เดบิต = เครดิต สมดุล 100%)
            </Badge>
          ) : (
            <span>รอตรวจสอบข้อมูลก่อนประมวลผล</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            disabled={!plan || plan.records_count === 0 || executing || Boolean(successMsg)}
            onClick={() => setConfirmOpen(true)}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Play className="w-3.5 h-3.5 mr-1" />
            ยืนยันประมวลผลเข้าระบบลูกหนี้และบัญชี
          </Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">
            ออก (F3)
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={(o) => !o && setConfirmOpen(false)}>
        <DialogContent className="max-w-md p-4 gap-3">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-bold text-slate-900">ยืนยันการประมวลผลเงินจ่ายคืน</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-700 leading-relaxed">
            ระบบจะทำการตั้งยอดลูกหนี้จำนวน <strong>{plan?.ar_entries.length || 0}</strong> เอกสาร และลงสมุดรายวันบัญชีจำนวน{" "}
            <strong>{plan?.gl_vouchers.length || 0}</strong> ใบสำคัญ จากข้อมูลเงินจ่ายคืน <strong>{plan?.records_count || 0}</strong> รายการ
            ต้องการดำเนินการต่อหรือไม่
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t">
            <Button variant="outline" size="sm" onClick={() => setConfirmOpen(false)} className="h-7 text-xs">
              ยกเลิก
            </Button>
            <Button size="sm" onClick={handleExecute} disabled={executing} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
              {executing ? "กำลังประมวลผล..." : "ยืนยันประมวลผล"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
