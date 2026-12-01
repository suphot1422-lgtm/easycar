"use client"

import React, { useState } from "react"
import { RefreshCw, ShoppingCart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Arm210AllocationRow, Arm210Lookups } from "./types"

export function EditCodeAmountInput({
  value,
  onChange,
  className,
  disabled,
}: {
  value: number
  onChange: (val: number) => void
  className?: string
  disabled?: boolean
}) {
  const [isFocused, setIsFocused] = useState(false)
  const [text, setText] = useState("")
  const formatted =
    typeof value === "number" && !isNaN(value)
      ? value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "0.00"

  return (
    <Input
      type="text"
      disabled={disabled}
      value={isFocused ? text : formatted}
      onFocus={(e) => {
        if (disabled) return
        setIsFocused(true)
        setText(value ? value.toFixed(2) : "0.00")
        e.target.select()
      }}
      onChange={(e) => {
        if (disabled) return
        const raw = e.target.value
        setText(raw)
        const cleaned = raw.replace(/,/g, "")
        const num = parseFloat(cleaned)
        if (!isNaN(num)) onChange(num)
        else if (cleaned === "" || cleaned === "-") onChange(0)
      }}
      onBlur={() => {
        if (disabled) return
        setIsFocused(false)
        const parsed = parseFloat(text.replace(/,/g, ""))
        onChange(isNaN(parsed) ? 0 : parsed)
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
      }}
      className={className}
    />
  )
}

interface Arm210InvoiceTabProps {
  lookups: Arm210Lookups
  allocations: Arm210AllocationRow[]
  loadingInvoices: boolean
  isReadOnly: boolean
  isCancelled: boolean
  customerCode: string
  customerName: string
  isAdvance: boolean
  onToggleAdvance: (val: boolean) => void
  deptCode: string
  onDeptChange: (val: string) => void
  referSalesInv: "ALL" | "Y" | "N"
  onReferSalesInvChange: (val: "ALL" | "Y" | "N") => void
  paymentAmount: number
  withholdingTaxFlag: "Y" | "N"
  whtRate?: number
  whtIncomeTypeName?: string
  onRefreshInvoices: () => void
  onToggleRow: (invNo: string) => void
  onUpdateRowAmount: (invNo: string, amountPaid: number, beforeVat?: number) => void
  onUpdateRowVat: (invNo: string, vatFlag: "Y" | "N") => void
  onUpdateRowWhtType: (invNo: string, typeCode: string) => void
}

