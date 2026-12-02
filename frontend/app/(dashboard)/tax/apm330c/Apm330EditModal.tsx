"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertCircle, ArrowRight, Check, Edit3, RefreshCw, Search } from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import type { Apm330Record, Apm330ValidateResult, Apm330Vendor } from "./types"

const ERR_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

interface VendorLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (vendor: Apm330Vendor) => void
}

function Apm330VendorLookupModal({ open, onOpenChange, onSelect }: VendorLookupModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<Apm330Vendor[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setSearch("")
  }, [open])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ search: search.trim(), limit: "200" })
        const res = await fetch(`/api/v1/tax/apm330c/vendors?${params.toString()}`)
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
  }, [open, search])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-3xl max-h-[85vh] flex flex-col bg-white dark:bg-slate-900 p-0 overflow-hidden gap-0"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-400" />
            <span>ค้นหาผู้จำหน่าย / ผู้ขาย</span>
          </DialogTitle>
        </div>

        <div className="p-3 border-b border-border bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อผู้ขายเพื่อค้นหาทันที..."
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="w-24 text-center text-xs font-bold py-1.5">รหัสผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold py-1.5">ชื่อผู้ขาย</TableHead>
                <TableHead className="w-24 text-center text-xs font-bold py-1.5">สาขาที่</TableHead>
                <TableHead className="w-36 text-center text-xs font-bold py-1.5">เลขประจำตัวผู้เสียภาษี</TableHead>
                <TableHead className="w-20 text-center text-xs font-bold py-1.5">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-40 text-center text-slate-400 text-xs">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-emerald-600" />
                    กำลังค้นหาข้อมูลผู้ขาย...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-40 text-center text-slate-400 text-xs">
                    ไม่พบข้อมูลผู้ขายตามเงื่อนไขที่ค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                items.map((v) => (
                  <TableRow
                    key={v.vendor_code}
                    onDoubleClick={() => {
                      onSelect(v)
                      onOpenChange(false)
                    }}
                    title="ดับเบิลคลิกเพื่อเลือกผู้ขายนี้"
                    className="h-8 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 cursor-pointer"
                  >
                    <TableCell className="text-center font-mono font-bold text-xs py-1">
                      {v.vendor_code}
                    </TableCell>
                    <TableCell className="text-xs py-1">{v.vendor_name}</TableCell>
                    <TableCell className="text-center font-mono text-xs py-1">
                      {v.branch_no_display}
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs py-1 text-slate-600 dark:text-slate-400">
                      {v.tax_id}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onSelect(v)
                          onOpenChange(false)
                        }}
                        className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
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

        <div className="px-4 py-2 border-t border-border bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-500">แสดง {items.length} รายการ (ดับเบิลคลิกเพื่อเลือกทันที)</span>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ปิด (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface Apm330EditModalProps {
  open: boolean
  record: Apm330Record | null
  onOpenChange: (open: boolean) => void
  onSaved: (message: string, newRowKey: string) => void
}

export function Apm330EditModal({ open, record, onOpenChange, onSaved }: Apm330EditModalProps) {
  const [step, setStep] = useState<1 | 2>(1)
  const [newTaxInvoiceNo, setNewTaxInvoiceNo] = useState("")
  const [newVendorCode, setNewVendorCode] = useState("")
  const [resolvedVendorName, setResolvedVendorName] = useState("")
  const [resolvedBranchNo, setResolvedBranchNo] = useState("-")
  const [vendorLookupOpen, setVendorLookupOpen] = useState(false)
  const [lookingUpVendor, setLookingUpVendor] = useState(false)
  const [preview, setPreview] = useState<Apm330ValidateResult | null>(null)
  const [modalError, setModalError] = useState("")
  const [errorField, setErrorField] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open || !record) return
    setStep(1)
    setNewTaxInvoiceNo(record.tax_invoice_no || "")
    setNewVendorCode(record.vendor_code || "")
    setResolvedVendorName(record.vendor_name || "")
    setResolvedBranchNo(record.branch_no_display || "-")
    setPreview(null)
    setModalError("")
    setErrorField("")
    setVendorLookupOpen(false)
  }, [open, record])

  const clearError = () => {
    setModalError("")
    setErrorField("")
  }

  const lookupVendorExact = useCallback(async (code: string) => {
    const clean = code.trim()
    if (!clean) {
      setResolvedVendorName("")
      setResolvedBranchNo("-")
      return false
    }
    setLookingUpVendor(true)
    try {
      const res = await fetch(`/api/v1/tax/apm330c/vendors?exact_code=${encodeURIComponent(clean)}`)
      const json = await res.json()
      if (!res.ok) {
        setResolvedVendorName("")
        setResolvedBranchNo("-")
        setModalError(json?.detail?.message || `ไม่พบรหัสผู้ขาย '${clean}' ในทะเบียนผู้จำหน่าย`)
        setErrorField("new_vendor_code")
        return false
      }
      const v: Apm330Vendor | undefined = json.items?.[0]
      if (v) {
        setResolvedVendorName(v.vendor_name)
        setResolvedBranchNo(v.branch_no_display)
        return true
      }
      return false
    } catch {
      return false
    } finally {
      setLookingUpVendor(false)
    }
  }, [])

  const handleStep1Validate = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault()
      if (!record) return
      clearError()
      setSubmitting(true)
      try {
        const res = await fetch("/api/v1/tax/apm330c/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            yar: record.yar,
            company_code: record.company_code,
            branch_code: record.branch_code,
            tax_date_raw: record.tax_date_raw,
            rcd: record.rcd,
            rsq: record.rsq,
            old_tax_invoice_no: record.tax_invoice_no,
            old_vendor_code: record.vendor_code,
            new_tax_invoice_no: newTaxInvoiceNo.trim(),
            new_vendor_code: newVendorCode.trim(),
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          const detail = json?.detail
          setModalError(detail?.message || "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง")
          setErrorField(detail?.field || "")
          return
        }
        setResolvedVendorName(json.vendor_name || "")
        setResolvedBranchNo(json.branch_no_display || "00000")
        setPreview(json)
        setStep(2)
      } catch {
        setModalError("ไม่สามารถเชื่อมต่อเพื่อตรวจสอบข้อมูลได้")
      } finally {
        setSubmitting(false)
      }
    },
    [record, newTaxInvoiceNo, newVendorCode]
  )

  const handleStep2Commit = useCallback(async () => {
    if (!record || !preview) return
    clearError()
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/tax/apm330c/update", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          yar: record.yar,
          company_code: record.company_code,
          branch_code: record.branch_code,
          tax_date_raw: record.tax_date_raw,
          rcd: record.rcd,
          rsq: record.rsq,
          old_tax_invoice_no: record.tax_invoice_no,
          old_vendor_code: record.vendor_code,
          new_tax_invoice_no: preview.new_tax_invoice_no,
          new_vendor_code: preview.new_vendor_code,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        const detail = json?.detail
        setModalError(detail?.message || "ไม่สามารถบันทึกการแก้ไขได้")
        setErrorField(detail?.field || "")
        setStep(1)
        return
      }
      onOpenChange(false)
      onSaved(json.message || "บันทึกการแก้ไขเรียบร้อยแล้ว", json.row_key || record.row_key)
    } catch {
      setModalError("เกิดข้อผิดพลาดระหว่างการบันทึกข้อมูล")
      setStep(1)
    } finally {
      setSubmitting(false)
    }
  }, [record, preview, onOpenChange, onSaved])

  useEffect(() => {
    if (!open || vendorLookupOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (step === 2) {
          setStep(1)
          clearError()
        } else {
          onOpenChange(false)
        }
      } else if ((e.key === "F2" || e.key === "F4") && step === 1) {
        e.preventDefault()
        setVendorLookupOpen(true)
      } else if (e.key === "Enter" && step === 2) {
        e.preventDefault()
        if (!submitting) handleStep2Commit()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, vendorLookupOpen, step, submitting, onOpenChange, handleStep2Commit])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showClose={false}
          className="max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl p-0 overflow-hidden gap-0 text-xs"
        >
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <Edit3 className="h-4 w-4 text-rose-400" />
              <span>{step === 1 ? "แก้ไขรายละเอียดใบกำกับภาษีซื้อ" : "ยืนยันการแก้ไขใบกำกับภาษีซื้อ"}</span>
            </DialogTitle>
            <Badge className="bg-slate-700 text-slate-100 hover:bg-slate-700 text-[11px] font-medium">
              ขั้นตอน {step} / 2
            </Badge>
          </div>

          {step === 1 ? (
            <form onSubmit={handleStep1Validate} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">วันที่ใบกำกับ:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {record?.tax_date}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">ชื่อรายการ:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-right truncate">
                      {record?.item_name || "-"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">เลขที่เดิม:</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      {record?.tax_invoice_no}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">ผู้ขายเดิม:</span>
                    <span className="font-mono text-red-700 dark:text-red-400 font-bold text-right">
                      {record?.vendor_code}
                      {record?.vendor_name ? ` — ${record.vendor_name}` : ""}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">มูลค่าฐานภาษี / ภาษีซื้อ:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {formatCurrency(record?.base_amount || 0)} /{" "}
                      <span className="text-rose-600 font-bold">{formatCurrency(record?.vat_amount || 0)}</span>
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold">
                    เลขที่ใบกำกับภาษี <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    autoFocus
                    maxLength={15}
                    value={newTaxInvoiceNo}
                    onChange={(e) => {
                      setNewTaxInvoiceNo(e.target.value)
                      if (errorField === "new_tax_invoice_no") clearError()
                    }}
                    className={cn(
                      "h-7 font-mono font-bold text-xs bg-white dark:bg-slate-900",
                      errorField === "new_tax_invoice_no" && ERR_CLASS
                    )}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold">
                    รหัสผู้ขาย <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      maxLength={5}
                      value={newVendorCode}
                      onChange={(e) => {
                        setNewVendorCode(e.target.value)
                        if (errorField === "new_vendor_code") clearError()
                      }}
                      onBlur={() => lookupVendorExact(newVendorCode)}
                      className={cn(
                        "h-7 w-28 font-mono font-bold text-xs bg-white dark:bg-slate-900",
                        errorField === "new_vendor_code" && ERR_CLASS
                      )}
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setVendorLookupOpen(true)}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
                    >
                      <Search className="w-3.5 h-3.5" />
                      ค้นหา (F2)
                    </Button>
                    {lookingUpVendor && <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 space-y-1">
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold">ชื่อผู้ขาย</label>
                    <Input
                      disabled
                      value={resolvedVendorName || "-"}
                      className="h-7 text-xs bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] [&:disabled]:opacity-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold">สาขาที่</label>
                    <Input
                      disabled
                      value={resolvedBranchNo}
                      className="h-7 text-xs text-center font-mono bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] [&:disabled]:opacity-100"
                    />
                  </div>
                </div>

                {modalError && (
                  <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}
              </div>

              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  className="h-7 text-xs"
                >
                  ยกเลิก (F12)
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1"
                >
                  {submitting ? "กำลังตรวจสอบ..." : "ตรวจสอบและยืนยัน (Enter)"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 font-semibold">
                  กรุณาตรวจสอบข้อมูลใหม่ให้ถูกต้องก่อนกดยืนยันบันทึก
                </div>

                <div className="rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800">
                      <TableRow>
                        <TableHead className="text-xs font-bold py-1.5">รายการ</TableHead>
                        <TableHead className="text-xs font-bold py-1.5">ข้อมูลเดิม</TableHead>
                        <TableHead className="text-xs font-bold py-1.5">ข้อมูลใหม่</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-semibold text-slate-600 py-1.5">เลขที่ใบกำกับภาษี</TableCell>
                        <TableCell className="font-mono text-slate-500 py-1.5">{preview?.old_tax_invoice_no}</TableCell>
                        <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1.5">
                          {preview?.new_tax_invoice_no}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-semibold text-slate-600 py-1.5">รหัสผู้ขาย</TableCell>
                        <TableCell className="font-mono text-slate-500 py-1.5">{preview?.old_vendor_code}</TableCell>
                        <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1.5">
                          {preview?.new_vendor_code}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-semibold text-slate-600 py-1.5">ชื่อผู้ขาย</TableCell>
                        <TableCell className="text-slate-500 py-1.5">{record?.vendor_name || "-"}</TableCell>
                        <TableCell className="font-semibold text-slate-900 dark:text-slate-100 py-1.5">
                          {preview?.vendor_name}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-semibold text-slate-600 py-1.5">สาขาที่</TableCell>
                        <TableCell className="font-mono text-slate-500 py-1.5">{record?.branch_no_display}</TableCell>
                        <TableCell className="font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5">
                          {preview?.branch_no_display}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStep(1)
                    clearError()
                  }}
                  className="h-7 text-xs"
                >
                  ย้อนกลับแก้ไข (F12)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={handleStep2Commit}
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  {submitting ? "กำลังบันทึก..." : "ยืนยันบันทึก (Enter)"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Apm330VendorLookupModal
        open={vendorLookupOpen}
        onOpenChange={setVendorLookupOpen}
        onSelect={(v) => {
          setNewVendorCode(v.vendor_code)
          setResolvedVendorName(v.vendor_name)
          setResolvedBranchNo(v.branch_no_display)
          if (errorField === "new_vendor_code") clearError()
        }}
      />
    </>
  )
}
