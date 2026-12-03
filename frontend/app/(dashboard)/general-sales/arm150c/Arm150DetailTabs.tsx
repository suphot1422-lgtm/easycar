"use client"

import React from "react"
import { Calculator, Plus, RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm150GlEntry,
  Arm150LineItem,
  Arm150LookupKind,
  Arm150SettlementLine,
  Arm150TabKey,
  Arm150VatEntry,
  ERROR_INPUT_CLS,
  LOCKED_INPUT_CLS,
} from "./types"

interface Arm150DetailTabsProps {
  activeTab: Arm150TabKey
  setActiveTab: (tab: Arm150TabKey) => void
  isReadOnly: boolean
  docGroup: string
  docAction: string
  vatFlag: string
  vatRate: number
  vatCalcType: string
  originalInvoiceTotal: number

  items: Arm150LineItem[]
  onAddLine: () => void
  onRemoveLine: (idx: number) => void
  onUpdateLine: (idx: number, patch: Partial<Arm150LineItem>) => void
  onNormalizeQtyBlur?: (idx: number) => void
  onOpenLineLookup: (idx: number, kind: Arm150LookupKind) => void

  settlements: Arm150SettlementLine[]
  loadingSettlements: boolean
  onReloadSettlements: () => void
  onAutoAllocateSettlements: () => void
  onClearSettlements: () => void
  onUpdateSettlementAmount: (idx: number, val: number) => void
  onUpdateSettlementNarration: (idx: number, val: string) => void

  beforeVat: number
  vatAmount: number
  vatOverride?: number | null
  onVatOverrideChange?: (val: number | null) => void
  totalAmount: number
  allocatedAmount: number
  unallocatedAmount: number

  vatEntry: Arm150VatEntry | null
  glEntries: Arm150GlEntry[]
}

