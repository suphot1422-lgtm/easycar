"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { AlertCircle, Check, RefreshCw } from "lucide-react"
import { formatCurrency } from "@/lib/utils"

export interface RenewalItem {
  sale_year: number
  sale_month: number
  track_year: number
  company_code: string
  branch_code: string
  doc_code: string
  app_no: number
  seq_no: number
  app_date: string
  order_no: number
  customer_code: string
  customer_name: string
  phone: string
  chassis_no: string
  engine_no: string
  status_1: string
  status_1_name: string
  insurer_1: string
  insurer_1_name: string
  salesman_1: string
  sum_insured_1: number
  premium_1: number
  discount_pct_1: number
  stamp_1: number
  total_1: number
  start_date_1: string
  end_date_1: string
  voucher_no_1: number
  voucher_date_1: string
  same_pay: string
  status_2: string
  status_2_name: string
  insurer_2: string
  insurer_2_name: string
  salesman_2: string
  sum_insured_2: number
  premium_2: number
  discount_pct_2: number
  stamp_2: number
  total_2: number
  start_date_2: string
  end_date_2: string
  voucher_no_2: number
  voucher_date_2: string
  remark: string
}

interface Pmm110EditModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  item: RenewalItem | null
  insurers: { code: string; name: string }[]
  statuses: { code: string; name: string }[]
  onSaved: (msg: string) => void
}

function calcTotal(premium: number, stamp: number, pct: number, isPrb = false): number {
  if (isPrb && pct >= 100) return 0
  if (premium <= 0 && stamp <= 0) return 0
  const disc = Number(((premium * pct) / 100).toFixed(2))
  const raw = Number(((premium + stamp) * 1.07 - disc).toFixed(2))
  if (raw <= 0) return 0
  const whole = Math.floor(raw)
  return Number((raw - whole).toFixed(2)) !== 0 ? whole + 1 : whole
}

