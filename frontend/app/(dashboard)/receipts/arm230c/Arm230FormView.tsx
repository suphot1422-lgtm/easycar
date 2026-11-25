"use client"

import React, { useState } from "react"
import {
  Search, RefreshCw, AlertCircle, Printer, ArrowLeft, Check, X,
  Coins, FileText, Sparkles, CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm230AdvanceItem,
  Arm230FormHeader,
  Arm230InvoiceItem,
  Arm230Lookups,
  Arm230SettlementMode,
} from "./types"

interface EditCodeAmountInputProps {
  value: number
  onChange: (val: number) => void
  className?: string
  disabled?: boolean
}

function EditCodeAmountInput({ value, onChange, className, disabled }: EditCodeAmountInputProps) {
  const [isFocused, setIsFocused] = useState(false)
  const [text, setText] = useState("")

  const formattedValue =
    typeof value === "number" && !isNaN(value)
      ? value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "0.00"

  return (
    <Input
      type="text"
      disabled={disabled}
      value={isFocused ? text : formattedValue}
      onFocus={(e) => {
        if (disabled) return
        setIsFocused(true)
        setText(value === 0 ? "" : value.toFixed(2))
        e.target.select()
      }}
      onChange={(e) => {
        if (disabled) return
        const raw = e.target.value
        setText(raw)
        const cleaned = raw.replace(/,/g, "")
        const num = parseFloat(cleaned)
        if (!isNaN(num)) {
          onChange(Math.max(0, num))
        } else if (cleaned === "") {
          onChange(0)
        }
      }}
      onBlur={() => {
        if (disabled) return
        setIsFocused(false)
        const cleaned = text.replace(/,/g, "")
        const parsed = parseFloat(cleaned)
        onChange(isNaN(parsed) ? 0 : Math.max(0, Math.round(parsed * 100) / 100))
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
      }}
      className={className}
    />
  )
}

interface Arm230FormViewProps {
  lookups: Arm230Lookups
  header: Arm230FormHeader
  setHeader: React.Dispatch<React.SetStateAction<Arm230FormHeader>>
  activeTab: "advances" | "invoices"
  setActiveTab: (t: "advances" | "invoices") => void
  advances: Arm230AdvanceItem[]
  selectedAdvance: Arm230AdvanceItem | null
  onSelectAdvance: (adv: Arm230AdvanceItem) => void
  invoices: Arm230InvoiceItem[]
  settlementMode: Arm230SettlementMode
  setSettlementMode: (m: Arm230SettlementMode) => void
  loadingAdvances: boolean
  loadingInvoices: boolean
  saving: boolean
  formError: string | null
  errorField: string | null
  onClearError: (field?: string) => void
  onOpenCustomerSearch: () => void
  onCustomerBlur: (code: string) => void
  onToggleInvoice: (idx: number) => void
  onUpdateApplyAmount: (idx: number, amount: number) => void
  onAutoAllocate: () => void
  onClearAllocations: () => void
  onRefreshCustomerData: () => void
  onRetainAndChangeCustomer: () => void
  onRequestSaveConfirm: () => void
  onPrintSelected: () => void
  onBackToList: () => void
  onExit: () => void
}

