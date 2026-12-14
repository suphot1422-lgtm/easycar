"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Ban, Edit2, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { fmtThaiMoney, RED_API_BASE } from "../_shared/redUtils"
import { PrintCancelData, ReceiptDetail } from "./types"

interface Props {
  detail: ReceiptDetail | null
  initialCancelMode?: boolean
  onClose: () => void
  onEdit: (detail: ReceiptDetail) => void
  onPrint: (detail: ReceiptDetail) => void
  onCancelled: (message: string, cancelPrintData?: PrintCancelData) => void
}

export function Rpm210DetailModal({
  detail,
  initialCancelMode = false,
  onClose,
  onEdit,
  onPrint,
  onCancelled,
}: Props) {
  const [confirmCancel, setConfirmCancel] = useState(initialCancelMode)
  const [cancelReason, setCancelReason] = useState("")
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  useEffect(() => {
    setConfirmCancel(initialCancelMode)
    setCancelReason("")
    setCancelError(null)
  }, [detail, initialCancelMode])

  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12") {
        e.preventDefault()
        if (confirmCancel) setConfirmCancel(false)
        else onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [detail, confirmCancel, onClose])

  if (!detail) return null

  const isCancelled = detail.status_flag === "I"

  const handleConfirmCancel = async () => {
    setCancelError(null)
    setCancelling(true)
    try {
      const res = await fetch(
        `${RED_API_BASE}/rpm210c/receipts/${detail.yar}/${detail.company_code}/${detail.branch_code}/${detail.doc_no}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกใบรับเงินมัดจำได้")
        return
      }
      onCancelled(
        data.message || `ยกเลิกใบรับเงินมัดจำเลขที่ ${detail.doc_no_fmt} เรียบร้อยแล้ว`,
        data.print_data
      )
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <span>รายละเอียดใบรับเงินมัดจำป้ายแดง เลขที่ {detail.doc_no_fmt}</span>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[11px]",
                    isCancelled
                      ? "bg-rose-950/60 text-rose-200 border-rose-500"
                      : "bg-emerald-950/60 text-emerald-200 border-emerald-500"
                  )}
                >
                  {isCancelled ? "ยกเลิกแล้ว" : "ปกติ"}
                </Badge>
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่รับเงิน {detail.receipt_date}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-800">
          {confirmCancel && detail.is_cancellable && !isCancelled && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 space-y-3">
              <div className="flex items-start gap-2 text-rose-800 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div>
                    ยืนยันการยกเลิกใบรับเงินมัดจำป้ายแดง เลขที่ {detail.doc_no_fmt} (จำนวน {fmtThaiMoney(detail.amount)} บาท)
                  </div>
                  <div className="text-[11px] font-normal text-rose-700 mt-0.5">
                    ระบบจะคืนสถานะทะเบียนป้ายแดงเป็น &quot;ว่าง&quot; ยกเลิกรายการลงบัญชี และสร้างรายการเจ้าหนี้รอคืนเงินให้ลูกค้าอัตโนมัติ (หากต้องการแก้ไขข้อมูลผิดพลาด กรุณากดปุ่ม &quot;แก้ไข&quot; แทนการยกเลิก)
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="ระบุเหตุผลการยกเลิก (ถ้ามี)..."
                  className="h-8 flex-1 min-w-[220px] bg-white border-rose-300 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={cancelling}
                  onClick={handleConfirmCancel}
                  className="h-8 text-xs bg-rose-700 hover:bg-rose-800 text-white"
                >
                  {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกและพิมพ์รายงาน"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmCancel(false)}
                  className="h-8 text-xs bg-white"
                >
                  ไม่ยกเลิก
                </Button>
              </div>
              {cancelError && (
                <div className="rounded border border-rose-400 bg-white px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{cancelError}</span>
                </div>
              )}
            </div>
          )}

          {!detail.is_editable && !isCancelled && detail.lock_reason && (
            <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{detail.lock_reason}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div>
              <span className="text-[11px] text-slate-500 block">ลูกค้า</span>
              <span className="font-semibold text-slate-900">
                {detail.customer_code} — {detail.customer_name}
              </span>
              {detail.customer_tax_id && (
                <span className="block text-[11px] font-mono text-slate-500">
                  เลขผู้เสียภาษี: {detail.customer_tax_id}
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ที่อยู่ / โทรศัพท์</span>
              <span className="text-slate-700">{detail.customer_address || "-"}</span>
              {detail.customer_phone && (
                <span className="block text-[11px] text-slate-500">โทร. {detail.customer_phone}</span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ใบคำขอ / รุ่นรถ / ตัวถัง</span>
              <span className="font-mono font-semibold text-slate-800">
                {detail.order_year}/{detail.order_no_fmt || detail.order_no}
              </span>
              <span className="block text-slate-700">
                {[detail.brand_name, detail.product_name].filter(Boolean).join(" ") || "-"}
              </span>
              <span className="block font-mono text-[11px] text-slate-500">
                {detail.chassis_no || "-"} {detail.engine_no ? `/ ${detail.engine_no}` : ""}
              </span>
            </div>
            <div className="md:text-right">
              <span className="text-[11px] text-slate-500 block">การชำระเงิน</span>
              <span className="font-semibold text-slate-900">{detail.payment_method_label}</span>
              <span className="block text-slate-600">
                ธนาคาร {detail.bank_code} {detail.bank_name ? `(${detail.bank_name})` : ""}
              </span>
              {detail.cheque_no && (
                <span className="block font-mono text-[11px] text-slate-600">
                  เลขที่ {detail.cheque_no} {detail.cheque_date ? `(${detail.cheque_date})` : ""}
                </span>
              )}
              <span className="block font-mono font-bold text-sm text-rose-700 mt-1">
                {fmtThaiMoney(detail.amount)} บาท
              </span>
            </div>
          </div>

          {detail.remark && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
              <span className="text-slate-500 mr-2">หมายเหตุ:</span>
              <span className="font-medium text-slate-800">{detail.remark}</span>
            </div>
          )}

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-800">
              รายการทะเบียนป้ายแดงที่จัดสรร ({detail.plates.length} ป้าย)
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-center w-14">ลำดับ</th>
                  <th className="px-3 py-2 text-left">แผนก</th>
                  <th className="px-3 py-2 text-left">จังหวัด</th>
                  <th className="px-3 py-2 text-center">ทะเบียนป้ายแดง</th>
                  <th className="px-3 py-2 text-right">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.plates.map((p, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 text-center font-mono">{p.seq || idx + 1}</td>
                    <td className="px-3 py-2">
                      {p.department} {p.department_name ? `— ${p.department_name}` : ""}
                    </td>
                    <td className="px-3 py-2">
                      {p.province_code} {p.province_name ? `— ${p.province_name}` : ""}
                    </td>
                    <td className="px-3 py-2 text-center font-mono font-bold text-rose-700">
                      {p.full_plate}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">
                      {fmtThaiMoney(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-800">
              รายการลงบัญชีแยกประเภท ({detail.gl_lines.length} บรรทัด)
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-2.5 py-2 text-center w-12">ลำดับ</th>
                  <th className="px-2.5 py-2 text-center">หน่วยงาน</th>
                  <th className="px-2.5 py-2 text-left">รหัสบัญชี</th>
                  <th className="px-2.5 py-2 text-left">ชื่อบัญชี</th>
                  <th className="px-2.5 py-2 text-left">คำอธิบาย</th>
                  <th className="px-2.5 py-2 text-right">เดบิต</th>
                  <th className="px-2.5 py-2 text-right">เครดิต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.gl_lines.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-slate-400">
                      ไม่มีรายการบัญชีที่ใช้งาน (เอกสารถูกยกเลิกแล้ว)
                    </td>
                  </tr>
                ) : (
                  detail.gl_lines.map((g, idx) => (
                    <tr key={idx}>
                      <td className="px-2.5 py-1.5 text-center font-mono">{g.seq}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{g.prefix}</td>
                      <td className="px-2.5 py-1.5 font-mono font-bold">{g.acct_code}</td>
                      <td className="px-2.5 py-1.5">{g.acct_name || "-"}</td>
                      <td className="px-2.5 py-1.5 text-slate-600">{g.narration}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono">
                        {g.debit_amount > 0 ? fmtThaiMoney(g.debit_amount) : "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono">
                        {g.credit_amount > 0 ? fmtThaiMoney(g.credit_amount) : "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {detail.is_editable && !isCancelled && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onEdit(detail)}
                className="h-8 text-xs border-slate-300"
              >
                <Edit2 className="w-3.5 h-3.5 mr-1.5" />
                แก้ไขใบรับเงิน (F5)
              </Button>
            )}
            {detail.is_cancellable && !isCancelled && !confirmCancel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmCancel(true)}
                className="h-8 text-xs border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                <Ban className="w-3.5 h-3.5 mr-1.5" />
                ยกเลิกใบรับเงิน
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => onPrint(detail)}
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              {isCancelled ? "พิมพ์รายงานยกเลิก" : "พิมพ์ใบรับเงินมัดจำ (F8)"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-8 text-xs">
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
