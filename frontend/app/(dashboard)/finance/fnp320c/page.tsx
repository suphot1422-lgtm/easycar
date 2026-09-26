"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Save, CheckCircle2, RefreshCw } from "lucide-react"

export default function FNP320CPage() {
  const router = useRouter()
  const [reportCode, setReportCode] = useState("ALL")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  const handleExport = async () => {
    setLoading(true)
    setResult(null)
    setTimeout(() => {
      setResult(`ส่งออกและสำรองสูตรการคำนวณของรายงาน (${reportCode}) เข้าสู่แฟ้มข้อมูลสำรองเรียบร้อยแล้ว`)
      setLoading(false)
    }, 600)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/finance")}
            className="h-8 px-2 text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            <span className="text-xs">กลับหน้าหลัก</span>
          </Button>
          <div className="h-4 w-[1px] bg-slate-200" />
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-rose-400">
            FNP320C
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            คัดลอกสูตรการคำนวณของรายงานเข้าสู่ Diskette / Backup File (Export Formula Backup)
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-200">
            ISZLIB/GLSRC (FNP320)
          </Badge>
        </div>
      </div>

      <div className="flex-1 p-6 max-w-xl mx-auto w-full">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="bg-slate-50/70 border-b border-slate-200 pb-3">
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Save className="h-4 w-4 text-rose-600" />
              สำรองสูตรการคำนวณรายงานทางการเงิน
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              บันทึกโครงสร้างสูตรและรหัสบัญชีของรายงานเพื่อความปลอดภัยและป้องกันข้อมูลสูญหาย
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">รูปแบบรายงานที่ต้องการสำรอง (Report):</label>
              <select
                value={reportCode}
                onChange={(e) => setReportCode(e.target.value)}
                className="w-full h-9 border border-slate-300 rounded px-3 text-xs bg-white font-medium"
              >
                <option value="ALL">ALL — สำรองทุกรูปแบบรายงาน (01 - 09)</option>
                <option value="01">01 — งบแสดงฐานะการเงิน (Balance Sheet)</option>
                <option value="02">02 — งบกำไรขาดทุน (Income Statement)</option>
                <option value="03">03 — งบต้นทุนการผลิตและขาย</option>
              </select>
            </div>

            {result && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{result}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/finance")}
                className="text-xs border-slate-300"
              >
                กลับ
              </Button>
              <Button
                size="sm"
                onClick={handleExport}
                disabled={loading}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs px-4"
              >
                {loading && <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />}
                บันทึกสำรองสูตร (FNP320)
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