export function Arm210InvoiceTab(props: Arm210InvoiceTabProps) {
  const {
    lookups, allocations, loadingInvoices, isReadOnly, isCancelled,
    customerCode, customerName, isAdvance, onToggleAdvance,
    deptCode, onDeptChange, referSalesInv, onReferSalesInvChange,
    paymentAmount, withholdingTaxFlag, whtRate = 0, whtIncomeTypeName = "",
    onRefreshInvoices, onToggleRow, onUpdateRowAmount, onUpdateRowVat, onUpdateRowWhtType,
  } = props

  const selectedRows = allocations.filter((a) => a.selected)
  const totalApplied = selectedRows.reduce((s, r) => s + (r.amount_paid || 0), 0)
  const effectiveGross = isAdvance ? paymentAmount : totalApplied
  const totalRowWht = withholdingTaxFlag === "Y"
    ? Number(selectedRows.reduce((s, r) => s + (r.wht_amount || 0), 0).toFixed(2))
    : 0
  const whtOrDiff = totalRowWht > 0 ? totalRowWht : Math.max(0, Number((effectiveGross - paymentAmount).toFixed(2)))

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* แถบตัวเลือกเงื่อนไขใบกำกับ */}
      <div className="shrink-0 px-3 py-1.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              disabled={isReadOnly}
              checked={isAdvance}
              onChange={(e) => onToggleAdvance(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
            />
            <span>รับเงินล่วงหน้า (ไม่อ้างใบกำกับ)</span>
          </label>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ประเภทใบกำกับ</span>
            <select
              disabled={isReadOnly || isAdvance}
              value={referSalesInv}
              onChange={(e) => onReferSalesInvChange(e.target.value as "ALL" | "Y" | "N")}
              className="h-6 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="Y">อ้างอิงใบกำกับขาย</option>
              <option value="N">เอกสารลูกหนี้อื่น</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">แผนก</span>
            <select
              disabled={isReadOnly}
              value={deptCode}
              onChange={(e) => onDeptChange(e.target.value)}
              className="h-6 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
            >
              {lookups.departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>
        </div>

        {!isReadOnly && customerCode.trim() && !isAdvance && (
          <Button type="button" variant="outline" size="sm" onClick={onRefreshInvoices} className="h-6 px-2 text-[11px] gap-1 bg-white dark:bg-slate-800">
            <RefreshCw className={`w-3 h-3 ${loadingInvoices ? "animate-spin" : ""}`} /> โหลดใบกำกับใหม่
          </Button>
        )}
      </div>

      {/* ตารางใบกำกับภาษีค้างชำระ */}
      <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
        {isAdvance ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-500 gap-2">
            <ShoppingCart className="w-8 h-8 text-blue-400" />
            <div className="font-bold text-sm text-slate-700 dark:text-slate-200">
              โหมดรับเงินล่วงหน้า (ไม่อ้างอิงใบกำกับภาษี)
            </div>
            <div className="text-xs text-slate-500 max-w-md">
              ระบบจะบันทึกเป็นรายการรับเงินล่วงหน้าของลูกหนี้ตามยอดเงินที่รับจริง ({formatCurrency(paymentAmount)} บาท) และสร้างคู่บัญชีแยกประเภทให้อัตโนมัติ
            </div>
          </div>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
              <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                <TableHead className="w-10 text-center px-1 py-1.5">เลือก</TableHead>
                <TableHead className="w-12 text-center px-1 py-1.5">แผนก</TableHead>
                <TableHead className="w-10 text-center px-1 py-1.5">ปี</TableHead>
                <TableHead className="w-14 text-center px-1 py-1.5">ประเภท</TableHead>
                <TableHead className="w-32 text-center px-1.5 py-1.5 font-bold text-blue-800 dark:text-blue-300">เลขที่ใบกำกับ</TableHead>
                <TableHead className="w-20 text-center px-1 py-1.5">วันที่</TableHead>
                <TableHead className="w-12 text-center px-1 py-1.5">สกุล</TableHead>
                <TableHead className="w-24 text-right px-1.5 py-1.5">ยอดใบกำกับ</TableHead>
                <TableHead className="w-24 text-right px-1.5 py-1.5">ยอดคงเหลือ</TableHead>
                <TableHead className="w-28 text-right px-1.5 py-1.5 font-bold text-blue-700">ยอดรับตัดหนี้</TableHead>
                <TableHead className="w-12 text-center px-1 py-1.5 font-bold">V.A.T.</TableHead>
                <TableHead className="w-32 text-center px-1 py-1.5 font-semibold">ประเภทเงินได้</TableHead>
                <TableHead className="w-12 text-right px-1 py-1.5">(%)</TableHead>
                <TableHead className="w-20 text-right px-1.5 py-1.5 font-semibold text-amber-700">ภ.ง.ด.</TableHead>
                <TableHead className="w-24 text-right px-1.5 py-1.5 font-bold text-emerald-700">คงเหลือหลังตัด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
              {loadingInvoices ? (
                <TableRow>
                  <TableCell colSpan={15} className="text-center py-12 text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                    <span>กำลังโหลดรายการใบกำกับภาษีค้างชำระ...</span>
                  </TableCell>
                </TableRow>
              ) : allocations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={15} className="text-center py-12 text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <ShoppingCart className="w-7 h-7 text-slate-300" />
                      <span>
                        {customerCode.trim()
                          ? `ไม่พบรายการใบกำกับภาษีค้างชำระของลูกหนี้ ${customerCode} (${customerName})`
                          : "กรุณาเลือกรหัสลูกหนี้เพื่อโหลดรายการใบกำกับภาษีค้างชำระ"}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                allocations.map((inv, idx) => {
                  const afterBal = Number(((inv.balance_amount || 0) - (inv.selected ? inv.amount_paid || 0 : 0)).toFixed(2))
                  const isOver = inv.selected && !inv.is_overpay_allowed && afterBal < -0.005
                  return (
                    <TableRow
                      key={`${inv.doc_code}-${inv.invoice_no}-${inv.seq_no}-${idx}`}
                      className={`divide-x divide-slate-100 dark:divide-slate-800/60 transition-colors ${
                        inv.selected ? "bg-blue-50/60 dark:bg-blue-950/30" : "hover:bg-slate-50/70 opacity-70"
                      }`}
                    >
                      <TableCell className="text-center py-1 px-1">
                        <input
                          type="checkbox"
                          disabled={isReadOnly}
                          checked={inv.selected}
                          onChange={() => !isReadOnly && onToggleRow(inv.invoice_no)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono py-1 px-1">{inv.dept_code}</TableCell>
                      <TableCell className="text-center font-mono py-1 px-1">{inv.fiscal_year}</TableCell>
                      <TableCell className="text-center font-mono py-1 px-1">{inv.doc_code}</TableCell>
                      <TableCell className={`text-center font-mono font-bold py-1 px-1.5 ${isCancelled ? "text-red-700" : "text-blue-700 dark:text-blue-400"}`}>
                        {inv.invoice_no}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1 px-1">{inv.invoice_date || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1 px-1">
                        {inv.currency_code === "BHT" ? "บาท" : inv.currency_code}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1 px-1.5">{formatCurrency(inv.invoice_amount)}</TableCell>
                      <TableCell className="text-right font-mono py-1 px-1.5">{formatCurrency(inv.balance_amount)}</TableCell>
                      <TableCell className="text-right py-1 px-1">
                        <EditCodeAmountInput
                          disabled={isReadOnly || !inv.selected}
                          value={inv.amount_paid}
                          onChange={(val) => onUpdateRowAmount(inv.invoice_no, val, inv.before_vat)}
                          className={`h-6 font-mono font-bold text-right text-xs w-full ${
                            isOver ? "!bg-rose-50 !border-rose-400 text-rose-700" : "text-blue-700 dark:text-blue-400"
                          }`}
                        />
                      </TableCell>
                      {/* V.A.T. (Y/N) */}
                      <TableCell className="text-center py-1 px-1">
                        <select
                          disabled={isReadOnly || !inv.selected}
                          value={inv.vat_flag || (inv.has_vat === false ? "N" : "Y")}
                          onChange={(e) => onUpdateRowVat(inv.invoice_no, e.target.value as "Y" | "N")}
                          className="h-6 w-11 text-center font-mono font-bold text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer disabled:opacity-60"
                        >
                          <option value="Y">Y</option>
                          <option value="N">N</option>
                        </select>
                      </TableCell>
                      {/* ประเภทเงินได้ */}
                      <TableCell className="text-center py-1 px-1">
                        {withholdingTaxFlag === "Y" ? (
                          <select
                            disabled={isReadOnly || !inv.selected}
                            value={inv.wht_type_code || ""}
                            onChange={(e) => onUpdateRowWhtType(inv.invoice_no, e.target.value)}
                            className="h-6 w-full text-left font-sans text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 cursor-pointer px-1 truncate disabled:opacity-60"
                            title={inv.wht_type_name || "— เลือกประเภทเงินได้ —"}
                          >
                            <option value="">— เลือกประเภทเงินได้ —</option>
                            {(lookups.wht_types || []).map((t) => (
                              <option key={t.code} value={t.code}>
                                {t.code} — {t.name}{t.rate ? ` (${t.rate}%)` : ""}
                              </option>
                            ))}
                          </select>
                        ) : (
                          ""
                        )}
                      </TableCell>
                      {/* (%) */}
                      <TableCell className="text-right font-mono py-1 px-1 text-slate-700 dark:text-slate-300">
                        {withholdingTaxFlag === "Y" && inv.selected && ((inv.wht_rate || 0) > 0 || (inv.wht_amount || 0) > 0)
                          ? Number(inv.wht_rate || 0).toFixed(2)
                          : ""}
                      </TableCell>
                      {/* ภ.ง.ด. */}
                      <TableCell className="text-right font-mono font-semibold py-1 px-1.5 text-amber-700 dark:text-amber-400">
                        {withholdingTaxFlag === "Y" && inv.selected && (inv.wht_amount || 0) > 0
                          ? formatCurrency(inv.wht_amount || 0)
                          : ""}
                      </TableCell>
                      <TableCell className={`text-right font-mono font-bold py-1 px-1.5 ${isOver ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400"}`}>
                        {formatCurrency(afterBal)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {/* แถบสรุปยอดและจำนวนเงินตัวอักษรภาษาไทย */}
      <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500">จำนวนเงินตัวอักษร:</span>
          <span className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-emerald-700 dark:text-emerald-400">
            ({thaiBahtText(paymentAmount || effectiveGross)})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-right text-xs font-mono">
          <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
            <span className="text-[11px] text-slate-500 font-sans block">ยอดรวมรับตัดหนี้</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(effectiveGross)}</span>
          </div>
          <div className="border-r border-slate-200 dark:border-slate-700 pr-3" title={whtIncomeTypeName || undefined}>
            <span className="text-[11px] text-slate-500 font-sans block">
              หัก ณ ที่จ่าย / ผลต่าง{whtRate > 0 ? ` (${Number(whtRate).toFixed(whtRate % 1 === 0 ? 0 : 2)}%)` : ""}
            </span>
            <span className="font-bold text-amber-700 dark:text-amber-400">{formatCurrency(whtOrDiff)}</span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 font-sans block">ยอดรับสุทธิ</span>
            <span className="font-bold text-base text-blue-700 dark:text-blue-400">{formatCurrency(paymentAmount)} บาท</span>
          </div>
        </div>
      </div>
    </div>
  )
}
