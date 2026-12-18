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
import { AlertCircle, Calculator, RefreshCw, Save } from "lucide-react"
import { ReportHeaderItem } from "../fnm110c/types"
import { ReportLineSummary } from "../fnm120c/types"
import { RM3_ACTION_OPTIONS, RM3_COL_OPTIONS, TotalFormulaItem } from "./types"

interface TotalFormulaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "ADD" | "EDIT"
  reportCode: string
  layoutCode: string
  lineNo: number
  lineDesc: string
  headers: ReportHeaderItem[]
  reportLines: ReportLineSummary[]
  initialItem: TotalFormulaItem | null
  suggestedSeqNo: number
  onSaved: () => void
}

export function TotalFormulaModal({
  open,
  onOpenChange,
  mode,
  reportCode,
  layoutCode,
  lineNo,
  lineDesc,
  headers,
  reportLines,
  initialItem,
  suggestedSeqNo,
  onSaved,
}: TotalFormulaModalProps) {
  const [seqNo, setSeqNo] = useState<number>(suggestedSeqNo)
  const [startRep, setStartRep] = useState(reportCode)
  const [startLine, setStartLine] = useState<number>(10)
  const [endRep, setEndRep] = useState(reportCode)
  const [endLine, setEndLine] = useState<number>(0)
  const [fromCol, setFromCol] = useState("1")
  const [actionCode, setActionCode] = useState("A")
  const [toCol, setToCol] = useState("1")
  const [status, setStatus] = useState("A")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (mode === "EDIT" && initialItem) {
      setSeqNo(initialItem.seq_no)
      setStartRep(initialItem.start_rep || reportCode)
      setStartLine(initialItem.start_line || 10)
      setEndRep(initialItem.end_rep || initialItem.start_rep || reportCode)
      setEndLine(initialItem.end_line || 0)
      setFromCol(initialItem.from_col || "1")
      setActionCode(initialItem.action_code || "A")
      setToCol(initialItem.to_col || "1")
      setStatus(initialItem.status || "A")
    } else {
      setSeqNo(suggestedSeqNo)
      setStartRep(reportCode)
      setStartLine(reportLines[0]?.line_no || 10)
      setEndRep(reportCode)
      setEndLine(lineNo > 10 ? lineNo - 5 : 0)
      setFromCol("1")
      setActionCode("A")
      setToCol("1")
      setStatus("A")
    }
  }, [open, mode, initialItem, suggestedSeqNo, reportCode, lineNo, reportLines])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!startLine || startLine <= 0) {
      setError("กรุณาระบุเลขที่บรรทัดเริ่มต้น")
      return
    }
    if (endLine > 0 && `${startRep}${String(startLine).padStart(3, "0")}` > `${endRep}${String(endLine).padStart(3, "0")}`) {
      setError("บรรทัดเริ่มต้นต้องน้อยกว่าหรือเท่ากับบรรทัดสิ้นสุด")
      return
    }
    if (mode === "EDIT" && initialItem?.status === "I" && status === "I") {
      setError("ไม่สามารถแก้ไขรายการที่มีสถานะยกเลิกได้ กรุณาเปลี่ยนสถานะเป็นใช้งานก่อนบันทึก")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/formulas?report_code=${encodeURIComponent(reportCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_code: reportCode,
          layout_code: layoutCode,
          line_no: lineNo,
          seq_no: Number(seqNo) || suggestedSeqNo,
          start_rep: startRep,
          start_line: Number(startLine),
          end_rep: endRep || startRep,
          end_line: Number(endLine) || 0,
          from_col: fromCol,
          action_code: actionCode,
          to_col: toCol,
          status,
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถบันทึกสูตรคำนวณยอดรวมได้")
      }
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกสูตรคำนวณ")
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
            <Calculator className="h-4 w-4 text-rose-400" />
            <span>
              {mode === "ADD"
                ? `เพิ่มสูตรคำนวณยอดรวม — บรรทัด ${lineNo}`
                : `แก้ไขสูตรคำนวณยอดรวม — บรรทัด ${lineNo} ลำดับ ${seqNo}`}
            </span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
            {lineDesc || `บรรทัดที่ ${lineNo}`} • รูปแบบรายงาน {reportCode} (เลย์เอาต์ {layoutCode})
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
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  ลำดับสูตร
                </label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={seqNo}
                  disabled={mode === "EDIT"}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setSeqNo(parseInt(e.target.value, 10) || 1)}
                  className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  การคำนวณ
                </label>
                <select
                  value={actionCode}
                  onChange={(e) => setActionCode(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {RM3_ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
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

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  รายงานเริ่มต้น
                </label>
                <select
                  value={startRep}
                  onChange={(e) => setStartRep(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {headers.length === 0 ? (
                    <option value={reportCode}>{reportCode}</option>
                  ) : (
                    headers.map((h) => (
                      <option key={h.report_code} value={h.report_code}>
                        {h.report_code} — {h.thai_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  บรรทัดเริ่มต้น
                </label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={startLine}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setStartLine(parseInt(e.target.value, 10) || 0)}
                  className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  รายงานสิ้นสุด
                </label>
                <select
                  value={endRep}
                  onChange={(e) => setEndRep(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {headers.length === 0 ? (
                    <option value={reportCode}>{reportCode}</option>
                  ) : (
                    headers.map((h) => (
                      <option key={h.report_code} value={h.report_code}>
                        {h.report_code} — {h.thai_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  บรรทัดสิ้นสุด
                </label>
                <Input
                  type="number"
                  min={0}
                  max={999}
                  value={endLine}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setEndLine(parseInt(e.target.value, 10) || 0)}
                  placeholder="0 = บรรทัดเดียว"
                  className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                  จากคอลัมน์
                </label>
                <select
                  value={fromCol}
                  onChange={(e) => setFromCol(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {RM3_COL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                  ไปยังคอลัมน์
                </label>
                <select
                  value={toCol}
                  onChange={(e) => setToCol(e.target.value)}
                  className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                >
                  {RM3_COL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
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
              บันทึกสูตรยอดรวม
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
