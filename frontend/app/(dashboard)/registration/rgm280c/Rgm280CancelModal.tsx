"use client"

import React, { useState } from "react"
import { AlertCircle, Ban, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fmtMoney, Rgm280VoucherDetail } from "./types"

interface Props {
  detail: Rgm280VoucherDetail
  onClose: () => void
  onCancelled: (msg: string) => void
}

export function Rgm280CancelModal({ detail, onClose, onCancelled }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState("")

  const handleConfirmCancel = async () => {
    setErr("")
    setSubmitting(true)
    try {
      const res = await fetch(
        `/api/v1/registration/rgm280c/vouchers/${detail.yar}/${detail.company_code}/${detail.branch_code}/${detail.doc_no}/cancel`,
        { method: "POST" }
      )
      const data = await res.json()
      if (!res.ok) {
        setErr(data.detail || "ไม่สามารถยกเลิกใบเบิกเงินทดรองจ่ายได้")
        setSubmitting(false)
        return
      }
      onCancelled(data.message || "ยกเลิกใบเบิกเงินทดรองจ่ายเรียบร้อยแล้ว")
    } catch {
      setErr("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-xl">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              ตรวจสอบรายการเพื่อยกเลิกใบเบิกเงินทดรองจ่าย เลขที่ {detail.doc_no_fmt}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่ {detail.doc_date}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {err && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /><span>{err}</span>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div><span className="text-slate-500 block">ประเภทค่าใช้จ่าย</span><span className="font-semibold text-slate-900">{detail.reg_type_label}</span></div>
            <div><span className="text-slate-500 block">จำนวนรถ</span><span className="font-semibold text-slate-900">{detail.totals.vehicle_count} คัน</span></div>
            <div><span className="text-slate-500 block">สถานะปัจจุบัน</span><span className="font-semibold text-slate-900">{detail.status_label}</span></div>
            <div><span className="text-slate-500 block">ยอดรวมที่ขอเบิก</span><span className="font-bold text-rose-700 text-sm">{fmtMoney(detail.totals.grand_total)} บาท</span></div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left">ที่</th>
                  <th className="px-3 py-2 text-left">ใบคำขอ / รุ่นรถ</th>
                  <th className="px-3 py-2 text-left">เลขตัวถัง / เลขเครื่อง</th>
                  <th className="px-3 py-2 text-left">ลูกค้า</th>
                  <th className="px-3 py-2 text-right">ค่าทะเบียน</th>
                  <th className="px-3 py-2 text-right">ค่าอื่นๆ</th>
                  <th className="px-3 py-2 text-right">รวมเบิก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items.map((it) => (
                  <tr key={it.seq}>
                    <td className="px-3 py-2">{it.seq}</td>
                    <td className="px-3 py-2"><div className="font-mono font-semibold">{it.cust_order_no}</div><div className="text-slate-500">{it.model_name}</div></td>
                    <td className="px-3 py-2 font-mono"><div>{it.chassis_no}</div><div className="text-slate-500">{it.engine_no}</div></td>
                    <td className="px-3 py-2">{it.customer_name}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(it.reg_amt)}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(it.oth_amt)}</td>
                    <td className="px-3 py-2 text-right font-semibold">{fmtMoney(it.total_amt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!detail.can_edit_cancel && !detail.is_cancelled && (
            <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800 font-semibold">
              ใบเบิกนี้ถูกเคลียร์หรือดำเนินการแล้ว ไม่สามารถยกเลิกได้
            </div>
          )}

          {confirming && detail.can_edit_cancel && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-rose-800 font-semibold">
                ยืนยันยกเลิกใบเบิกเงินทดรองจ่ายเลขที่ {detail.doc_no_fmt} และคืนสถานะรถค้างเบิกทั้งหมดใช่หรือไม่?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="outline" onClick={() => setConfirming(false)} disabled={submitting}>ไม่ยกเลิก</Button>
                <Button size="sm" className="bg-rose-600 hover:bg-rose-700 text-white" onClick={handleConfirmCancel} disabled={submitting}>
                  {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบเบิก"}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 rounded-b-xl flex items-center justify-between">
          <div>
            {detail.can_edit_cancel && !confirming && (
              <Button size="sm" className="bg-rose-600 hover:bg-rose-700 text-white" onClick={() => setConfirming(true)}>
                <Ban className="w-3.5 h-3.5 mr-1.5" /> ยกเลิกใบเบิกเงินทดรองจ่าย
              </Button>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={onClose}>ปิดหน้าต่าง</Button>
        </div>
      </div>
    </div>
  )
}