export function Pmm110EditModal({
  open,
  onOpenChange,
  item,
  insurers,
  statuses,
  onSaved,
}: Pmm110EditModalProps) {
  const [form, setForm] = useState<RenewalItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open && item) {
      setForm({ ...item, status_1: item.status_1 || "2", same_pay: item.same_pay || "Y" })
      setError(null)
    }
  }, [open, item])

  if (!form) return null

  const total1 = calcTotal(form.premium_1, form.stamp_1, form.discount_pct_1, false)
  const total2 = calcTotal(form.premium_2, form.stamp_2, form.discount_pct_2, true)
  const grandTotal = total1 + total2

  const handleSave = async () => {
    setError(null)
    setSaving(true)
    try {
      const res = await fetch("/api/v1/insurance/pmm110/renewals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.detail || "ไม่สามารถบันทึกข้อมูลสถานะต่อประกันได้")
        return
      }
      onOpenChange(false)
      onSaved(json.message || "บันทึกสถานะต่อประกันเรียบร้อยแล้ว")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent showClose={false} className="max-w-4xl max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950">
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white">
            บันทึก / แก้ไข สถานะข้อมูลการต่อประกัน — {form.customer_code} {form.customer_name}
          </DialogTitle>
          <p className="text-[11px] text-slate-300 mt-0.5">
            เลขใบจอง {form.order_no} · เลขคัสซี {form.chassis_no || "-"} · เลขเครื่อง {form.engine_no || "-"}
          </p>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto p-4 space-y-3 text-xs">
          {error && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ส่วนที่ 1: เบี้ยประกันภัยภาคสมัครใจ */}
          <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/30 dark:bg-blue-950/20 p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-blue-100 dark:border-blue-900 pb-1">
              <span className="font-bold text-blue-800 dark:text-blue-300">1. ประกันภัยภาคสมัครใจ</span>
              <span className="font-mono font-bold text-blue-700">ยอดรวมสุทธิ (รวม VAT): {formatCurrency(total1)} บาท</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">สถานะ</label>
                <select value={form.status_1} onChange={(e) => setForm({ ...form, status_1: e.target.value })} className="h-7 flex-1 rounded border border-slate-300 bg-white px-2 text-xs font-semibold">
                  {statuses.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-8 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">บริษัทประกัน</label>
                <select value={form.insurer_1} onChange={(e) => setForm({ ...form, insurer_1: e.target.value })} className="h-7 flex-1 rounded border border-slate-300 bg-white px-2 text-xs">
                  <option value="">-- เลือกบริษัทประกัน --</option>
                  {insurers.map((i) => <option key={i.code} value={i.code}>{i.code} — {i.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">ทุนประกัน</label>
                <AS400AmountInput value={form.sum_insured_1} onChange={(v) => setForm({ ...form, sum_insured_1: v })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">เบี้ยประกัน</label>
                <AS400AmountInput value={form.premium_1} onChange={(v) => setForm({ ...form, premium_1: v })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ส่วนลด%</label>
                <Input type="number" value={form.discount_pct_1} onChange={(e) => setForm({ ...form, discount_pct_1: Number(e.target.value) || 0 })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">อากร</label>
                <Input type="number" value={form.stamp_1} onChange={(e) => setForm({ ...form, stamp_1: Number(e.target.value) || 0 })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">วันเริ่มคุ้มครอง</label>
                <AS400DatePicker value={form.start_date_1} onChange={(v) => setForm({ ...form, start_date_1: v })} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">วันครบอายุ</label>
                <AS400DatePicker value={form.end_date_1} onChange={(v) => setForm({ ...form, end_date_1: v })} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ชำระพร้อมกัน</label>
                <select value={form.same_pay} onChange={(e) => setForm({ ...form, same_pay: e.target.value })} className="h-7 flex-1 rounded border border-slate-300 bg-white px-2 text-xs font-semibold">
                  <option value="Y">Y — ชำระพร้อมกัน</option>
                  <option value="N">N — แยกชำระ</option>
                </select>
              </div>
            </div>
          </div>

          {/* ส่วนที่ 2: พ.ร.บ. */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/20 p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-emerald-100 dark:border-emerald-900 pb-1">
              <span className="font-bold text-emerald-800 dark:text-emerald-300">2. ประกันภัย พ.ร.บ.</span>
              <span className="font-mono font-bold text-emerald-700">ยอดรวม พ.ร.บ.: {formatCurrency(total2)} บาท</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">สถานะ พ.ร.บ.</label>
                <select value={form.status_2} onChange={(e) => setForm({ ...form, status_2: e.target.value })} className="h-7 flex-1 rounded border border-slate-300 bg-white px-2 text-xs">
                  <option value="">-- ตามประกันหลัก --</option>
                  {statuses.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-8 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">บริษัท พ.ร.บ.</label>
                <select value={form.insurer_2} onChange={(e) => setForm({ ...form, insurer_2: e.target.value })} className="h-7 flex-1 rounded border border-slate-300 bg-white px-2 text-xs">
                  <option value="">-- ใช้บริษัทเดียวกับประกันหลัก --</option>
                  {insurers.map((i) => <option key={i.code} value={i.code}>{i.code} — {i.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">เบี้ย พ.ร.บ.</label>
                <AS400AmountInput value={form.premium_2} onChange={(v) => setForm({ ...form, premium_2: v })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ส่วนลด พ.ร.บ.%</label>
                <Input type="number" value={form.discount_pct_2} onChange={(e) => setForm({ ...form, discount_pct_2: Number(e.target.value) || 0 })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">อากร พ.ร.บ.</label>
                <Input type="number" value={form.stamp_2} onChange={(e) => setForm({ ...form, stamp_2: Number(e.target.value) || 0 })} className="h-7 flex-1 text-right font-mono text-xs" />
              </div>
              <div className="md:col-span-6 flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 w-20">หมายเหตุ</label>
                <Input value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} maxLength={40} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-6 text-right font-mono font-bold text-sm text-indigo-700">
                ยอดรวมทั้งสิ้น (ตั้งลูกหนี้เมื่ออนุมัติ): {formatCurrency(grandTotal)} บาท
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => onOpenChange(false)} className="h-7 px-3 text-xs">
            ยกเลิก (F12)
          </Button>
          <Button type="button" size="sm" disabled={saving} onClick={handleSave} className="h-7 px-4 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white">
            {saving ? <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Check className="w-3.5 h-3.5 mr-1" />}
            ยืนยันบันทึกข้อมูล
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
