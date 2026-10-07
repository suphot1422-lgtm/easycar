"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
  DollarSign,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function GLP610CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [period, setPeriod] = useState("01/26")
  const [periodNum, setPeriodNum] = useState(1)
  const [processType, setProcessType] = useState("2") // 1: Issue Report, 2: Update GL
  const [reportLang, setReportLang] = useState("1") // 1: Thai, 2: Eng, 3: Both
  const [reUpdate, setReUpdate] = useState("N")
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<any | null>(null)

  // Keyboard shortcut listener for F3
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/assets")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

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
      {/* ── Screen Header ── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับ
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              GLP610C
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน (Monthly Asset Depreciation Posting to G/L)
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
          >
            ISZLIB/GLSRC (GLP610)
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 text-xs font-mono"
          >
            ออก (F3)
          </Button>
        </div>
      </header>

      {/* ── Main Form Content ── */}
      <div className="p-6 max-w-4xl mx-auto w-full space-y-6 flex-1">
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-rose-500" />
                <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  พารามิเตอร์การประมวลผลค่าเสื่อมราคาสิ้นเดือน (GLP61001)
                </CardTitle>
              </div>
              <Badge className="bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px]">
                Periodic Batch Posting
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
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
                  <option value="77">77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์</option>
                  <option value="01">01 — บริษัท ระยองอีซูซุเซลส์ จำกัด</option>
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
                        งวดที่ {m} ({m.toString().padStart(2, "0")}/26)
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
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="processType"
                      value="1"
                      checked={processType === "1"}
                      onChange={() => setProcessType("1")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>1 — ออกรายงานตรวจสอบ (Issue Report Only)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="processType"
                      value="2"
                      checked={processType === "2"}
                      onChange={() => setProcessType("2")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>2 — บันทึกผ่านรายการลงบัญชี (Update GL)</span>
                  </label>
                </div>
              </div>

              {/* Re-Update Flag */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ประมวลผลซ้ำ (Re-Update To G/L: Y/N)
                </label>
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="reUpdate"
                      value="N"
                      checked={reUpdate === "N"}
                      onChange={() => setReUpdate("N")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>N — ประมวลผลรอบปกติ</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="reUpdate"
                      value="Y"
                      checked={reUpdate === "Y"}
                      onChange={() => setReUpdate("Y")}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>Y — ยืนยันประมวลผลซ้ำทับงวดเดิม</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 text-amber-500" />
                <span>การประมวลผลจะทำการสรุปยอดค่าเสื่อมราคาจากฟิลด์ A01-A12 ของ BIKAS1</span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setResult(null)}
                  disabled={isProcessing}
                  className="h-8 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  ล้างหน้าจอ
                </Button>
                <Button
                  size="sm"
                  onClick={handleExecute}
                  disabled={isProcessing}
                  className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium"
                >
                  <Play className={cn("h-3.5 w-3.5 mr-1", isProcessing && "animate-spin")} />
                  {isProcessing ? "กำลังประมวลผล..." : "เริ่มประมวลผล (Enter)"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ── Result Card ── */}
        {result && (
          <Card className={cn(
            "border shadow-xs transition-all",
            result.status === "success"
              ? "border-emerald-200 dark:border-emerald-900 bg-emerald-50/20 dark:bg-emerald-950/10"
              : "border-rose-200 dark:border-rose-900 bg-rose-50/20 dark:bg-rose-950/10"
          )}>
            <CardHeader className="py-3 px-5 border-b border-emerald-100 dark:border-emerald-900/60">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <CardTitle className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    ผลการประมวลผลสำเร็จ (Batch Process Completed)
                  </CardTitle>
                </div>
                <Badge variant="outline" className="font-mono text-xs border-emerald-300 text-emerald-800 bg-emerald-100/50">
                  {result.voucher_no}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-300 font-medium">
                {result.message}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">จำนวนทรัพย์สินที่คิดค่าเสื่อม:</span>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                    {result.total_active_assets} รายการ
                  </span>
                </div>
                <div className="bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">ราคาทุนรวมทรัพย์สิน:</span>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                    ฿{formatCurrency(result.total_cost)}
                  </span>
                </div>
                <div className="bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">ยอดค่าเสื่อมราคาประจำงวด:</span>
                  <span className="text-base font-bold font-mono text-rose-600 dark:text-rose-400 mt-1 block">
                    ฿{formatCurrency(result.total_depreciation_amount)}
                  </span>
                </div>
              </div>

              {/* Journal Voucher Preview Table */}
              {result.voucher_lines && (
                <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden mt-3">
                  <div className="bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 font-bold text-[11px] text-slate-700 dark:text-slate-300">
                    รายการบันทึกบัญชีแยกประเภททั่วไป (G/L Journal Entry Preview)
                  </div>
                  <Table>
                    <TableHeader className="bg-slate-50 dark:bg-slate-900">
                      <TableRow className="h-6 text-[10px]">
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-24">รหัสบัญชี</TableHead>
                        <TableHead>ชื่อบัญชี</TableHead>
                        <TableHead className="w-28 text-right">เดบิต (Dr.)</TableHead>
                        <TableHead className="w-28 text-right">เครดิต (Cr.)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.voucher_lines.map((vl: any) => (
                        <TableRow key={vl.seq} className="h-7 text-xs">
                          <TableCell className="text-center font-mono text-slate-400">{vl.seq}</TableCell>
                          <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">{vl.account_code}</TableCell>
                          <TableCell className="text-slate-700 dark:text-slate-300">{vl.account_name}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                            {vl.debit > 0 ? formatCurrency(vl.debit) : "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                            {vl.credit > 0 ? formatCurrency(vl.credit) : "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* ── Single-line Sticky Footer ── */}
      <footer className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs shrink-0 shadow-lg">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
          <span>บริษัท: <strong className="text-slate-900 dark:text-white">99 — บ.ระยองอีซูซุเซลส์ จก.</strong></span>
          <span>งวดปัจจุบัน: <strong className="font-mono text-slate-900 dark:text-white">{period}</strong></span>
        </div>
        <Button
          variant="default"
          size="sm"
          onClick={() => router.push("/assets")}
          className="h-7 px-3 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-xs font-mono font-medium"
        >
          ออก (F3)
        </Button>
      </footer>
    </div>
  )
}
