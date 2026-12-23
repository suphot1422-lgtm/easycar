"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AlertCircle, Check, Search, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  AvailableBranchOption,
  ProductLookupItem,
  RegRateDetailItem,
} from "./types"

const API_BASE = "/api/v1/registration/rgm110c"

interface AddBranchModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  availableBranches: AvailableBranchOption[]
  existingCodes: string[]
  onSuccess: () => void
}

export function AddBranchModal({
  open,
  onOpenChange,
  availableBranches,
  existingCodes,
  onSuccess,
}: AddBranchModalProps) {
  const [branchCode, setBranchCode] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      const firstAvail = availableBranches.find((b) => !existingCodes.includes(b.branch_code))
      setBranchCode(firstAvail?.branch_code || availableBranches[0]?.branch_code || "")
      setErrorMsg(null)
    }
  }, [open, availableBranches, existingCodes])

  const selectedInfo = availableBranches.find((b) => b.branch_code === branchCode)

  const handleSave = async () => {
    if (!branchCode.trim()) {
      setErrorMsg("กรุณาเลือกรหัสสาขา")
      return
    }
    setSubmitting(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`${API_BASE}/branches`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branch_code: branchCode.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.detail || "ไม่สามารถบันทึกข้อมูลสาขาได้")
        return
      }
      onOpenChange(false)
      onSuccess()
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-md p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="px-5 py-3 bg-slate-50 border-b border-slate-200">
          <DialogTitle className="text-sm font-bold text-slate-900">
            เพิ่มรหัสสาขาเข้าระบบทะเบียน
          </DialogTitle>
        </DialogHeader>
        <div className="p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Label className="text-[11px] font-semibold text-slate-700 shrink-0 whitespace-nowrap">เลือกสาขา *</Label>
            <select
              value={branchCode}
              onChange={(e) => {
                setBranchCode(e.target.value)
                setErrorMsg(null)
              }}
              className={cn(
                "h-7 flex-1 min-w-0 px-2 text-xs rounded border bg-white text-slate-900",
                errorMsg ? "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300" : "border-slate-300"
              )}
            >
              {availableBranches.map((b) => (
                <option key={b.branch_code} value={b.branch_code}>
                  {b.branch_code} — {b.thai_name}
                </option>
              ))}
            </select>
          </div>
          {selectedInfo && (
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">ชื่อสาขาภาษาไทย:</span>
                <span className="font-semibold text-slate-800">{selectedInfo.thai_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ชื่อสาขาภาษาอังกฤษ:</span>
                <span className="text-slate-700">{selectedInfo.eng_name || "-"}</span>
              </div>
            </div>
          )}
          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
        <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button type="button" size="sm" disabled={submitting} className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white" onClick={handleSave}>
            {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ProductLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (item: ProductLookupItem) => void
}

export function ProductLookupModal({
  open,
  onOpenChange,
  onSelect,
}: ProductLookupModalProps) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<ProductLookupItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ limit: "60" })
        if (query.trim()) qs.set("q", query.trim())
        const res = await fetch(`${API_BASE}/products?${qs.toString()}`)
        const data = res.ok ? await res.json() : { items: [] }
        setItems(data.items || [])
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, query])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-2xl p-0 overflow-hidden rounded-xl bg-white border border-slate-300 shadow-2xl">
        <DialogHeader className="px-5 py-3 bg-blue-900 text-white">
          <DialogTitle className="text-sm font-bold text-white">
            ค้นหารหัสสินค้า / รุ่นรถ
          </DialogTitle>
        </DialogHeader>
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="พิมพ์รหัสสินค้า หรือชื่อรุ่นรถ..."
              className="h-7 pl-8 text-xs bg-white border-slate-300"
              autoFocus
            />
          </div>
        </div>
        <div className="max-h-[340px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="h-8">
                <TableHead className="text-xs font-bold text-slate-700 w-36">รหัสสินค้า</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">ชื่อรุ่นรถ (ไทย)</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 w-20 text-center">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-8 text-xs text-slate-400">
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-8 text-xs text-slate-400">
                    ไม่พบข้อมูลสินค้า
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it) => (
                  <TableRow
                    key={it.product_code}
                    onDoubleClick={() => {
                      onSelect(it)
                      onOpenChange(false)
                    }}
                    className="cursor-pointer hover:bg-blue-50 text-xs"
                  >
                    <TableCell className="font-mono font-bold text-slate-900 py-1.5">{it.product_code}</TableCell>
                    <TableCell className="text-slate-700 py-1.5">{it.thai_name || it.eng_name || "-"}</TableCell>
                    <TableCell className="text-center py-1.5">
                      <Button
                        type="button"
                        size="sm"
                        className="h-6 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => {
                          onSelect(it)
                          onOpenChange(false)
                        }}
                      >
                        <Check className="w-3 h-3 mr-1" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <DialogFooter className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ปิด
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface RateFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchCode: string
  branchName: string
  editItem: RegRateDetailItem | null
  onSuccess: () => void
}

