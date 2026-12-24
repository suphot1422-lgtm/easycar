"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Ban, Edit2, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { fmtThaiInt, fmtThaiMoney, RED_API_BASE } from "../_shared/redUtils"
import { ReturnDetail } from "./types"

interface Props {
  detail: ReturnDetail | null
  initialCancelMode?: boolean
  onClose: () => void
  onEdit: (detail: ReturnDetail) => void
  onPrint: (detail: ReturnDetail) => void
  onCancelled: (message: string) => void
}

export function Rpm230DetailModal({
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
      } else if (e.key === "F8" && detail.status_flag !== "I") {
        e.preventDefault()
        onPrint(detail)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [detail, confirmCancel, onClose, onEdit, onPrint])

  if (!detail) return null

  const isCancelled = detail.status_flag === "I"
  const isGe19 = detail.year_mode === "ge19"

  const handleConfirmCancel = async () => {
    setCancelError(null)
    setCancelling(true)
    try {
      const res = await fetch(
        `${RED_API_BASE}/rpm230c/returns/${detail.yar}/${detail.company_code}/${detail.branch_code}/${detail.doc_no}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกใบคืนเงินทดรองจ่ายได้")
        return
      }
      onCancelled(
        data.message || `ยกเลิกใบคืนเงินทดรองจ่ายเลขที่ ${detail.doc_no_fmt} เรียบร้อยแล้ว`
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
            <h3 className="text-sm font-bold flex flex-wrap items-center gap-2">
              <span>รายละเอียดใบคืนเงินทดรองจ่าย เลขที่ {detail.doc_no_fmt}</span>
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
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  isGe19
                    ? "bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border-sky-300 dark:border-sky-600"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600"
                )}
              >
                {isGe19 ? "ปี พ.ศ. 2562 เป็นต้นไป (มีใบลดหนี้)" : "ปี พ.ศ. 2561 ลงไป"}
              </Badge>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่คืน {detail.doc_date}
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
                    ยืนยันการยกเลิกใบคืนเงินทดรองจ่าย เลขที่ {detail.doc_no_fmt} ({fmtThaiInt(detail.item_count)} คัน · ยอดรวม {fmtThaiMoney(detail.total_amount)} บาท)
                  </div>
                  <div className="text-[11px] font-normal text-rose-700 mt-0.5">
                    ระบบจะคืนสถานะรายการเบิกทดรองกลับเป็นค้างคืน คืนสถานะทะเบียนป้ายแดง และยกเลิกรายการบัญชีแยกประเภท{isGe19 ? "รวมถึงรายการใบลดหนี้ภาษีขาย" : ""}ให้อัตโนมัติ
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
                  {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบคืนทดรอง"}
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
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
            <div>
              <span className="text-[11px] text-slate-500 block">เลขที่ใบคืนทดรอง</span>
              <span className="font-mono font-bold text-slate-900">{detail.doc_no_fmt}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">วันที่คืน</span>
              <span className="font-mono font-semibold text-slate-800">{detail.doc_date}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">อ้างอิงใบเบิกทดรอง</span>
              <span className="font-mono font-semibold text-slate-800">
                {detail.adv_doc_no_fmt || "-"}
                {detail.adv_doc_date ? ` (${detail.adv_doc_date})` : ""}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">แผนก / จำนวนคัน</span>
              <span className="font-semibold text-slate-800">
                {detail.department || "01"} ·{" "}
                <strong className="font-mono">{fmtThaiInt(detail.item_count)} คัน</strong>
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ก่อนภาษี / ภาษี 7%</span>
              <span className="font-mono font-semibold text-slate-800">
                {isGe19
                  ? `${fmtThaiMoney(detail.vat_base_amount)} / ${fmtThaiMoney(detail.vat_amount)}`
                  : "ไม่แยกภาษี"}
              </span>
            </div>
            <div className="md:text-right">
              <span className="text-[11px] text-slate-500 block">ยอดรวมคืนทดรอง</span>
              <span className="font-mono font-bold text-sm text-rose-700">
                {fmtThaiMoney(detail.total_amount)} บาท
              </span>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-800">
              รายการคืนเงินมัดจำป้ายแดง ({fmtThaiInt(detail.items.length)} รายการ)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-2.5 py-2 text-center">ลำดับ</th>
                    <th className="px-2.5 py-2 text-center">อ้างอิงใบเบิก</th>
                    <th className="px-2.5 py-2 text-center">เลขที่ใบรับมัดจำ</th>
                    <th className="px-2.5 py-2 text-center">วันที่รับ</th>
                    <th className="px-2.5 py-2 text-left">ลูกค้า</th>
                    <th className="px-2.5 py-2 text-center">เลขใบจอง</th>
                    <th className="px-2.5 py-2 text-center">เลขเครื่อง</th>
                    <th className="px-2.5 py-2 text-center">เลขตัวถัง</th>
                    <th className="px-2.5 py-2 text-center">ทะเบียนป้ายแดง</th>
                    <th className="px-2.5 py-2 text-center">ใบกำกับภาษี</th>
                    <th className="px-2.5 py-2 text-right">จำนวนเงิน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.items.map((it, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.seq || idx + 1}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono text-slate-700">
                        {it.adv_doc_no_fmt || detail.adv_doc_no_fmt || "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-center font-mono font-semibold text-slate-900">
                        {it.adv_rec_no_fmt || it.adv_rec_no || "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.adv_rec_date || "-"}</td>
                      <td className="px-2.5 py-1.5">
                        {it.customer_name || it.customer_code || "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-center font-mono">
                        {it.order_no_fmt || it.order_no || "-"}
                      </td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.engine_no || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{it.chassis_no || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono font-bold text-rose-700">
                        {it.red_plate || "-"}
                        {it.province_name ? ` (${it.province_name})` : ""}
                      </td>
                      <td className="px-2.5 py-1.5 text-center font-mono">
                        {it.tax_inv_no || "-"}
                        {it.tax_inv_date ? ` (${it.tax_inv_date})` : ""}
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

          {detail.vat_lines && detail.vat_lines.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
                <span>รายการภาษีขาย / ใบลดหนี้ ({detail.vat_lines.length} รายการ)</span>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[11px]",
                    detail.vat_posted
                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                      : "bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border-sky-300 dark:border-sky-700"
                  )}
                >
                  {detail.vat_posted ? "โอนยื่นภาษีขายแล้ว" : "รอโอนยื่นภาษีขาย"}
                </Badge>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="px-2.5 py-2 text-center w-12">ลำดับ</th>
                    <th className="px-2.5 py-2 text-left">รายการ</th>
                    <th className="px-2.5 py-2 text-center">เลขตัวถัง</th>
                    <th className="px-2.5 py-2 text-center">อ้างอิงรับมัดจำ</th>
                    <th className="px-2.5 py-2 text-right">ฐานภาษี</th>
                    <th className="px-2.5 py-2 text-right">ภาษีมูลค่าเพิ่ม</th>
                    <th className="px-2.5 py-2 text-center">สถานะภาษี</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {detail.vat_lines.map((sv, idx) => (
                    <tr key={idx}>
                      <td className="px-2.5 py-1.5 text-center font-mono">{sv.seq || idx + 1}</td>
                      <td className="px-2.5 py-1.5">{sv.description || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">{sv.chassis_no || "-"}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono">
                        {sv.adv_rec_no || "-"}
                        {sv.adv_rec_date ? ` (${sv.adv_rec_date})` : ""}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono">
                        {fmtThaiMoney(Number(sv.base_amount || 0))}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono">
                        {fmtThaiMoney(Number(sv.vat_amount || 0))}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10.5px]",
                            sv.vat_posted
                              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                          )}
                        >
                          {sv.vat_status_label || (sv.vat_posted ? "โอนยื่นภาษีขายแล้ว" : "รอโอนยื่นภาษีขาย")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100">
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
                แก้ไขใบคืนทดรอง (F5)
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
                ยกเลิกใบคืนทดรอง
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
                {isGe19 ? "พิมพ์ใบเคลียร์ / ใบลดหนี้ (F8)" : "พิมพ์ใบเคลียร์เงินทดรอง (F8)"}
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
