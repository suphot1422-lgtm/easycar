"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AlertCircle, Check, Trash2, X } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { Crm200Mode, MonthlyCouponRow, PendingCutRow, getTodayDDMMYY } from "./types"

interface Crm200EntryModalProps {
  open: boolean
  mode: Crm200Mode
  pendingRow: PendingCutRow | null
  monthlyRow: MonthlyCouponRow | null
  onClose: () => void
  onSaved: (res: { coupon_no: string; pay_date: string; deleted?: boolean }) => void
}

export function Crm200EntryModal({
  open,
  mode,
  pendingRow,
  monthlyRow,
  onClose,
  onSaved,
}: Crm200EntryModalProps) {
  const [couponNo, setCouponNo] = useState("")
  const [payDate, setPayDate] = useState(getTodayDDMMYY())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setError("")
    setConfirmDelete(false)
    if (mode === "pending" && pendingRow) {
      setCouponNo(pendingRow.coupon_no || "")
      setPayDate(pendingRow.pay_date || getTodayDDMMYY())
    } else if (mode === "monthly" && monthlyRow) {
      setCouponNo(monthlyRow.edited_coupon_no || monthlyRow.coupon_no || "")
      setPayDate(monthlyRow.edited_pay_date || monthlyRow.pay_date || getTodayDDMMYY())
    }
  }, [open, mode, pendingRow, monthlyRow])

  if (!open) return null
  const active = mode === "pending" ? pendingRow : monthlyRow
  if (!active) return null

  const submitSave = async (forceDelete = false) => {
    const trimmedNo = forceDelete ? "" : couponNo.trim()
    if (!forceDelete) {
      if (!trimmedNo) {
        setError("กรุณาระบุเลขที่คูปอง")
        return
      }
      if (trimmedNo.length > 13) {
        setError("เลขที่คูปองต้องไม่เกิน 13 ตัวอักษร")
        return
      }
      if (!payDate.trim()) {
        setError("กรุณาระบุวันที่ตัดคูปอง")
        return
      }
    }

    setSaving(true)
    setError("")
    try {
      const payload = {
        order_no: active.order_no,
        order_year: active.order_year,
        doc_code: active.doc_code,
        seq_no: mode === "pending" && pendingRow ? pendingRow.seq_no : 0,
        company_code: active.company_code,
        branch_code: active.branch_code,
        department_code: active.department_code,
        coupon_code: active.coupon_code || "",
        coupon_no: trimmedNo,
        cut_date: forceDelete ? "" : payDate.trim(),
        mode: mode === "monthly" ? "edit" : "cut",
      }
      const res = await fetch("/api/car/crm200c/cut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.detail || "บันทึกข้อมูลไม่สำเร็จ")
        return
      }
      onSaved({
        coupon_no: data?.coupon_no ?? trimmedNo,
        pay_date: data?.pay_date ?? payDate.trim(),
        deleted: Boolean(data?.deleted),
      })
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {mode === "monthly" ? "แก้ไขข้อมูลคูปองน้ำมัน" : "บันทึกตัดคูปองน้ำมัน"}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {/* สรุปรายการที่เลือก 1 บรรทัด */}
          <div className="rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2 grid grid-cols-2 gap-x-4 gap-y-1">
            <div><span className="text-slate-500">เลขที่ใบคำขอ:</span> <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{active.order_no}</span></div>
            <div><span className="text-slate-500">จำนวนเงิน:</span> <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(active.amount)}</span></div>
            <div className="col-span-2 truncate"><span className="text-slate-500">ลูกค้า:</span> <span className="font-semibold text-slate-800 dark:text-slate-100">{active.customer_name}</span></div>
            <div><span className="text-slate-500">เลขเครื่อง:</span> <span className="font-mono font-semibold">{active.engine_no || "-"}</span></div>
            <div><span className="text-slate-500">คูปองเดิม:</span> <span className="font-mono">{active.coupon_no || "-"}</span></div>
          </div>

          {/* 2 ช่องกรอกตาม SCRN03 */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 w-32 shrink-0 text-right">
                เลขที่คูปอง <span className="text-rose-500">*</span>
              </label>
              <Input
                autoFocus
                value={couponNo}
                onChange={(e) => { setError(""); setCouponNo(e.target.value.slice(0, 13)) }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitSave(false) } }}
                placeholder="เช่น 12600-12601 (ไม่เกิน 13 หลัก)"
                maxLength={13}
                className="h-7 flex-1 font-mono font-bold text-xs"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 w-32 shrink-0 text-right">
                วันที่ตัดคูปอง <span className="text-rose-500">*</span>
              </label>
              <div className="w-36">
                <AS400DatePicker
                  value={payDate}
                  onChange={(v) => { setError(""); setPayDate(v) }}
                  className="h-7 text-xs"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === "monthly" && confirmDelete && (
            <div className="rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <span className="font-semibold">ยืนยันลบรายการคูปองนี้ออกจากเดือนนี้หรือไม่?</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDelete(false)} className="h-6 px-2 text-[11px]">ไม่ลบ</Button>
                <Button type="button" size="sm" disabled={saving} onClick={() => submitSave(true)} className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white">ยืนยันลบ</Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700">
          <div>
            {mode === "monthly" && !confirmDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="h-7 px-2.5 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                ลบคูปอง
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 px-3 text-xs">
              ยกเลิก (F12)
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => submitSave(false)}
              className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              {saving ? "กำลังบันทึก..." : "ตกลง (Enter)"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
