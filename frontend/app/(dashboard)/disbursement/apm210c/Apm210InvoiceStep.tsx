"use client"

import React from "react"
import { RefreshCw, ShoppingCart, Banknote } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { InvoiceAllocation, formatMoney } from "./types"

interface Props {
  invoices: InvoiceAllocation[]
  loading: boolean
  vendorCode: string
  vendorName: string
  voucherAmount: number
  isAdvancePayment: boolean
  onToggleAdvance: (val: boolean) => void
  onChangeInvoices: (items: InvoiceAllocation[]) => void
  onRefresh: () => void
}

function NumericCellInput({
  value,
  disabled,
  className,
  onCommit,
}: {
  value: number
  disabled?: boolean
  className?: string
  onCommit: (num: number) => void
}) {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState("")

  return (
    <Input
      type="text"
      disabled={disabled}
      value={editing ? draft : formatMoney(value)}
      onFocus={(e) => {
        setEditing(true)
        setDraft(value ? String(value) : "0")
        requestAnimationFrame(() => e.currentTarget.select())
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^0-9.-]/g, "")
        setDraft(raw)
        const n = parseFloat(raw)
        if (!Number.isNaN(n)) onCommit(n)
      }}
      onBlur={() => {
        setEditing(false)
        const n = parseFloat(draft.replace(/,/g, "")) || 0
        onCommit(Math.round(n * 100) / 100)
      }}
      className={cn(
        "h-6 text-xs text-right font-mono px-1.5 w-full",
        disabled
          ? "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/70 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
          : "bg-white dark:bg-slate-800 font-semibold",
        className
      )}
    />
  )
}

export function Apm210InvoiceStep({
  invoices,
  loading,
  vendorCode,
  vendorName,
  voucherAmount,
  isAdvancePayment,
  onToggleAdvance,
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
      onToggleAdvance(false)
    }
    next[idx] = row
    onChangeInvoices(next)
  }

  const updateField = (idx: number, field: "amount_paid" | "discount" | "wht1" | "wht2", val: number) => {
    const next = [...invoices]
    const row = { ...next[idx], [field]: val, selected: true }
    next[idx] = row
    onToggleAdvance(false)
    onChangeInvoices(next)
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {isAdvancePayment && (
        <div className="shrink-0 px-4 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
            <Banknote className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              โหมดจ่ายล่วงหน้า / ไม่ระบุใบกำกับภาษี: ระบบจะบันทึกรายการจ่ายล่วงหน้ายอด{" "}
              <strong className="font-mono underline">{formatMoney(voucherAmount)}</strong> บาท เข้าบัญชีเจ้าหนี้
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onToggleAdvance(false)}
            className="h-6 text-[11px] px-2 border-amber-300 text-amber-800 hover:bg-amber-100"
          >
            เปลี่ยนเป็นเลือกตัดใบกำกับ
          </Button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800">
              <TableHead className="w-10 text-center px-1 py-1.5">เลือก</TableHead>
              <TableHead className="w-12 text-center px-1 py-1.5">ประเภท</TableHead>
              <TableHead className="w-12 text-center px-1 py-1.5">แผนก</TableHead>
              <TableHead className="w-10 text-center px-1 py-1.5">ปี</TableHead>
              <TableHead className="min-w-[120px] text-left px-2 py-1.5 font-bold text-slate-800 dark:text-slate-200">
                เลขที่ใบกำกับภาษี
              </TableHead>
              <TableHead className="w-20 text-center px-1 py-1.5">วันที่</TableHead>
              <TableHead className="w-20 text-center px-1 py-1.5">ครบกำหนด</TableHead>
              <TableHead className="w-24 text-right px-2 py-1.5">ยอดตามบิล</TableHead>
              <TableHead className="w-24 text-right px-2 py-1.5">ยอดค้างชำระ</TableHead>
              <TableHead className="w-28 text-right px-1.5 py-1.5 font-bold text-blue-700 dark:text-blue-300">
                ยอดตัดจ่าย
              </TableHead>
              <TableHead className="w-24 text-right px-1.5 py-1.5">ส่วนลด</TableHead>
              <TableHead className="w-24 text-right px-1.5 py-1.5">หัก ณ ที่จ่าย ๑</TableHead>
              <TableHead className="w-24 text-right px-1.5 py-1.5">หัก ณ ที่จ่าย ๒</TableHead>
              <TableHead className="w-28 text-right px-2 py-1.5 font-bold text-blue-700 dark:text-blue-300">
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
                        ? `ไม่พบรายการหนี้ค้างจ่ายสำหรับผู้จำหน่าย ${vendorCode} ${vendorName ? `(${vendorName})` : ""} — สามารถกดปุ่มจ่ายล่วงหน้าได้`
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

                return (
                  <TableRow
                    key={`${inv.doc_code || "602"}-${inv.fiscal_year}-${inv.invoice_no}-${idx}`}
                    className={cn(
                      "transition-colors divide-x divide-slate-100 dark:divide-slate-800/60",
                      inv.selected
                        ? "bg-blue-50/60 dark:bg-blue-950/30"
                        : "hover:bg-slate-50/70 opacity-75"
                    )}
                  >
                    <TableCell className="text-center py-1">
                      <input
                        type="checkbox"
                        checked={inv.selected}
                        onChange={() => toggleRow(idx)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                      />
                    </TableCell>
                    <TableCell className="text-center py-1 text-slate-600">{inv.doc_code || "602"}</TableCell>
                    <TableCell className="text-center py-1 text-slate-600">{inv.dept_code || "00"}</TableCell>
                    <TableCell className="text-center py-1 text-slate-600">{inv.fiscal_year}</TableCell>
                    <TableCell className="text-left px-2 py-1 font-bold text-slate-800 dark:text-slate-200">
                      {inv.invoice_no}
                    </TableCell>
                    <TableCell className="text-center py-1 text-slate-600">{inv.tax_date}</TableCell>
                    <TableCell className="text-center py-1 text-slate-600">{inv.due_date || inv.tax_date}</TableCell>
                    <TableCell className="text-right px-2 py-1 text-slate-700 dark:text-slate-300">
                      {formatMoney(inv.amount)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right px-2 py-1",
                        remainAfter === 0 ? "text-emerald-700 dark:text-emerald-400 font-bold" : "text-slate-700 dark:text-slate-300"
                      )}
                    >
                      {formatMoney(remainAfter)}
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <NumericCellInput
                        value={inv.amount_paid || 0}
                        disabled={!inv.selected}
                        className="text-blue-700 dark:text-blue-300"
                        onCommit={(v) => updateField(idx, "amount_paid", v)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <NumericCellInput
                        value={inv.discount || 0}
                        disabled={!inv.selected}
                        onCommit={(v) => updateField(idx, "discount", v)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <NumericCellInput
                        value={inv.wht1 || 0}
                        disabled={!inv.selected}
                        className="text-amber-700"
                        onCommit={(v) => updateField(idx, "wht1", v)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1">
                      <NumericCellInput
                        value={inv.wht2 || 0}
                        disabled={!inv.selected}
                        className="text-amber-700"
                        onCommit={(v) => updateField(idx, "wht2", v)}
                      />
                    </TableCell>
                    <TableCell className="text-right px-2 py-1 font-bold text-blue-700 dark:text-blue-300">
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
