"use client"

import React, { useState } from "react"
import { ArrowLeft, CheckCircle2, Plus, Search, Trash2, AlertCircle, FileText, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Apm210Lookups, GlEntryLine, VatLinkData, formatMoney } from "./types"

interface GlStepProps {
  glEntries: GlEntryLine[]
  lookups: Apm210Lookups
  defaultPrefix: string
  defaultNarrative: string
  defaultVendor: string
  defaultDate: string
  submitting: boolean
  formError: string | null
  onChangeEntries: (entries: GlEntryLine[]) => void
  onOpenAccountLookup: (rowIdx: number) => void
  onBack: () => void
  onSubmit: () => void
}

export function Apm210GlStep({
  glEntries,
  lookups,
  defaultPrefix,
  defaultNarrative,
  defaultVendor,
  defaultDate,
  submitting,
  formError,
  onChangeEntries,
  onOpenAccountLookup,
  onBack,
  onSubmit,
}: GlStepProps) {
  const [vatRowIdx, setVatRowIdx] = useState<number | null>(null)
  const [vatDraft, setVatDraft] = useState<VatLinkData | null>(null)

  const totalDr = glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
  const totalCr = glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)
  const diff = Math.round((totalDr - totalCr) * 100) / 100

  const updateRow = (idx: number, patch: Partial<GlEntryLine>) => {
    const next = [...glEntries]
    next[idx] = { ...next[idx], ...patch }
    onChangeEntries(next)
  }

  const addRow = () => {
    onChangeEntries([
      ...glEntries,
      {
        seq_no: glEntries.length + 1,
        prefix_code: defaultPrefix,
        account_code: "",
        account_name: "",
        cheque_no: "",
        debit_amount: 0,
        credit_amount: 0,
        status: "A",
        narrative: defaultNarrative,
        link_flag: "N",
      },
    ])
  }

  const removeRow = (idx: number) => {
    onChangeEntries(glEntries.filter((_, i) => i !== idx).map((g, i) => ({ ...g, seq_no: i + 1 })))
  }

  const openVatModal = (idx: number) => {
    const row = glEntries[idx]
    const amt = row.debit_amount > 0 ? row.debit_amount : row.credit_amount
    setVatRowIdx(idx)
    setVatDraft(
      row.vat_link || {
        action_type: "A",
        record_type: "1",
        branch_code: defaultPrefix.slice(0, 2) || "00",
        department: defaultPrefix.slice(2, 4) || "00",
        tax_invoice_no: "",
        tax_invoice_date: defaultDate,
        vendor_code: defaultVendor,
        account_code: row.account_code,
        serial_no: "",
        currency_code: "BHT",
        currency_rate: 1,
        currency_amount: amt,
        amount_bht: amt,
        vat_flag: "Y",
        vat_amount: Math.round(amt * (lookups.vat_rate || 7)) / 100,
        vat_type: "1",
      }
    )
  }

  const saveVatModal = () => {
    if (vatRowIdx === null || !vatDraft) return
    updateRow(vatRowIdx, { link_flag: "1", vat_link: vatDraft })
    setVatRowIdx(null)
    setVatDraft(null)
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 px-4 py-2">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
          3. รายการลงบัญชีแยกประเภท และเชื่อมโยงใบกำกับภาษีซื้อ
        </span>
        <Button type="button" variant="outline" size="sm" onClick={addRow} className="h-7 text-xs">
          <Plus className="h-3.5 w-3.5 mr-1" /> เพิ่มบรรทัดบัญชี
        </Button>
      </div>

      <div className="p-3 space-y-3 text-xs">
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-[11px]">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-2 py-1.5 text-center w-10">ลำดับ</th>
                <th className="px-2 py-1.5 text-left w-20">สาขา/แผนก</th>
                <th className="px-2 py-1.5 text-left w-36">รหัสบัญชี *</th>
                <th className="px-2 py-1.5 text-left">ชื่อบัญชี / คำอธิบาย</th>
                <th className="px-2 py-1.5 text-left w-24">เลขที่เช็ค</th>
                <th className="px-2 py-1.5 text-right w-28">เดบิต</th>
                <th className="px-2 py-1.5 text-right w-28">เครดิต</th>
                <th className="px-2 py-1.5 text-center w-20">ภาษีซื้อ</th>
                <th className="px-2 py-1.5 text-center w-10">ลบ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {glEntries.map((g, idx) => (
                <tr key={`gl-${idx}`}>
                  <td className="px-2 py-1 text-center font-mono">{idx + 1}</td>
                  <td className="px-2 py-1">
                    <Input
                      value={g.prefix_code}
                      maxLength={6}
                      onChange={(e) => updateRow(idx, { prefix_code: e.target.value })}
                      className="h-6 text-[11px] font-mono"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <div className="flex gap-1">
                      <Input
                        value={g.account_code}
                        onChange={(e) => {
                          const found = lookups.accounts.find((a) => a.code === e.target.value.trim())
                          updateRow(idx, { account_code: e.target.value, account_name: found?.name || g.account_name })
                        }}
                        className="h-6 text-[11px] font-mono"
                      />
                      <Button type="button" variant="outline" size="sm" onClick={() => onOpenAccountLookup(idx)} className="h-6 px-1.5">
                        <Search className="h-3 w-3" />
                      </Button>
                    </div>
                  </td>
                  <td className="px-2 py-1">
                    <Input
                      value={g.account_name}
                      readOnly
                      className="h-6 text-[11px] bg-slate-50 dark:bg-slate-800/60 text-red-700 dark:text-red-400"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <Input
                      value={g.cheque_no}
                      onChange={(e) => updateRow(idx, { cheque_no: e.target.value })}
                      className="h-6 text-[11px] font-mono"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <Input
                      type="number"
                      step="0.01"
                      value={g.debit_amount || ""}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => updateRow(idx, { debit_amount: Number(e.target.value || 0), credit_amount: 0 })}
                      className="h-6 text-[11px] font-mono text-right"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <Input
                      type="number"
                      step="0.01"
                      value={g.credit_amount || ""}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => updateRow(idx, { credit_amount: Number(e.target.value || 0), debit_amount: 0 })}
                      className="h-6 text-[11px] font-mono text-right"
                    />
                  </td>
                  <td className="px-2 py-1 text-center">
                    <Button
                      type="button"
                      size="sm"
                      variant={g.link_flag === "1" ? "default" : "outline"}
                      onClick={() => openVatModal(idx)}
                      className="h-6 px-2 text-[10px]"
                    >
                      <FileText className="h-3 w-3 mr-0.5" /> {g.link_flag === "1" ? "เชื่อมแล้ว" : "เชื่อม"}
                    </Button>
                  </td>
                  <td className="px-2 py-1 text-center">
                    <button type="button" onClick={() => removeRow(idx)} className="text-rose-500 hover:text-rose-700 p-0.5">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 dark:bg-slate-800/50 font-bold text-xs">
              <tr>
                <td colSpan={5} className="px-3 py-2 text-right">รวมเดบิต / เครดิต (ผลต่างต้องเป็น 0.00):</td>
                <td className="px-2 py-2 text-right font-mono text-blue-700 dark:text-blue-400">{formatMoney(totalDr)}</td>
                <td className="px-2 py-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatMoney(totalCr)}</td>
                <td colSpan={2} className={`px-2 py-2 text-center font-mono ${Math.abs(diff) < 0.01 ? "text-emerald-600" : "text-rose-600"}`}>
                  {Math.abs(diff) < 0.01 ? "สมดุล" : formatMoney(diff)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={submitting} className="h-7 text-xs">
            <ArrowLeft className="h-3.5 w-3.5 mr-1" /> ย้อนกลับ: ตัดยอดหนี้
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onSubmit}
            disabled={submitting || Math.abs(diff) >= 0.01}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> {submitting ? "กำลังบันทึก..." : "ยืนยันบันทึกใบจ่ายเงินสด"}
          </Button>
        </div>
      </div>

      {/* VAT Tax Invoice Link Sub-Modal (SCRN11 / SCRN19) */}
      {vatRowIdx !== null && vatDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5">
              <span className="text-xs font-bold">รายละเอียดใบกำกับภาษีซื้อ</span>
              <button type="button" onClick={() => setVatRowIdx(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold mb-0.5">เลขที่ใบกำกับภาษี *</label>
                <Input
                  value={vatDraft.tax_invoice_no}
                  onChange={(e) => setVatDraft({ ...vatDraft, tax_invoice_no: e.target.value })}
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-0.5">วันที่ใบกำกับภาษี *</label>
                <Input
                  value={vatDraft.tax_invoice_date}
                  onChange={(e) => setVatDraft({ ...vatDraft, tax_invoice_date: e.target.value })}
                  className="h-7 text-xs font-mono text-center"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-0.5">มูลค่าสินค้า/บริการ (บาท)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={vatDraft.amount_bht || ""}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const b = Number(e.target.value || 0)
                    setVatDraft({ ...vatDraft, amount_bht: b, currency_amount: b, vat_amount: Math.round(b * 7) / 100 })
                  }}
                  className="h-7 text-xs font-mono text-right"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-0.5">ภาษีมูลค่าเพิ่ม (บาท)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={vatDraft.vat_amount || ""}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setVatDraft({ ...vatDraft, vat_amount: Number(e.target.value || 0) })}
                  className="h-7 text-xs font-mono text-right"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5">
              <Button type="button" variant="outline" size="sm" onClick={() => setVatRowIdx(null)} className="h-7 text-xs">
                ปิด
              </Button>
              <Button type="button" size="sm" onClick={saveVatModal} className="h-7 text-xs bg-blue-600 text-white">
                บันทึกเชื่อมใบกำกับภาษี
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
