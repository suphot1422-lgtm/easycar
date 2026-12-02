"use client"

import React, { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Search, Check, X, RefreshCw, AlertTriangle, FileCheck, RotateCcw } from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import type { Apm300Mode, ConvertPreviewData, DeliveryItem, VendorInfo, VendorSummary } from "./types"

interface VendorLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode: string
  branchCode: string
  mode: Apm300Mode
  editYear: string
  allowFilterTabs: boolean
  title: string
  onSelect: (vendor: VendorInfo) => void
}

export function VendorLookupModal({
  open,
  onOpenChange,
  companyCode,
  branchCode,
  mode,
  editYear,
  allowFilterTabs,
  title,
  onSelect,
}: VendorLookupModalProps) {
  const [search, setSearch] = useState("")
  const [onlyPending, setOnlyPending] = useState(allowFilterTabs)
  const [items, setItems] = useState<VendorSummary[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setOnlyPending(allowFilterTabs)
    setSearch("")
  }, [open, allowFilterTabs])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          search: search.trim(),
          only_pending: String(onlyPending),
          mode,
          limit: "200",
        })
        if (mode === "EDIT" && editYear) {
          params.set("year", String(parseInt(editYear, 10) || 0))
        }
        const res = await fetch(`/api/v1/tax/apm300c/vendors?${params.toString()}`)
        if (res.ok) {
          const json = await res.json()
          setItems(json.items || [])
        } else {
          setItems([])
        }
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, companyCode, branchCode, search, onlyPending, mode, editYear])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 p-0 overflow-hidden gap-0">
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-400" />
            <span>{title}</span>
          </DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-slate-400 hover:text-white rounded p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-border bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-60">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อผู้จำหน่าย / เจ้าหนี้เพื่อค้นหาทันที..."
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-900"
            />
          </div>
          {allowFilterTabs && (
            <div className="flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setOnlyPending(true)}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-semibold transition-colors",
                  onlyPending
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                {mode === "EDIT" ? "มีรายการที่เปลี่ยนแล้ว" : "มีใบแจ้งหนี้รอเปลี่ยน"}
              </button>
              <button
                type="button"
                onClick={() => setOnlyPending(false)}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-semibold transition-colors",
                  !onlyPending
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                เจ้าหนี้ทั้งหมด
              </button>
            </div>
          )}
        </div>

        <div className="max-h-[400px] overflow-auto">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-24 text-xs font-bold text-center py-1.5">รหัส</TableHead>
                <TableHead className="text-xs font-bold py-1.5">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                <TableHead className="w-20 text-xs font-bold text-center py-1.5">สาขา</TableHead>
                <TableHead className="w-24 text-xs font-bold text-right py-1.5">จำนวน (ใบ)</TableHead>
                <TableHead className="w-32 text-xs font-bold text-right py-1.5">ยอดเงินคงเหลือ</TableHead>
                <TableHead className="w-20 text-xs font-bold text-center py-1.5">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-emerald-600" />
                    กำลังค้นหาข้อมูลผู้จำหน่าย...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลผู้จำหน่ายที่ตรงตามเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                items.map((v) => (
                  <TableRow
                    key={v.vendor_code}
                    onDoubleClick={() => {
                      onSelect({ vendor_code: v.vendor_code, vendor_name: v.vendor_name, branch_no: v.branch_no })
                      onOpenChange(false)
                    }}
                    className="h-8 cursor-pointer hover:bg-emerald-50/50 dark:hover:bg-slate-800/60"
                  >
                    <TableCell className="font-mono font-bold text-xs text-center py-1">{v.vendor_code}</TableCell>
                    <TableCell className="text-xs font-medium py-1">{v.vendor_name}</TableCell>
                    <TableCell className="font-mono text-xs text-center text-slate-500 py-1">{v.branch_no}</TableCell>
                    <TableCell className="font-mono text-xs text-right py-1">
                      {v.pending_count > 0 ? (
                        <span className="font-bold text-rose-600">{v.pending_count}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-right py-1 font-semibold">
                      {formatCurrency(v.total_balance)}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onSelect({ vendor_code: v.vendor_code, vendor_name: v.vendor_name, branch_no: v.branch_no })
                          onOpenChange(false)
                        }}
                        className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                      >
                        <Check className="w-3 h-3" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="px-4 py-2 border-t border-border bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
          <span className="text-slate-500">แสดง {items.length} รายการ (ดับเบิลคลิกเพื่อเลือกทันที)</span>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ยกเลิก (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface ConfirmConvertModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  preview: ConvertPreviewData | null
  submitting: boolean
  onConfirm: () => void
}

export function ConfirmConvertModal({
  open,
  onOpenChange,
  preview,
  submitting,
  onConfirm,
}: ConfirmConvertModalProps) {
  if (!preview) return null
  const totalDebit = preview.gl_preview.reduce((s, r) => s + r.debit, 0)
  const totalCredit = preview.gl_preview.reduce((s, r) => s + r.credit, 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 p-0 overflow-hidden gap-0">
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-emerald-400" />
            <span>ยืนยันการเปลี่ยนเป็นใบกำกับภาษีและลงบัญชี</span>
          </DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-slate-400 hover:text-white rounded p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs max-h-[75vh] overflow-auto">
          {/* สรุปใบกำกับภาษีใหม่ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3">
            <div>
              <div className="text-[11px] text-slate-500">เลขที่ใบกำกับภาษี</div>
              <div className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">{preview.invoice_no}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">วันที่ใบกำกับภาษี</div>
              <div className="font-mono font-semibold">{preview.invoice_date}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">เลขที่เอกสาร (รันอัตโนมัติ)</div>
              <div className="font-mono font-bold text-blue-700 dark:text-blue-400 text-sm">
                {String(preview.next_doc_no).padStart(6, "0")}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">วันที่ประมวลผล</div>
              <div className="font-mono font-semibold">{preview.process_date}</div>
            </div>
            <div className="col-span-2 sm:col-span-4 border-t border-slate-200 dark:border-slate-700 pt-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-slate-500 mr-1.5">ออกใบกำกับในนาม:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {preview.to_vendor.vendor_code} — {preview.to_vendor.vendor_name}
                </span>
                <span className="ml-2 font-mono text-[11px] text-slate-500">(สาขา {preview.to_vendor.branch_no})</span>
              </div>
              <div className="font-mono">
                <span className="text-slate-500 mr-1.5">สาขา/แผนก:</span>
                <span className="font-bold">{preview.post_branch_code} / {preview.post_department_code}</span>
              </div>
            </div>
          </div>

          {/* ยอดเงินสรุป */}
          <div className="grid grid-cols-4 gap-2 text-right font-mono">
            <div className="rounded border border-slate-200 dark:border-slate-700 p-2">
              <div className="text-[11px] text-slate-500 font-sans">มูลค่าสินค้า/บริการ</div>
              <div className="font-bold text-sm">{formatCurrency(preview.amount)}</div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-700 p-2">
              <div className="text-[11px] text-slate-500 font-sans">ภาษีมูลค่าเพิ่ม</div>
              <div className="font-bold text-sm text-rose-600">{formatCurrency(preview.vat_amount)}</div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-700 p-2">
              <div className="text-[11px] text-slate-500 font-sans">ภาษีจ่ายจริง</div>
              <div className="font-bold text-sm text-blue-700 dark:text-blue-400">{formatCurrency(preview.actual_vat)}</div>
            </div>
            <div className="rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 p-2">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-sans">ยอดรวมทั้งสิ้น</div>
              <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400">{formatCurrency(preview.total_amount)}</div>
            </div>
          </div>

          {/* รายการใบส่งของที่รวม */}
          <div>
            <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ใบส่งของที่นำมาเปลี่ยน ({preview.selected_items.length} ฉบับ)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {preview.selected_items.map((it) => (
                <span
                  key={it.row_key}
                  className="inline-flex items-center gap-1.5 rounded border border-rose-200 bg-rose-50/80 px-2 py-0.5 text-[11px] font-mono text-rose-800"
                >
                  <strong>{it.delivery_no}</strong>
                  <span className="text-rose-500">({it.delivery_date})</span>
                  <span>{formatCurrency(it.balance_amount)}</span>
                </span>
              ))}
            </div>
          </div>

          {/* ตัวอย่างการลงบัญชีแยกประเภท */}
          <div>
            <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ตัวอย่างรายการลงบัญชีแยกประเภท (สมุดรายวันทั่วไป)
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
                  {preview.gl_preview.map((gl) => (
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
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-border bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            กลับแก้ไข (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            onClick={onConfirm}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
          >
            {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileCheck className="w-3.5 h-3.5" />}
            ยืนยันบันทึกข้อมูล (Enter)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface ConfirmRestoreModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  items: DeliveryItem[]
  submitting: boolean
  onConfirm: () => void
}

export function ConfirmRestoreModal({
  open,
  onOpenChange,
  items,
  submitting,
  onConfirm,
}: ConfirmRestoreModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 p-0 overflow-hidden gap-0">
        <div className="flex items-center justify-between px-4 py-2.5 bg-amber-700 text-white shrink-0">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <RotateCcw className="w-4 h-4" />
            <span>ยืนยันการคืนสถานะใบแจ้งหนี้</span>
          </DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-amber-100 hover:text-white rounded p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 flex items-start gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              ระบบจะคืนสถานะใบส่งของที่เลือก ({items.length} รายการ) กลับเป็นรายการรอเปลี่ยนเป็นใบกำกับภาษี
              และยกเลิกใบกำกับภาษีซื้อรวมถึงรายการลงบัญชีที่เกี่ยวข้องโดยอัตโนมัติ
            </div>
          </div>

          <div className="max-h-72 overflow-auto rounded border border-slate-200 dark:border-slate-700">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12 text-center text-xs font-bold py-1.5">สาขา</TableHead>
                  <TableHead className="w-12 text-center text-xs font-bold py-1.5">แผนก</TableHead>
                  <TableHead className="text-xs font-bold py-1.5">เลขที่ใบส่งของ</TableHead>
                  <TableHead className="text-center text-xs font-bold py-1.5">วันที่เอกสาร</TableHead>
                  <TableHead className="text-right text-xs font-bold py-1.5">ยอดเงิน</TableHead>
                  <TableHead className="text-right text-xs font-bold py-1.5">ภาษีมูลค่าเพิ่ม</TableHead>
                  <TableHead className="text-xs font-bold py-1.5">ใบกำกับที่เคยออก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((it) => (
                  <TableRow key={it.row_key} className="h-7">
                    <TableCell className="text-center font-mono py-1">{it.branch_code}</TableCell>
                    <TableCell className="text-center font-mono py-1">{it.department_code}</TableCell>
                    <TableCell className="font-mono font-bold text-rose-700 py-1">{it.delivery_no}</TableCell>
                    <TableCell className="text-center font-mono py-1">{it.delivery_date}</TableCell>
                    <TableCell className="text-right font-mono py-1">{formatCurrency(it.amount)}</TableCell>
                    <TableCell className="text-right font-mono py-1 text-rose-600">{formatCurrency(it.vat_amount)}</TableCell>
                    <TableCell className="font-mono py-1 text-slate-600">{it.linked_invoice_no || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-border bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ยกเลิก (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            onClick={onConfirm}
            className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1"
          >
            {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            ยืนยันคืนสถานะ (F1)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
