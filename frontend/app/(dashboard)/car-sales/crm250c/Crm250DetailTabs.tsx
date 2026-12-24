"use client"

import { useState, useMemo } from "react"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { Search } from "lucide-react"
import { formatCurrency, thaiBahtText, cn } from "@/lib/utils"
import { Crm250LineItem } from "./types"

interface Crm250DetailTabsProps {
  mode: "create" | "edit" | "view"
  items: Crm250LineItem[]
  vatFlag: string
  hasBooking?: boolean
  onToggleSelect: (idx: number, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  onUpdateCost: (idx: number, field: "unit_cost1" | "unit_cost2", val: number) => void
}

export function Crm250DetailTabs({
  mode,
  items,
  vatFlag,
  hasBooking = false,
  onToggleSelect,
  onToggleAll,
  onUpdateCost,
}: Crm250DetailTabsProps) {
  const [tableSearch, setTableSearch] = useState("")
  const isReadOnly = mode === "view"

  const visibleRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase()
    return items
      .map((it, idx) => ({ it, idx }))
      .filter(({ it }) => {
        if (!q) return true
        return (
          it.item_code.toLowerCase().includes(q) ||
          it.item_name.toLowerCase().includes(q) ||
          it.color_name.toLowerCase().includes(q)
        )
      })
  }, [items, tableSearch])

  const selectedItems = useMemo(() => items.filter((i) => i.selected), [items])
  const subtotal = useMemo(() => selectedItems.reduce((s, i) => s + (i.line_amount || 0), 0), [selectedItems])
  const vatAmount = vatFlag === "Y" ? Math.round(subtotal * 0.07 * 100) / 100 : 0
  const grandTotal = Math.round((subtotal + vatAmount) * 100) / 100
  const allSelected = items.length > 0 && items.every((i) => i.selected)

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      {/* Toolbar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            2. รายการอุปกรณ์ตกแต่ง ({selectedItems.length}/{items.length} รายการ)
          </span>
        </div>
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <Input
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="กรองรหัส / ชื่ออุปกรณ์..."
            className="h-7 pl-7 text-xs"
          />
        </div>
      </div>

      {/* Scrollable Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
            <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
              <TableHead className="w-8 px-1 py-1.5 text-center font-bold">
                <input
                  type="checkbox"
                  disabled={isReadOnly || items.length === 0}
                  checked={allSelected}
                  onChange={(e) => onToggleAll(e.target.checked)}
                />
              </TableHead>
              <TableHead className="w-8 px-1 py-1.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">
                #
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 w-36">
                รหัสสินค้า
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                รายละเอียดอุปกรณ์ตกแต่ง
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 w-24">
                สี
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 text-right w-20">
                จำนวน #1
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 text-right w-28">
                ราคา/หน่วย #1
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 text-right w-20">
                จำนวน #2
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 text-right w-28">
                ราคา/หน่วย #2
              </TableHead>
              <TableHead className="h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700 text-right w-28">
                รวมเงิน
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8 text-slate-400">
                  {items.length === 0
                    ? hasBooking
                      ? "ไม่พบรายการอุปกรณ์ที่รอสั่งสำหรับประเภทเอกสารที่เลือกในใบสั่งจองนี้"
                      : "กรุณาเลือกใบสั่งจองรถยนต์ด้านบนเพื่อดึงรายการอุปกรณ์ที่รอสั่งซื้อ/ติดตั้ง"
                    : "ไม่พบรายการที่ตรงกับคำค้นหา"}
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map(({ it, idx }) => {
                const rowLocked = isReadOnly || Boolean(it.is_locked)
                return (
                  <TableRow
                    key={`${it.booking_seq}-${it.item_code}-${idx}`}
                    className={cn(
                      "divide-x divide-slate-200/70 dark:divide-slate-700/70",
                      it.is_locked ? "bg-rose-50/50 text-rose-800" : it.selected ? "bg-emerald-50/40" : ""
                    )}
                  >
                    <TableCell className="p-0.5 text-center">
                      <input
                        type="checkbox"
                        disabled={rowLocked}
                        checked={it.selected}
                        onChange={(e) => onToggleSelect(idx, e.target.checked)}
                      />
                    </TableCell>
                    <TableCell className="p-0.5 text-center text-slate-500">{idx + 1}</TableCell>
                    <TableCell className="p-0.5 px-1.5 font-mono">{it.item_code}</TableCell>
                    <TableCell className="p-0.5 px-1.5">{it.item_name}</TableCell>
                    <TableCell className="p-0.5 px-1.5">{it.color_name || it.color_code || "-"}</TableCell>
                    <TableCell className="p-0.5 px-1.5 text-right font-mono">
                      {it.qty1} {it.unit1}
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput
                        value={it.unit_cost1}
                        disabled={rowLocked}
                        onChange={(v) => onUpdateCost(idx, "unit_cost1", v)}
                        className="h-7 text-xs text-right font-mono w-full px-1.5 border rounded"
                      />
                    </TableCell>
                    <TableCell className="p-0.5 px-1.5 text-right font-mono">
                      {it.qty2 > 0 ? `${it.qty2} ${it.unit2}` : "-"}
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput
                        value={it.unit_cost2}
                        disabled={rowLocked || it.qty2 <= 0}
                        onChange={(v) => onUpdateCost(idx, "unit_cost2", v)}
                        className="h-7 text-xs text-right font-mono w-full px-1.5 border rounded"
                      />
                    </TableCell>
                    <TableCell className="p-0.5 px-1.5 text-right font-mono font-semibold">
                      {formatCurrency(it.line_amount)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Totals Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs">
        <div className="text-slate-600 dark:text-slate-300">
          <span className="font-semibold">ตัวอักษร:</span>{" "}
          <span className="font-medium text-blue-700 dark:text-blue-400">{thaiBahtText(grandTotal)}</span>
        </div>
        <div className="flex items-center gap-5 font-mono">
          <div>
            <span className="font-sans text-slate-500 mr-1.5">มูลค่าก่อนภาษี:</span>
            <span className="font-semibold">{formatCurrency(subtotal)}</span>
          </div>
          <div>
            <span className="font-sans text-slate-500 mr-1.5">ภาษีมูลค่าเพิ่ม 7%:</span>
            <span className="font-semibold">{formatCurrency(vatAmount)}</span>
          </div>
          <div className="text-sm">
            <span className="font-sans font-bold text-slate-700 dark:text-slate-200 mr-1.5">รวมเงินทั้งสิ้น:</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(grandTotal)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
