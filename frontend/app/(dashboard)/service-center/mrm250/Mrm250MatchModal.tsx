"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle } from "lucide-react"
import { fmtMoney } from "../_shared/service-utils"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

export interface CreditNoteRow {
  year: number
  company_code: string
  branch_code: string
  customer_code: string
  customer_name: string
  department_code: string
  department_name: string
  doc_no: string
  seq: number
  doc_date: string
  amount: number
  balance: number
}

export interface InvoiceRow {
  year: number
  company_code: string
  branch_code: string
  customer_code: string
  customer_name: string
  department_code: string
  department_name: string
  doc_no: string
  seq: number
  doc_date: string
  amount: number
  balance: number
}

interface Props {
  open: boolean
  creditNote: CreditNoteRow | null
  invoice: InvoiceRow | null
  onClose: () => void
  onMatched: () => void
}

export function Mrm250MatchModal({ open, creditNote, invoice, onClose, onMatched }: Props) {
  const [amount, setAmount] = useState("")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !creditNote || !invoice) return
    setFormError(null)
    const suggested = Math.min(creditNote.balance, invoice.balance)
    setAmount(suggested.toFixed(2))
  }, [open, creditNote, invoice])

  if (!open || !creditNote || !invoice) return null

  const amtNum = parseFloat(amount) || 0
  const invAfter = Math.max(0, Math.round((invoice.balance - amtNum) * 100) / 100)
  const cnAfter = Math.max(0, Math.round((creditNote.balance - amtNum) * 100) / 100)

  const handleConfirm = async () => {
    setFormError(null)
    if (amtNum <= 0) { setFormError("กรุณาระบุจำนวนเงินที่ต้องการตัดยอดมากกว่า 0"); return }
    if (amtNum > creditNote.balance) { setFormError("ยอดตัดเกินกว่ายอดคงเหลือของเครดิตโน้ต"); return }
    if (amtNum > invoice.balance) { setFormError("ยอดตัดเกินกว่ายอดค้างชำระของใบแจ้งหนี้"); return }
    setSaving(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/service-center/mrm250/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: creditNote.company_code,
          branch_code: creditNote.branch_code,
          customer_code: creditNote.customer_code,
          cn_year: creditNote.year,
          cn_doc_no: creditNote.doc_no,
          cn_seq: creditNote.seq,
          inv_year: invoice.year,
          inv_doc_no: invoice.doc_no,
          amount: amtNum,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ตัดยอดไม่สำเร็จ")
      onMatched()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "ตัดยอดไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-lg overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">ยืนยันการจับคู่ตัดยอดเครดิตโน้ตกับใบแจ้งหนี้</h2>
        </div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded border border-slate-200">
            <div>
              <div className="text-[11px] text-slate-500">เลขที่เครดิตโน้ต</div>
              <div className="font-mono font-bold text-emerald-700">{creditNote.doc_no}</div>
              <div className="text-[11px] text-slate-500 mt-1">คงเหลือ: <strong className="font-mono">{fmtMoney(creditNote.balance)}</strong></div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">เลขที่ใบแจ้งหนี้</div>
              <div className="font-mono font-bold text-blue-700">{invoice.doc_no}</div>
              <div className="text-[11px] text-slate-500 mt-1">ค้างชำระ: <strong className="font-mono">{fmtMoney(invoice.balance)}</strong></div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">จำนวนเงินที่ต้องการตัดยอด (บาท) *</label>
            <AS400AmountInput
              value={parseFloat(amount) || 0}
              onChange={(val) => setAmount(String(val))}
              className="h-8 w-full px-2.5 rounded border border-slate-300 text-right font-mono font-bold text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 bg-blue-50/50 p-2.5 rounded border border-blue-200 text-[11px]">
            <div>เครดิตโน้ตหลังตัด: <strong className="font-mono text-emerald-700">{fmtMoney(cnAfter)}</strong> บาท</div>
            <div>ใบแจ้งหนี้หลังตัด: <strong className="font-mono text-blue-700">{fmtMoney(invAfter)}</strong> บาท</div>
          </div>

          {formError && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold cursor-pointer">
            ยกเลิก (F12)
          </button>
          <button type="button" disabled={saving} onClick={handleConfirm} className="h-7 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
            {saving ? "กำลังตัดยอด..." : "ยืนยันตัดยอด"}
          </button>
        </div>
      </div>
    </div>
  )
}
