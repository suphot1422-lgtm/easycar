"use client"

import React from "react"
import { ArrowLeft, ArrowRight, Plus, Trash2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Apm210Lookups, PendingInvoiceItem, SelectedInvoiceLine, formatMoney } from "./types"

interface InvoiceStepProps {
  paymentAmount: number
  department: string
  pendingInvoices: PendingInvoiceItem[]
  selectedInvoices: SelectedInvoiceLine[]
  lookups: Apm210Lookups
  loadingPending: boolean
  formError: string | null
  onTogglePending: (inv: PendingInvoiceItem) => void
  onUpdateSelected: (idx: number, patch: Partial<SelectedInvoiceLine>) => void
  onAddAdvance: () => void
  onRemoveSelected: (idx: number) => void
  onBack: () => void
  onNext: () => void
}

export function Apm210InvoiceStep({
  paymentAmount,
  department,
  pendingInvoices,
  selectedInvoices,
  lookups,
  loadingPending,
  formError,
  onTogglePending,
  onUpdateSelected,
  onAddAdvance,
  onRemoveSelected,
  onBack,
  onNext,
}: InvoiceStepProps) {
  const totalSelectedPay = selectedInvoices.reduce((s, x) => s + Number(x.pay_amount || 0), 0)
  const remainingToAllocate = Number(paymentAmount || 0) - totalSelectedPay

  const isPicked = (inv: PendingInvoiceItem) =>
    selectedInvoices.some(
      (s) => !s.is_advance && s.invoice_no === inv.doc_no && s.doc_code === inv.doc_code && s.seq_no === inv.seq_no
    )

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 px-4 py-2">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
          2. เลือกใบกำกับภาษีค้างจ่าย / ตัดยอดหนี้เจ้าหนี้
        </span>
        <div className="flex items-center gap-4 text-xs">
          <span>
            ยอดจ่ายตามใบสำคัญ:{" "}
            <strong className="font-mono text-blue-700 dark:text-blue-400">{formatMoney(paymentAmount)}</strong>
          </span>
          <span>
            ยอดตัดบิลรวม:{" "}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatMoney(totalSelectedPay)}</strong>
          </span>
          <span>
            คงเหลือ:{" "}
            <strong className={`font-mono ${Math.abs(remainingToAllocate) < 0.01 ? "text-slate-600" : "text-amber-600"}`}>
              {formatMoney(remainingToAllocate)}
            </strong>
          </span>
        </div>
      </div>

      <div className="p-3 space-y-3 text-xs">
        {/* Top Subfile: Pending AP Invoices (SCRDA01) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              รายการหนี้ค้างชำระของผู้จำหน่าย (คลิกเพื่อเลือกตัดชำระ)
            </span>
            <Button type="button" variant="outline" size="sm" onClick={onAddAdvance} className="h-7 text-[11px]">
              <Plus className="h-3 w-3 mr-1" /> จ่ายล่วงหน้า / ไม่ระบุใบกำกับ
            </Button>
          </div>
          <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-2 py-1.5 text-center w-12">เลือก</th>
                  <th className="px-2 py-1.5 text-left w-16">แผนก</th>
                  <th className="px-2 py-1.5 text-center w-14">ปี</th>
                  <th className="px-2 py-1.5 text-left">เลขที่ใบกำกับภาษี</th>
                  <th className="px-2 py-1.5 text-center w-20">วันที่</th>
                  <th className="px-2 py-1.5 text-center w-16">สกุล</th>
                  <th className="px-2 py-1.5 text-right w-28">ยอดตามบิล</th>
                  <th className="px-2 py-1.5 text-right w-28">ยอดค้างชำระ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingPending ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-4 text-center text-slate-400">
                      กำลังโหลดรายการหนี้ค้างชำระ...
                    </td>
                  </tr>
                ) : pendingInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-4 text-center text-slate-400">
                      ไม่พบรายการหนี้ค้างชำระของผู้จำหน่ายรายนี้ (สามารถกดปุ่มจ่ายล่วงหน้า / ไม่ระบุใบกำกับได้)
                    </td>
                  </tr>
                ) : (
                  pendingInvoices.map((inv, idx) => {
                    const checked = isPicked(inv)
                    return (
                      <tr
                        key={`${inv.doc_code}-${inv.doc_no}-${inv.seq_no}-${idx}`}
                        onClick={() => onTogglePending(inv)}
                        className={`cursor-pointer ${checked ? "bg-blue-50/80 dark:bg-blue-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"}`}
                      >
                        <td className="px-2 py-1 text-center">
                          <input type="checkbox" checked={checked} readOnly className="rounded border-slate-300" />
                        </td>
                        <td className="px-2 py-1 font-mono">{inv.department}</td>
                        <td className="px-2 py-1 text-center font-mono">{inv.doc_year}</td>
                        <td className="px-2 py-1 font-mono font-semibold text-slate-800 dark:text-slate-200">{inv.doc_no}</td>
                        <td className="px-2 py-1 text-center font-mono">{inv.doc_date}</td>
                        <td className="px-2 py-1 text-center font-mono">{inv.currency_code}</td>
                        <td className="px-2 py-1 text-right font-mono">{formatMoney(inv.original_amount)}</td>
                        <td className="px-2 py-1 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                          {formatMoney(inv.balance_amount)}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Table: Selected Invoices to Pay (SCRN03 / SCRN04) */}
        <div>
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
            รายการที่เลือกตัดชำระในใบจ่ายเงินสดฉบับนี้
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-2 py-1.5 text-center w-10">#</th>
                  <th className="px-2 py-1.5 text-left w-28">แผนก</th>
                  <th className="px-2 py-1.5 text-left">เลขที่ใบกำกับ / ประเภท</th>
                  <th className="px-2 py-1.5 text-right w-28">ยอดค้างก่อนจ่าย</th>
                  <th className="px-2 py-1.5 text-right w-28">จำนวนเงินจ่าย</th>
                  <th className="px-2 py-1.5 text-right w-24">ส่วนลดรับ</th>
                  <th className="px-2 py-1.5 text-right w-24">หัก ณ ที่จ่าย</th>
                  <th className="px-2 py-1.5 text-right w-28">คงเหลือหลังจ่าย</th>
                  <th className="px-2 py-1.5 text-center w-12">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-4 text-center text-slate-400">
                      ยังไม่ได้เลือกรายการ — หากไม่ตัดบิลระบบจะบันทึกเป็นจ่ายเงินสดล่วงหน้าให้อัตโนมัติเมื่อไปขั้นตอนถัดไป
                    </td>
                  </tr>
                ) : (
                  selectedInvoices.map((sel, idx) => {
                    const afterBal = sel.is_advance ? 0 : Math.max(0, sel.invoice_balance - sel.pay_amount)
                    return (
                      <tr key={`sel-${idx}`}>
                        <td className="px-2 py-1 text-center font-mono">{idx + 1}</td>
                        <td className="px-2 py-1">
                          <select
                            value={sel.department || department}
                            onChange={(e) => onUpdateSelected(idx, { department: e.target.value })}
                            className="h-6 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1 text-[11px]"
                          >
                            {lookups.departments.map((d) => (
                              <option key={d.code} value={d.code}>{d.code}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1 font-mono font-semibold">
                          {sel.is_advance ? "จ่ายล่วงหน้า / ไม่ระบุใบกำกับ" : sel.invoice_no}
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-red-700 dark:text-red-400">
                          {sel.is_advance ? "-" : formatMoney(sel.invoice_balance)}
                        </td>
                        <td className="px-2 py-1">
                          <Input
                            type="number"
                            step="0.01"
                            value={sel.pay_amount || ""}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => onUpdateSelected(idx, { pay_amount: Number(e.target.value || 0) })}
                            className="h-6 text-[11px] font-mono text-right"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <Input
                            type="number"
                            step="0.01"
                            value={sel.discount_amount || ""}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => onUpdateSelected(idx, { discount_amount: Number(e.target.value || 0) })}
                            className="h-6 text-[11px] font-mono text-right"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <Input
                            type="number"
                            step="0.01"
                            value={sel.wht1_amount || ""}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => onUpdateSelected(idx, { wht1_amount: Number(e.target.value || 0) })}
                            className="h-6 text-[11px] font-mono text-right"
                          />
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-red-700 dark:text-red-400">
                          {sel.is_advance ? "-" : formatMoney(afterBal)}
                        </td>
                        <td className="px-2 py-1 text-center">
                          <button type="button" onClick={() => onRemoveSelected(idx)} className="text-rose-500 hover:text-rose-700 p-0.5">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="outline" size="sm" onClick={onBack} className="h-7 text-xs">
            <ArrowLeft className="h-3.5 w-3.5 mr-1" /> ย้อนกลับ: หัวเอกสาร
          </Button>
          <Button type="button" size="sm" onClick={onNext} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white">
            ถัดไป: บันทึกบัญชีแยกประเภท <ArrowRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
      </div>
    </div>
  )
}
