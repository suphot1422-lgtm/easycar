"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle } from "lucide-react"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { fmtMoney } from "../_shared/service-utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const ERR_CLS = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700 dark:!bg-rose-950/40 dark:!border-rose-700 dark:text-rose-200"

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
  before_vat?: number
  vat_amt?: number
  ea_total?: number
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
  currency?: string
  rate?: number
  amount: number
  balance: number
}

interface Props {
  open: boolean
  creditNote: CreditNoteRow | null
  invoice: InvoiceRow | null
  onClose: () => void
  onMatched: (matchDocNo: string) => void
}

export function Mrm250MatchModal({ open, creditNote, invoice, onClose, onMatched }: Props) {
  const [amount, setAmount] = useState<number>(0)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !creditNote || !invoice) return
    setFormError(null)
    const suggested = Math.min(creditNote.balance, invoice.balance)
    setAmount(Math.round(suggested * 100) / 100)
  }, [open, creditNote, invoice])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12") {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open || !creditNote || !invoice) return null

  const rate = invoice.rate || 1
  const currency = invoice.currency || "BHT"
  const curAmt = Math.round(amount * rate * 100) / 100
  const invAfter = Math.max(0, Math.round((invoice.balance - amount) * 100) / 100)
  const cnAfter = Math.max(0, Math.round((creditNote.balance - amount) * 100) / 100)

  const handleConfirm = async () => {
    setFormError(null)
    if (amount <= 0) { setFormError("กรุณาระบุจำนวนเงินที่ต้องการตัดยอดมากกว่า 0"); return }
    if (amount > creditNote.balance) { setFormError("ยอดตัดเกินกว่ายอดคงเหลือของเครดิตโน้ต"); return }
    if (amount > invoice.balance) { setFormError("ยอดตัดเกินกว่ายอดค้างชำระของใบแจ้งหนี้"); return }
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
          amount,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ตัดยอดไม่สำเร็จ")
      onMatched(data.match_doc_no || "")
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "ตัดยอดไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-xl overflow-hidden text-xs"
      >
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ยืนยันการจับคู่ตัดยอดเครดิตโน้ตกับใบแจ้งหนี้
          </h2>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5 bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">เลขที่เครดิตโน้ต (แผนก {creditNote.department_code})</div>
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{creditNote.doc_no}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                คงเหลือ: <strong className="font-mono">{fmtMoney(creditNote.balance)}</strong> บาท
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">เลขที่ใบแจ้งหนี้ (แผนก {invoice.department_code})</div>
              <div className="font-mono font-bold text-blue-700 dark:text-blue-400">{invoice.doc_no}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                ค้างชำระ: <strong className="font-mono">{fmtMoney(invoice.balance)}</strong> บาท
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                ยอดตัดชำระ (บาท) <span className="text-rose-600">*</span>
              </label>
              <AS400AmountInput
                value={amount}
                onChange={(val) => { setAmount(val); if (formError) setFormError(null) }}
                className={`h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right font-mono font-bold text-xs text-slate-900 dark:text-slate-100 ${formError ? ERR_CLS : ""}`}
              />
            </div>

            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                อัตราแลกเปลี่ยน ({currency})
              </label>
              <input
                type="text"
                readOnly
                value={rate.toFixed(4)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-right font-mono text-xs text-slate-700 dark:text-slate-200"
              />
            </div>

            <div className="md:col-span-12 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                มูลค่าตามสกุลเงิน ({currency})
              </label>
              <input
                type="text"
                readOnly
                value={fmtMoney(curAmt)}
                className="h-7 w-40 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-right font-mono font-semibold text-xs text-slate-700 dark:text-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 bg-blue-50/50 dark:bg-blue-950/30 p-2.5 rounded border border-blue-200 dark:border-blue-800 text-[11px] text-slate-800 dark:text-slate-200">
            <div>เครดิตโน้ตก่อนตัด: <span className="font-mono">{fmtMoney(creditNote.balance)}</span> → หลังตัด: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{fmtMoney(cnAfter)}</strong></div>
            <div>ใบแจ้งหนี้ก่อนตัด: <span className="font-mono">{fmtMoney(invoice.balance)}</span> → หลังตัด: <strong className="font-mono text-blue-700 dark:text-blue-400">{fmtMoney(invAfter)}</strong></div>
          </div>

          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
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
