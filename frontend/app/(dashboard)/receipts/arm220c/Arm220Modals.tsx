"use client"

import React, { useState, useMemo } from "react"
import {
  Search, Edit, Eye, AlertCircle, CheckCircle2, Printer, RotateCcw, Building2, Landmark, User,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm220ChequeItem,
  Arm220CustomerItem,
  Arm220GlEntry,
  Arm220Lookups,
  formatDocNo6,
} from "./types"

interface EditChequeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cheque: Arm220ChequeItem | null
  lookups: Arm220Lookups
  editStatus: string
  setEditStatus: (v: string) => void
  editDate: string
  setEditDate: (v: string) => void
  editPayin: string
  setEditPayin: (v: string) => void
  editBank: string
  setEditBank: (v: string) => void
  editChequeNo: string
  setEditChequeNo: (v: string) => void
  confirmStep: boolean
  setConfirmStep: (v: boolean) => void
  saving: boolean
  formError: string | null
  errorField: string | null
  onClearError: () => void
  onOpenBankSearch: () => void
  onSubmitEdit: () => void
}

export function Arm220EditChequeModal({
  open,
  onOpenChange,
  cheque,
  lookups,
  editStatus,
  setEditStatus,
  editDate,
  setEditDate,
  editPayin,
  setEditPayin,
  editBank,
  setEditBank,
  editChequeNo,
  setEditChequeNo,
  confirmStep,
  setConfirmStep,
  saving,
  formError,
  errorField,
  onClearError,
  onOpenBankSearch,
  onSubmitEdit,
}: EditChequeModalProps) {
  if (!cheque) return null
  const matchedBank = lookups.banks.find((b) => b.code === editBank.trim().toUpperCase())

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 border-b bg-card">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Edit className="w-4 h-4 text-amber-600" />
            แก้ไขข้อมูลและสถานะเช็ครับ
          </DialogTitle>
        </DialogHeader>

        <div className="p-4 space-y-3 text-xs">
          {/* ข้อมูลเช็คเดิม */}
          <div className="rounded-lg border border-border bg-muted/20 p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <span className="text-[10px] text-muted-foreground block">เลขที่เช็คเดิม</span>
              <span className="font-mono font-bold text-foreground">{cheque.cheque_no}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">วันที่เช็คเดิม</span>
              <span className="font-mono">{cheque.cheque_date || "-"}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">ธนาคารเดิม</span>
              <span className="font-mono">{cheque.bank_code} — {cheque.bank_name}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">ลูกค้า</span>
              <span className="truncate block">{cheque.customer_code} {cheque.customer_name}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">เลขที่ใบเสร็จ</span>
              <span className="font-mono">{formatDocNo6(cheque.doc_no)}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">จำนวนเงิน</span>
              <span className="font-mono font-bold text-emerald-600">{formatCurrency(cheque.amount)} บาท</span>
            </div>
          </div>

          {/* ช่องแก้ไขข้อมูลเช็ค */}
          <div className="rounded-lg border border-border bg-card p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">สถานะเช็ค *</label>
                <select
                  value={editStatus}
                  disabled={confirmStep}
                  onChange={(e) => {
                    onClearError()
                    setEditStatus(e.target.value)
                  }}
                  className={cn(
                    "w-full h-7 rounded border border-input bg-background px-2 text-xs",
                    errorField === "cheque_status" &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                >
                  {lookups.cheque_statuses.map((st) => (
                    <option key={st.code} value={st.code}>{st.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">วันที่หน้าเช็ค *</label>
                <AS400DatePicker
                  value={editDate}
                  disabled={confirmStep}
                  onChange={(v) => {
                    onClearError()
                    setEditDate(v)
                  }}
                  inputClassName={cn(
                    "h-7 text-xs font-mono",
                    errorField === "cheque_date" &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">ประเภทการนำฝาก *</label>
                <select
                  value={editPayin}
                  disabled={confirmStep}
                  onChange={(e) => {
                    onClearError()
                    setEditPayin(e.target.value)
                  }}
                  className={cn(
                    "w-full h-7 rounded border border-input bg-background px-2 text-xs",
                    errorField === "payin_type" &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                >
                  {lookups.payin_types.map((p) => (
                    <option key={p.code} value={p.code}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">ธนาคาร *</label>
                <div className="flex items-center gap-1">
                  <Input
                    value={editBank}
                    disabled={confirmStep}
                    maxLength={3}
                    onChange={(e) => {
                      onClearError()
                      setEditBank(e.target.value.toUpperCase())
                    }}
                    className={cn(
                      "h-7 w-24 text-xs font-mono uppercase",
                      errorField === "bank_code" &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={confirmStep}
                    onClick={onOpenBankSearch}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Search className="w-3 h-3 mr-1" /> ค้นหา
                  </Button>
                </div>
                <div className="text-[10px] text-muted-foreground truncate">
                  {matchedBank ? matchedBank.name : "ไม่พบรหัสธนาคาร"}
                </div>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-medium text-muted-foreground">เลขที่เช็ค *</label>
                <Input
                  value={editChequeNo}
                  disabled={confirmStep}
                  maxLength={8}
                  onChange={(e) => {
                    onClearError()
                    setEditChequeNo(e.target.value)
                  }}
                  className={cn(
                    "h-7 text-xs font-mono",
                    errorField === "cheque_no" &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                />
              </div>
            </div>

            {confirmStep && !formError && (
              <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                <span>กรุณาตรวจสอบข้อมูลและกดปุ่มยืนยันเพื่อบันทึกการแก้ไข</span>
              </div>
            )}

            {formError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="px-5 py-3 border-t bg-card flex items-center justify-end gap-2">
          {confirmStep ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setConfirmStep(false)}
                className="h-7 text-xs"
              >
                ย้อนกลับแก้ไข (F12)
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={onSubmitEdit}
                className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
              >
                {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกการแก้ไข"}
              </Button>
            </>
          ) : (
            <>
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
                type="button"
                size="sm"
                onClick={onSubmitEdit}
                className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
              >
                ตรวจสอบและดำเนินการต่อ
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface DetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cheque: Arm220ChequeItem | null
  glEntries: Arm220GlEntry[]
  reversing: boolean
  detailError: string | null
  onPrintSlip: (cheque: Arm220ChequeItem, gl: Arm220GlEntry[]) => void
  onReverseDeposit: (cheque: Arm220ChequeItem) => void
}

export function Arm220DetailModal({
  open,
  onOpenChange,
  cheque,
  glEntries,
  reversing,
  detailError,
  onPrintSlip,
  onReverseDeposit,
}: DetailModalProps) {
  const [confirmReverse, setConfirmReverse] = useState(false)
  if (!cheque) return null

  const relatedGl = glEntries.filter(
    (g) =>
      g.cheque_no === cheque.cheque_no ||
      (cheque.gl_voucher_no > 0 && g.voucher_no === cheque.gl_voucher_no)
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setConfirmReverse(false)
        onOpenChange(v)
      }}
    >
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 border-b bg-card shrink-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Eye className="w-4 h-4 text-blue-600" />
            รายละเอียดเช็ครับและคู่บัญชีแยกประเภท
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 space-y-3 text-xs">
          <div className="rounded-lg border border-border bg-card p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <span className="text-[10px] text-muted-foreground block">เลขที่เช็ค</span>
              <span className="font-mono font-bold text-blue-600">{cheque.cheque_no}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">สถานะเช็ค</span>
              <Badge variant="outline" className="text-[10px] mt-0.5">{cheque.cheque_status_label}</Badge>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">วันที่หน้าเช็ค</span>
              <span className="font-mono">{cheque.cheque_date || "-"}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">วันที่นำฝากจริง</span>
              <span className="font-mono">{cheque.clear_date || "-"}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">ธนาคาร</span>
              <span>{cheque.bank_code} — {cheque.bank_name}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">ประเภทการนำฝาก</span>
              <span>{cheque.payin_label}</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">เลขที่ใบเสร็จ / วันที่</span>
              <span className="font-mono">{formatDocNo6(cheque.doc_no)} ({cheque.receipt_date || "-"})</span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">จำนวนเงินหน้าเช็ค</span>
              <span className="font-mono font-bold text-emerald-600">{formatCurrency(cheque.amount)} บาท</span>
            </div>
            <div className="col-span-2 sm:col-span-4">
              <span className="text-[10px] text-muted-foreground block">ลูกค้า</span>
              <span className="font-medium">{cheque.customer_code} — {cheque.customer_name}</span>
            </div>
          </div>

          {/* คู่บัญชีแยกประเภท */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="px-3 py-2 bg-muted/30 border-b flex items-center justify-between">
              <span className="font-bold text-xs">รายการลงบัญชีแยกประเภทที่เกี่ยวข้อง</span>
              {cheque.gl_voucher_no > 0 && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  เลขที่ใบสำคัญ {formatDocNo6(cheque.gl_voucher_no)}
                </Badge>
              )}
            </div>
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow className="text-[11px]">
                  <TableHead className="w-20 text-center">วันที่ลงบัญชี</TableHead>
                  <TableHead className="w-24">รหัสบัญชี</TableHead>
                  <TableHead>ชื่อบัญชี</TableHead>
                  <TableHead className="text-right w-28">เดบิต (บาท)</TableHead>
                  <TableHead className="text-right w-28">เครดิต (บาท)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {relatedGl.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-16 text-center text-muted-foreground">
                      {cheque.cheque_status === "P"
                        ? "ไม่พบรายการบันทึกบัญชีแยกประเภทสำหรับเช็คฉบับนี้"
                        : "ยังไม่ได้นำฝากเข้าบัญชี (จะสร้างคู่บัญชีอัตโนมัติเมื่อยืนยันนำฝาก)"}
                    </TableCell>
                  </TableRow>
                ) : (
                  relatedGl.map((g, idx) => (
                    <TableRow key={`${g.voucher_no}-${g.seq_no}-${idx}`} className="text-xs h-7">
                      <TableCell className="text-center font-mono">{g.post_date || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold">{g.account_code}</TableCell>
                      <TableCell>{g.account_name}</TableCell>
                      <TableCell className="text-right font-mono text-blue-700">
                        {g.debit_amount > 0 ? formatCurrency(g.debit_amount) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-amber-700">
                        {g.credit_amount > 0 ? formatCurrency(g.credit_amount) : "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {confirmReverse && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 space-y-2">
              <div className="font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>ยืนยันยกเลิกการนำฝากเช็คเลขที่ {cheque.cheque_no} เพื่อคืนสถานะเป็นเช็คในมือหรือไม่</span>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <Button type="button" variant="outline" size="sm" onClick={() => setConfirmReverse(false)} className="h-7 text-xs">
                  ไม่ยกเลิก
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={reversing}
                  onClick={() => onReverseDeposit(cheque)}
                  className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                >
                  {reversing ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกการนำฝาก"}
                </Button>
              </div>
            </div>
          )}

          {detailError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{detailError}</span>
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t bg-card flex items-center justify-between sm:justify-between">
          <div>
            {cheque.cheque_status === "P" && !confirmReverse && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmReverse(true)}
                className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" /> ยกเลิกการนำฝาก
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onPrintSlip(cheque, relatedGl)}
              className="h-7 text-xs"
            >
              <Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์ใบนำฝาก
            </Button>
            <Button type="button" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
              ปิด (F12)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function Arm220CustomerSearchModal({
  open,
  onOpenChange,
  customers,
  loading,
  searchQuery,
  setSearchQuery,
  onSelectCustomer,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customers: Arm220CustomerItem[]
  loading: boolean
  searchQuery: string
  setSearchQuery: (v: string) => void
  onSelectCustomer: (c: Arm220CustomerItem) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 border-b bg-card">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <User className="w-4 h-4 text-blue-600" />
            ค้นหารหัสและชื่อลูกค้า
          </DialogTitle>
        </DialogHeader>
        <div className="p-3 border-b bg-muted/10">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="พิมพ์รหัสลูกค้า หรือชื่อลูกค้า..."
            className="h-8 text-xs"
            autoFocus
          />
        </div>
        <div className="flex-1 overflow-auto p-3">
          <Table>
            <TableHeader className="bg-muted/50 sticky top-0">
              <TableRow className="text-[11px]">
                <TableHead className="w-28">รหัสลูกค้า</TableHead>
                <TableHead className="w-28">ประเภท</TableHead>
                <TableHead>ชื่อลูกค้า</TableHead>
                <TableHead className="w-20 text-center">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-28 text-center text-muted-foreground">กำลังค้นหาข้อมูลลูกค้า...</TableCell>
                </TableRow>
              ) : customers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-28 text-center text-muted-foreground">ไม่พบข้อมูลลูกค้า</TableCell>
                </TableRow>
              ) : (
                customers.map((c) => (
                  <TableRow
                    key={c.customer_code}
                    onClick={() => {
                      onSelectCustomer(c)
                      onOpenChange(false)
                    }}
                    className="h-8 text-xs cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-600">{c.customer_code_formatted || c.customer_code}</TableCell>
                    <TableCell>{c.customer_group_label}</TableCell>
                    <TableCell>{c.customer_name}</TableCell>
                    <TableCell className="text-center">
                      <Button type="button" size="sm" variant="outline" className="h-6 text-[11px] px-2">เลือก</Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function Arm220CodeLookupModal({
  open,
  onOpenChange,
  title,
  mode,
  items,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  mode: "branch" | "bank"
  items: { code: string; name: string; extra?: string }[]
  onSelect: (code: string) => void
}) {
  const [q, setQ] = useState("")
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items
    return items.filter(
      (i) => i.code.toLowerCase().includes(s) || i.name.toLowerCase().includes(s)
    )
  }, [items, q])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[80vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 border-b bg-card">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            {mode === "branch" ? <Building2 className="w-4 h-4 text-blue-600" /> : <Landmark className="w-4 h-4 text-blue-600" />}
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="p-3 border-b bg-muted/10">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="พิมพ์รหัสหรือชื่อเพื่อกรอง..."
            className="h-8 text-xs"
            autoFocus
          />
        </div>
        <div className="flex-1 overflow-auto p-3">
          <Table>
            <TableHeader className="bg-muted/50 sticky top-0">
              <TableRow className="text-[11px]">
                <TableHead className="w-24">รหัส</TableHead>
                <TableHead>รายละเอียด</TableHead>
                <TableHead className="w-20 text-center">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">ไม่พบข้อมูลที่ค้นหา</TableCell>
                </TableRow>
              ) : (
                filtered.map((item) => (
                  <TableRow
                    key={`${item.code}-${item.extra || ""}`}
                    onClick={() => {
                      onSelect(item.code)
                      onOpenChange(false)
                    }}
                    className="h-8 text-xs cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-600">{item.code}</TableCell>
                    <TableCell>{item.name}</TableCell>
                    <TableCell className="text-center">
                      <Button type="button" size="sm" variant="outline" className="h-6 text-[11px] px-2">เลือก</Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}
