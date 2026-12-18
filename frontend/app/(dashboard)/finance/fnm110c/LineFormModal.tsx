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
import { AlertCircle, ListTree, RefreshCw, Save } from "lucide-react"
import {
  AMT_SIGN_OPTIONS,
  LAYOUT_OPTIONS,
  PRINT_LEVEL_OPTIONS,
  ReportLineItem,
  UNDERLINE_OPTIONS,
  VAL_TYPE_OPTIONS,
} from "./types"

interface LineFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "ADD" | "EDIT"
  reportCode: string
  defaultLayoutCode: string
  initialLine: ReportLineItem | null
  suggestedLineNo: number
  onSaved: (lineNo: number) => void
}

export function LineFormModal({
  open,
  onOpenChange,
  mode,
  reportCode,
  defaultLayoutCode,
  initialLine,
  suggestedLineNo,
  onSaved,
}: LineFormModalProps) {
  const [lineNo, setLineNo] = useState<number>(suggestedLineNo)
  const [layoutCode, setLayoutCode] = useState<string>(defaultLayoutCode || "01")
  const [thaiName, setThaiName] = useState("")
  const [engName, setEngName] = useState("")
  const [refLine, setRefLine] = useState<number>(0)
  const [valType, setValType] = useState("1")
  const [printLevel, setPrintLevel] = useState("1")
  const [underline, setUnderline] = useState("N")
  const [amtSign, setAmtSign] = useState("1")
  const [fm1, setFm1] = useState("")
  const [fm2, setFm2] = useState("")
  const [status, setStatus] = useState("A")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (mode === "EDIT" && initialLine) {
      setLineNo(initialLine.line_no)
      setLayoutCode(initialLine.layout_code || defaultLayoutCode || "01")
      setThaiName(initialLine.thai_name || initialLine.line_desc || "")
      setEngName(initialLine.eng_name || "")
      setRefLine(initialLine.ref_line ?? 0)
      setValType(initialLine.val_type || "1")
      setPrintLevel(initialLine.print_level || "1")
      setUnderline(initialLine.underline || "N")
      setAmtSign(initialLine.amt_sign || "1")
      setFm1(initialLine.fm1 || "")
      setFm2(initialLine.fm2 || "")
      setStatus(initialLine.status || "A")
    } else {
      setLineNo(suggestedLineNo)
      setLayoutCode(defaultLayoutCode || "01")
      setThaiName("")
      setEngName("")
      setRefLine(0)
      setValType("1")
      setPrintLevel("1")
      setUnderline("N")
      setAmtSign("1")
      setFm1("")
      setFm2("")
      setStatus("A")
    }
  }, [open, mode, initialLine, suggestedLineNo, defaultLayoutCode])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!lineNo || lineNo <= 0 || lineNo > 999) {
      setError("กรุณาระบุเลขที่บรรทัด (1 - 999)")
      return
    }
    if (!thaiName.trim()) {
      setError("กรุณาระบุข้อความบรรทัดภาษาไทย")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload = {
        report_code: reportCode,
        line_no: Number(lineNo),
        layout_code: layoutCode,
        thai_name: thaiName.trim(),
        line_desc: thaiName.trim(),
        eng_name: engName.trim(),
        ref_line: Number(refLine) || 0,
        val_type: valType,
        print_level: printLevel,
        underline,
        amt_sign: amtSign,
        fm1: fm1.trim().slice(0, 1),
        fm2: fm2.trim().slice(0, 1),
        formula: fm1.trim().slice(0, 1),
        is_header: valType === "0" || valType === "H",
        is_summary: valType === "S",
        status,
      }
      const res = await fetch(`/api/v1/finance/setup/lines?report_code=${encodeURIComponent(reportCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถบันทึกข้อมูลบรรทัดรายงานได้")
      }
      onSaved(Number(lineNo))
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
        className="max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
      >
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <ListTree className="h-4 w-4 text-rose-400" />
            <span>
              {mode === "ADD"
                ? `เพิ่มบรรทัดรูปแบบรายงาน (${reportCode})`
                : `แก้ไขบรรทัดที่ ${lineNo} รูปแบบรายงาน (${reportCode})`}
            </span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
            กำหนดข้อความบรรทัด การย่อหน้า เส้นใต้ เครื่องหมายยอดเงิน และรูปแบบสูตรคำนวณ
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
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  เลขที่บรรทัด
                </label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={lineNo}
                  disabled={mode === "EDIT"}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setLineNo(parseInt(e.target.value, 10) || 0)}
                  className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                />
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  เลย์เอาต์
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

              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  บรรทัดอ้างอิง
                </label>
                <Input
                  type="number"
                  min={0}
                  max={999}
                  value={refLine}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setRefLine(parseInt(e.target.value, 10) || 0)}
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  ข้อความบรรทัด (ไทย)
                </label>
                <Input
                  value={thaiName}
                  onChange={(e) => setThaiName(e.target.value)}
                  maxLength={50}
                  placeholder="ระบุชื่อรายการที่ต้องการแสดงบนงบการเงิน"
                  className="h-7 flex-1 min-w-0 text-xs"
                  autoFocus
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  ข้อความบรรทัด (อังกฤษ)
                </label>
                <Input
                  value={engName}
                  onChange={(e) => setEngName(e.target.value)}
                  maxLength={45}
                  placeholder="ระบุชื่อรายการภาษาอังกฤษ (ถ้ามี)"
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  ประเภทการแสดงยอด
                </label>
                <select
                  value={valType}
                  onChange={(e) => setValType(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {VAL_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  ระดับย่อหน้า
                </label>
                <select
                  value={printLevel}
                  onChange={(e) => setPrintLevel(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {PRINT_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  เส้นใต้ยอดเงิน
                </label>
                <select
                  value={underline}
                  onChange={(e) => setUnderline(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {UNDERLINE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  เครื่องหมายยอดลบ
                </label>
                <select
                  value={amtSign}
                  onChange={(e) => setAmtSign(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {AMT_SIGN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  รหัสสูตรที่ 1
                </label>
                <Input
                  value={fm1}
                  onChange={(e) => setFm1(e.target.value.slice(0, 1))}
                  maxLength={1}
                  placeholder="1, 2, ..."
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-center"
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  รหัสสูตรที่ 2
                </label>
                <Input
                  value={fm2}
                  onChange={(e) => setFm2(e.target.value.slice(0, 1))}
                  maxLength={1}
                  placeholder="1, 2, ..."
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-center"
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
              บันทึกข้อมูลบรรทัด
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