export function Arm230FormView({
  lookups,
  header,
  setHeader,
  activeTab,
  setActiveTab,
  advances,
  selectedAdvance,
  onSelectAdvance,
  invoices,
  settlementMode,
  setSettlementMode,
  loadingAdvances,
  loadingInvoices,
  saving,
  formError,
  errorField,
  onClearError,
  onOpenCustomerSearch,
  onCustomerBlur,
  onToggleInvoice,
  onUpdateApplyAmount,
  onAutoAllocate,
  onClearAllocations,
  onRefreshCustomerData,
  onRetainAndChangeCustomer,
  onRequestSaveConfirm,
  onPrintSelected,
  onBackToList,
  onExit,
}: Arm230FormViewProps) {
  const branchOptions = lookups.branches.filter((b) => b.company_code === header.company_code)
  const selectedInvoices = invoices.filter((inv) => inv.selected && inv.apply_amount > 0)
  const totalApply = selectedInvoices.reduce((s, inv) => s + Number(inv.apply_amount || 0), 0)
  const advBalanceBefore = selectedAdvance ? Number(selectedAdvance.balance || 0) : 0
  const advBalanceAfter = Math.max(0, Math.round((advBalanceBefore - totalApply) * 100) / 100)
  const isOverAdvance = totalApply > advBalanceBefore + 0.001

  const errRing =
    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="p-1 bg-emerald-600/10 text-emerald-600 rounded">
            <Coins className="w-4 h-4" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน๊ต ล่วงหน้า — จับคู่ตัดยอดใบกำกับภาษี
          </h2>
        </div>
      </div>

      {/* การ์ดหัวเอกสารกะทัดรัด */}
      <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5">
          {/* แถว 1: บริษัท, สาขา, กลุ่มสินค้า, ประเภทใบกำกับ, วันที่ตัดยอด */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-2.5 gap-y-1.5 items-center">
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                บริษัท <span className="text-rose-500">*</span>
              </label>
              <select
                value={header.company_code}
                onChange={(e) => {
                  const nextCmp = e.target.value
                  const firstBrn = lookups.branches.find((b) => b.company_code === nextCmp)?.code || "00"
                  setHeader((p) => ({ ...p, company_code: nextCmp, branch_code: firstBrn }))
                  onClearError("company_code")
                }}
                className={cn(
                  "flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold",
                  errorField === "company_code" && errRing
                )}
              >
                {lookups.companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                สาขา <span className="text-rose-500">*</span>
              </label>
              <select
                value={header.branch_code}
                onChange={(e) => {
                  setHeader((p) => ({ ...p, branch_code: e.target.value }))
                  onClearError("branch_code")
                }}
                className={cn(
                  "flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold",
                  errorField === "branch_code" && errRing
                )}
              >
                {branchOptions.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                กลุ่มสินค้า
              </label>
              <select
                value={header.product_car}
                onChange={(e) => setHeader((p) => ({ ...p, product_car: e.target.value as "Y" | "N" }))}
                className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="Y">รถยนต์</option>
                <option value="N">สินค้าทั่วไป</option>
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                ประเภทใบกำกับ
              </label>
              <select
                value={header.sales_type}
                onChange={(e) => setHeader((p) => ({ ...p, sales_type: e.target.value as "ALL" | "CREDIT" | "CASH" }))}
                className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="ALL">ทุกประเภทใบกำกับค้างชำระ</option>
                <option value="CREDIT">ขายเงินเชื่อ (รถยนต์ / อะไหล่)</option>
                <option value="CASH">ขายเงินสด</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                วันที่ตัดยอด <span className="text-rose-500">*</span>
              </label>
              <div className={cn("flex-1 min-w-0 rounded", errorField === "settle_date" && errRing)}>
                <AS400DatePicker
                  value={header.settle_date}
                  onChange={(v) => {
                    setHeader((p) => ({ ...p, settle_date: v }))
                    onClearError("settle_date")
                  }}
                  placeholder="วว/ดด/ปป"
                />
              </div>
            </div>
          </div>

          {/* แถว 2: รหัสลูกหนี้ + ปุ่มค้นหาสีเขียว + ที่อยู่ลูกหนี้ */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-2.5 gap-y-1.5 items-center">
            <div className="md:col-span-6 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                ลูกหนี้ <span className="text-rose-500">*</span>
              </label>
              <Input
                value={header.customer_code}
                onChange={(e) => {
                  setHeader((p) => ({ ...p, customer_code: e.target.value }))
                  onClearError("customer_code")
                }}
                onBlur={(e) => onCustomerBlur(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    onCustomerBlur(header.customer_code)
                  }
                }}
                maxLength={8}
                placeholder="รหัสลูกหนี้"
                className={cn(
                  "w-24 shrink-0 h-7 px-2 font-mono text-xs font-bold bg-white dark:bg-slate-800",
                  errorField === "customer_code" && errRing
                )}
              />
              <Input
                disabled
                value={header.customer_name}
                placeholder="ชื่อลูกหนี้"
                className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
              <button
                type="button"
                onClick={onOpenCustomerSearch}
                className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer flex items-center gap-1"
              >
                <Search className="w-3 h-3" /> ค้นหา
              </button>
            </div>

            <div className="md:col-span-6 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                ที่อยู่
              </label>
              <Input
                disabled
                value={`${header.address1} ${header.address2}`.trim()}
                placeholder="ที่อยู่ลูกหนี้"
                className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefreshCustomerData}
                disabled={!header.customer_code.trim()}
                className="h-7 px-2 text-[11px] gap-1 shrink-0"
              >
                <RefreshCw className={cn("w-3 h-3", (loadingAdvances || loadingInvoices) && "animate-spin")} /> โหลดยอดค้าง
              </Button>
            </div>
          </div>

          {/* แถบคำเตือนสีแดงอ่อนภายในหน้าจอ */}
          {formError && (
            <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
              <button type="button" onClick={() => onClearError()} className="text-rose-500 hover:text-rose-700">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ส่วนกลาง (flex-1): แบ่ง 2 ขั้นตอนชัดเจน (เลือกใบรับล่วงหน้า/เครดิตโน๊ต -> เลือกใบกำกับภาษีตัดยอด) */}
      <div className="flex-1 min-h-0 px-3 sm:px-4 py-1.5 flex flex-col">
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
          {/* แถบเลือกขั้นตอน + Badge ยอดจัดสรรตัดหนี้รวม */}
          <div className="bg-slate-50 dark:bg-slate-800/60 border-b border-border px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("advances")}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5",
                  activeTab === "advances"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-border hover:bg-slate-100"
                )}
              >
                <Coins className="w-3.5 h-3.5" />
                1. เลือกใบรับเงินล่วงหน้า / เครดิตโน๊ต
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-black/15">
                  {advances.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("invoices")}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5",
                  activeTab === "invoices"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-border hover:bg-slate-100"
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                2. เลือกใบกำกับภาษีที่จะตัดยอด
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-black/15">
                  {invoices.length}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "px-2.5 py-1 rounded-full border text-xs font-bold font-mono",
                  isOverAdvance
                    ? "bg-rose-50 text-rose-700 border-rose-300"
                    : totalApply > 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : "bg-slate-100 text-slate-600 border-slate-300"
                )}
              >
                ยอดจัดสรรตัดหนี้รวม: {formatCurrency(totalApply)} บาท
              </span>
            </div>
          </div>

          {/* เนื้อหาแท็บ 1: เลือกใบรับเงินล่วงหน้า / เครดิตโน๊ต */}
          {activeTab === "advances" && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-muted/70 sticky top-0 z-10">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-10 text-center font-bold">เลือก</TableHead>
                      <TableHead className="w-24 font-bold">แผนก</TableHead>
                      <TableHead className="w-40 font-bold">ประเภทเอกสาร</TableHead>
                      <TableHead className="w-28 font-bold">ปี / เลขที่ / ลำดับ</TableHead>
                      <TableHead className="w-20 text-center font-bold">วันที่รับ</TableHead>
                      <TableHead className="w-28 font-bold">ประเภทชำระ</TableHead>
                      <TableHead className="w-32 font-bold">ธนาคาร / เลขที่เช็ค</TableHead>
                      <TableHead className="w-28 font-bold">เลขใบเสร็จเดิม</TableHead>
                      <TableHead className="w-28 text-right font-bold">ยอดรับเต็ม</TableHead>
                      <TableHead className="w-28 text-right font-bold">ยอดคงเหลือ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingAdvances ? (
                      <TableRow>
                        <TableCell colSpan={10} className="h-28 text-center text-muted-foreground">
                          กำลังดึงรายการใบรับเงินล่วงหน้าและเครดิตโน๊ตคงเหลือ...
                        </TableCell>
                      </TableRow>
                    ) : advances.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="h-28 text-center text-muted-foreground">
                          {header.customer_code.trim()
                            ? "ไม่พบใบรับเงินล่วงหน้าหรือเครดิตโน๊ตที่มียอดคงเหลือของลูกหนี้รายนี้"
                            : "กรุณาระบุรหัสลูกหนี้หรือกดปุ่ม ค้นหา เพื่อดูรายการใบรับเงินล่วงหน้า"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      advances.map((adv) => {
                        const isPicked =
                          selectedAdvance &&
                          selectedAdvance.year_2d === adv.year_2d &&
                          selectedAdvance.doc_code === adv.doc_code &&
                          selectedAdvance.advance_no === adv.advance_no &&
                          selectedAdvance.seq_no === adv.seq_no
                        return (
                          <TableRow
                            key={`${adv.year_2d}-${adv.doc_code}-${adv.advance_no}-${adv.seq_no}`}
                            onClick={() => onSelectAdvance(adv)}
                            className={cn(
                              "cursor-pointer transition-colors border-b border-border/60",
                              isPicked
                                ? "bg-emerald-50/90 dark:bg-emerald-950/40"
                                : "hover:bg-muted/40"
                            )}
                          >
                            <TableCell className="text-center py-1.5">
                              <input
                                type="radio"
                                checked={Boolean(isPicked)}
                                onChange={() => onSelectAdvance(adv)}
                                className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                              />
                            </TableCell>
                            <TableCell className="py-1.5">{adv.dept_code} {adv.dept_name}</TableCell>
                            <TableCell className="py-1.5">
                              <span className="font-mono text-muted-foreground mr-1">{adv.doc_code}</span>
                              {adv.doc_name}
                            </TableCell>
                            <TableCell className="py-1.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                              {adv.year_2d}/{adv.advance_no}-{adv.seq_no}
                            </TableCell>
                            <TableCell className="text-center py-1.5 font-mono">{adv.receipt_date || "-"}</TableCell>
                            <TableCell className="py-1.5">{adv.chq_type_name}</TableCell>
                            <TableCell className="py-1.5 font-mono">
                              {adv.bank_code || adv.cheque_no ? `${adv.bank_code || "-"} / ${adv.cheque_no || "-"}` : "-"}
                            </TableCell>
                            <TableCell className="py-1.5 font-mono">{adv.orig_receipt_no || "-"}</TableCell>
                            <TableCell className="text-right py-1.5 font-mono">{formatCurrency(adv.amount)}</TableCell>
                            <TableCell className="text-right py-1.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(adv.balance)}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
              {selectedAdvance && (
                <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border-t border-emerald-200 dark:border-emerald-800 px-3 py-1.5 flex items-center justify-between shrink-0">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300">
                    เลือกใบรับล่วงหน้า: <strong className="font-mono">{selectedAdvance.doc_code} {selectedAdvance.year_2d}/{selectedAdvance.advance_no}</strong> ·
                    คงเหลือรอตัด <strong className="font-mono">{formatCurrency(selectedAdvance.balance)}</strong> บาท
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveTab("invoices")}
                    className="h-6 px-3 text-[11px] bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    ถัดไป: เลือกใบกำกับภาษีที่จะตัดยอด
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* เนื้อหาแท็บ 2: เลือกใบกำกับภาษีที่จะตัดยอด */}
          {activeTab === "invoices" && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* แถบสรุปใบรับล่วงหน้าที่เลือก + รูปแบบการปิดยอด */}
              <div className="bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-800 px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedAdvance ? (
                    <span className="text-xs text-slate-700 dark:text-slate-200">
                      ใบรับล่วงหน้า: <strong className="font-mono text-blue-700 dark:text-blue-400">{selectedAdvance.doc_code} {selectedAdvance.year_2d}/{selectedAdvance.advance_no}</strong>{" "}
                      ({selectedAdvance.receipt_date}) · คงเหลือ <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(advBalanceBefore)}</strong> บาท
                    </span>
                  ) : (
                    <span className="text-xs text-rose-600 font-semibold">
                      กรุณาเลือกใบรับเงินล่วงหน้า / เครดิตโน๊ตในขั้นตอนที่ 1 ก่อน
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">รูปแบบการปิดยอด:</span>
                  <select
                    value={settlementMode}
                    onChange={(e) => setSettlementMode(e.target.value as Arm230SettlementMode)}
                    className="h-6 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium"
                  >
                    <option value="NORMAL">ตัดยอดปกติ (ตามจำนวนเงินที่ระบุ)</option>
                    <option value="F1_ADV_OVER">ปรับยอดรับล่วงหน้าเกินปิดใบกำกับ</option>
                    <option value="F2_CN_BAL">ออกลดหนี้ปิดยอดคงเหลือใบกำกับ</option>
                    <option value="F3_CN_DISC">ให้ส่วนลดเงินสดปิดยอดใบกำกับ</option>
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!selectedAdvance || invoices.length === 0}
                    onClick={onAutoAllocate}
                    className="h-6 px-2 text-[11px] gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                  >
                    <Sparkles className="w-3 h-3" /> จัดสรรอัตโนมัติ
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={totalApply <= 0}
                    onClick={onClearAllocations}
                    className="h-6 px-2 text-[11px] text-slate-500"
                  >
                    ล้างยอดตัด
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-muted/70 sticky top-0 z-10">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-10 text-center font-bold">เลือก</TableHead>
                      <TableHead className="w-24 font-bold">แผนก</TableHead>
                      <TableHead className="w-36 font-bold">ประเภทเอกสาร</TableHead>
                      <TableHead className="w-36 font-bold">เลขที่ใบกำกับภาษี</TableHead>
                      <TableHead className="w-20 text-center font-bold">วันที่</TableHead>
                      <TableHead className="w-20 text-center font-bold">ครบกำหนด</TableHead>
                      <TableHead className="w-24 text-right font-bold">อัตราแลกเปลี่ยน</TableHead>
                      <TableHead className="w-28 text-right font-bold">ยอดเต็ม (บาท)</TableHead>
                      <TableHead className="w-28 text-right font-bold">ยอดค้างก่อนตัด</TableHead>
                      <TableHead className="w-32 text-right font-bold">จำนวนเงินตัดยอด</TableHead>
                      <TableHead className="w-28 text-right font-bold">คงเหลือหลังตัด</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingInvoices ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-28 text-center text-muted-foreground">
                          กำลังดึงรายการใบกำกับภาษีค้างชำระ...
                        </TableCell>
                      </TableRow>
                    ) : invoices.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-28 text-center text-muted-foreground">
                          {header.customer_code.trim()
                            ? "ไม่พบใบกำกับภาษีค้างชำระของลูกหนี้รายนี้"
                            : "กรุณาระบุรหัสลูกหนี้เพื่อดึงใบกำกับภาษีค้างชำระ"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      invoices.map((inv, idx) => {
                        const applyAmt = inv.selected ? Number(inv.apply_amount || 0) : 0
                        const afterBal =
                          settlementMode !== "NORMAL" && inv.selected && applyAmt > 0
                            ? 0
                            : Math.max(0, Math.round((inv.balance - applyAmt) * 100) / 100)
                        const overInv = settlementMode === "NORMAL" && applyAmt > inv.balance + 0.001

                        return (
                          <TableRow
                            key={`${inv.year_2d}-${inv.doc_code}-${inv.invoice_no}-${inv.dept_code}-${inv.seq_no}`}
                            className={cn(
                              "border-b border-border/60 transition-colors",
                              inv.selected ? "bg-blue-50/70 dark:bg-blue-950/40" : "hover:bg-muted/40"
                            )}
                          >
                            <TableCell className="text-center py-1">
                              <input
                                type="checkbox"
                                checked={inv.selected}
                                disabled={!selectedAdvance}
                                onChange={() => onToggleInvoice(idx)}
                                className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                              />
                            </TableCell>
                            <TableCell className="py-1">{inv.dept_code} {inv.dept_name}</TableCell>
                            <TableCell className="py-1">
                              <span className="font-mono text-muted-foreground mr-1">{inv.doc_code}</span>
                              {inv.doc_name}
                            </TableCell>
                            <TableCell className="py-1 font-mono font-bold text-blue-700 dark:text-blue-400">
                              {inv.invoice_no}
                            </TableCell>
                            <TableCell className="text-center py-1 font-mono">{inv.invoice_date || "-"}</TableCell>
                            <TableCell className="text-center py-1 font-mono">{inv.due_date || "-"}</TableCell>
                            <TableCell className="text-right py-1 font-mono">{inv.currency_rate.toFixed(4)}</TableCell>
                            <TableCell className="text-right py-1 font-mono">{formatCurrency(inv.amount)}</TableCell>
                            <TableCell className="text-right py-1 font-mono font-semibold text-amber-700 dark:text-amber-400">
                              {formatCurrency(inv.balance)}
                            </TableCell>
                            <TableCell className="py-1 text-right">
                              <EditCodeAmountInput
                                disabled={!selectedAdvance || !inv.selected}
                                value={applyAmt}
                                onChange={(val) => onUpdateApplyAmount(idx, val)}
                                className={cn(
                                  "h-6 w-28 ml-auto text-right font-mono text-xs px-1.5",
                                  overInv && errRing
                                )}
                              />
                            </TableCell>
                            <TableCell className="text-right py-1 font-mono font-bold text-slate-700 dark:text-slate-200">
                              {formatCurrency(afterBal)}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* แถบสรุปยอดและตัวอักษรภาษาไทย */}
      <div className="px-3 sm:px-4 pb-1.5 shrink-0">
        <div className="bg-slate-50 dark:bg-slate-900/90 border border-border rounded-lg px-3 py-1.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            จำนวนเงินตัดยอดสุทธิ (ตัวอักษร):{" "}
            <span className="text-blue-700 dark:text-blue-400">
              {totalApply > 0 ? `( ${thaiBahtText(totalApply)} )` : "( ศูนย์บาทถ้วน )"}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs flex-wrap">
            <div>
              รับล่วงหน้าคงเหลือ:{" "}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(advBalanceBefore)}</strong> บาท
            </div>
            <div>
              ยอดตัดใบกำกับรวม:{" "}
              <strong className={cn("font-mono", isOverAdvance ? "text-rose-600" : "text-blue-700 dark:text-blue-400")}>
                {formatCurrency(totalApply)}
              </strong>{" "}
              บาท
            </div>
            <div>
              รับล่วงหน้าคงเหลือหลังตัด:{" "}
              <strong className="font-mono text-slate-900 dark:text-white">{formatCurrency(advBalanceAfter)}</strong> บาท
            </div>
          </div>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่าง */}
      <div className="bg-card border-t border-border px-3 py-2 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="text-[11px] text-muted-foreground flex items-center gap-3">
          <span>วันที่ตัดยอด: <strong className="font-mono text-foreground">{header.settle_date}</strong></span>
          <span>รายการที่เลือก: <strong className="font-mono text-foreground">{selectedInvoices.length}</strong> ฉบับ</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBackToList}
            className="h-7 px-2.5 text-xs gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetainAndChangeCustomer}
            className="h-7 px-2.5 text-xs gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50"
          >
            เปลี่ยนลูกหนี้ (F4)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedAdvance}
            onClick={onPrintSelected}
            className="h-7 px-2.5 text-xs gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสำคัญ
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving || !selectedAdvance || selectedInvoices.length === 0}
            onClick={onRequestSaveConfirm}
            className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" /> บันทึกตัดยอด (F10)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExit}
            className="h-7 px-2.5 text-xs gap-1.5 text-slate-600"
          >
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
