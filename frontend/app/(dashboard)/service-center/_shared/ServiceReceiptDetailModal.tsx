"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Pencil, Printer, Trash2 } from "lucide-react"
import { fmtMoney, getStatusBadgeClass, getStatusLabel } from "./service-utils"
import { ReceiptDetail } from "./ServiceReceiptPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

interface Props {
  open: boolean
  mode: "mrm130" | "mrm260"
  detail: ReceiptDetail | null
  onClose: () => void
  onEdit: (d: ReceiptDetail) => void
  onOpenPrint: (d: ReceiptDetail) => void
  onCancelled: (d: ReceiptDetail) => void
}

export function ServiceReceiptDetailModal({
  open,
  mode,
  detail,
  onClose,
  onEdit,
  onOpenPrint,
  onCancelled,
}: Props) {
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const endpoint = mode === "mrm260" ? "/api/v1/service-center/mrm260" : "/api/v1/service-center/mrm130"

  useEffect(() => {
    if (!open) return
    setConfirmCancelOpen(false)
    setFormError(null)
  }, [open, detail])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12" || e.key === "F3") {
        e.preventDefault()
        e.stopPropagation()
        if (confirmCancelOpen) setConfirmCancelOpen(false)
        else onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, confirmCancelOpen, onClose])

  if (!open || !detail) return null

  const canModify = detail.status === "A" && Boolean(detail.is_editable ?? detail.is_cancellable)

  const handleCancelReceipt = async () => {
    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch(
        `${API_BASE}${endpoint}/${detail.year}/${encodeURIComponent(detail.company_code)}/${encodeURIComponent(detail.branch_code)}/${detail.receipt_no_int}/cancel`,
        { method: "POST" },
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ยกเลิกใบรับเงินไม่สำเร็จ")
      setConfirmCancelOpen(false)
      onCancelled({ ...detail, status: "I", is_editable: false, is_cancellable: false })
    } catch (err) {
      setConfirmCancelOpen(false)
      setFormError(err instanceof Error ? err.message : "ยกเลิกใบรับเงินไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
        <div
          role="dialog"
          aria-modal="true"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-4xl overflow-hidden text-xs"
        >
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                รายละเอียดใบรับเงินเลขที่ {detail.print_no}
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${getStatusBadgeClass(detail.status)}`}>
                {getStatusLabel(detail.status)}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              เลขที่เอกสาร: <strong className="text-red-700 dark:text-red-400">{detail.receipt_no}</strong>
            </span>
          </div>

          <div className="p-4 space-y-3 max-h-[76vh] overflow-auto">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">บริษัท:</span> <strong>{detail.company_code} — {detail.company_name}</strong></div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">สาขา:</span> <strong>{detail.branch_code} — {detail.branch_name}</strong></div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">วันที่รับเงิน:</span> <strong className="font-mono">{detail.receipt_date}</strong></div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">ประเภทเงินรับ:</span> <strong>{detail.pay_type_label}</strong></div>
              <div className="md:col-span-8"><span className="text-slate-500 dark:text-slate-400">ลูกค้า:</span> <strong className="font-mono text-red-700 dark:text-red-400">{detail.customer_code}</strong> <strong>{detail.customer_name}</strong></div>
              <div className="md:col-span-8"><span className="text-slate-500 dark:text-slate-400">ที่อยู่:</span> {[detail.address_1, detail.address_2].filter(Boolean).join(" ") || "-"}</div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">โทร.:</span> <strong className="font-mono">{detail.phone || "-"}</strong></div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">เลขผู้เสียภาษี:</span> <strong className="font-mono">{detail.tax_id || "-"}</strong></div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">วิธีชำระ:</span> <strong>{detail.pay_method_label}</strong></div>
              <div className="md:col-span-4"><span className="text-slate-500 dark:text-slate-400">จำนวนเงิน:</span> <strong className="font-mono text-blue-700 dark:text-blue-400">{fmtMoney(detail.amount)} บาท</strong></div>
              <div className="md:col-span-6"><span className="text-slate-500 dark:text-slate-400">ธนาคาร/เลขเช็ค:</span> <strong className="font-mono">{[detail.bank_code, detail.bank_name, detail.cheque_no].filter(Boolean).join(" ") || "-"}</strong></div>
              <div className="md:col-span-6"><span className="text-slate-500 dark:text-slate-400">วันครบกำหนด:</span> <strong className="font-mono">{detail.due_date || "-"}</strong></div>
              <div className="md:col-span-12"><span className="text-slate-500 dark:text-slate-400">คำอธิบายบัญชี:</span> <strong>{detail.narration || "-"}</strong></div>
            </div>

            {detail.gl_entries.length > 0 && (
              <div>
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">รายการลงบัญชีแยกประเภท</div>
                <table className="w-full text-xs border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="py-1.5 px-2 text-center w-12">ลำดับ</th>
                      <th className="py-1.5 px-2 text-left">รหัสบัญชี</th>
                      <th className="py-1.5 px-2 text-left">ชื่อบัญชี</th>
                      <th className="py-1.5 px-2 text-center">รหัสย่อย</th>
                      <th className="py-1.5 px-2 text-right">เดบิต</th>
                      <th className="py-1.5 px-2 text-right">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                    {detail.gl_entries.map((g) => (
                      <tr key={g.seq}>
                        <td className="py-1.5 px-2 text-center font-mono">{g.seq}</td>
                        <td className="py-1.5 px-2 font-mono">{g.account_code}</td>
                        <td className="py-1.5 px-2">{g.account_name || "-"}</td>
                        <td className="py-1.5 px-2 text-center font-mono">{g.prefix}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{g.dcr === "D" ? fmtMoney(g.amount) : "-"}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{g.dcr === "C" ? fmtMoney(g.amount) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {formError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <div>
              {detail.status === "A" && (
                <button
                  type="button"
                  disabled={!canModify || saving}
                  onClick={() => setConfirmCancelOpen(true)}
                  title={canModify ? "ยกเลิกใบรับเงิน" : "เอกสารถูกนำไปตัดยอดแล้ว ไม่สามารถยกเลิกได้"}
                  className="h-7 px-3 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{canModify ? "ยกเลิกใบรับเงิน" : "ตัดยอดแล้ว (ดูข้อมูลเท่านั้น)"}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {canModify && (
                <button
                  type="button"
                  onClick={() => onEdit(detail)}
                  className="h-7 px-3 rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>แก้ไข</span>
                </button>
              )}
              {detail.status === "A" && (
                <button
                  type="button"
                  onClick={() => onOpenPrint(detail)}
                  className="h-7 px-3 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ใบเสร็จ</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                ปิด (F12)
              </button>
            </div>
          </div>
        </div>
      </div>

      {confirmCancelOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">ยืนยันการยกเลิกใบรับเงิน</h3>
            </div>
            <div className="p-4 text-slate-700 dark:text-slate-200">
              ต้องการยกเลิกใบรับเงินเลขที่ <strong className="font-mono text-rose-700 dark:text-rose-400">{detail.print_no}</strong> และลบรายการลงบัญชีแยกประเภทของเอกสารนี้ใช่หรือไม่?
            </div>
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmCancelOpen(false)} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer">
                ไม่ใช่
              </button>
              <button type="button" disabled={saving} onClick={handleCancelReceipt} className="h-7 px-3.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                ยืนยันยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
