"use client"

import React, { useState } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertCircle, AlertTriangle, FileText, RefreshCw, RotateCcw, X } from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import type { Apm300DocumentDetail } from "./types"

interface Apm300DocumentDetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: Apm300DocumentDetail | null
  loading: boolean
  onRestored: (message: string) => void
}

export function Apm300DocumentDetailModal({
  open,
  onOpenChange,
  detail,
  loading,
  onRestored,
}: Apm300DocumentDetailModalProps) {
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  const handleClose = (v: boolean) => {
    if (!v) {
      setConfirming(false)
      setErrorMsg("")
    }
    onOpenChange(v)
  }

  const handleCancelRestore = async () => {
    if (!detail) return
    setSubmitting(true)
    setErrorMsg("")
    try {
      const doc = detail.document
      const params = new URLSearchParams({
        company_code: doc.company_code,
        branch_code: doc.branch_code,
        year: String(doc.year),
      })
      const res = await fetch(`/api/v1/tax/apm300c/documents/${doc.doc_no}/cancel?${params.toString()}`, {
        method: "POST",
      })
      const json = await res.json()
      if (!res.ok) {
        setErrorMsg(json?.detail?.message || "ไม่สามารถคืนสถานะเอกสารได้")
        return
      }
      setConfirming(false)
      onOpenChange(false)
      onRestored(json.message || "คืนสถานะใบแจ้งหนี้สำเร็จ")
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setSubmitting(false)
    }
  }

  const doc = detail?.document
  const totalDebit = (detail?.gl_lines || []).reduce((s, r) => s + r.debit, 0)
  const totalCredit = (detail?.gl_lines || []).reduce((s, r) => s + r.credit, 0)

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 p-0 overflow-hidden gap-0">
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <FileText className="w-4 h-4 text-rose-400" />
            <span>
              รายละเอียดเอกสารเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี
              {doc ? ` #${doc.doc_no_formatted}` : ""}
            </span>
          </DialogTitle>
          <button
            type="button"
            onClick={() => handleClose(false)}
            className="text-slate-400 hover:text-white rounded p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading || !doc ? (
          <div className="h-48 flex items-center justify-center text-xs text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin mr-2 text-rose-500" />
            กำลังโหลดรายละเอียดเอกสาร...
          </div>
        ) : (
          <div className="p-4 space-y-3 text-xs max-h-[75vh] overflow-auto">
            {errorMsg && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* ข้อมูลหัวเอกสาร */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3">
              <div>
                <div className="text-[11px] text-slate-500">เลขที่เอกสาร</div>
                <div className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">
                  {doc.doc_no_formatted}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">วันที่ประมวลผล</div>
                <div className="font-mono font-semibold">{doc.process_date}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">เลขที่ใบกำกับภาษี</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">{doc.invoice_no}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">วันที่ใบกำกับภาษี</div>
                <div className="font-mono font-semibold">{doc.invoice_date}</div>
              </div>
              <div className="col-span-2">
                <div className="text-[11px] text-slate-500">ผู้จำหน่าย / เจ้าหนี้</div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {doc.vendor_code} — {doc.vendor_name}
                  <span className="ml-2 font-mono text-[11px] text-slate-500">(สาขา {doc.vendor_branch_no})</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">สาขา / แผนก</div>
                <div className="font-semibold">
                  {doc.branch_code} / {doc.department_name}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">สถานะ / ภ.พ.30</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] px-1.5 py-0",
                      doc.status === "I"
                        ? "border-rose-300 bg-rose-50 text-rose-700"
                        : "border-emerald-300 bg-emerald-50 text-emerald-700"
                    )}
                  >
                    {doc.status_label}
                  </Badge>
                  {doc.is_vat_filed && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-blue-300 bg-blue-50 text-blue-700">
                      ยื่นภาษีแล้ว
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            {/* สรุปยอดเงิน */}
            <div className="grid grid-cols-3 gap-2 text-right font-mono">
              <div className="rounded border border-slate-200 dark:border-slate-700 p-2">
                <div className="text-[11px] text-slate-500 font-sans">ก่อนภาษี</div>
                <div className="font-bold text-sm">{formatCurrency(doc.amount_before_vat)}</div>
              </div>
              <div className="rounded border border-slate-200 dark:border-slate-700 p-2">
                <div className="text-[11px] text-slate-500 font-sans">ภาษีมูลค่าเพิ่ม</div>
                <div className="font-bold text-sm text-rose-600">{formatCurrency(doc.vat_amount)}</div>
              </div>
              <div className="rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 p-2">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-sans">รวมหลังภาษี</div>
                <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(doc.amount_after_vat)}
                </div>
              </div>
            </div>

            {/* ใบส่งของต้นทาง */}
            {detail.source_deliveries.length > 0 && (
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ใบส่งของต้นทางที่นำมาเปลี่ยน ({detail.source_deliveries.length} ฉบับ)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detail.source_deliveries.map((s) => (
                    <span
                      key={`${s.year}-${s.delivery_no}-${s.seq}`}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-mono"
                    >
                      <strong className="text-rose-700">{s.delivery_no}</strong>
                      <span className="text-slate-500">({s.delivery_date})</span>
                      <span>{formatCurrency(s.amount)}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* รายการลงบัญชี G/L */}
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                รายการลงบัญชีแยกประเภท (สมุดรายวันทั่วไป)
              </div>
              <div className="rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-12 text-center text-xs font-bold py-1.5">ลำดับ</TableHead>
                      <TableHead className="w-28 text-xs font-bold py-1.5">รหัสบัญชี</TableHead>
                      <TableHead className="text-xs font-bold py-1.5">ชื่อบัญชี</TableHead>
                      <TableHead className="w-28 text-right text-xs font-bold py-1.5">เดบิต</TableHead>
                      <TableHead className="w-28 text-right text-xs font-bold py-1.5">เครดิต</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.gl_lines.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-16 text-center text-slate-400">
                          ไม่พบข้อมูลการลงบัญชีแยกประเภทของเอกสารนี้
                        </TableCell>
                      </TableRow>
                    ) : (
                      <>
                        {detail.gl_lines.map((gl) => (
                          <TableRow key={gl.seq} className="h-7">
                            <TableCell className="text-center font-mono py-1">{gl.seq}</TableCell>
                            <TableCell className="font-mono font-semibold py-1">{gl.account_code}</TableCell>
                            <TableCell className="py-1">{gl.account_name}</TableCell>
                            <TableCell className="text-right font-mono py-1 text-blue-700 dark:text-blue-400">
                              {gl.debit > 0 ? formatCurrency(gl.debit) : "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono py-1 text-rose-600">
                              {gl.credit > 0 ? formatCurrency(gl.credit) : "-"}
                            </TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="bg-slate-50 dark:bg-slate-800/70 font-bold border-t">
                          <TableCell colSpan={3} className="text-right py-1.5">รวมทั้งสิ้น</TableCell>
                          <TableCell className="text-right font-mono py-1.5">{formatCurrency(totalDebit)}</TableCell>
                          <TableCell className="text-right font-mono py-1.5">{formatCurrency(totalCredit)}</TableCell>
                        </TableRow>
                      </>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {confirming && doc.is_restorable && (
              <div className="rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  ยืนยันคืนสถานะใบแจ้งหนี้ต้นทางกลับเป็นรายการรอเปลี่ยน และยกเลิกใบกำกับภาษี <strong>{doc.invoice_no}</strong> รวมถึงรายการลงบัญชีใช่หรือไม่?
                </div>
              </div>
            )}
          </div>
        )}

        <div className="px-4 py-2.5 border-t border-border bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
          <div>
            {doc?.is_restorable && !confirming && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirming(true)}
                className="h-7 text-xs text-amber-700 border-amber-300 hover:bg-amber-50 gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                คืนสถานะใบแจ้งหนี้
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {confirming && doc?.is_restorable && (
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={handleCancelRestore}
                className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1"
              >
                {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                ยืนยันคืนสถานะ
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => handleClose(false)} className="h-7 text-xs">
              ปิด (F12)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
