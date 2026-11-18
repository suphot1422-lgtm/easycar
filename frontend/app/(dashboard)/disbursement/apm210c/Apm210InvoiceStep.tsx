"use client"

import React from "react"
import { RefreshCw, ShoppingCart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { InvoiceAllocation, LookupOption, formatMoney } from "./types"

interface Props {
  invoices: InvoiceAllocation[]
  loading: boolean
  vendorCode: string
  vendorName: string
  voucherAmount: number
  whtFlag: string
  defaultIncomeType: string
  defaultWhtRate: number
  incomeTypes: LookupOption[]
  isCanceledDoc?: boolean
  onChangeInvoices: (items: InvoiceAllocation[]) => void
  onRefresh: () => void
}

const DISABLED_AMT_CLS =
  "disabled:text-red-700 dark:disabled:text-red-400 disabled:bg-slate-50 dark:disabled:bg-slate-800/70 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

function calcWhtAmount(
  grossPaid: number,
  vatFlag: string | undefined,
  vatRate: number | undefined,
  rate: number
): number {
  if (grossPaid <= 0 || rate <= 0) return 0
  const vRate = (vatFlag || "Y") === "Y" ? Number(vatRate || 7) : 0
  const base = vRate > 0 ? (grossPaid * 100) / (100 + vRate) : grossPaid
  return Math.round(base * (rate / 100) * 100) / 100
}

export function Apm210InvoiceStep({
  invoices,
  loading,
  vendorCode,
  vendorName,
  voucherAmount,
  whtFlag,
  defaultIncomeType,
  defaultWhtRate,
  incomeTypes,
  isCanceledDoc = false,
  onChangeInvoices,
  onRefresh,
}: Props) {
  const toggleRow = (idx: number) => {
    const next = [...invoices]
    const row = { ...next[idx] }
    row.selected = !row.selected
    if (row.selected) {
      const otherNet = next.reduce(
        (s, r, i) => (i !== idx && r.selected ? s + Math.max(0, r.amount_paid - r.discount - r.wht1 - r.wht2) : s),
        0
      )
      const remainTarget = voucherAmount > 0 ? Math.max(0, voucherAmount - otherNet) : Math.abs(row.balance)
      const defaultGross = row.balance > 0 ? Math.min(row.balance, remainTarget || row.balance) : row.balance
      if (!row.amount_paid) row.amount_paid = Math.round(defaultGross * 100) / 100
      if (whtFlag === "Y" && (row.wht_rate || defaultWhtRate) > 0 && !row.wht1) {
        const useCode = row.income_type || defaultIncomeType
        const useRate = row.wht_rate || defaultWhtRate
        row.income_type = useCode
        row.wht_rate = useRate
        row.wht1 = calcWhtAmount(row.amount_paid, row.vat_flag, row.vat_rate, useRate)
      }
    }
    next[idx] = row
    onChangeInvoices(next)
  }

  const updateField = (idx: number, field: "amount_paid" | "discount" | "wht1" | "wht2", val: number) => {
    const next = [...invoices]
    const row = { ...next[idx], [field]: Math.round(val * 100) / 100, selected: true }
    if (field === "amount_paid" && whtFlag === "Y" && (row.wht_rate || 0) > 0) {
      row.wht1 = calcWhtAmount(row.amount_paid, row.vat_flag, row.vat_rate, row.wht_rate || 0)
    }
    next[idx] = row
    onChangeInvoices(next)
  }

  const updateIncomeType = (idx: number, code: string) => {
    const next = [...invoices]
    const row = { ...next[idx], selected: true }
    if (!code) {
      row.income_type = ""
      row.wht_rate = 0
      row.wht1 = 0
    } else {
      const it = incomeTypes.find((x) => x.code === code)
      const rate = Number(it?.rate || 0)
      row.income_type = code
      row.wht_rate = rate
      const gross = row.amount_paid || row.balance || 0
      if (!row.amount_paid && gross > 0) row.amount_paid = Math.round(gross * 100) / 100
      row.wht1 = calcWhtAmount(row.amount_paid, row.vat_flag, row.vat_rate, rate)
    }
    next[idx] = row
    onChangeInvoices(next)
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-card shadow-inner">
        <Table className="w-full table-fixed">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800">
              <TableHead className="w-9 text-center px-1 py-1.5">เลือก</TableHead>
              <TableHead className="w-11 text-center px-1 py-1.5">แผนก</TableHead>
              <TableHead className="w-9 text-center px-1 py-1.5">ปี</TableHead>
              <TableHead className="w-28 text-left px-1.5 py-1.5 font-bold text-slate-800 dark:text-slate-200">
                เลขที่ใบกำกับภาษี
              </TableHead>
              <TableHead className="w-16 text-center px-1 py-1.5">ใบสั่งซื้อ</TableHead>
              <TableHead className="w-16 text-center px-1 py-1.5">ครบกำหนด</TableHead>
              <TableHead className="w-24 text-right px-1.5 py-1.5">ยอดตามบิล</TableHead>
              <TableHead className="w-24 text-right px-1.5 py-1.5">ยอดค้างชำระ</TableHead>
              <TableHead className="w-24 text-right px-1 py-1.5 font-bold text-blue-700 dark:text-blue-300">
                ยอดตัดจ่าย
              </TableHead>
              <TableHead className="w-20 text-right px-1 py-1.5">ส่วนลด</TableHead>
              <TableHead className="w-44 text-center px-1 py-1.5">ประเภทเงินได้</TableHead>
              <TableHead className="w-20 text-right px-1 py-1.5">หัก ณ ที่จ่าย 1</TableHead>
              <TableHead className="w-20 text-right px-1 py-1.5">หัก ณ ที่จ่าย 2</TableHead>
              <TableHead className="w-24 text-right px-1.5 py-1.5 font-bold text-blue-700 dark:text-blue-300">
                ยอดจ่ายสุทธิ
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800 font-mono">
            {loading ? (
              <TableRow>
                <TableCell colSpan={14} className="text-center py-12 text-slate-400 font-sans">
                  <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                  <span>กำลังดึงรายการใบกำกับภาษีค้างจ่าย...</span>
                </TableCell>
              </TableRow>
            ) : invoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={14} className="text-center py-12 text-slate-400 font-sans">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    <span className="font-medium text-slate-500">
                      {vendorCode.trim()
                        ? `ไม่พบรายการหนี้ค้างจ่ายสำหรับผู้จำหน่าย ${vendorCode} ${vendorName ? `(${vendorName})` : ""}`
                        : "ยังไม่มีรายการ — กรุณาระบุรหัสผู้จำหน่าย / ผู้รับเงิน เพื่อดึงรายการหนี้ค้างจ่าย"}
                    </span>
                    {vendorCode.trim() && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={onRefresh}
                        className="mt-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-medium"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> รีเฟรชรายการ
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              invoices.map((inv, idx) => {
                const netLine = inv.selected
                  ? Math.round(((inv.amount_paid || 0) - (inv.discount || 0) - (inv.wht1 || 0) - (inv.wht2 || 0)) * 100) / 100
                  : 0
                const remainAfter = Math.round(((inv.balance || 0) - (inv.selected ? inv.amount_paid || 0 : 0)) * 100) / 100
                const whtDisabled = isCanceledDoc || !inv.selected || whtFlag !== "Y"
                const roCellCls = isCanceledDoc ? "text-rose-700 dark:text-rose-400 font-semibold" : ""
                const roInputCls = isCanceledDoc
                  ? "!bg-transparent !border-transparent !shadow-none !text-rose-700 dark:!text-rose-400 font-semibold disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  : DISABLED_AMT_CLS

                return (
                  <TableRow
                    key={`${inv.doc_code || "602"}-${inv.fiscal_year}-${inv.invoice_no}-${idx}`}
                    className={cn(
                      "transition-colors divide-x divide-slate-100 dark:divide-slate-800/60",
                      isCanceledDoc
                        ? "bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400"
                        : inv.selected
                          ? "bg-blue-50/60 dark:bg-blue-950/30"
                          : "hover:bg-slate-50/70 opacity-75"
                    )}
                  >
                    <TableCell className="text-center py-1 px-1">
                      <input
                        type="checkbox"
                        checked={inv.selected}
                        disabled={isCanceledDoc}
                        onChange={() => !isCanceledDoc && toggleRow(idx)}
                        className={cn(
                          "w-3.5 h-3.5 rounded border-slate-300 align-middle",
                          isCanceledDoc ? "accent-rose-600 cursor-not-allowed opacity-75" : "text-blue-600 focus:ring-blue-500 cursor-pointer"
                        )}
                      />
                    </TableCell>
                    <TableCell className={cn("text-center py-1 px-1 text-slate-600", roCellCls)}>{inv.dept_code || "00"}</TableCell>
                    <TableCell className={cn("text-center py-1 px-1 text-slate-600", roCellCls)}>{inv.fiscal_year}</TableCell>
                    <TableCell className={cn("text-left px-1.5 py-1 font-bold text-slate-800 dark:text-slate-200 truncate", roCellCls)}>
                      {inv.invoice_no}
                    </TableCell>
                    <TableCell className={cn("text-center py-1 px-1 text-slate-600 truncate", roCellCls)}>
                      {inv.po_no && inv.po_no > 0 ? inv.po_no : "-"}
                    </TableCell>
                    <TableCell className={cn("text-center py-1 px-1 text-slate-600", roCellCls)}>
                      {inv.due_date || inv.tax_date}
                    </TableCell>
                    <TableCell className={cn("text-right px-1.5 py-1 text-slate-700 dark:text-slate-300", roCellCls)}>
                      {formatMoney(inv.amount)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right px-1.5 py-1",
                        isCanceledDoc
                          ? roCellCls
                          : remainAfter === 0
                            ? "text-emerald-700 dark:text-emerald-400 font-bold"
                            : "text-slate-700 dark:text-slate-300"
                      )}
                    >
                      {formatMoney(remainAfter)}
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <AS400AmountInput
                        value={inv.amount_paid || 0}
                        disabled={isCanceledDoc || !inv.selected}
                        onChange={(v) => updateField(idx, "amount_paid", v)}
                        className={cn("h-6 text-[11px] px-1.5 font-semibold text-blue-700 dark:text-blue-300", roInputCls)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <AS400AmountInput
                        value={inv.discount || 0}
                        disabled={isCanceledDoc || !inv.selected}
                        onChange={(v) => updateField(idx, "discount", v)}
                        className={cn("h-6 text-[11px] px-1.5 font-semibold", roInputCls)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1 font-sans">
                      <select
                        value={inv.income_type || ""}
                        disabled={whtDisabled}
                        onChange={(e) => updateIncomeType(idx, e.target.value)}
                        className={cn(
                          "h-6 w-full text-[11px] border rounded px-1",
                          isCanceledDoc
                            ? "bg-transparent border-transparent text-rose-700 dark:text-rose-400 font-semibold opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            : whtDisabled
                              ? "border-slate-300 dark:border-slate-700 text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/70 font-bold opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        )}
                      >
                        <option value="">-- ไม่ระบุ --</option>
                        {incomeTypes.map((it) => (
                          <option key={it.code} value={it.code}>
                            {it.code} — {it.name} ({it.rate || 0}%)
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <AS400AmountInput
                        value={inv.wht1 || 0}
                        disabled={whtDisabled}
                        onChange={(v) => updateField(idx, "wht1", v)}
                        className={cn("h-6 text-[11px] px-1.5 font-semibold text-amber-700", roInputCls)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <AS400AmountInput
                        value={inv.wht2 || 0}
                        disabled={whtDisabled}
                        onChange={(v) => updateField(idx, "wht2", v)}
                        className={cn("h-6 text-[11px] px-1.5 font-semibold text-amber-700", roInputCls)}
                      />
                    </TableCell>
                    <TableCell className={cn("text-right px-1.5 py-1 font-bold text-blue-700 dark:text-blue-300", roCellCls)}>
                      {formatMoney(netLine)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
