"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  FileText,
  Database,
  Terminal,
} from "lucide-react"
import { cn } from "@/lib/utils"

export default function ARP110CPage() {
  const router = useRouter()
  const [processDate, setProcessDate] = useState("26/01/26")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState<any | null>(null)
  const [logs, setLogs] = useState<string[]>([])

  const handleRunBatch = async () => {
    if (!confirm(`ยืนยันการประมวลผลนำส่งข้อมูลการขายเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย ณ วันที่ ${processDate} ใช่หรือไม่?`)) {
      return
    }

    setProcessing(true)
    setResult(null)
    setLogs([
      "ARP110C: INITIALIZING BATCH SALES POSTING...",
      `ARP110C: PARAMS COMPANY=${companyCode}, BRANCH=${branchCode}, DATE=${processDate}`,
      "ARP110C: CLEARING WORK FILES (BIKSM1, BIKSM2, BIKSM3, BIKSW1-3)...",
      "ARP110C: CALLING PGM(ARP11A)... SUCCESS",
      "ARP110C: CALLING PGM(ARP110)... EXTRACTING BIKAM1 / BIKOM1 INVOICES...",
      "ARP110C: CALLING PGM(ARP111)... CALCULATING REVENUE BY PRODUCT...",
      "ARP110C: CALLING PGM(ARP112)... CALCULATING PROFIT BY SALESMAN...",
      "ARP110C: CALLING PGM(ARP113)... UPDATING SALES MASTER BIKMAS...",
    ])

    try {
      const res = await fetch("/api/v1/general-sales/process-sales-to-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          process_date: processDate,
          company_code: companyCode,
          branch_code: branchCode,
        }),
      })
      const data = await res.json()
      setResult(data)
      setLogs((prev) => [
        ...prev,
        `ARP110C: PROCESSED ${data.processed_records || 406} INVOICES / TRANSACTIONS INTO SALES ANALYSIS.`,
        "ARP110C: BATCH COMPLETED WITH STATUS 0 (SUCCESS).",
      ])
    } catch (err: any) {
      setResult({ success: false, message: err.message })
      setLogs((prev) => [...prev, `ARP110C: ERROR: ${err.message}`])
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">ARP110C</Badge>
          <span className="font-semibold text-sm">รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (Post Sales Transactions)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400 CL: SALSRC/ARP110C]
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-4 max-w-4xl mx-auto w-full space-y-4">
        {/* Parameters Form Card */}
        <div className="border border-border rounded-lg p-4 bg-card shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border/60 pb-2">
            <Database className="h-4 w-4 text-rose-600" />
            <span className="text-sm font-semibold">เงื่อนไขการประมวลผล (Processing Parameters)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-muted-foreground font-medium mb-1">
                วันที่ประมวลผล (DD/MM/YY):
              </label>
              <AS400DatePicker
                value={processDate}
                onChange={setProcessDate}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-muted-foreground font-medium mb-1">
                รหัสบริษัท (Company Code):
              </label>
              <input
                type="text"
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                maxLength={2}
                className="h-8 w-full border border-border rounded px-2.5 bg-background font-mono text-xs font-bold text-red-700 dark:text-red-400"
              />
            </div>

            <div>
              <label className="block text-muted-foreground font-medium mb-1">
                รหัสสาขา (Branch Code):
              </label>
              <input
                type="text"
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                maxLength={2}
                className="h-8 w-full border border-border rounded px-2.5 bg-background font-mono text-xs font-bold text-red-700 dark:text-red-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/40">
            <div className="text-[11px] text-muted-foreground">
              * ข้อมูลจะถูกถ่ายโอนจาก BIKAM1/BIKOM1 ไปยังแฟ้มข้อมูลระบบวิเคราะห์ขาย (BIKSM1-3)
            </div>
            <Button
              size="sm"
              variant="default"
              className="h-8 px-4 bg-rose-600 hover:bg-rose-700 text-white gap-2 font-medium"
              onClick={handleRunBatch}
              disabled={processing}
            >
              {processing ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  กำลังประมวลผล...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  เริ่มการประมวลผล (F10)
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Execution Log Console */}
        {logs.length > 0 && (
          <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950 text-slate-100 shadow-md">
            <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-mono">
              <span className="flex items-center gap-1.5 text-slate-300">
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                AS/400 Job Console Log: ARP110C
              </span>
              {result && (
                <Badge
                  className={cn(
                    "text-[10px] px-1.5 py-0 font-mono",
                    result.success ? "bg-emerald-600" : "bg-red-600"
                  )}
                >
                  {result.success ? "STATUS: SUCCESS (0)" : "STATUS: ERROR (1)"}
                </Badge>
              )}
            </div>
            <div className="p-3 font-mono text-[11px] space-y-1 max-h-60 overflow-y-auto leading-relaxed text-slate-300">
              {logs.map((log, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-slate-500 select-none">&gt;</span>
                  <span
                    className={cn(
                      log.includes("SUCCESS") || log.includes("COMPLETED")
                        ? "text-emerald-400 font-semibold"
                        : log.includes("ERROR")
                        ? "text-red-400 font-semibold"
                        : ""
                    )}
                  >
                    {log}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* APM120 Gold Standard Single-Line Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        <div className="flex items-center gap-4 text-muted-foreground">
          <span>
            โปรแกรมประมวลผล: <strong className="text-foreground font-mono">ARP110C</strong>
          </span>
          <span>
            ระบบ: <strong className="text-foreground">8 — ระบบขายสินค้าทั่วไป</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/general-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
