"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AlertCircle, FileText, RefreshCw, Save } from "lucide-react"
import { LAYOUT_OPTIONS, ReportHeaderItem, SUB_FLAG_OPTIONS } from "./types"

interface ReportHeaderModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialHeader: ReportHeaderItem | null
  mode: "ADD" | "EDIT"
  onSaved: (savedCode: string) => void
}

export function ReportHeaderModal({
  open,
  onOpenChange,
  initialHeader,
  mode,
  onSaved,
}: ReportHeaderModalProps) {
  const [reportCode, setReportCode] = useState("")
  const [layoutCode, setLayoutCode] = useState("01")
  const [thaiName, setThaiName] = useState("")
  const [engName, setEngName] = useState("")
  const [subFlag, setSubFlag] = useState("N")
  const [copyFrom, setCopyFrom] = useState("")
  const [refReport, setRefReport] = useState("")
  const [baseLine, setBaseLine] = useState<number>(0)
  const [status, setStatus] = useState("A")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (mode === "EDIT" && initialHeader) {
      setReportCode(initialHeader.report_code || "")
      setLayoutCode(initialHeader.layout_code || "01")
      setThaiName(initialHeader.thai_name || "")
      setEngName(initialHeader.eng_name || "")
      setSubFlag(initialHeader.sub_flag || "N")
      setCopyFrom(initialHeader.copy_from || "")
      setRefReport(initialHeader.ref_report || "")
      setBaseLine(initialHeader.base_line ?? 0)
      setStatus(initialHeader.status || "A")
    } else {
      setReportCode("")
      setLayoutCode("01")
      setThaiName("")
      setEngName("")
      setSubFlag("N")
      setCopyFrom("")
      setRefReport("")
      setBaseLine(0)
      setStatus("A")
    }
  }, [open, mode, initialHeader])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanCode = reportCode.trim()
    if (!cleanCode || cleanCode.length > 2) {
      setError("กรุณาระบุรหัสรูปแบบรายงาน (ไม่เกิน 2 หลัก เช่น 01, 02)")
      return
    }
    if (!thaiName.trim()) {
      setError("กรุณาระบุชื่อรูปแบบรายงานภาษาไทย")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/v1/finance/setup/report-headers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_code: cleanCode,
          layout_code: layoutCode,
          thai_name: thaiName.trim(),
          eng_name: engName.trim(),
          sub_flag: subFlag,
          copy_from: copyFrom.trim(),
          ref_report: refReport.trim(),
          base_line: Number(baseLine) || 0,
          status,
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถบันทึกข้อมูลหัวรูปแบบรายงานได้")
      }
      onSaved(cleanCode)
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        showClose={false}
        className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
      >
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-rose-400" />
            <span>
              {mode === "ADD" ? "สร้างหัวรูปแบบรายงานใหม่ (F1)" : `แก้ไขหัวรูปแบบรายงาน ${reportCode} (F1)`}
            </span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
            กำหนดชื่อรายงาน รูปแบบเลย์เอาต์ และเงื่อนไขงบย่อยของรายงานการเงิน
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-auto p-4 space-y-2.5">
            {error && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  รหัสรายงาน
                </label>
                <Input
                  value={reportCode}
                  onChange={(e) => setReportCode(e.target.value)}
                  maxLength={2}
                  disabled={mode === "EDIT"}
                  placeholder="01"
                  className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                />
              </div>

              <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  รูปแบบเลย์เอาต์
                </label>
                <select
                  value={layoutCode}
                  onChange={(e) => setLayoutCode(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  ชื่อรายงาน (ไทย)
                </label>
                <Input
                  value={thaiName}
                  onChange={(e) => setThaiName(e.target.value)}
                  maxLength={50}
                  placeholder="เช่น งบแสดงฐานะการเงิน"
                  className="h-7 flex-1 min-w-0 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  ชื่อรายงาน (อังกฤษ)
                </label>
                <Input
                  value={engName}
                  onChange={(e) => setEngName(e.target.value)}
                  maxLength={45}
                  placeholder="เช่น BALANCE SHEET"
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  ประเภทงบย่อย
                </label>
                <select
                  value={subFlag}
                  onChange={(e) => setSubFlag(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {SUB_FLAG_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  อ้างอิงจากรหัสรายงาน
                </label>
                <Input
                  value={copyFrom}
                  onChange={(e) => setCopyFrom(e.target.value)}
                  maxLength={2}
                  placeholder="เช่น 01 (ถ้ามี)"
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  รายงานเชื่อมโยง
                </label>
                <Input
                  value={refReport}
                  onChange={(e) => setRefReport(e.target.value)}
                  maxLength={2}
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  บรรทัดฐาน (%)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={999}
                  value={baseLine}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setBaseLine(parseInt(e.target.value, 10) || 0)}
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  สถานะ
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  <option value="A">A — ใช้งาน</option>
                  <option value="I">I — ยกเลิก</option>
                </select>
              </div>
            </div>
          </div>

          <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="h-7 px-3 text-xs font-semibold"
            >
              ยกเลิก (F12)
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
              บันทึกหัวรายงาน
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
