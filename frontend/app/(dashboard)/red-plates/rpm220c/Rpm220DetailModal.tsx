"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Ban, CreditCard, Edit2, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { fmtThaiInt, fmtThaiMoney, RED_API_BASE } from "../_shared/redUtils"
import { AdvanceDetail } from "./types"

interface Props {
  detail: AdvanceDetail | null
  initialCancelMode?: boolean
  onClose: () => void
  onEdit: (detail: AdvanceDetail) => void
  onPrint: (detail: AdvanceDetail) => void
  onCancelled: (message: string) => void
}

export function Rpm220DetailModal({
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
      } else if (e.key === "F5" && detail.is_editable && detail.status_flag !== "I") {
        e.preventDefault()
        onEdit(detail)
      } else if (e.key === "F8") {
        e.preventDefault()
        onPrint(detail)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [detail, confirmCancel, onClose, onEdit, onPrint])

  if (!detail) return null

  const isCancelled = detail.status_flag === "I"

  const handleConfirmCancel = async () => {
    setCancelError(null)
    setCancelling(true)
    try {
      const res = await fetch(
        `${RED_API_BASE}/rpm220c/advances/${detail.yar}/${detail.company_code}/${detail.branch_code}/${detail.doc_no}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกใบเบิกเงินทดรองจ่ายได้")
        return
      }
      onCancelled(
        data.message || `ยกเลิกใบเบิกเงินทดรองจ่ายเลขที่ ${detail.doc_no_fmt} เรียบร้อยแล้ว`
      )
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <span>รายละเอียดใบเบิกเงินทดรองจ่าย เลขที่ {detail.doc_no_fmt}</span>
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  isCancelled
                    ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-700"
                    : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                )}
              >
                {isCancelled ? "ยกเลิก" : "ปกติ"}
              </Badge>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่เบิก {detail.doc_date}
            </p>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-800 dark:text-slate-200">
          {confirmCancel && detail.is_cancellable && !isCancelled && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 space-y-3">
              <div className="flex items-start gap-2 text-rose-800 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div>
                    ยืนยันการยกเลิกใบเบิกเงินทดรองจ่าย เลขที่ {detail.doc_no_fmt} ({fmtThaiInt(detail.item_count)} คัน · ยอดรวม {fmtThaiMoney(detail.total_amount)} บาท)
                  </div>
                  <div className="text-[11px] font-normal text-rose-700 mt-0.5">
                    ระบบจะคืนสถานะรายการเงินมัดจำป้ายแดงทั้งหมดกลับเป็น &quot;รอเบิกทดรอง&quot; และยกเลิกรายการลงบัญชีแยกประเภทให้อัตโนมัติ
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="ระบุเหตุผลการยกเลิก (ถ้ามี)..."
                  className="h-7 flex-1 min-w-[220px] bg-white border-rose-300 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={cancelling}
                  onClick={handleConfirmCancel}
                  className="h-7 text-xs bg-rose-700 hover:bg-rose-800 text-white"
                >
                  {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบเบิก"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmCancel(false)}
                  className="h-7 text-xs bg-white"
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

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
            <div>
              <span className="text-[11px] text-slate-500 block">เลขที่ใบเบิกทดรอง</span>
              <span className="font-mono font-bold text-slate-900">{detail.doc_no_fmt}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">วันที่เบิก</span>
              <span className="font-mono font-semibold text-slate-800">{detail.doc_date}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">แผนก</span>
              <span className="font-semibold text-slate-800">
                {detail.department} {detail.department_name ? `— ${detail.department_name}` : ""}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">จำนวนคันที่เบิก</span>
              <span className="font-mono font-bold text-slate-900">{fmtThaiInt(detail.item_count)} คัน</span>
            </div>
            <div className="md:text-right">
              <span className="text-[11px] text-slate-500 block">ยอดรวมเบิกทดรอง</span>
              <span className="font-mono font-bold text-sm text-rose-700">
                {fmtThaiMoney(detail.total_amount)} บาท
              </span>
            </div>
          </div>

          {detail.cheque && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                <CreditCard className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>ข้อมูลเช็คสั่งจ่าย</span>
              </div>
              <div className="flex flex-wrap items-center gap-5 text-xs">
                <div>
                  <span className="text-slate-500">เลขที่เช็ค: </span>
                  <span className="font-mono font-bold text-slate-900">{detail.cheque.cheque_no || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500">วันที่เช็ค: </span>
                  <span className="font-mono font-semibold text-slate-800">{detail.cheque.cheque_date || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500">ประเภท: </span>
                  <span className="font-medium text-slate-800">
                    {detail.cheque.pay_in_type === "U" ? "เช็คต่างจังหวัด" : "เช็คในเขต"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">ธนาคาร: </span>
                  <span className="font-medium text-slate-800">
                    {detail.cheque.bank_code} {detail.cheque.bank_name ? `(${detail.cheque.bank_name})` : ""}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">สถานะ: </span>
                  <Badge variant="outline" className="bg-white text-emerald-800 border-emerald-300 text-[11px]">
                    {detail.cheque.is_editable ? "ออกเช็คแล้ว (รอตัดบัญชี)" : "ตัดบัญชีเช็คแล้ว"}
                  </Badge>
                </div>
              </div>
            </div>
          )}

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-800">
              รายการมัดจำป้ายแดงที่เบิกทดรอง ({fmtThaiInt(detail.items.length)} รายการ)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-2.5 py-2 text-center">ลำดับ</th>
                    <th className="px-2.5 py-2 text-center">เลขที่รับมัดจำ</th>
                    <th className="px-2.5 py-2 text-center">วันที่รับ</th>
                    <th className="px-2.5 py-2 text-left">รุ่นรถ</th>
                    <th className="px-2.5 py-2 text-center">เลขใบจอง</th>
                    <th className="px-2.5 py-2 text-center">เลขเครื่อง</th>
                    <th className="px-2.5 py-2 text-center">เลขตัวถัง</th>
                    <th className="px-2.5 py-2 text-left">ชื่อลูกค้า</th>
                    <th className="px-2.5 py-2 text-center">เลขใบกำกับภาษี</th>
                    <th className="px-2.5 py-2 text-center">วันที่ใบกำกับ</th>
                    <th className="px-2.5 py-2 text-center">ป้ายแดง</th>
                    <th className="px-2.5 py-2 text-right">จำนวนเงิน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.items.map((it, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.seq || idx + 1}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono font-semibold text-slate-900">
                        {it.adv_rec_no_fmt || it.adv_rec_no}
                      </td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.adv_rec_date || "-"}</td>
                      <td className="px-2.5 py-1.5">{it.product_name || it.product_code || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.order_no_fmt || it.order_no || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.engine_no || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.chassis_no || "-"}</td>
                      <td className="px-2.5 py-1.5">{it.customer_name || it.customer_code || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.tax_inv_no || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.tax_inv_date || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono font-bold text-rose-700">
                        {it.red_plate || "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono font-semibold">
                        {fmtThaiMoney(it.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                      ไม่มีรายการบัญชีที่ใช้งาน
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

        <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {detail.is_editable && !isCancelled && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onEdit(detail)}
                className="h-7 text-xs border-slate-300 dark:border-slate-700"
              >
                <Edit2 className="w-3.5 h-3.5 mr-1.5" />
                แก้ไขใบเบิก (F5)
              </Button>
            )}
            {detail.is_cancellable && !isCancelled && !confirmCancel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmCancel(true)}
                className="h-7 text-xs border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Ban className="w-3.5 h-3.5 mr-1.5" />
                ยกเลิกใบเบิก
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!isCancelled && (
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => onPrint(detail)}
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบขออนุมัติ / เช็ค (F8)
              </Button>
            )}
            <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
