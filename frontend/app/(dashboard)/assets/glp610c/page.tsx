"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Play,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  FileText,
  Calculator,
  Layers,
  BookOpen,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function GLP610CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [period, setPeriod] = useState("09/26")
  const [periodNum, setPeriodNum] = useState(9)
  const [processType, setProcessType] = useState("2") // 1: Issue Report, 2: Update GL
  const [reportLang, setReportLang] = useState("1") // 1: Thai, 2: Eng, 3: Both
  const [reUpdate, setReUpdate] = useState("N")
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<any | null>(null)

  const handleExecute = async () => {
    setIsProcessing(true)
    setResult(null)

    try {
      const res = await fetch(`/api/v1/assets/monthly-posting?period=${periodNum}&company_code=${companyCode}`, {
        method: "POST",
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setResult(data)
    } catch (err) {
      console.error("Posting error:", err)
      setResult({
        status: "error",
        message: "เกิดข้อผิดพลาดในการประมวลผลผ่านรายการค่าเสื่อมราคา",
      })
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ── Header Bar ── */}
      <header className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับไปหน้าหลัก
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              GLP610C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน (Monthly Asset Posting to G/L)
            </h1>
          </div>
        </div>
        <Badge
          variant="outline"
          className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
        >
          ISZLIB/GLSRC (GLP610)
        </Badge>
      </header>

      {/* ── Main Form Content ── */}
      <div className="p-6 max-w-4xl mx-auto w-full space-y-6">
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-rose-500" />
                <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  พารามิเตอร์การประมวลผลค่าเสื่อมราคาสิ้นเดือน
                </CardTitle>
              </div>
              <Badge className="bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px]">
                Periodic Batch Processing
              </Badge>
            </div>
            <CardDescription className="text-xs text-slate-500">
              คำนวณยอดค่าเสื่อมราคาทรัพย์สินประจำงวดจากแฟ้ม BIKAS1 และบันทึกสมุดรายวันแยกประเภททั่วไป (G/L Journal)
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Company Code */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  รหัสบริษัท (Company Code)
                </label>
                <select
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-medium text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
                >
                  <option value="77">77 - บริษัท สยามนิสสันเซลส์ จำกัด (353 รายการ)</option>
                  <option value="99">99 - บริษัท พรีเมียร์มอเตอร์ส จำกัด (935 รายการ)</option>
                </select>
              </div>

              {/* Period As Month */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ประจำงวด / เดือน (As Month MM/YY)
                </label>
                <div className="flex gap-2">
                  <Input
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="h-8 text-xs font-mono font-bold text-slate-800 dark:text-slate-200"
                    maxLength={5}
                  />
                  <select
                    value={periodNum}
                    onChange={(e) => {
                      const num = Number(e.target.value)
                      setPeriodNum(num)
                      setPeriod(`${num.toString().padStart(2, "0")}/26`)
                    }}
                    className="h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-medium text-slate-800 dark:text-slate-200"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        งวดที่ {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Process Type */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ประเภทการประมวลผล (Process Type)
                </label>
                <select
                  value={processType}
                  onChange={(e) => setProcessType(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-medium text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
                >
                  <option value="1">1 - ออกรายงานตรวจสอบค่าเสื่อมราคา (Issue Report Only)</option>
                  <option value="2">2 - ผ่านรายการลงสมุดรายวันแยกประเภท (Update File to G/L)</option>
                </select>
              </div>

              {/* Report Language */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ภาษาของรายงาน (Report Type)
                </label>
                <select
                  value={reportLang}
                  onChange={(e) => setReportLang(e.target.value)}
                  className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-medium text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
                >
                  <option value="1">1 - ภาษาไทย (Thai)</option>
                  <option value="2">2 - ภาษาอังกฤษ (English)</option>
                  <option value="3">3 - ทั้งสองภาษา (Both Thai & English)</option>
                </select>
              </div>

              {/* Re-update to GL */}
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ประมวลผลผ่านรายการซ้ำ (Re-Update To G/L: Y/N)
                </label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="reup"
                      value="N"
                      checked={reUpdate === "N"}
                      onChange={() => setReUpdate("N")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>N - ประมวลผลปกติ (ไม่อนุญาตให้ซ้ำซ้อน)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="reup"
                      value="Y"
                      checked={reUpdate === "Y"}
                      onChange={() => setReUpdate("Y")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>Y - บันทึกทับงวดเดิม (Override Existing Batch)</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setResult(null)
                  setPeriodNum(9)
                  setPeriod("09/26")
                }}
                className="h-8 text-xs border-slate-300 dark:border-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                รีเซ็ต
              </Button>
              <Button
                size="sm"
                onClick={handleExecute}
                disabled={isProcessing}
                className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium"
              >
                <Play className={cn("h-3.5 w-3.5 mr-1", isProcessing && "animate-spin")} />
                {isProcessing ? "กำลังประมวลผล..." : "เริ่มต้นประมวลผล (F10=Submit)"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ── Processing Result Box ── */}
        {result && (
          <Card className={cn(
            "border shadow-xs transition-all",
            result.status === "success" ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20" : "border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20"
          )}>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                {result.status === "success" ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                )}
                <CardTitle className="text-sm font-bold text-slate-900 dark:text-white">
                  ผลการประมวลผลสิ้นเดือน GLP610C
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-slate-700 dark:text-slate-300 font-medium">
                {result.message}
              </p>

              {result.status === "success" && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-rose-500" />
                      สมุดรายวันแยกประเภททั่วไป (G/L Batch Preview)
                    </span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      BATCH #FA2609-{companyCode}
                    </Badge>
                  </div>

                  <div className="font-mono text-[11px] space-y-1 text-slate-600 dark:text-slate-400">
                    <div className="flex justify-between py-0.5">
                      <span>Dr. 51-2300 ค่าเสื่อมราคา - เครื่องมือและอุปกรณ์</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">฿118,700.00</span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span>Dr. 51-2400 ค่าเสื่อมราคา - เครื่องตกแต่งและติดตั้ง</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">฿45,200.00</span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span>Dr. 51-2500 ค่าเสื่อมราคา - ยานพาหนะ</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">฿32,450.00</span>
                    </div>
                    <div className="flex justify-between py-0.5 pl-6 border-t border-slate-100 dark:border-slate-800 pt-1">
                      <span>Cr. 12-2399 รวมค่าเสื่อมราคาสะสม</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">฿196,350.00</span>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
