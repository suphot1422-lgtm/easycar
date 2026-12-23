"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Ban, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { fmtThaiMoney, RED_API_BASE } from "../_shared/redUtils"
import { ClearedChequeDetail } from "./types"

interface Props {
  detail: ClearedChequeDetail | null
  initialCancelMode?: boolean
  onClose: () => void
  onCancelled: (message: string) => void
}

export function Rpm240DetailModal({
  detail,
  initialCancelMode = false,
  onClose,
  onCancelled,
}: Props) {
  const [confirmCancel, setConfirmCancel] = useState(initialCancelMode)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  useEffect(() => {
    setConfirmCancel(initialCancelMode)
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
      const res = await fetch(`${RED_API_BASE}/rpm240c/cancel-clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [
            {
              yar: detail.yar,
              company_code: detail.company_code,
              branch_code: detail.branch_code,
              doc_code: detail.doc_code,
              doc_no_num: detail.doc_no_num,
              seq_no: detail.seq_no,
              gl_doc_no_num: detail.gl_doc_no_num,
              gl_doc_date_ymd: detail.gl_doc_date_ymd,
              gl_yar: detail.gl_yar,
              gl_prd: detail.gl_prd,
            },
          ],
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกการตัดบัญชีเช็คได้")
        return
      }
      onCancelled(
        data.message ||
          `ยกเลิกการตัดบัญชีเช็คเลขที่เอกสาร ${detail.doc_no} คืนสถานะรอหักบัญชีเรียบร้อยแล้ว`
      )
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <span>
                รายละเอียดเช็คหักบัญชีธนาคาร — ใบสำคัญ {detail.doc_no}
                {detail.cheque_no ? ` (เช็ค ${detail.cheque_no})` : ""}
              </span>
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  isCancelled
                    ? "bg-rose-950/60 text-rose-200 border-rose-500"
                    : "bg-emerald-950/60 text-emerald-200 border-emerald-500"
                )}
              >
                {isCancelled ? "ยกเลิก" : "ปกติ"}
              </Badge>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่ตัดบัญชี {detail.clear_date || detail.gl_doc_date || "-"}
            </p>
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
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-rose-800 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div>
                    ยืนยันการยกเลิกการตัดบัญชีเช็ค ใบสำคัญ {detail.doc_no} ยอดเงิน {fmtThaiMoney(detail.amount)} บาท
                  </div>
                  <div className="text-[11px] font-normal text-rose-700 mt-0.5">
                    ระบบจะคืนสถานะเช็คกลับเป็น &quot;รอหักบัญชี&quot; และยกเลิกใบสำคัญลงบัญชีตัดเช็คเลขที่ {detail.gl_doc_no || "-"} ให้อัตโนมัติ
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmCancel(false)}
                  className="h-7 text-xs bg-white"
                >
                  ไม่ยกเลิก
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={cancelling}
                  onClick={handleConfirmCancel}
                  className="h-7 text-xs bg-rose-700 hover:bg-rose-800 text-white"
                >
                  {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกการตัดบัญชี"}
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

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div>
              <span className="text-[11px] text-slate-500 block">เลขที่ใบสำคัญเช็ค</span>
              <span className="font-mono font-bold text-slate-900">{detail.doc_no}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">วันที่ใบสำคัญ / วันที่เช็ค</span>
              <span className="font-mono font-semibold text-slate-800">
                {detail.doc_date || "-"} / {detail.cheque_date || "-"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ธนาคาร / เลขที่เช็ค</span>
              <span className="font-semibold text-slate-800">
                {detail.bank_code} {detail.bank_name ? `(${detail.bank_name})` : ""} ·{" "}
                <span className="font-mono">{detail.cheque_no || "-"}</span>
              </span>
            </div>
            <div className="md:text-right">
              <span className="text-[11px] text-slate-500 block">จำนวนเงินตัดบัญชี</span>
              <span className="font-mono font-bold text-sm text-emerald-700">
                {fmtThaiMoney(detail.amount)} บาท
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">เลขที่ใบสำคัญตัดบัญชี</span>
              <span className="font-mono font-bold text-emerald-800">{detail.gl_doc_no || "-"}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">วันที่ตัดบัญชี</span>
              <span className="font-mono font-semibold text-slate-800">
                {detail.clear_date || detail.gl_doc_date || "-"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ลูกค้า</span>
              <span className="font-semibold text-slate-800">
                {detail.customer_code ? `${detail.customer_code} — ` : ""}
                {detail.customer_name || "-"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">เลขตัวถัง</span>
              <span className="font-mono text-slate-700">{detail.chassis_no || "-"}</span>
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-800">
              รายการลงบัญชีแยกประเภทตัดเช็คหักบัญชี ({detail.gl_lines.length} บรรทัด)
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
                      ไม่พบรายการลงบัญชีที่ใช้งาน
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
          <div>
            {detail.is_cancellable && !isCancelled && !confirmCancel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmCancel(true)}
                className="h-7 text-xs border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                <Ban className="w-3.5 h-3.5 mr-1.5" />
                ยกเลิกการตัดบัญชี
              </Button>
            )}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </div>
    </div>
  )
}
