"use client"

import React from "react"
import { BookOpen, FileText, Layers, Package, Plus, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm140LineItem,
  ERROR_INPUT_CLS,
  GlJournalLine,
  LOCKED_INPUT_CLS,
  TaxRegisterInfo,
} from "./types"

export type Arm140TabKey = "ITEMS" | "PACKING" | "MARKS" | "GL_TAX"

interface Arm140DetailTabsProps {
  activeTab: Arm140TabKey
  onTabChange: (t: Arm140TabKey) => void
  isReadOnly: boolean
  items: Arm140LineItem[]
  onAddEmptyLine: () => void
  onOpenAddFixedAsset: () => void
  onUpdateItem: <K extends keyof Arm140LineItem>(index: number, key: K, val: Arm140LineItem[K]) => void
  onNormalizeQtyBlur?: (index: number) => void
  onRemoveItem: (index: number) => void
  onProductBlur: (index: number) => void
  onColorBlur: (index: number) => void
  onWarehouseBlur: (index: number) => void
  onOpenLineProductLookup: (index: number) => void
  onOpenLineAssetLookup: (index: number) => void
  onOpenLineColorLookup: (index: number) => void
  onOpenLineWarehouseLookup: (index: number) => void
  onOpenLineSerialLookup?: (index: number) => void
  shippingMarks: string[]
  onUpdateShippingMark: (idx: number, val: string) => void
  glEntries: GlJournalLine[]
  taxRecord: TaxRegisterInfo | null
  subtotal: number
  vatAmount: number
  netTotal: number
  vatStatus: "Y" | "I" | "N"
  vatType: "1" | "2"
  exchangeRate: number
  hasItemsError: boolean
}