export function RateFormModal({
  open,
  onOpenChange,
  branchCode,
  branchName,
  editItem,
  onSuccess,
}: RateFormModalProps) {
  const [productCode, setProductCode] = useState("")
  const [thaiName, setThaiName] = useState("")
  const [expenseReg, setExpenseReg] = useState<number>(0)
  const [expenseOther, setExpenseOther] = useState<number>(0)
  const [incomeReg, setIncomeReg] = useState<number>(0)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<string | null>(null)
  const [openLookup, setOpenLookup] = useState(false)

  useEffect(() => {
    if (open) {
      setProductCode(editItem?.product_code || "")
      setThaiName(editItem?.thai_name || "")
      setExpenseReg(editItem?.expense_reg || 0)
      setExpenseOther(editItem?.expense_other || 0)
      setIncomeReg(editItem?.income_reg || 0)
      setErrorMsg(null)
      setInvalidField(null)
    }
  }, [open, editItem])

  const handleProductBlur = async () => {
    const code = productCode.trim()
    if (!code) {
      setThaiName("")
      return
    }
    try {
      const res = await fetch(`${API_BASE}/products?q=${encodeURIComponent(code)}&limit=10`)
      if (res.ok) {
        const data = await res.json()
        const exact = (data.items || []).find((p: ProductLookupItem) => p.product_code.toUpperCase() === code.toUpperCase())
        if (exact) {
          setProductCode(exact.product_code)
          setThaiName(exact.thai_name)
        }
      }
    } catch {
      // Ignore blur lookup error
    }
  }

  const handleSave = async () => {
    if (!productCode.trim()) {
      setInvalidField("product")
      setErrorMsg("กรุณาระบุรหัสสินค้า / รุ่นรถ")
      return
    }
    if (expenseOther < 0 || expenseOther > 999.99) {
      setInvalidField("other")
      setErrorMsg("ค่าใช้จ่ายอื่นๆ ต้องอยู่ระหว่าง 0.00 ถึง 999.99 บาท")
      return
    }
    if (expenseReg < 0 || incomeReg < 0) {
      setInvalidField("amount")
      setErrorMsg("จำนวนเงินต้องไม่ติดลบ")
      return
    }
    setSubmitting(true)
    setErrorMsg(null)
    setInvalidField(null)
    try {
      const res = await fetch(`${API_BASE}/branches/${encodeURIComponent(branchCode)}/rates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code_no: editItem?.code_no || undefined,
          product_code: productCode.trim(),
          expense_reg: expenseReg,
          expense_other: expenseOther,
          income_reg: incomeReg,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setInvalidField("product")
        setErrorMsg(data.detail || "ไม่สามารถบันทึกข้อมูลได้")
        return
      }
      onOpenChange(false)
      onSuccess()
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent showClose={false} className="max-w-lg p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
          <DialogHeader className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900">
              {editItem ? `แก้ไขรายการอัตราค่าทะเบียน (รหัส ${editItem.code_no})` : "เพิ่มรายการอัตราค่าทะเบียนใหม่"}
            </DialogTitle>
            <span className="text-xs font-semibold text-slate-600">{branchCode} — {branchName}</span>
          </DialogHeader>

          <div className="p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Label className="text-[11px] font-semibold text-slate-700 shrink-0 whitespace-nowrap w-28">รหัสสินค้า / รุ่น *</Label>
              <Input
                value={productCode}
                onChange={(e) => {
                  setProductCode(e.target.value.toUpperCase())
                  setErrorMsg(null)
                  setInvalidField(null)
                }}
                onBlur={handleProductBlur}
                maxLength={20}
                className={cn(
                  "h-7 text-xs font-mono flex-1 min-w-0",
                  invalidField === "product" ? "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700" : "bg-white border-slate-300"
                )}
                autoFocus
              />
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
                onClick={() => setOpenLookup(true)}
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหา
              </Button>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <Label className="text-[11px] font-semibold text-slate-700 shrink-0 whitespace-nowrap w-28">ชื่อรุ่นรถ (ไทย)</Label>
              <Input
                value={thaiName}
                readOnly
                className="h-7 flex-1 min-w-0 text-xs bg-slate-100 border-slate-200 text-slate-800"
              />
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center gap-2 min-w-0">
                <Label className="text-[11px] text-slate-700 font-medium shrink-0 whitespace-nowrap w-40">ค่าจดทะเบียน (จ่าย)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={expenseReg}
                  onChange={(e) => setExpenseReg(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-right bg-white border-slate-300"
                />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <Label className="text-[11px] text-slate-700 font-medium shrink-0 whitespace-nowrap w-40">ค่าใช้จ่ายอื่น (สูงสุด 999.99)</Label>
                <Input
                  type="number"
                  step="0.01"
                  max={999.99}
                  value={expenseOther}
                  onChange={(e) => {
                    setExpenseOther(parseFloat(e.target.value) || 0)
                    setErrorMsg(null)
                    setInvalidField(null)
                  }}
                  onFocus={(e) => e.target.select()}
                  className={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono text-right",
                    invalidField === "other" ? "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700" : "bg-white border-slate-300"
                  )}
                />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <Label className="text-[11px] text-slate-700 font-medium shrink-0 whitespace-nowrap w-40">ค่ารับ / รายได้</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={incomeReg}
                  onChange={(e) => setIncomeReg(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-right font-bold text-emerald-700 bg-white border-slate-300"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
              ยกเลิก (F12)
            </Button>
            <Button type="button" size="sm" disabled={submitting} className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white" onClick={handleSave}>
              {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProductLookupModal
        open={openLookup}
        onOpenChange={setOpenLookup}
        onSelect={(item) => {
          setProductCode(item.product_code)
          setThaiName(item.thai_name)
          setErrorMsg(null)
          setInvalidField(null)
        }}
      />
    </>
  )
}

interface ConfirmDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  onConfirm: () => Promise<void>
}

export function ConfirmDeleteModal({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) setErrorMsg(null)
  }, [open])

  const handleConfirm = async () => {
    setSubmitting(true)
    setErrorMsg(null)
    try {
      await onConfirm()
      onOpenChange(false)
    } catch (e: any) {
      setErrorMsg(e?.message || "ไม่สามารถลบข้อมูลได้")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-md p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="px-5 py-3 bg-rose-50 border-b border-rose-200">
          <DialogTitle className="text-sm font-bold text-rose-900 flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" />
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="p-5 space-y-3 text-xs text-slate-700">
          <p>{description}</p>
          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
        <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button type="button" size="sm" disabled={submitting} className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white" onClick={handleConfirm}>
            {submitting ? "กำลังลบ..." : "ยืนยันการลบ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
