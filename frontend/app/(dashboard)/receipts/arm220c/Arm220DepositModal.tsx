"use client"

import React from "react"
import { Landmark, AlertCircle, CheckCircle2, Search, X } from "lucide-react"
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
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm220ChequeItem,
  Arm220GlPreviewResponse,
  Arm220Lookups,
  formatDocNo6,
  getChequeRowKey,
} from "./types"

interface Arm220DepositModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cheques: Arm220ChequeItem[]
  lookups: Arm220Lookups
  clearDate: string
  setClearDate: (v: string) => void
  depositBankCode: string
  setDepositBankCode: (v: string) => void
  payinType: string
  setPayinType: (v: string) => void
  narrative: string
  setNarrative: (v: string) => void
  glPreview: Arm220GlPreviewResponse | null
  previewLoading: boolean
  submitting: boolean
  formError: string | null
  errorField: string | null
  onClearError: () => void
  onOpenBankSearch: () => void
  onConfirmDeposit: () => void
}

export function Arm220DepositModal({
  open,
  onOpenChange,
  cheques,
  lookups,
  clearDate,
  setClearDate,
  depositBankCode,
  setDepositBankCode,
  payinType,
  setPayinType,
  narrative,
  setNarrative,
  glPreview,
  previewLoading,
  submitting,
  formError,
  errorField,
  onClearError,
  onOpenBankSearch,
  onConfirmDeposit,
}: Arm220DepositModalProps) {
  const totalAmount = cheques.reduce((s, c) => s + (c.amount || 0), 0)
  const selectedBank = lookups.banks.find((b) => b.code === depositBankCode)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 border-b bg-card shrink-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Landmark className="w-4 h-4 text-blue-600" />
            ยืนยันการนำฝากเช็คเข้าบัญชี ({cheques.length} ฉบับ)
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 space-y-3 text-xs">
          {/* ส่วนที่ 1: ข้อมูลการนำฝากเข้าบัญชี */}
          <div className="rounded-lg border border-border bg-card p-3 space-y-2.5">
            <div className="font-bold text-xs text-foreground">
              1. ข้อมูลการนำฝากเช็คเข้าบัญชี
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  วันที่นำฝากเข้าบัญชี *
                </label>
                <AS400DatePicker
                  value={clearDate}
                  onChange={(v) => {
                    onClearError()
                    setClearDate(v)
                  }}
                  inputClassName={cn(
                    "h-7 text-xs font-mono",
                    errorField === "clear_date" &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  ธนาคารที่นำฝากเข้า
                </label>
                <div className="flex items-center gap-1">
                  <Input
                    value={depositBankCode}
                    onChange={(e) => {
                      onClearError()
                      setDepositBankCode(e.target.value.toUpperCase())
                    }}
                    placeholder="ตามธนาคารหน้าเช็ค"
                    maxLength={3}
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
                    onClick={onOpenBankSearch}
                    className="h-7 px-2 text-[11px] shrink-0"
                  >
                    <Search className="w-3 h-3 mr-1" /> ค้นหา
                  </Button>
                  {depositBankCode && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDepositBankCode("")}
                      className="h-7 w-7 p-0 text-muted-foreground"
                      title="ล้าง"
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  )}
                </div>
                <div className="text-[10px] text-muted-foreground truncate">
                  {selectedBank
                    ? `${selectedBank.code} — ${selectedBank.name}`
                    : depositBankCode
                    ? "ไม่พบรหัสธนาคารนี้"
                    : "ใช้รหัสธนาคารตามรายการเช็คแต่ละฉบับ"}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  ประเภทการนำฝาก
                </label>
                <select
                  value={payinType}
                  onChange={(e) => {
                    onClearError()
                    setPayinType(e.target.value)
                  }}
                  className={cn(
                    "w-full h-7 rounded border border-input bg-background px-2 text-xs",
                    errorField === "payin_type" &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                >
                  <option value="">ตามประเภทเดิมของเช็ค</option>
                  <option value="L">ในเขต</option>
                  <option value="U">ต่างจังหวัด</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">คำอธิบายรายการบัญชี</label>
              <Input
                value={narrative}
                onChange={(e) => {
                  onClearError()
                  setNarrative(e.target.value)
                }}
                placeholder="เช่น นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด"
                maxLength={60}
                className="h-7 text-xs"
              />
            </div>

            {formError && (
              <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          {/* ส่วนที่ 2: รายการเช็คที่จะนำฝาก */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="px-3 py-2 bg-muted/30 border-b flex items-center justify-between">
              <span className="font-bold text-xs">2. รายการเช็ครับที่จะนำฝากเข้าบัญชี</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                รวม {formatCurrency(totalAmount)} บาท ({thaiBahtText(totalAmount)})
              </span>
            </div>
            <div className="max-h-44 overflow-auto">
              <Table>
                <TableHeader className="bg-muted/50 sticky top-0">
                  <TableRow className="text-[11px]">
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead>เลขที่เช็ค</TableHead>
                    <TableHead className="text-center">วันครบกำหนด</TableHead>
                    <TableHead>ธนาคาร</TableHead>
                    <TableHead className="text-center">ประเภท</TableHead>
                    <TableHead>ลูกค้า</TableHead>
                    <TableHead className="text-center">เลขที่ใบเสร็จ</TableHead>
                    <TableHead className="text-right">จำนวนเงิน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cheques.map((c, i) => (
                    <TableRow key={getChequeRowKey(c)} className="text-xs h-7">
                      <TableCell className="text-center font-mono text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="font-mono font-bold text-blue-600">{c.cheque_no}</TableCell>
                      <TableCell className="text-center font-mono">{c.cheque_date || "-"}</TableCell>
                      <TableCell>{c.bank_code} {c.bank_name}</TableCell>
                      <TableCell className="text-center">{c.payin_label}</TableCell>
                      <TableCell className="truncate max-w-[160px]">{c.customer_code} {c.customer_name}</TableCell>
                      <TableCell className="text-center font-mono">{formatDocNo6(c.doc_no)}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{formatCurrency(c.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* ส่วนที่ 3: พรีวิวคู่บัญชีแยกประเภท */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="px-3 py-2 bg-muted/30 border-b flex items-center justify-between">
              <span className="font-bold text-xs">3. พรีวิวการลงบัญชีแยกประเภท</span>
              {glPreview && (
                <div className="flex items-center gap-2">
                  {glPreview.voucher_nos.map((v) => (
                    <Badge key={`${v.company_code}-${v.branch_code}`} variant="outline" className="font-mono text-[10px]">
                      ใบสำคัญเลขที่ {formatDocNo6(v.voucher_no)}
                    </Badge>
                  ))}
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px]",
                      glPreview.is_balanced
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-rose-50 text-rose-700 border-rose-200"
                    )}
                  >
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    {glPreview.is_balanced ? "เดบิต-เครดิตสมดุล" : "ยอดไม่สมดุล"}
                  </Badge>
                </div>
              )}
            </div>
            <div className="max-h-48 overflow-auto">
              <Table>
                <TableHeader className="bg-muted/50 sticky top-0">
                  <TableRow className="text-[11px]">
                    <TableHead className="w-10 text-center">ลำดับ</TableHead>
                    <TableHead className="w-24">รหัสบัญชี</TableHead>
                    <TableHead>ชื่อบัญชี</TableHead>
                    <TableHead>คำอธิบาย</TableHead>
                    <TableHead className="text-right w-28">เดบิต (บาท)</TableHead>
                    <TableHead className="text-right w-28">เครดิต (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-16 text-center text-muted-foreground">
                        กำลังคำนวณคู่บัญชีแยกประเภท...
                      </TableCell>
                    </TableRow>
                  ) : !glPreview || glPreview.gl_lines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-16 text-center text-muted-foreground">
                        ระบุวันที่นำฝากเพื่อดูพรีวิวการลงบัญชี
                      </TableCell>
                    </TableRow>
                  ) : (
                    glPreview.gl_lines.map((g, idx) => (
                      <TableRow key={`${g.seq_no}-${idx}`} className="text-xs h-7">
                        <TableCell className="text-center font-mono text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="font-mono font-semibold">{g.account_code}</TableCell>
                        <TableCell>{g.account_name}</TableCell>
                        <TableCell className="text-muted-foreground truncate max-w-[180px]">{g.narrative}</TableCell>
                        <TableCell className="text-right font-mono text-blue-700 dark:text-blue-400">
                          {g.debit_amount > 0 ? formatCurrency(g.debit_amount) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-amber-700 dark:text-amber-400">
                          {g.credit_amount > 0 ? formatCurrency(g.credit_amount) : "-"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <DialogFooter className="px-5 py-3 border-t bg-card flex items-center justify-between sm:justify-between">
          <div className="text-[11px] text-muted-foreground">
            ระบบจะอัปเดตสถานะเช็ค ยอดลูกหนี้ รายการรับเงิน และลงบัญชีแยกประเภทให้อัตโนมัติ
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="h-7 text-xs"
            >
              ยกเลิก (F12)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onConfirmDeposit}
              disabled={submitting || cheques.length === 0}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              {submitting ? "กำลังบันทึก..." : `ยืนยันนำฝากเข้าบัญชี (${cheques.length} ฉบับ)`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