export function Arm140DetailTabs(p: Arm140DetailTabsProps) {
  const filledMarksCount = p.shippingMarks.filter((m) => (m || "").trim().length > 0).length
  const packedCount = p.items.filter(
    (i) => i.carton_from > 0 || i.carton_to > 0 || i.net_weight > 0 || i.gross_weight > 0
  ).length

  const savedDebitTotal = React.useMemo(
    () =>
      Math.round(
        p.glEntries
          .filter((g) => g.dcr === "D")
          .reduce((s, g) => s + (Number(g.amount) || 0), 0) * 100
      ) / 100,
    [p.glEntries]
  )

  const isLiveEditPreview =
    !p.isReadOnly &&
    p.glEntries.length > 0 &&
    Math.abs(savedDebitTotal - p.netTotal) >= 0.01

  const previewGlLines: GlJournalLine[] = React.useMemo(() => {
    if (p.glEntries.length > 0 && (p.isReadOnly || !isLiveEditPreview)) {
      return p.glEntries
    }
    const activeLines = p.items.filter((i) => i.product_code.trim().length > 0)
    if (activeLines.length === 0) return []
    const savedDr = p.glEntries.find((g) => g.dcr === "D")
    const savedRev = p.glEntries.find(
      (g) => g.dcr === "C" && !g.account_code.startsWith("54") && !g.account_code.startsWith("59")
    )
    const savedVat = p.glEntries.find(
      (g) => g.dcr === "C" && (g.account_code.startsWith("54") || g.account_code.startsWith("59"))
    )
    const out: GlJournalLine[] = [
      {
        seq_no: 1,
        account_code: savedDr?.account_code || "050100",
        account_name: savedDr?.account_name || "ลูกหนี้การค้า / เงินรับจากการขาย",
        dcr: "D",
        amount: p.netTotal,
        narration: savedDr?.narration || "ตั้งลูกหนี้ / รับเงินตามใบกำกับภาษี",
      },
    ]
    let seq = 2
    let normalRev = 0
    let assetRev = 0
    for (const ln of activeLines) {
      const lineThb =
        Math.round(
          (ln.shipped_qty * ln.unit_price + ln.shipped_qty2 * ln.unit_price2) *
            (1 - ln.discount_pct / 100) *
            p.exchangeRate *
            100
        ) / 100
      if (ln.is_asset) {
        assetRev = Math.round((assetRev + lineThb) * 100) / 100
        if (ln.asset_accum_depr > 0) {
          out.push({
            seq_no: seq++,
            account_code: "240800",
            account_name: "ค่าเสื่อมราคาสะสมทรัพย์สิน",
            dcr: "D",
            amount: ln.asset_accum_depr,
            narration: `ตัดค่าเสื่อมสะสม ${ln.product_code}`,
          })
        }
        const diff = Math.round((lineThb + ln.asset_accum_depr - ln.asset_cost) * 100) / 100
        if (diff < 0) {
          out.push({
            seq_no: seq++,
            account_code: "960700",
            account_name: "ขาดทุนจากการจำหน่ายทรัพย์สิน",
            dcr: "D",
            amount: Math.abs(diff),
            narration: `ผลต่างจำหน่ายทรัพย์สิน ${ln.product_code}`,
          })
        } else if (diff > 0) {
          out.push({
            seq_no: seq++,
            account_code: "860700",
            account_name: "กำไรจากการจำหน่ายทรัพย์สิน",
            dcr: "C",
            amount: diff,
            narration: `ผลต่างจำหน่ายทรัพย์สิน ${ln.product_code}`,
          })
        }
        if (ln.asset_cost > 0) {
          out.push({
            seq_no: seq++,
            account_code: "240000",
            account_name: "บัญชีทรัพย์สินถาวร (ราคาทุน)",
            dcr: "C",
            amount: ln.asset_cost,
            narration: `ตัดบัญชีทรัพย์สิน ${ln.product_code}`,
          })
        }
      } else {
        normalRev = Math.round((normalRev + lineThb) * 100) / 100
      }
    }
    const revCreditAmt =
      p.vatStatus === "I"
        ? Math.max(0, Math.round((p.subtotal - assetRev) * 100) / 100)
        : normalRev
    if (revCreditAmt > 0) {
      out.push({
        seq_no: seq++,
        account_code: savedRev?.account_code || "810100",
        account_name: savedRev?.account_name || "รายได้จากการขายสินค้า",
        dcr: "C",
        amount: revCreditAmt,
        narration: savedRev?.narration || "รับรู้รายได้จากการขาย",
      })
    }
    if (p.vatStatus !== "N" && p.vatAmount > 0) {
      out.push({
        seq_no: seq++,
        account_code: savedVat?.account_code || (p.vatType === "2" ? "592000" : "542000"),
        account_name:
          savedVat?.account_name ||
          (p.vatType === "2" ? "ภาษีขายที่ยังไม่ถึงกำหนด" : "ภาษีมูลค่าเพิ่ม — ภาษีขาย"),
        dcr: "C",
        amount: p.vatAmount,
        narration: savedVat?.narration || "บันทึกภาษีขายประจำงวด",
      })
    }
    return out
  }, [p.glEntries, p.isReadOnly, isLiveEditPreview, p.items, p.subtotal, p.netTotal, p.vatStatus, p.vatType, p.vatAmount, p.exchangeRate])

  const glTotalDebit = React.useMemo(
    () =>
      Math.round(
        previewGlLines.filter((g) => g.dcr === "D").reduce((s, g) => s + (Number(g.amount) || 0), 0) * 100
      ) / 100,
    [previewGlLines]
  )
  const glTotalCredit = React.useMemo(
    () =>
      Math.round(
        previewGlLines.filter((g) => g.dcr === "C").reduce((s, g) => s + (Number(g.amount) || 0), 0) * 100
      ) / 100,
    [previewGlLines]
  )

  return (
    <div className={cn("rounded-md border bg-card shadow-xs overflow-hidden text-xs", p.hasItemsError && "border-rose-400 ring-1 ring-rose-300")}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b bg-slate-50 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => p.onTabChange("ITEMS")}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              p.activeTab === "ITEMS" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <Package className="w-3.5 h-3.5" />
            <span>1. รายการสินค้า / ทรัพย์สิน ({p.items.length}/9)</span>
          </button>

          <button
            type="button"
            onClick={() => p.onTabChange("GL_TAX")}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              p.activeTab === "GL_TAX" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>2. การลงบัญชีแยกประเภทและภาษีขาย</span>
          </button>
        </div>

        {!p.isReadOnly && p.activeTab === "ITEMS" && p.items.length < 9 && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={p.onOpenAddFixedAsset}
              className="h-7 px-2.5 text-xs border-amber-400 text-amber-800 hover:bg-amber-50 font-semibold gap-1"
            >
              <Search className="w-3.5 h-3.5" />
              เลือกจำหน่ายทรัพย์สินถาวร
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={p.onAddEmptyLine}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มรายการสินค้า
            </Button>
          </div>
        )}
      </div>

      {/* แท็บที่ 1: ตารางรายการสินค้า / ทรัพย์สินที่จำหน่าย */}
      {p.activeTab === "ITEMS" && (
        <div className="w-full">
          <Table containerClassName="overflow-x-hidden" className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-[26px]" />
              <col className="w-[46px]" />
              <col className="w-[90px]" />
              <col className="w-auto" />
              <col className="w-[54px]" />
              <col className="w-[116px]" />
              <col className="w-[82px]" />
              <col className="w-[54px]" />
              <col className="w-[56px]" />
              <col className="w-[56px]" />
              <col className="w-[76px]" />
              <col className="w-[68px]" />
              <col className="w-[46px]" />
              <col className="w-[92px]" />
              {!p.isReadOnly && <col className="w-[34px]" />}
            </colgroup>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-300 dark:border-slate-700">
              <TableRow className="border-b border-slate-200 dark:border-slate-700 text-[11px]">
                <TableHead rowSpan={2} className="h-auto py-1 px-0.5 text-center align-middle font-bold">#</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-0.5 text-center align-middle font-bold border-l border-slate-200 dark:border-slate-700">ประเภท</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-1 align-middle font-bold border-l border-slate-200 dark:border-slate-700">รหัสสินค้า *</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-1 align-middle font-bold border-l border-slate-200 dark:border-slate-700">ชื่อรายการ / คำอธิบาย</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-0.5 align-middle font-bold border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-1 align-middle font-bold border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-1 align-middle font-bold border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-0.5 text-center align-middle font-bold border-l border-slate-200 dark:border-slate-700">คลัง</TableHead>
                <TableHead colSpan={2} className="h-auto py-0.5 px-0.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                <TableHead colSpan={2} className="h-auto py-0.5 px-0.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-0.5 text-right align-middle font-bold border-l border-slate-200 dark:border-slate-700">ส่วนลด%</TableHead>
                <TableHead rowSpan={2} className="h-auto py-1 px-1 text-right align-middle font-bold border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                {!p.isReadOnly && <TableHead rowSpan={2} className="h-auto py-1 px-0.5 text-center align-middle font-bold border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>}
              </TableRow>
              <TableRow className="text-[11px]">
                <TableHead className="h-auto py-0.5 px-0.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                <TableHead className="h-auto py-0.5 px-0.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                <TableHead className="h-auto py-0.5 px-0.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                <TableHead className="h-auto py-0.5 px-0.5 text-center font-bold border-l border-slate-200 dark:border-slate-700">#2</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.items.map((it, idx) => {
                const hasDualUnit = !it.is_asset && ((it.conv_factor || 0) > 1 || Boolean(it.unit2_name))
                const lineAmt =
                  Math.round(
                    (it.shipped_qty * it.unit_price + it.shipped_qty2 * it.unit_price2) *
                      (1 - it.discount_pct / 100) *
                      p.exchangeRate *
                      100
                  ) / 100
                return (
                  <TableRow key={it.id} className="align-middle">
                    <TableCell className="px-0.5 py-1.5 text-center font-mono font-bold">{idx + 1}</TableCell>
                    <TableCell className="px-0.5 py-1.5 text-center">
                      {it.is_asset ? (
                        <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[9px] px-1">ทรัพย์สิน</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[9px] px-1">สินค้า</Badge>
                      )}
                    </TableCell>
                    <TableCell className="px-1 py-1.5">
                      <div className="relative flex items-center">
                        <Input
                          disabled={p.isReadOnly}
                          value={it.product_code}
                          onChange={(e) => p.onUpdateItem(idx, "product_code", e.target.value.toUpperCase())}
                          onBlur={() => p.onProductBlur(idx)}
                          onKeyDown={(e) => {
                            if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                              e.preventDefault()
                              if (it.is_asset) p.onOpenLineAssetLookup(idx)
                              else p.onOpenLineProductLookup(idx)
                            }
                          }}
                          placeholder="รหัสสินค้า"
                          className={cn(
                            "h-7 w-full px-1.5 text-xs font-mono",
                            !p.isReadOnly && "pr-5",
                            p.isReadOnly && LOCKED_INPUT_CLS,
                            p.hasItemsError && !it.product_code && ERROR_INPUT_CLS
                          )}
                        />
                        {!p.isReadOnly && (
                          <button
                            type="button"
                            onClick={() => (it.is_asset ? p.onOpenLineAssetLookup(idx) : p.onOpenLineProductLookup(idx))}
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-1 py-1.5 min-w-0">
                      <Input
                        disabled={p.isReadOnly}
                        value={it.line_desc1 || it.product_name}
                        onChange={(e) => {
                          p.onUpdateItem(idx, "line_desc1", e.target.value)
                          if (!it.product_name) p.onUpdateItem(idx, "product_name", e.target.value)
                        }}
                        placeholder="ระบุรายละเอียดบนใบกำกับ..."
                        className={cn("h-7 w-full px-1.5 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <div className="relative flex items-center">
                        <Input
                          disabled={p.isReadOnly || it.is_asset}
                          value={it.color_code}
                          onChange={(e) => p.onUpdateItem(idx, "color_code", e.target.value.toUpperCase())}
                          onBlur={() => p.onColorBlur(idx)}
                          className={cn(
                            "h-7 w-full px-1 text-[11px] font-mono",
                            !p.isReadOnly && !it.is_asset && "pr-4",
                            (p.isReadOnly || it.is_asset) && LOCKED_INPUT_CLS
                          )}
                        />
                        {!p.isReadOnly && !it.is_asset && (
                          <button
                            type="button"
                            onClick={() => p.onOpenLineColorLookup(idx)}
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                          >
                            <Search className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-1 py-1.5">
                      <div className="relative flex items-center">
                        <Input
                          maxLength={20}
                          disabled={p.isReadOnly || it.is_asset}
                          value={it.serial_no}
                          onChange={(e) => p.onUpdateItem(idx, "serial_no", e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly && !it.is_asset && p.onOpenLineSerialLookup) {
                              e.preventDefault()
                              p.onOpenLineSerialLookup(idx)
                            }
                          }}
                          className={cn(
                            "h-7 w-full px-1.5 text-[11px] font-mono",
                            !p.isReadOnly && !it.is_asset && p.onOpenLineSerialLookup && "pr-5",
                            (p.isReadOnly || it.is_asset) && LOCKED_INPUT_CLS
                          )}
                        />
                        {!p.isReadOnly && !it.is_asset && p.onOpenLineSerialLookup && (
                          <button
                            type="button"
                            onClick={() => p.onOpenLineSerialLookup?.(idx)}
                            title="ค้นหาเลขตัวถัง/คัสซี (F2)"
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-1 py-1.5">
                      <Input
                        disabled
                        value={it.engine_no || ""}
                        title={it.engine_no || ""}
                        className={cn("h-7 w-full px-1 text-[11px] font-mono", LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <div className="relative flex items-center">
                        <Input
                          disabled={p.isReadOnly || it.is_asset}
                          value={it.warehouse}
                          onChange={(e) => p.onUpdateItem(idx, "warehouse", e.target.value.toUpperCase())}
                          onBlur={() => p.onWarehouseBlur(idx)}
                          className={cn(
                            "h-7 w-full px-1 text-[11px] font-mono text-center",
                            !p.isReadOnly && !it.is_asset && "pr-4",
                            (p.isReadOnly || it.is_asset) && LOCKED_INPUT_CLS
                          )}
                        />
                        {!p.isReadOnly && !it.is_asset && (
                          <button
                            type="button"
                            onClick={() => p.onOpenLineWarehouseLookup(idx)}
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                          >
                            <Search className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <AS400AmountInput
                        decimals={0}
                        disabled={p.isReadOnly || it.is_asset}
                        value={it.shipped_qty}
                        onChange={(v) => p.onUpdateItem(idx, "shipped_qty", v)}
                        className={cn("h-7 px-1 text-xs", (p.isReadOnly || it.is_asset) && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <AS400AmountInput
                        decimals={0}
                        disabled={p.isReadOnly || !hasDualUnit}
                        value={it.shipped_qty2}
                        onChange={(v) => p.onUpdateItem(idx, "shipped_qty2", v)}
                        onBlur={() => p.onNormalizeQtyBlur?.(idx)}
                        className={cn("h-7 px-1 text-xs", (p.isReadOnly || !hasDualUnit) && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <AS400AmountInput
                        decimals={2}
                        disabled={p.isReadOnly}
                        value={it.unit_price}
                        onChange={(v) => p.onUpdateItem(idx, "unit_price", v)}
                        className={cn("h-7 px-1 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <AS400AmountInput
                        decimals={3}
                        disabled={p.isReadOnly || !hasDualUnit}
                        value={it.unit_price2}
                        onChange={(v) => p.onUpdateItem(idx, "unit_price2", v)}
                        className={cn("h-7 px-1 text-xs", (p.isReadOnly || !hasDualUnit) && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-0.5 py-1.5">
                      <AS400AmountInput
                        decimals={1}
                        disabled={p.isReadOnly}
                        value={it.discount_pct}
                        onChange={(v) => p.onUpdateItem(idx, "discount_pct", Math.min(99.9, Math.max(0, v)))}
                        className={cn("h-7 px-1 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                      />
                    </TableCell>
                    <TableCell className="px-1 py-1.5 text-right font-mono font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                      {formatCurrency(lineAmt)}
                    </TableCell>
                    {!p.isReadOnly && (
                      <TableCell className="px-0.5 py-1.5 text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={p.items.length <= 1}
                          onClick={() => p.onRemoveItem(idx)}
                          className="h-6 w-6 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* แท็บที่ 2: บรรจุหีบห่อและน้ำหนัก */}
      {p.activeTab === "PACKING" && (
        <div className="overflow-x-auto">
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="bg-slate-100/80 dark:bg-slate-800/80">
                <TableHead className="w-10 text-center font-bold">#</TableHead>
                <TableHead className="w-40 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="font-bold">ชื่อสินค้า / รายละเอียด</TableHead>
                <TableHead className="w-28 text-right font-bold">กล่องตั้งแต่</TableHead>
                <TableHead className="w-28 text-right font-bold">ถึงกล่องที่</TableHead>
                <TableHead className="w-24 text-right font-bold">จำนวนหีบห่อ</TableHead>
                <TableHead className="w-24 text-right font-bold">น้ำหนักสุทธิ (กก.)</TableHead>
                <TableHead className="w-24 text-right font-bold">น้ำหนักรวม (กก.)</TableHead>
                <TableHead className="w-24 text-right font-bold">บรรจุหน่วย 1</TableHead>
                <TableHead className="w-24 text-right font-bold">บรรจุหน่วย 2</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.items.map((it, idx) => (
                <TableRow key={it.id}>
                  <TableCell className="text-center font-mono font-bold">{idx + 1}</TableCell>
                  <TableCell className="font-mono font-semibold">{it.product_code || "-"}</TableCell>
                  <TableCell>{it.line_desc1 || it.product_name || "-"}</TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={0}
                      disabled={p.isReadOnly}
                      value={it.carton_from || 0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => p.onUpdateItem(idx, "carton_from", Math.max(0, Number(e.target.value) || 0))}
                      className={cn("h-7 text-xs font-mono text-right", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={0}
                      disabled={p.isReadOnly}
                      value={it.carton_to || 0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => p.onUpdateItem(idx, "carton_to", Math.max(0, Number(e.target.value) || 0))}
                      className={cn("h-7 text-xs font-mono text-right", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={0}
                      disabled={p.isReadOnly}
                      value={it.package_qty || 0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => p.onUpdateItem(idx, "package_qty", Math.max(0, Number(e.target.value) || 0))}
                      className={cn("h-7 text-xs font-mono text-right", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell>
                    <AS400AmountInput
                      decimals={2}
                      disabled={p.isReadOnly}
                      value={it.net_weight}
                      onChange={(v) => p.onUpdateItem(idx, "net_weight", Math.max(0, v))}
                      className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell>
                    <AS400AmountInput
                      decimals={2}
                      disabled={p.isReadOnly}
                      value={it.gross_weight}
                      onChange={(v) => p.onUpdateItem(idx, "gross_weight", Math.max(0, v))}
                      className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell>
                    <AS400AmountInput
                      decimals={0}
                      disabled={p.isReadOnly}
                      value={it.pack_qty1}
                      onChange={(v) => p.onUpdateItem(idx, "pack_qty1", Math.max(0, v))}
                      className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell>
                    <AS400AmountInput
                      decimals={0}
                      disabled={p.isReadOnly}
                      value={it.pack_qty2}
                      onChange={(v) => p.onUpdateItem(idx, "pack_qty2", Math.max(0, v))}
                      className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* แท็บที่ 3: บันทึกเพิ่มเติมและเครื่องหมายข้างหีบห่อ */}
      {p.activeTab === "MARKS" && (
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2">
          {p.shippingMarks.slice(0, 8).map((val, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-28 text-muted-foreground font-medium shrink-0">บันทึกบรรทัดที่ {idx + 4}</span>
              <Input
                disabled={p.isReadOnly}
                maxLength={30}
                value={val || ""}
                onChange={(e) => p.onUpdateShippingMark(idx, e.target.value)}
                placeholder={`ข้อความบันทึกเพิ่มเติมบรรทัดที่ ${idx + 4}`}
                className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
              />
            </div>
          ))}
        </div>
      )}

      {/* แท็บที่ 4: การลงบัญชีแยกประเภทและภาษีขาย */}
      {p.activeTab === "GL_TAX" && (
        <div className="p-3 space-y-3">
          {p.taxRecord && (
            <div className="rounded border bg-slate-50 dark:bg-slate-900 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-muted-foreground mr-1.5">เลขที่ทะเบียนภาษีขาย:</span>
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{p.taxRecord.tax_doc_no}</span>
              </div>
              <div>
                <span className="text-muted-foreground mr-1.5">วันที่ภาษี:</span>
                <span className="font-mono font-semibold">{p.taxRecord.tax_date_formatted}</span>
              </div>
              <div>
                <span className="text-muted-foreground mr-1.5">ฐานภาษี:</span>
                <span className="font-mono font-bold">
                  {formatCurrency(isLiveEditPreview ? p.subtotal : p.taxRecord.base_amount)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground mr-1.5">ภาษีขาย:</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatCurrency(isLiveEditPreview ? p.vatAmount : p.taxRecord.vat_amount)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isLiveEditPreview && (
                  <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[10px]">
                    ตัวอย่างยอดหลังแก้ไข (รอบันทึก)
                  </Badge>
                )}
                <Badge variant={p.taxRecord.is_posted ? "default" : "outline"}>
                  {p.taxRecord.is_posted ? "ยื่นภาษีประจำงวดแล้ว" : "รอยื่นภาษีขาย"}
                </Badge>
              </div>
            </div>
          )}

          <Table className="text-xs">
            <TableHeader>
              <TableRow className="bg-slate-100/80 dark:bg-slate-800/80">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-32 font-bold">รหัสบัญชี</TableHead>
                <TableHead className="font-bold">ชื่อบัญชีแยกประเภท</TableHead>
                <TableHead className="font-bold">คำอธิบายรายการ</TableHead>
                <TableHead className="w-32 text-right font-bold">เดบิต (บาท)</TableHead>
                <TableHead className="w-32 text-right font-bold">เครดิต (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {previewGlLines.map((gl, idx) => (
                <TableRow key={`${gl.seq_no}-${gl.account_code}-${idx}`}>
                  <TableCell className="text-center font-mono">{gl.seq_no}</TableCell>
                  <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{gl.account_code}</TableCell>
                  <TableCell className="font-semibold">{gl.account_name || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{gl.narration || "-"}</TableCell>
                  <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {gl.dcr === "D" ? formatCurrency(gl.amount) : "-"}
                  </TableCell>
                  <TableCell className="text-right font-mono font-bold text-rose-700 dark:text-rose-400">
                    {gl.dcr === "C" ? formatCurrency(gl.amount) : "-"}
                  </TableCell>
                </TableRow>
              ))}
              {previewGlLines.length > 0 && (
                <TableRow className="bg-slate-50 dark:bg-slate-900 font-bold border-t-2">
                  <TableCell colSpan={4} className="text-right">
                    รวมยอดลงบัญชี
                  </TableCell>
                  <TableCell className="text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(glTotalDebit)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-rose-700 dark:text-rose-400">
                    {formatCurrency(glTotalCredit)}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
