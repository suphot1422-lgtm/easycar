"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Ban, Edit2, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { fmtMoney, Rgm260ReceiptDetail } from "./types"

interface Props {
  detail: Rgm260ReceiptDetail
  onClose: () => void
  onEdit: (detail: Rgm260ReceiptDetail) => void
  onPrint: (detail: Rgm260ReceiptDetail) => void
  onCancelled: () => void
}

export function Rgm260DetailModal({ detail, onClose, onEdit, onPrint, onCancelled }: Props) {
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [err, setErr] = useState("")

  const allowEdit = Boolean(detail.can_edit ?? !detail.is_cancelled)
  // Strictly Company 88 ONLY per AS/400 RGM260S/RGM261S
  const allowCancel = Boolean(detail.can_cancel) && detail.company_code === "88" && !detail.is_cancelled

  const handleCancel = async () => {
    setCancelling(true)
    setErr("")
    try {
      const res = await fetch(
        `/api/v1/registration/rgm260c/receipts/${detail.yar}/${detail.company_code}/${detail.branch_code}/${detail.doc_no}/cancel`,
        { method: "POST" }
      )
      const data = await res.json()
      if (!res.ok) {
        setErr(data.detail || "ไม่สามารถยกเลิกใบรับเงินแทนได้")
        setCancelling(false)
        return
      }
      onCancelled()
    } catch {
      setErr("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setCancelling(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F3" || e.key === "F12") {
        e.preventDefault()
        onClose()
      } else if (e.key === "F5" && allowEdit) {
        e.preventDefault()
        onEdit(detail)
      } else if (e.key === "F8") {
        e.preventDefault()
        onPrint(detail)
      } else if ((e.key === "F4" || e.key === "F21") && allowCancel) {
        e.preventDefault()
        setConfirmCancel(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [allowEdit, allowCancel, detail, onClose, onEdit, onPrint])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  รายละเอียดใบรับเงินแทนทะเบียน เลขที่ {detail.doc_prefix}{detail.doc_no_fmt}
                </h3>
                <Badge variant="outline" className={detail.is_cancelled ? "border-rose-300 bg-rose-50 text-rose-700 text-[11px]" : "border-emerald-300 bg-emerald-50 text-emerald-700 text-[11px]"}>
                  {detail.status_text || detail.status_label}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                บริษัท {detail.company_code} — {detail.company_name} · สาขา {detail.branch_code} — {detail.branch_name} · วันที่ {detail.receipt_date}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200" title="ปิด (F3)">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 min-h-0 space-y-3.5 text-xs">
          {err && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{err}</span>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div><span className="text-slate-500 block">ลูกค้า</span><span className="font-semibold text-slate-900">{detail.customer_code} — {detail.customer_name}</span></div>
            <div><span className="text-slate-500 block">วิธีรับเงิน</span><span className="font-semibold text-slate-900">{detail.payment_method_label} ({detail.bank_code})</span></div>
            <div><span className="text-slate-500 block">เลขที่เช็ค / วันครบกำหนด</span><span className="font-semibold text-slate-900">{detail.cheque_no || "-"} {detail.cheque_due_date ? `(${detail.cheque_due_date})` : ""}</span></div>
            <div><span className="text-slate-500 block">ยอดรับสุทธิ</span><span className="font-bold font-mono text-emerald-700 text-sm">{fmtMoney(detail.amount)} บาท</span></div>
            <div className="col-span-2 md:col-span-4"><span className="text-slate-500">รายละเอียด: </span><span className="text-slate-800">{detail.notes || "-"}</span></div>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 mb-1.5">รายการตัดยอดรับเงิน ({detail.allocations.length} รายการ)</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-2.5 py-1.5 text-left">ลำดับ</th>
                    <th className="px-2.5 py-1.5 text-left">แผนก</th>
                    <th className="px-2.5 py-1.5 text-left">อ้างอิงใบคำขอ</th>
                    <th className="px-2.5 py-1.5 text-left">ประเภทเงินรับแทน</th>
                    <th className="px-2.5 py-1.5 text-right">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.allocations.map((a) => (
                    <tr key={a.seq}>
                      <td className="px-2.5 py-1.5">{a.seq}</td>
                      <td className="px-2.5 py-1.5">{a.department} — {a.department_name}</td>
                      <td className="px-2.5 py-1.5 font-mono">{a.is_advance ? "รับเงินล่วงหน้า" : `${a.ref_doc_no}/${a.ref_seq} (${a.ref_date || "-"})`}</td>
                      <td className="px-2.5 py-1.5">{a.receipt_type} — {a.receipt_type_name}</td>
                      <td className={`px-2.5 py-1.5 text-right font-mono font-semibold ${a.show_paren ? "text-rose-600" : "text-slate-900"}`}>
                        {a.show_paren ? `(${fmtMoney(a.amount)})` : fmtMoney(a.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 mb-1.5">รายการบันทึกบัญชี ({detail.gl_lines.length} รายการ)</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-2.5 py-1.5 text-left">ลำดับ</th>
                    <th className="px-2.5 py-1.5 text-left">หน่วยงาน</th>
                    <th className="px-2.5 py-1.5 text-left">รหัสบัญชี</th>
                    <th className="px-2.5 py-1.5 text-left">ชื่อบัญชี</th>
                    <th className="px-2.5 py-1.5 text-right">เดบิต</th>
                    <th className="px-2.5 py-1.5 text-right">เครดิต</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.gl_lines.map((g, idx) => (
                    <tr key={idx}>
                      <td className="px-2.5 py-1.5">{g.seq || idx + 1}</td>
                      <td className="px-2.5 py-1.5 font-mono">{g.prefix}</td>
                      <td className="px-2.5 py-1.5 font-mono">{g.acct_code}</td>
                      <td className="px-2.5 py-1.5">{g.acct_name || "-"}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">{g.dcr === "D" ? fmtMoney(g.amount) : "-"}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">{g.dcr === "C" ? fmtMoney(g.amount) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {detail.wht_certs.length > 0 && (
            <div>
              <h4 className="font-bold text-slate-800 mb-1.5">หนังสือรับรองหัก ณ ที่จ่าย ({detail.wht_certs.length} ฉบับ)</h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">แบบ</th>
                      <th className="px-2.5 py-1.5 text-left">เลขที่หนังสือรับรอง</th>
                      <th className="px-2.5 py-1.5 text-left">ผู้ถูกหักภาษี</th>
                      <th className="px-2.5 py-1.5 text-right">ฐานภาษี</th>
                      <th className="px-2.5 py-1.5 text-right">ภาษีหัก (3%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.wht_certs.map((w, idx) => (
                      <tr key={idx}>
                        <td className="px-2.5 py-1.5 font-semibold">{w.form_type}</td>
                        <td className="px-2.5 py-1.5 font-mono">{w.cert_dcd}-{w.cert_no_full || w.cert_no}</td>
                        <td className="px-2.5 py-1.5">{w.payee_name}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(w.base_amount)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-amber-700">{fmtMoney(w.wht_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {confirmCancel && allowCancel && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-rose-800 font-semibold">
                ยืนยันยกเลิกใบรับเงินแทนและตั้งคืนยอดค้างรับ / ตั้งคืนเงินลูกค้าใช่หรือไม่?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setConfirmCancel(false)} disabled={cancelling}>ไม่ยกเลิก</Button>
                <Button size="sm" className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white" onClick={handleCancel} disabled={cancelling}>
                  {cancelling ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกคืนเงิน"}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-slate-200 bg-slate-50 shrink-0 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-2">
            {allowEdit && (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onEdit(detail)}>
                <Edit2 className="w-3.5 h-3.5 mr-1.5" /> แก้ไข (F5)
              </Button>
            )}
            {allowCancel && !confirmCancel && (
              <Button size="sm" variant="outline" className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50" onClick={() => setConfirmCancel(true)}>
                <Ban className="w-3.5 h-3.5 mr-1.5" /> ยกเลิกคืนเงิน (F21)
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => onPrint(detail)}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์ซ้ำ (F8)
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>ปิด (F3)</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
