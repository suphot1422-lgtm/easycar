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
import { AlertCircle, Columns, RefreshCw, Save } from "lucide-react"

interface ProductDescModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  reportCode: string
  reportName: string
  onSaved: () => void
}

export function ProductDescModal({
  open,
  onOpenChange,
  reportCode,
  reportName,
  onSaved,
}: ProductDescModalProps) {
  const [dc1, setDc1] = useState("")
  const [dc2, setDc2] = useState("")
  const [dc3, setDc3] = useState("")
  const [dc4, setDc4] = useState("")
  const [dc5, setDc5] = useState("")
  const [status, setStatus] = useState("A")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !reportCode) return
    const loadDesc = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/v1/finance/setup/report-desc/${encodeURIComponent(reportCode)}`)
        if (res.ok) {
          const json = await res.json()
          setDc1(json.desc1 || "")
          setDc2(json.desc2 || "")
          setDc3(json.desc3 || "")
          setDc4(json.desc4 || "")
          setDc5(json.desc5 || "")
          setStatus(json.status || "A")
        } else {
          setDc1("")
          setDc2("")
          setDc3("")
          setDc4("")
          setDc5("")
          setStatus("A")
        }
      } catch {
        setError("ไม่สามารถโหลดคำอธิบายกลุ่มสินค้าได้")
      } finally {
        setLoading(false)
      }
    }
    loadDesc()
  }, [open, reportCode])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (![dc1, dc2, dc3, dc4, dc5].some((v) => v.trim().length > 0)) {
      setError("กรุณาระบุคำอธิบายอย่างน้อย 1 ช่อง")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/report-desc/${encodeURIComponent(reportCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_code: reportCode,
          desc1: dc1.trim(),
          desc2: dc2.trim(),
          desc3: dc3.trim(),
          desc4: dc4.trim(),
          desc5: dc5.trim(),
          status,
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถบันทึกคำอธิบายกลุ่มสินค้าได้")
      }
      onSaved()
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
        className="max-w-xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
      >
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <Columns className="h-4 w-4 text-emerald-400" />
            <span>คำอธิบายหัวคอลัมน์กลุ่มสินค้า 5 คอลัมน์ (F2)</span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
            รายงาน {reportCode} — {reportName || "รูปแบบรายงาน"}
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

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-emerald-500" />
                กำลังโหลดข้อมูล...
              </div>
            ) : (
              <div className="space-y-2">
                {[
                  { label: "คำอธิบายกลุ่มที่ 1", val: dc1, set: setDc1 },
                  { label: "คำอธิบายกลุ่มที่ 2", val: dc2, set: setDc2 },
                  { label: "คำอธิบายกลุ่มที่ 3", val: dc3, set: setDc3 },
                  { label: "คำอธิบายกลุ่มที่ 4", val: dc4, set: setDc4 },
                  { label: "คำอธิบายกลุ่มที่ 5", val: dc5, set: setDc5 },
                ].map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                    <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                      <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                        {item.label}
                      </label>
                      <Input
                        value={item.val}
                        onChange={(e) => item.set(e.target.value)}
                        maxLength={25}
                        placeholder={`ระบุชื่อหัวคอลัมน์กลุ่มที่ ${idx + 1} (สูงสุด 25 ตัวอักษร)`}
                        className="h-7 flex-1 min-w-0 text-xs"
                      />
                    </div>
                  </div>
                ))}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center pt-1">
                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                      สถานะใช้งาน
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
            )}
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
              disabled={saving || loading}
              className="h-7 px-4 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
              บันทึกคำอธิบายกลุ่ม
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