export function Arm150DetailTabs(props: Arm150DetailTabsProps) {
  const {
    activeTab,
    setActiveTab,
    isReadOnly,
    docGroup,
    docAction,
    vatFlag,
    vatRate,
    vatCalcType,
    originalInvoiceTotal,
    items,
    onAddLine,
    onRemoveLine,
    onUpdateLine,
    onNormalizeQtyBlur,
    onOpenLineLookup,
    settlements,
    loadingSettlements,
    onReloadSettlements,
    onAutoAllocateSettlements,
    onClearSettlements,
    onUpdateSettlementAmount,
    onUpdateSettlementNarration,
    beforeVat,
    vatAmount,
    vatOverride,
    onVatOverrideChange,
    totalAmount,
    allocatedAmount,
    unallocatedAmount,
    vatEntry,
    glEntries,
  } = props

  const isCn = docGroup === "15"
  const correctValue =
    originalInvoiceTotal > 0
      ? isCn
        ? Math.max(0, originalInvoiceTotal - beforeVat)
        : originalInvoiceTotal + beforeVat
      : 0

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 px-3 py-1.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("ITEMS")}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-bold transition-colors",
              activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70"
            )}
          >
            2. รายการสินค้าและปรับปรุง{" "}
            <span className="ml-1 px-1.5 py-0 rounded-full bg-white/20 text-[10px] font-mono">
              {items.length} รายการ
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ACCOUNTING")}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-bold transition-colors",
              activeTab === "ACCOUNTING"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70"
            )}
          >
            การลงบัญชีแยกประเภทและภาษีขาย{" "}
            <span className="ml-1 px-1.5 py-0 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-mono">
              {glEntries.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <span className="text-[11px] text-slate-500 hidden lg:inline">
            การเคลื่อนไหวสต็อก:{" "}
            <strong className="text-slate-800 dark:text-slate-100">
              {docAction === "1"
                ? "ไม่ปรับยอดคงคลัง (ปรับเฉพาะราคา)"
                : isCn
                  ? "รับคืนเข้าคลังสินค้า"
                  : "ตัดจ่ายออกจากคลังสินค้า"}
            </strong>
          </span>
          {!isReadOnly && activeTab === "ITEMS" && (
            <Button
              type="button"
              size="sm"
              onClick={onAddLine}
              className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-2.5"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              เพิ่มรายการสินค้า
            </Button>
          )}
        </div>
      </div>

      {activeTab === "ITEMS" && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                  <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px]">ลำดับ</TableHead>
                  <TableHead rowSpan={2} className="w-22 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                  <TableHead rowSpan={2} className="min-w-[140px] h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า / รายละเอียด</TableHead>
                  <TableHead rowSpan={2} className="w-16 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                  <TableHead rowSpan={2} className="w-32 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                  <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                  <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                  <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                  <TableHead rowSpan={2} className="w-14 h-auto text-right align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ส่วนลด (%)</TableHead>
                  <TableHead rowSpan={2} className="w-32 min-w-[118px] h-auto text-right align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                  <TableHead rowSpan={2} className="w-24 h-auto text-left align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ใบกำกับเดิม</TableHead>
                  <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                  {!isReadOnly && <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>}
                </TableRow>
                <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold">
                  <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                  <TableHead className="w-12 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                  <TableHead className="w-32 min-w-[118px] h-auto text-center px-1 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                  <TableHead className="w-16 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((ln, idx) => (
                  <TableRow
                    key={idx}
                    className={cn(
                      "divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50",
                      ln.status === "I" && "opacity-60 bg-rose-50/30"
                    )}
                  >
                    {/* 1. ลำดับ */}
                    <TableCell className="text-center font-mono font-medium text-slate-600 dark:text-slate-400 px-0.5 py-1 text-[11px]">
                      {idx + 1}
                    </TableCell>

                    {/* 2. รหัสสินค้า (ไอคอนค้นหาฝังมุมขวาเหมือน ARM110C) */}
                    <TableCell className="text-center px-1 py-1">
                      <div className="relative flex items-center">
                        <Input
                          value={ln.product_code}
                          disabled={isReadOnly}
                          onChange={(e) => onUpdateLine(idx, { product_code: e.target.value })}
                          className={cn("h-7 text-xs font-mono font-bold px-1.5 pr-6 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            tabIndex={-1}
                            title="ค้นหารหัสสินค้า (F4)"
                            onClick={() => onOpenLineLookup(idx, "PRODUCT_CODE")}
                            className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    {/* 3. ชื่อสินค้า / รายละเอียด */}
                    <TableCell className="text-left px-1 py-1">
                      <Input
                        value={ln.description}
                        maxLength={40}
                        disabled={isReadOnly}
                        onChange={(e) => onUpdateLine(idx, { description: e.target.value })}
                        className={cn("h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 4. รหัสสี (ไอคอนค้นหาฝังมุมขวา) */}
                    <TableCell className="text-center px-0.5 py-1">
                      <div className="relative flex items-center">
                        <Input
                          value={ln.color_code}
                          maxLength={4}
                          disabled={isReadOnly}
                          onChange={(e) => onUpdateLine(idx, { color_code: e.target.value })}
                          className={cn("h-7 text-xs font-mono text-center px-1 pr-5 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            tabIndex={-1}
                            title="ค้นหารหัสสี"
                            onClick={() => onOpenLineLookup(idx, "COLOR_CODE")}
                            className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    {/* 5. คัสซี / เลขตัวถัง (ไอคอนค้นหาฝังมุมขวา) */}
                    <TableCell className="text-center px-1 py-1">
                      <div className="relative flex items-center">
                        <Input
                          value={ln.chassis_no || ""}
                          maxLength={20}
                          disabled={isReadOnly}
                          onChange={(e) => onUpdateLine(idx, { chassis_no: e.target.value })}
                          className={cn("h-7 text-xs font-mono px-1.5 pr-6 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            tabIndex={-1}
                            title="ค้นหาเลขตัวถัง"
                            onClick={() => onOpenLineLookup(idx, "CHASSIS_CODE")}
                            className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    {/* 6. เลขเครื่อง */}
                    <TableCell className="text-center px-1 py-1">
                      <Input
                        value={ln.engine_no || ""}
                        maxLength={20}
                        disabled={isReadOnly}
                        onChange={(e) => onUpdateLine(idx, { engine_no: e.target.value })}
                        className={cn("h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 7. จำนวน (#1) */}
                    <TableCell className="text-right px-0.5 py-1">
                      <AS400AmountInput
                        decimals={0}
                        value={ln.qty_major}
                        disabled={isReadOnly}
                        onChange={(val) => onUpdateLine(idx, { qty_major: Math.max(0, Math.round(val)) })}
                        className={cn("h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 8. จำนวน (#2) */}
                    <TableCell className="text-right px-0.5 py-1">
                      <AS400AmountInput
                        decimals={0}
                        value={ln.qty_minor}
                        disabled={isReadOnly || (ln.pack_size || 1) <= 1}
                        onChange={(val) => onUpdateLine(idx, { qty_minor: Math.max(0, Math.round(val)) })}
                        onBlur={() => onNormalizeQtyBlur?.(idx)}
                        className={cn("h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800", (isReadOnly || (ln.pack_size || 1) <= 1) && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 9. ราคา/หน่วย (#1) */}
                    <TableCell className="text-right px-1 py-1">
                      <AS400AmountInput
                        decimals={2}
                        value={ln.unit_price_major}
                        disabled={isReadOnly}
                        onChange={(val) => onUpdateLine(idx, { unit_price_major: val })}
                        className={cn("h-7 text-xs px-1 w-full", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 10. ราคา (#2) - 3 ตำแหน่งตาม AS/400 */}
                    <TableCell className="text-right px-0.5 py-1">
                      <AS400AmountInput
                        decimals={3}
                        value={ln.unit_price_minor}
                        disabled={isReadOnly || (ln.pack_size || 1) <= 1}
                        onChange={(val) => onUpdateLine(idx, { unit_price_minor: val })}
                        className={cn("h-7 text-xs px-1 w-full", (isReadOnly || (ln.pack_size || 1) <= 1) && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 11. ส่วนลด (%) */}
                    <TableCell className="text-right px-0.5 py-1">
                      <Input
                        type="number"
                        step="0.1"
                        value={ln.discount_pct}
                        disabled={isReadOnly}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => onUpdateLine(idx, { discount_pct: parseFloat(e.target.value) || 0 })}
                        className={cn("h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 12. จำนวนเงิน (บาท) */}
                    <TableCell className="text-right px-1 py-1">
                      <AS400AmountInput
                        value={ln.amount}
                        disabled={isReadOnly}
                        onChange={(val) => onUpdateLine(idx, { amount: val })}
                        className={cn("h-7 text-xs font-bold px-1 w-full", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 13. ใบกำกับเดิม */}
                    <TableCell className="text-left px-1 py-1">
                      <Input
                        value={ln.ref_invoice_no}
                        maxLength={30}
                        disabled={isReadOnly}
                        onChange={(e) => onUpdateLine(idx, { ref_invoice_no: e.target.value })}
                        className={cn("h-7 text-xs font-mono px-1.5 w-full bg-white dark:bg-slate-800", isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>

                    {/* 14. สถานะ (อยู่ด้านขวาสุดก่อนปุ่มลบ เหมือน ARM110C) */}
                    <TableCell className="text-center px-1 py-1">
                      {isReadOnly ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold",
                            ln.status === "I"
                              ? "border-rose-300 bg-rose-50 text-rose-700"
                              : "border-emerald-300 bg-emerald-50 text-emerald-700"
                          )}
                        >
                          {ln.status === "I" ? "ยกเลิก" : "ปกติ"}
                        </Badge>
                      ) : (
                        <select
                          value={ln.status}
                          onChange={(e) => onUpdateLine(idx, { status: e.target.value as "A" | "I" })}
                          className={cn(
                            "h-7 text-xs font-semibold rounded border px-1.5 py-0 w-full cursor-pointer transition-colors",
                            ln.status === "I"
                              ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800"
                              : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
                          )}
                        >
                          <option value="A">ปกติ</option>
                          <option value="I">ยกเลิก</option>
                        </select>
                      )}
                    </TableCell>

                    {/* 15. ลบ */}
                    {!isReadOnly && (
                      <TableCell className="text-center px-0.5 py-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={items.length <= 1}
                          onClick={() => onRemoveLine(idx)}
                          className="h-6 w-6 p-0 mx-auto text-rose-600 hover:text-rose-700 hover:bg-rose-50 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* แถบสรุปยอดท้ายตาราง (Pinned at bottom of Card 2 — เหมือน apm150 ภาพที่ 2) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-3 py-2 shrink-0 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              จำนวนเงินตัวอักษร:{" "}
              <span className="text-blue-700 dark:text-blue-400">
                {totalAmount > 0 ? `( ${thaiBahtText(totalAmount)} )` : "( ศูนย์บาทถ้วน )"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                <span className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(beforeVat)}</span>
              </div>
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                <span className="text-[10px] text-slate-500">
                  {vatFlag !== "N" ? `ภาษีมูลค่าเพิ่ม (${vatRate}%)` : "ภาษีมูลค่าเพิ่ม (0%)"}
                </span>
                {!isReadOnly && vatFlag === "Y" && onVatOverrideChange ? (
                  <AS400AmountInput
                    value={vatOverride !== null && vatOverride !== undefined ? vatOverride : vatAmount}
                    onChange={(val) => {
                      const clean = Math.max(0, val)
                      if (vatOverride !== null && vatOverride !== undefined) {
                        onVatOverrideChange(clean)
                      } else if (Math.abs(clean - vatAmount) > 0.0001) {
                        onVatOverrideChange(clean)
                      }
                    }}
                    title="ปรับยอดภาษีมูลค่าเพิ่มได้โดยตรงกรณีมีเศษปัดสตางค์"
                    className="h-5 w-28 px-1 py-0 text-right font-mono font-bold text-xs text-slate-900 dark:text-slate-100 bg-transparent border-0 border-b border-dashed border-slate-300 rounded-none focus-visible:ring-0 focus-visible:border-blue-500"
                  />
                ) : (
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(vatAmount)}</span>
                )}
              </div>
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">{formatCurrency(totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "SETTLEMENTS" && (
        <div className="p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              ระบุยอด{isCn ? "ตัดลดหนี้" : "ปรับเพิ่มหนี้"}ในแต่ละใบกำกับภาษีคงค้างของลูกหนี้ (หากมีส่วนที่ยังไม่จัดสรร ระบบจะตั้งพักเป็นยอดคงเหลือของเอกสารให้อัตโนมัติ)
            </div>
            {!isReadOnly && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingSettlements}
                  onClick={onReloadSettlements}
                  className="h-8 text-xs font-semibold"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5 mr-1", loadingSettlements && "animate-spin")} />
                  ดึงใบกำกับคงค้างล่าสุด
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onAutoAllocateSettlements}
                  className="h-8 text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                >
                  <Calculator className="w-3.5 h-3.5 mr-1" />
                  จัดสรรยอดอัตโนมัติ
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClearSettlements}
                  className="h-8 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1" />
                  ล้างการจัดสรร
                </Button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                <TableRow>
                  <TableHead className="w-10 text-center text-xs font-bold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">สถานะ</TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold">ประเภท</TableHead>
                  <TableHead className="min-w-[130px] text-xs font-bold">เลขที่ใบกำกับตั้งหนี้</TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold">วันที่ใบกำกับ</TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold">วันครบกำหนด</TableHead>
                  <TableHead className="w-16 text-center text-xs font-bold">แผนก</TableHead>
                  <TableHead className="w-32 text-right text-xs font-bold">ยอดตามใบกำกับ</TableHead>
                  <TableHead className="w-32 text-right text-xs font-bold">หนี้คงเหลือเดิม</TableHead>
                  <TableHead className="w-36 text-right text-xs font-bold">
                    {isCn ? "ยอดตัดลดหนี้" : "ยอดปรับเพิ่มหนี้"}
                  </TableHead>
                  <TableHead className="w-32 text-right text-xs font-bold">คงเหลือหลังปรับ</TableHead>
                  <TableHead className="min-w-[160px] text-xs font-bold">หมายเหตุ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {settlements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="py-8 text-center text-xs text-slate-500">
                      ไม่พบใบกำกับภาษีตั้งหนี้คงค้างของลูกหนี้รายนี้ (ยอดสุทธิจะถูกบันทึกตั้งพักไว้กับเอกสารใบนี้โดยอัตโนมัติ)
                    </TableCell>
                  </TableRow>
                ) : (
                  settlements.map((st, idx) => {
                    const afterBal =
                      isReadOnly && typeof st.after_balance === "number"
                        ? st.after_balance
                        : isCn
                        ? Math.max(0, st.open_balance - (st.allocated_amount || 0))
                        : st.open_balance + (st.allocated_amount || 0)
                    const isOverAlloc =
                      !isReadOnly &&
                      ((isCn && (st.allocated_amount || 0) - st.open_balance > 0.009) ||
                        ((st.allocated_amount || 0) > 0 && allocatedAmount - totalAmount > 0.009))
                    return (
                      <TableRow key={`${st.invoice_doc_code}-${st.invoice_no}-${idx}`}>
                        <TableCell className="text-center text-xs font-mono font-bold">{idx + 1}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-bold",
                              st.status === "I"
                                ? "border-red-300 bg-red-50 text-red-700"
                                : "border-emerald-300 bg-emerald-50 text-emerald-700"
                            )}
                          >
                            {st.status === "I" ? "ยกเลิก" : "ปกติ"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center text-xs font-mono">{st.invoice_doc_code}</TableCell>
                        <TableCell className="text-xs font-mono font-bold">{st.invoice_no}</TableCell>
                        <TableCell className="text-center text-xs font-mono">{st.invoice_date}</TableCell>
                        <TableCell className="text-center text-xs font-mono">{st.due_date}</TableCell>
                        <TableCell className="text-center text-xs font-mono">{st.department_code}</TableCell>
                        <TableCell className="text-right text-xs font-mono">{formatCurrency(st.invoice_amount)}</TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold">
                          {formatCurrency(st.open_balance)}
                        </TableCell>
                        <TableCell>
                          <AS400AmountInput
                            value={st.allocated_amount}
                            disabled={isReadOnly}
                            onChange={(val) => onUpdateSettlementAmount(idx, val)}
                            className={cn(
                              "h-7 text-xs font-bold",
                              isReadOnly && LOCKED_INPUT_CLS,
                              isOverAlloc && ERROR_INPUT_CLS
                            )}
                          />
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-bold text-slate-800 dark:text-slate-100">
                          {formatCurrency(afterBal)}
                        </TableCell>
                        <TableCell>
                          <Input
                            value={st.narration}
                            maxLength={60}
                            disabled={isReadOnly}
                            onChange={(e) => onUpdateSettlementNarration(idx, e.target.value)}
                            className={cn("h-7 text-xs", isReadOnly && LOCKED_INPUT_CLS)}
                          />
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400">ยอดสุทธิของเอกสารใบนี้</span>
              <span className="font-mono text-sm font-bold">{formatCurrency(totalAmount)} บาท</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400">รวมยอดจัดสรรตัดใบกำกับแล้ว</span>
              <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(allocatedAmount)} บาท
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-400">ยอดคงเหลือตั้งพัก / รับล่วงหน้า</span>
              <span className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400">
                {formatCurrency(unallocatedAmount)} บาท
              </span>
            </div>
          </div>
        </div>
      )}

      {activeTab === "ACCOUNTING" && (
        <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
              ข้อมูลทะเบียนภาษีขาย
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <div>
                <div className="text-slate-500">เลขที่อ้างอิงภาษี</div>
                <div className="font-mono font-bold mt-0.5">{vatEntry?.rno || "สร้างอัตโนมัติเมื่อบันทึก"}</div>
              </div>
              <div>
                <div className="text-slate-500">สถานะรายการภาษี</div>
                <div className="font-bold mt-0.5">{vatEntry?.sts === "I" ? "ยกเลิก" : "ปกติ"}</div>
              </div>
              <div>
                <div className="text-slate-500">ฐานภาษีสุทธิ</div>
                <div className="font-mono font-bold mt-0.5">
                  {formatCurrency(vatEntry ? vatEntry.base_amt : isCn ? -beforeVat : beforeVat)} บาท
                </div>
              </div>
              <div>
                <div className="text-slate-500">ภาษีมูลค่าเพิ่ม ({vatFlag === "Y" ? `${vatRate}%` : "0%"})</div>
                <div className="font-mono font-bold mt-0.5">
                  {formatCurrency(vatEntry ? vatEntry.vat_amt : isCn ? -vatAmount : vatAmount)} บาท
                </div>
              </div>
              <div>
                <div className="text-slate-500">ผลกระทบยอดภาษีขาย</div>
                <div className={cn("font-bold mt-0.5", isCn ? "text-rose-700" : "text-indigo-700")}>
                  {isCn ? "หักลดยอดภาษีขายประจำงวด" : "บวกเพิ่มยอดภาษีขายประจำงวด"}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                <TableRow>
                  <TableHead className="w-12 text-center text-xs font-bold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">สถานะ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold">สาขา/แผนก</TableHead>
                  <TableHead className="w-36 text-xs font-bold">รหัสบัญชี</TableHead>
                  <TableHead className="min-w-[220px] text-xs font-bold">ชื่อบัญชี / คำอธิบายรายการ</TableHead>
                  <TableHead className="w-36 text-right text-xs font-bold">เดบิต</TableHead>
                  <TableHead className="w-36 text-right text-xs font-bold">เครดิต</TableHead>
                  <TableHead className="w-28 text-center text-xs font-bold">การโอนบัญชี</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {glEntries.length > 0 ? (
                  <>
                    {glEntries.map((g, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-center text-xs font-mono font-bold">{g.seq || idx + 1}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-bold",
                              g.sts === "I"
                                ? "border-red-300 bg-red-50 text-red-700"
                                : "border-emerald-300 bg-emerald-50 text-emerald-700"
                            )}
                          >
                            {g.sts === "I" ? "ยกเลิก" : "ปกติ"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center text-xs font-mono">{g.pfx || "-"}</TableCell>
                        <TableCell className="text-xs font-mono font-bold">{g.acc_code}</TableCell>
                        <TableCell className="text-xs">{g.acc_name || g.narration}</TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold">
                          {g.dcr === "D" ? formatCurrency(g.amt) : "0.00"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold">
                          {g.dcr === "C" ? formatCurrency(g.amt) : "0.00"}
                        </TableCell>
                        <TableCell className="text-center text-xs">
                          {g.linked === "Y" ? "โอนแล้ว" : "รอประมวลผล"}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-slate-50/90 dark:bg-slate-900/70 font-bold border-t-2">
                      <TableCell colSpan={5} className="text-right text-xs">
                        รวมยอดเดบิต / เครดิต
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono text-indigo-700 dark:text-indigo-400">
                        {formatCurrency(
                          glEntries.reduce((acc, g) => acc + (g.dcr === "D" ? g.amt : 0), 0)
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(
                          glEntries.reduce((acc, g) => acc + (g.dcr === "C" ? g.amt : 0), 0)
                        )}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </>
                ) : (
                  <>
                    <TableRow>
                      <TableCell className="text-center text-xs font-mono font-bold">1</TableCell>
                      <TableCell className="text-center text-xs">ประมาณการ</TableCell>
                      <TableCell className="text-center text-xs font-mono">-</TableCell>
                      <TableCell className="text-xs font-mono">รอระบุข้อมูล</TableCell>
                      <TableCell className="text-xs font-semibold">
                        {isCn ? "รับคืนสินค้าและส่วนลดจ่าย / รายได้จากการขาย" : "ลูกหนี้การค้า"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono font-semibold">
                        {formatCurrency(isCn ? beforeVat : totalAmount)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono">0.00</TableCell>
                      <TableCell className="text-center text-xs">เมื่อบันทึก</TableCell>
                    </TableRow>
                    {vatAmount > 0 && isCn && (
                      <TableRow>
                        <TableCell className="text-center text-xs font-mono font-bold">2</TableCell>
                        <TableCell className="text-center text-xs">ประมาณการ</TableCell>
                        <TableCell className="text-center text-xs font-mono">-</TableCell>
                        <TableCell className="text-xs font-mono">รอระบุข้อมูล</TableCell>
                        <TableCell className="text-xs font-semibold">ภาษีขาย</TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold">
                          {formatCurrency(vatAmount)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-mono">0.00</TableCell>
                        <TableCell className="text-center text-xs">เมื่อบันทึก</TableCell>
                      </TableRow>
                    )}
                    <TableRow>
                      <TableCell className="text-center text-xs font-mono font-bold">{vatAmount > 0 && isCn ? 3 : 2}</TableCell>
                      <TableCell className="text-center text-xs">ประมาณการ</TableCell>
                      <TableCell className="text-center text-xs font-mono">-</TableCell>
                      <TableCell className="text-xs font-mono">รอระบุข้อมูล</TableCell>
                      <TableCell className="text-xs font-semibold">
                        {isCn ? "ลูกหนี้การค้า / เงินรับล่วงหน้าลูกหนี้" : "รายได้จากการขายสินค้า"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono">0.00</TableCell>
                      <TableCell className="text-right text-xs font-mono font-semibold">
                        {formatCurrency(isCn ? totalAmount : beforeVat)}
                      </TableCell>
                      <TableCell className="text-center text-xs">เมื่อบันทึก</TableCell>
                    </TableRow>
                    {vatAmount > 0 && !isCn && (
                      <TableRow>
                        <TableCell className="text-center text-xs font-mono font-bold">3</TableCell>
                        <TableCell className="text-center text-xs">ประมาณการ</TableCell>
                        <TableCell className="text-center text-xs font-mono">-</TableCell>
                        <TableCell className="text-xs font-mono">รอระบุข้อมูล</TableCell>
                        <TableCell className="text-xs font-semibold">ภาษีขาย</TableCell>
                        <TableCell className="text-right text-xs font-mono">0.00</TableCell>
                        <TableCell className="text-right text-xs font-mono font-semibold">
                          {formatCurrency(vatAmount)}
                        </TableCell>
                        <TableCell className="text-center text-xs">เมื่อบันทึก</TableCell>
                      </TableRow>
                    )}
                  </>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
