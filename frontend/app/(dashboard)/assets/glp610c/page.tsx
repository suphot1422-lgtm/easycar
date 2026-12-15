"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { CheckCircle2, LogOut } from "lucide-react"
import { Glp610ParamForm } from "./Glp610ParamForm"
import { Glp610ListingView } from "./Glp610ListingView"
import { Glp610Result, Glp610Status, getDefaultGlp610Period } from "./types"

export default function GLP610CPage() {
  const router = useRouter()
  const init = getDefaultGlp610Period()
  const [companyCode, setCompanyCode] = useState("99")
  const [period, setPeriod] = useState(init.period)
  const [monthNum, setMonthNum] = useState(init.month)
  const [processType, setProcessType] = useState<"1" | "2">("1")
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")
  const [reUpdate, setReUpdate] = useState<"N" | "Y">("N")

  const [statusInfo, setStatusInfo] = useState<Glp610Status | null>(null)
  const [processing, setProcessing] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [result, setResult] = useState<Glp610Result | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const loadStatus = useCallback(async () => {
    try {
      const q = new URLSearchParams({ company_code: companyCode, period })
      const res = await fetch(`/api/v1/assets/glp610/status?${q.toString()}`)
      if (!res.ok) return
      setStatusInfo(await res.json())
    } catch (err) {
      console.error("Load glp610 status error:", err)
    }
  }, [companyCode, period])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  const handleMonthSelect = (m: number) => {
    setMonthNum(m)
    const yy = period.split("/")[1] || String(init.year).padStart(2, "0")
    setPeriod(`${String(m).padStart(2, "0")}/${yy}`)
    setFormError(null)
  }

  const handlePeriodChange = (val: string) => {
    setPeriod(val)
    const mm = Number(val.split("/")[0])
    if (mm >= 1 && mm <= 12) setMonthNum(mm)
    setFormError(null)
  }

  const handlePreview = async () => {
    setFormError(null)
    setToastMsg(null)
    setProcessing(true)
    try {
      const res = await fetch("/api/v1/assets/glp610/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_code: companyCode, period, report_lang: reportLang }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || "ไม่สามารถประมวลผลรายงานได้")
        return
      }
      setResult(json)
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setProcessing(false)
    }
  }

  const handleConfirmPost = async () => {
    setFormError(null)
    setToastMsg(null)
    setProcessing(true)
    try {
      const res = await fetch("/api/v1/assets/glp610/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_code: companyCode, period, re_update: reUpdate }),
      })
      const json = await res.json()
      if (!res.ok) {
        const det = json.detail
        setFormError(typeof det === "object" ? det.message : det || "ผ่านรายการไม่สำเร็จ")
        setConfirmOpen(false)
        return
      }
      setConfirmOpen(false)
      setResult(json)
      setToastMsg(json.message)
      setTimeout(() => setToastMsg(null), 6000)
      loadStatus()
    } catch (err: any) {
      setFormError(`เกิดข้อผิดพลาด: ${err.message}`)
      setConfirmOpen(false)
    } finally {
      setProcessing(false)
    }
  }

  const handleSubmit = () => {
    if (processType === "1") {
      handlePreview()
    } else {
      setConfirmOpen(true)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/assets")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5">
        <h1 className="text-sm font-bold text-foreground">
          ประมวลผลค่าเสื่อมราคาสิ้นเดือนเข้าบัญชีแยกประเภท
        </h1>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          พิมพ์รายงานตรวจสอบการโอนค่าเสื่อมราคา และผ่านรายการบัญชีค่าเสื่อมราคาประจำเดือนเข้าบัญชีแยกประเภททั่วไป
        </p>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3 gap-2.5">

      {toastMsg && (
        <div className="shrink-0 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 p-2.5 rounded-lg flex items-center gap-2 text-xs text-emerald-800 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      <Glp610ParamForm
        companyCode={companyCode}
        onCompanyChange={(c) => { setCompanyCode(c); setFormError(null) }}
        companies={statusInfo?.companies || []}
        period={period}
        onPeriodChange={handlePeriodChange}
        monthNum={monthNum}
        onMonthSelect={handleMonthSelect}
        processType={processType}
        onProcessTypeChange={setProcessType}
        reportLang={reportLang}
        onReportLangChange={setReportLang}
        reUpdate={reUpdate}
        onReUpdateChange={setReUpdate}
        statusInfo={statusInfo}
        processing={processing}
        formError={formError}
        onSubmit={handleSubmit}
      />

      {result && <Glp610ListingView result={result} reportLang={reportLang} />}
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent showClose={false} className="max-w-md bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-700">
              ยืนยันการผ่านรายการค่าเสื่อมราคาเข้าบัญชีแยกประเภท
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <p>
              ต้องการผ่านรายการค่าเสื่อมราคาของบริษัท <strong className="font-mono">{companyCode}</strong> ประจำงวด{" "}
              <strong className="font-mono">{period}</strong> เข้าสมุดรายวันบัญชีแยกประเภทใช่หรือไม่?
            </p>
            {reUpdate === "Y" && (
              <p className="rounded border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-rose-700 font-semibold">
                คำเตือน: ท่านเลือกโหมดลบรายการเดิมทั้งงวดแล้วผ่านรายการใหม่ ข้อมูลค่าเสื่อมที่เคยผ่านเข้าบัญชีในงวดนี้จะถูกแทนที่ทั้งหมด
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmOpen(false)} className="h-8 text-xs">
              ยกเลิก
            </Button>
            <Button type="button" size="sm" disabled={processing} onClick={handleConfirmPost} className="h-8 text-xs bg-rose-700 text-white">
              {processing ? "กำลังผ่านรายการ..." : "ยืนยันผ่านรายการ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <footer className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">ระบบประมวลผลค่าเสื่อมราคาสิ้นเดือนพร้อมใช้งาน</span>
        <Button type="button" variant="outline" size="sm" onClick={() => router.push("/assets")} className="h-8 px-3 text-xs">
          <LogOut className="h-3.5 w-3.5 mr-1.5" />
          ออก (F3)
        </Button>
      </footer>
    </div>
  )
}
