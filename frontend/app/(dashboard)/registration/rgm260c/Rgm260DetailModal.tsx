"use client"

import React, { useState } from "react"
import { AlertCircle, Ban, Edit2, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-xl">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              รายละเอียดใบรับเงินแทนทะเบียน เลขที่ {detail.doc_prefix}{detail.doc_no_fmt}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่ {detail.receipt_date}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {err && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{err}</span>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div><span className="text-slate-500 block">ลูกค้า</span><span className="font-semibold text-slate-900">{detail.customer_code} — {detail.customer_name}</span></div>
            <div><span className="text-slate-500 block">วิธีรับเงิน</span><span className="font-semibold text-slate-900">{detail.payment_method_label} ({detail.bank_code})</span></div>
            <div><span className="text-slate-500 block">เลขที่เช็ค / วันครบกำหนด</span><span className="font-semibold text-slate-900">{detail.cheque_no || "-"} {detail.cheque_due_date ? `(${detail.cheque_due_date})` : ""}</span></div>
            <div><span className="text-slate-500 block">ยอดรับสุทธิ</span><span className="font-bold text-emerald-700 text-sm">{fmtMoney(detail.amount)} บาท</span></div>
            <div className="col-span-2 md:col-span-4"><span className="text-slate-500">รายละเอียด: </span><span className="text-slate-800">{detail.notes || "-"}</span></div>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 mb-2">รายการตัดยอดรับเงิน</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-3 py-2 text-left">ลำดับ</th>
                    <th className="px-3 py-2 text-left">แผนก</th>
                    <th className="px-3 py-2 text-left">อ้างอิงใบคำขอ</th>
                    <th className="px-3 py-2 text-left">ประเภทเงินรับแทน</th>
                    <th className="px-3 py-2 text-right">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.allocations.map((a) => (
                    <tr key={a.seq}>
                      <td className="px-3 py-2">{a.seq}</td>
                      <td className="px-3 py-2">{a.department} {a.department_name}</td>
                      <td className="px-3 py-2 font-mono">{a.is_advance ? "รับเงินล่วงหน้า" : `${a.ref_doc_no} (${a.ref_date || "-"})`}</td>
                      <td className="px-3 py-2">{a.receipt_type} — {a.receipt_type_name}</td>
                      <td className={`px-3 py-2 text-right font-semibold ${a.is_cpn ? "text-rose-600" : "text-slate-900"}`}>
                        {a.is_cpn ? `(${fmtMoney(a.amount)})` : fmtMoney(a.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 mb-2">รายการบันทึกบัญชี</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-3 py-2 text-left">ลำดับ</th>
                    <th className="px-3 py-2 text-left">หน่วยงาน</th>
                    <th className="px-3 py-2 text-left">รหัสบัญชี</th>
                    <th className="px-3 py-2 text-left">ชื่อบัญชี</th>
                    <th className="px-3 py-2 text-right">เดบิต</th>
                    <th className="px-3 py-2 text-right">เครดิต</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.gl_lines.map((g, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2">{g.seq || idx + 1}</td>
                      <td className="px-3 py-2 font-mono">{g.prefix}</td>
                      <td className="px-3 py-2 font-mono">{g.acct_code}</td>
                      <td className="px-3 py-2">{g.acct_name || "-"}</td>
                      <td className="px-3 py-2 text-right">{g.dcr === "D" ? fmtMoney(g.amount) : "-"}</td>
                      <td className="px-3 py-2 text-right">{g.dcr === "C" ? fmtMoney(g.amount) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {confirmCancel && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-rose-800 font-semibold">
                ยืนยันยกเลิกใบรับเงินแทนและตั้งคืนยอดค้างรับ/ตั้งคืนเงินลูกค้าใช่หรือไม่?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="outline" onClick={() => setConfirmCancel(false)} disabled={cancelling}>ไม่ยกเลิก</Button>
                <Button size="sm" className="bg-rose-600 hover:bg-rose-700 text-white" onClick={handleCancel} disabled={cancelling}>
                  {cancelling ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกคืนเงิน"}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-slate-200 bg-slate-50 rounded-b-xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!detail.is_cancelled && (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onEdit(detail)}>
                <Edit2 className="w-3.5 h-3.5 mr-1.5" /> แก้ไขรายการ
              </Button>
            )}
            {!detail.is_cancelled && (detail.company_code === "88" || detail.company_code === "99") && !confirmCancel && (
              <Button size="sm" variant="outline" className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50" onClick={() => setConfirmCancel(true)}>
                <Ban className="w-3.5 h-3.5 mr-1.5" /> ยกเลิก (คืนเงิน)
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => onPrint(detail)}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์เอกสาร
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>ปิดหน้าต่าง</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
