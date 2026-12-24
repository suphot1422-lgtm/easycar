"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, CheckCircle2, CreditCard, Printer } from "lucide-react"
import { printElement } from "@/lib/print-utils"
import { ChequeDetailResponse, fmtMoney, PendingChequeItem } from "./types"

interface DetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: ChequeDetailResponse | null
  loading: boolean
}

export function ChequeDetailModal({ open, onOpenChange, detail, loading }: DetailModalProps) {
  const printId = "rgm270-cheque-detail-print"
  const c = detail?.cheque
  const companyTitle =
    c?.company_name ||
    (c?.company_code === "88" ? "บัญชีผู้บริหาร" : "บริษัท ระยองอีซูซุเซลส์ จำกัด")

  const handlePrint = useCallback(() => {
    if (!c) return
    printElement(printId, `ใบสำคัญเช็คหักบัญชี ${c.cheque_no}`)
  }, [c])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      } else if (e.key === "F8" && c && !loading) {
        e.preventDefault()
        handlePrint()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, c, loading, onOpenChange, handlePrint])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="shrink-0 px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-700" />
            รายละเอียดเช็คหักบัญชีธนาคาร
          </DialogTitle>
          {c && (
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
              {c.status_label}
            </Badge>
          )}
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto p-5 text-xs">
          {loading || !c ? (
            <div className="py-12 text-center text-slate-400">กำลังโหลดรายละเอียด...</div>
          ) : (
            <div id={printId} className="space-y-4 bg-white text-slate-900">
              <div className="border-b-2 border-slate-900 pb-2 text-center">
                <div className="font-bold text-base">{companyTitle}</div>
                <div className="text-sm font-semibold text-emerald-800 mt-0.5">ใบสำคัญบันทึกเช็คหักบัญชีธนาคาร</div>
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-2 border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่เช็ค:</span>
                  <span className="font-mono font-bold">{c.cheque_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ธนาคาร:</span>
                  <span className="font-semibold">{c.bank_code} — {c.bank_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่เช็ค:</span>
                  <span className="font-mono">{c.cheque_date || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่หักบัญชี:</span>
                  <span className="font-mono font-semibold text-emerald-700">{c.clear_date || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบสำคัญจ่าย:</span>
                  <span className="font-mono">{c.doc_code}-{c.doc_no} ({c.doc_date || "-"})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขตัวถัง:</span>
                  <span className="font-mono">{c.chassis_no || "-"}</span>
                </div>
                <div className="col-span-2 flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="font-semibold">{c.customer_code} — {c.customer_name}</span>
                </div>
                <div className="col-span-2 flex justify-between font-bold text-sm border-t border-slate-200 pt-1.5">
                  <span>จำนวนเงินตามเช็ค:</span>
                  <span className="font-mono text-emerald-700">{fmtMoney(c.amount)} บาท</span>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-800 mb-1.5">รายการลงบัญชีแยกประเภท</div>
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 px-2 py-1 text-center">เลขที่ใบสำคัญ</th>
                      <th className="border border-slate-300 px-2 py-1 text-center">รหัสบัญชี</th>
                      <th className="border border-slate-300 px-2 py-1 text-left">ชื่อบัญชี</th>
                      <th className="border border-slate-300 px-2 py-1 text-left">คำอธิบาย</th>
                      <th className="border border-slate-300 px-2 py-1 text-right">เดบิต</th>
                      <th className="border border-slate-300 px-2 py-1 text-right">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.gl_lines.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="border border-slate-300 px-2 py-3 text-center text-slate-400">
                          ไม่มีข้อมูลรายการลงบัญชี
                        </td>
                      </tr>
                    ) : (
                      detail.gl_lines.map((g, idx) => (
                        <tr key={idx}>
                          <td className="border border-slate-300 px-2 py-1 text-center font-mono">{g.gl_doc_no}</td>
                          <td className="border border-slate-300 px-2 py-1 text-center font-mono">{g.account_code}</td>
                          <td className="border border-slate-300 px-2 py-1">{g.account_name}</td>
                          <td className="border border-slate-300 px-2 py-1">{g.narrative}</td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-mono">{g.debit > 0 ? fmtMoney(g.debit) : "-"}</td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-mono">{g.credit > 0 ? fmtMoney(g.credit) : "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ปิด (F3)
          </Button>
          {c && (
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
              onClick={handlePrint}
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสำคัญ (F8)
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ConfirmBatchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clearDate: string
  selectedItems: PendingChequeItem[]
  onConfirm: () => Promise<void>
}

export function ConfirmBatchClearModal({
  open,
  onOpenChange,
  clearDate,
  selectedItems,
  onConfirm,
}: ConfirmBatchProps) {
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) setErrorMsg(null)
  }, [open])

  const totalAmt = selectedItems.reduce((acc, it) => acc + it.amount, 0)

  const handleConfirm = useCallback(async () => {
    setSubmitting(true)
    setErrorMsg(null)
    try {
      await onConfirm()
      onOpenChange(false)
    } catch (e: any) {
      setErrorMsg(e?.message || "ไม่สามารถบันทึกหักบัญชีเช็คได้")
    } finally {
      setSubmitting(false)
    }
  }, [onConfirm, onOpenChange])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      } else if (e.key === "F1" && !submitting) {
        e.preventDefault()
        handleConfirm()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, submitting, onOpenChange, handleConfirm])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="shrink-0 px-5 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            ตรวจสอบและยืนยันรายการเช็คหักบัญชีธนาคาร
          </DialogTitle>
          <span className="text-xs font-mono font-bold text-emerald-800">
            วันที่หักบัญชี: {clearDate}
          </span>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs text-slate-700">
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="max-h-[240px] overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
                  <tr>
                    <th className="px-2 py-1.5 text-center font-bold text-slate-700 w-9">#</th>
                    <th className="px-2 py-1.5 text-center font-bold text-slate-700 w-20">วันที่เช็ค</th>
                    <th className="px-2 py-1.5 text-center font-bold text-slate-700 w-16">ธนาคาร</th>
                    <th className="px-2 py-1.5 text-center font-bold text-slate-700 w-24">เลขที่เช็ค</th>
                    <th className="px-2 py-1.5 text-center font-bold text-slate-700 w-24">ใบสำคัญจ่าย</th>
                    <th className="px-2 py-1.5 text-center font-bold text-slate-700 w-20">วันที่เอกสาร</th>
                    <th className="px-2 py-1.5 text-left font-bold text-slate-700">ลูกค้า</th>
                    <th className="px-2 py-1.5 text-left font-bold text-slate-700 w-40">เลขตัวถัง</th>
                    <th className="px-2 py-1.5 text-right font-bold text-slate-700 w-24">จำนวนเงิน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedItems.map((it, idx) => (
                    <tr key={`${it.yar}-${it.company_code}-${it.branch_code}-${it.doc_code}-${it.doc_no_num}-${it.seq_no}`} className="hover:bg-slate-50">
                      <td className="px-2 py-1 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-2 py-1 text-center font-mono">{it.cheque_date || "-"}</td>
                      <td className="px-2 py-1 text-center" title={it.bank_name}>{it.bank_code}</td>
                      <td className="px-2 py-1 text-center font-mono font-bold text-slate-900">{it.cheque_no || "-"}</td>
                      <td className="px-2 py-1 text-center font-mono">{it.doc_code}-{it.doc_no}</td>
                      <td className="px-2 py-1 text-center font-mono">{it.doc_date || "-"}</td>
                      <td className="px-2 py-1 truncate max-w-[180px]" title={`${it.customer_code} — ${it.customer_name}`}>{it.customer_code} — {it.customer_name}</td>
                      <td className="px-2 py-1 font-mono text-slate-700">{it.chassis_no || "-"}</td>
                      <td className="px-2 py-1 text-right font-mono font-bold text-emerald-700">{fmtMoney(it.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">จำนวนเช็คที่เลือก:</span>
                <span className="font-mono font-bold text-slate-900">{selectedItems.length} ฉบับ</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold">
                <span>ยอดเงินรวมทั้งสิ้น:</span>
                <span className="font-mono text-emerald-700">{fmtMoney(totalAmt)} บาท</span>
              </div>
            </div>

            <div className="p-2.5 rounded-lg border border-blue-200 bg-blue-50/60 space-y-1">
              <div className="font-semibold text-blue-900">คู่บัญชีที่จะบันทึกอัตโนมัติ (รายฉบับ):</div>
              <div className="flex justify-between text-[11px]">
                <span>เดบิต 028999 — เช็คจ่ายรอตัดบัญชี</span>
                <span className="font-mono font-semibold">{fmtMoney(totalAmt)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>เครดิต 020210 — เงินฝากธนาคาร</span>
                <span className="font-mono font-semibold">{fmtMoney(totalAmt)}</span>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ยกเลิก (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
            onClick={handleConfirm}
          >
            {submitting ? "กำลังบันทึก..." : "ยืนยันหักบัญชีเช็ค (F1)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
