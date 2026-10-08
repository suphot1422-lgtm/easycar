"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ArrowLeft,
  PlayCircle,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  Calendar,
  Layers,
  ArrowRight,
} from "lucide-react"

export default function GLP310Page() {
  const router = useRouter()
  const [period, setPeriod] = useState<number>(1)
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<any | null>(null)

  const handleProcess = async () => {
    if (!confirm(`ยืนยันการประมวลผลผ่านรายการประจำวันเข้าบัญชีแยกประเภทงวดที่ ${period} หรือไม่?`)) {
      return
    }
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch(`/api/v1/gl/post-monthly?period=${period}`, {
        method: "POST",
      })
      if (!res.ok) throw new Error("Failed to process")
      const json = await res.json()
      setResult(json)
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F10") {
        e.preventDefault()
        handleProcess()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, loading, companyCode, period])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border-b border-border px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded">
            <FileCheck2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                GLP310 — ปรับปรุงยอดเข้าบัญชีแยกประเภทและงบทดลอง (Update Monthly G/L To Trial Balance)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ISZLIB/GLSRC (GLP310 / GLP310S)
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              ประมวลผลผ่านรายการจากสมุดรายวันประจำวัน (GSKGT1) เข้าสู่สมุดรายวันประจำเดือน (GSKGMM) และงบทดลอง (GSKTYY)
            </p>
          </div>
        </div>
      </div>

      {/* Main Process Box */}
      <div className="flex-1 overflow-auto p-4 flex justify-center">
        <Card className="border border-border shadow-sm max-w-3xl w-full h-fit">
          <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
            <CardTitle className="text-xs font-semibold flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-600" />
              เงื่อนไขการประมวลผลผ่านรายการ (Posting Parameters)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-muted-foreground block mb-1">รหัสบริษัท (Company)</label>
                <select
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="w-full h-8 border border-border rounded px-2.5 bg-background font-mono text-xs"
                >
                  <option value="99">99 - บ.ระยองอีซูซุเซลส์ จก. (00 - สำนักงานใหญ่)</option>
                  <option value="88">88 - บจก. สงวนไทยสเตนเลส</option>
                  <option value="77">77 - บริษัท อีซูซุระยอง จำกัด</option>
                  <option value="11">11 - บริษัท เอ.ที.พร็อพเพอตี้ แลนด์ จำกัด</option>
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">งวดบัญชีที่ต้องการประมวลผล (Period Month)</label>
                <select
                  value={period}
                  onChange={(e) => setPeriod(Number(e.target.value))}
                  className="w-full h-8 border border-border rounded px-2.5 bg-background font-mono text-xs font-bold"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
                    <option key={p} value={p}>งวดที่ {p} (เดือน {p})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-muted/20 border border-border/80 rounded p-3 space-y-2 text-[11px]">
              <span className="font-semibold text-foreground block">ขั้นตอนการทำงานอัตโนมัติของ AS/400 GLP310:</span>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li>ตรวจสอบความสมดุลของยอดเดบิตและเครดิตในสมุดรายวันประจำวัน (GSKGT1)</li>
                <li>คัดลอกรายการไปยังสมุดรายวันประจำเดือน (GSKGMM) พร้อมจัดทำ Running Number</li>
                <li>ปรับปรุงยอดเคลื่อนไหวสะสมประจำงวด (A01TYY - A12TYY) ในตารางงบทดลอง (GSKTYY)</li>
                <li>ปรับปรุงยอดยกไปคงเหลือสุทธิและตรวจสอบดุลงบทดลอง</li>
              </ul>
            </div>

            {result && (
              <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>การประมวลผลสำเร็จเรียบร้อย</span>
                </div>
                <p className="text-muted-foreground">{result.message}</p>
                <div className="flex items-center gap-3 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => router.push("/gl/glr330")}
                    className="h-7 text-xs border-emerald-500/30 text-emerald-700"
                  >
                    ดูงบทดลอง (GLR330) <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => router.push("/gl/glr310")}
                    className="h-7 text-xs border-emerald-500/30 text-emerald-700"
                  >
                    ดูสมุดรายวันประจำเดือน (GLR310) <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Footer — Pinned Action Bar (SSM111 / AGENTS.md Gold Standard) */}
      <div className="border-t bg-muted/5 px-4 py-2 shrink-0 flex items-center justify-between">
        <Button
          size="sm"
          disabled={loading}
          onClick={handleProcess}
          className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-4"
        >
          <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
          {loading ? "กำลังประมวลผล..." : "เริ่มต้นประมวลผลผ่านรายการ (F10)"}
        </Button>

        <div className="flex-1" />

        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => router.push("/gl")}
        >
          <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
