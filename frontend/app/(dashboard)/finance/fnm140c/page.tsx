"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Copy, CheckCircle2, AlertCircle, RefreshCw, LogOut } from "lucide-react"

export default function FNM140CPage() {
  const router = useRouter()
  const [fromReport, setFromReport] = useState("01")
  const [toReport, setToReport] = useState("02")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  // Global F3 Keydown Handler per AGENTS.md Rule 10
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router])

  const handleCopy = async () => {
    if (fromReport === toReport) {
      alert("กรุณาเลือกรูปแบบรายงานต้นทางและปลายทางที่แตกต่างกัน")
      return
    }
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/copy-report?from_report=${fromReport}&to_report=${toReport}`, {
        method: "POST",
      })
      const json = await res.json()
      setResult(json.message || "คัดลอกสูตรเรียบร้อยแล้ว")
    } catch {
      setResult("เกิดข้อผิดพลาดในการคัดลอกสูตร")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      {/* Top Header Bar per AGENTS.md Rule 10 */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shadow-sm shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-900 text-rose-400 shadow-sm">
            FNM140C
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            คัดลอกสูตรจากหน้างบแรกไปเป็นวิเคราะห์รูปแบบต่อไป (Copy Financial Report Layout & Formula)
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-300 hidden sm:inline-flex bg-slate-50">
            ISZLIB/GLSRC (FNM140)
          </Badge>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-6 max-w-2xl mx-auto w-full overflow-auto">
        <Card className="border-slate-200 shadow-sm bg-white">
          <CardHeader className="bg-slate-50/70 border-b border-slate-200 pb-3">
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Copy className="h-4 w-4 text-rose-600" />
              กำหนดรูปแบบการคัดลอกสูตรรายงาน
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              คัดลอกรายการบรรทัด รหัสบัญชี และสูตรการคำนวณทั้งหมดจากรูปแบบต้นทางไปยังปลายทาง
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">รูปแบบรายงานต้นทาง (From Report):</label>
              <select
                value={fromReport}
                onChange={(e) => setFromReport(e.target.value)}
                className="w-full h-9 border border-slate-300 rounded px-3 text-xs bg-white font-medium shadow-sm"
              >
                <option value="01">01 — งบแสดงฐานะการเงิน (Balance Sheet)</option>
                <option value="02">02 — งบกำไรขาดทุน (Income Statement)</option>
                <option value="03">03 — งบต้นทุนการผลิตและขาย (Cost of Goods Sold)</option>
                <option value="04">04 — งบกระแสเงินสด (Cash Flow Statement)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">รูปแบบรายงานปลายทาง (To Target Report):</label>
              <select
                value={toReport}
                onChange={(e) => setToReport(e.target.value)}
                className="w-full h-9 border border-slate-300 rounded px-3 text-xs bg-white font-medium shadow-sm"
              >
                <option value="02">02 — งบกำไรขาดทุน (Income Statement)</option>
                <option value="03">03 — งบต้นทุนการผลิตและขาย (Cost of Goods Sold)</option>
                <option value="04">04 — งบกระแสเงินสด (Cash Flow Statement)</option>
                <option value="05">05 — งบประมาณเปรียบเทียบผลการดำเนินงาน</option>
              </select>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                คำเตือน: การคัดลอกจะทำการแทนที่ข้อความบรรทัด รหัสบัญชี และสูตรคำนวณของรูปแบบรายงานปลายทางด้วยข้อมูลจากรูปแบบต้นทาง
              </span>
            </div>

            {result && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{result}</span>
              </div>
            )}

            <Button
              onClick={handleCopy}
              disabled={loading}
              className="w-full h-9 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-sm flex items-center justify-center gap-2"
            >
              {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
              เริ่มการคัดลอกโครงสร้างและสูตรรายงาน
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Sticky Bottom Single-Line Footer per Rule 10 */}
      <div className="bg-white border-t border-slate-200 px-4 py-2 flex items-center justify-between shrink-0 text-xs shadow-md">
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/finance")}
          className="h-8 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shadow-sm"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
        <span className="text-slate-500 font-medium">
          ระบบคัดลอกโครงสร้างรายงานตามมาตรฐาน AS/400 FNM140
        </span>
      </div>
    </div>
  )
}
