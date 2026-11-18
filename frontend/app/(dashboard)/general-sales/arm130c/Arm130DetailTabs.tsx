"use client"

import React from "react"
import { Trash2, Package, FileText, BookOpen, Layers } from "lucide-react"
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
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import {
  DeliveryLineItem,
  ERROR_INPUT_CLS,
  GlJournalLine,
  LOCKED_INPUT_CLS,
  TaxRegisterInfo,
} from "./types"

export type Arm130TabKey = "ITEMS" | "PACKING" | "MARKS" | "GL_TAX"

interface Arm130DetailTabsProps {
  activeTab: Arm130TabKey
  onTabChange: (t: Arm130TabKey) => void
  isReadOnly: boolean
  items: DeliveryLineItem[]
  warehouses?: { code: string; name: string }[]
  onUpdateItem: <K extends keyof DeliveryLineItem>(index: number, key: K, val: DeliveryLineItem[K]) => void
  onNormalizeQtyBlur?: (index: number) => void
  onWarehouseBlur?: (index: number, whs: string) => void
  onRemoveItem: (index: number) => void
  onOpenLineWarehouseLookup: (index: number) => void
  onOpenLineSerialLookup?: (index: number) => void
  shippingMarks: string[]
  onUpdateShippingMark: (idx: number, val: string) => void
  glEntries: GlJournalLine[]
  taxRecord: TaxRegisterInfo | null
  subtotal: number
  vatAmount: number
  netTotal: number
  vatStatus: "Y" | "N"
  vatType: "1" | "2"
  exchangeRate: number
  hasItemsError: boolean
}

export function Arm130DetailTabs({
  activeTab,
  onTabChange,
  isReadOnly,
  items,
  warehouses = [],
  onUpdateItem,
  onNormalizeQtyBlur,
  onWarehouseBlur,
  onRemoveItem,
  onOpenLineWarehouseLookup,
  onOpenLineSerialLookup,
  shippingMarks,
  onUpdateShippingMark,
  glEntries,
  taxRecord,
  subtotal,
  vatAmount,
  netTotal,
  vatStatus,
  vatType,
  exchangeRate,
  hasItemsError,
}: Arm130DetailTabsProps) {
  const filledMarksCount = shippingMarks.slice(0, 9).filter((m) => m.trim().length > 0).length
  const packedCount = items.filter(
    (i) => i.carton_from > 0 || i.carton_to > 0 || i.net_weight > 0 || i.gross_weight > 0
  ).length

  const previewGlLines: GlJournalLine[] =
    glEntries.length > 0
      ? glEntries
      : items.length > 0
      ? [
          {
            seq_no: 1,
            account_code: "050100",
            account_name: "ลูกหนี้การค้า",
            dr_cr: "D",
            amount: netTotal,
            narration: "ตั้งลูกหนี้ตามใบส่งสินค้า",
          },
          {
            seq_no: 2,
            account_code: "810100",
            account_name: "รายได้จากการขายสินค้า",
            dr_cr: "C",
            amount: subtotal,
            narration: "รับรู้รายได้จากการขาย",
          },
          ...(vatStatus === "Y" && vatAmount > 0
            ? [
                {
                  seq_no: 3,
                  account_code: vatType === "2" ? "592000" : "542000",
                  account_name:
                    vatType === "2"
                      ? "ภาษีขายที่ยังไม่ครบกำหนด"
                      : "ภาษีมูลค่าเพิ่ม — ภาษีขาย",
                  dr_cr: "C",
                  amount: vatAmount,
                  narration: "บันทึกภาษีขายประจำงวด",
                },
              ]
            : []),
        ]
      : []

  return (
    <div
      className={cn(
        "rounded-md border bg-card shadow-xs overflow-hidden",
        hasItemsError && "border-rose-400 ring-1 ring-rose-300"
      )}
    >
      {/* แถบเลือกหน้าย่อยครบตามโครงสร้างหน้าจอต้นฉบับ */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-900 border-b">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onTabChange("ITEMS")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            )}
          >
            <Layers className="w-3.5 h-3.5" />
            1. รายการสินค้าตัดส่งจากใบสั่งขาย ({items.length})
          </button>

          <button
            type="button"
            onClick={() => onTabChange("PACKING")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "PACKING"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            )}
          >
            <Package className="w-3.5 h-3.5" />
            2. บรรจุหีบห่อและน้ำหนัก ({packedCount})
          </button>

          <button
            type="button"
            onClick={() => onTabChange("MARKS")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "MARKS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            3. เครื่องหมายหีบห่อ 9 บรรทัด ({filledMarksCount}/9)
          </button>

          <button
            type="button"
            onClick={() => onTabChange("GL_TAX")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "GL_TAX"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            4. การลงบัญชีแยกประเภทและภาษีขาย ({previewGlLines.length})
          </button>
        </div>
      </div>

      {/* แท็บที่ 1: รายการสินค้าตัดส่งจากใบสั่งขาย */}
      {activeTab === "ITEMS" && (
        <div className="overflow-x-auto">
          <Table className="text-xs">
            <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
              <TableRow className="h-8">
                <TableHead className="w-10 text-center font-semibold">ลำดับ</TableHead>
                <TableHead className="w-24 text-center font-semibold">ใบสั่งขาย</TableHead>
                <TableHead className="min-w-[200px] font-semibold">รหัสสินค้า / ชื่อสินค้า / ซีเรียล</TableHead>
                <TableHead className="w-20 text-center font-semibold">คลังจ่าย</TableHead>
                <TableHead className="w-24 text-right font-semibold">ค้างส่งก่อนตัด</TableHead>
                <TableHead className="w-24 text-right font-semibold">จำนวนส่ง #1</TableHead>
                <TableHead className="w-24 text-right font-semibold">จำนวนส่ง #2</TableHead>
                <TableHead className="w-20 text-right font-semibold">คงเหลือค้างส่ง</TableHead>
                <TableHead className="w-28 text-right font-semibold">ราคาต่อหน่วย</TableHead>
                <TableHead className="w-16 text-right font-semibold">ส่วนลด%</TableHead>
                <TableHead className="w-44 font-semibold">หมายเหตุรายการ 1 / 2</TableHead>
                <TableHead className="w-28 text-right font-semibold">จำนวนเงิน</TableHead>
                {!isReadOnly && <TableHead className="w-12 text-center font-semibold">ลบ</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isReadOnly ? 12 : 13}
                    className="text-center py-10 text-muted-foreground"
                  >
                    ยังไม่มีรายการสินค้า กรุณากดปุ่ม &ldquo;ดึงใบคำสั่งซื้อค้างส่ง (F4)&rdquo; ด้านบนเพื่อเลือกรายการตัดส่ง
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it, idx) => {
                  const hasDualUnit = (it.conv_factor || 0) > 1 || Boolean(it.unit2_name)
                  const cvt = it.conv_factor > 1 ? it.conv_factor : 1
                  const maxBase = it.conv_factor > 1 ? it.max_qty * cvt + (it.max_qty2 || 0) : it.max_qty
                  const shipBase = it.conv_factor > 1 ? (it.shipped_qty || 0) * cvt + (it.shipped_qty2 || 0) : (it.shipped_qty || 0)
                  const stkBase = it.conv_factor > 1 ? (it.stock_qty1 || 0) * cvt + (it.stock_qty2 || 0) : (it.stock_qty1 || 0)
                  const remBase = Math.max(0, maxBase - shipBase)
                  const remAfter1 = it.conv_factor > 1 ? Math.floor(remBase / cvt) : remBase
                  const remAfter2 = it.conv_factor > 1 ? remBase % cvt : Math.max(0, (it.max_qty2 || 0) - (it.shipped_qty2 || 0))
                  const lineNet =
                    Math.round(
                      ((it.shipped_qty || 0) * (it.unit_price || 0) +
                        (it.shipped_qty2 || 0) * (it.unit_price2 || 0)) *
                        (1 - (it.discount_pct || 0) / 100) *
                        (exchangeRate || 1) *
                        100
                    ) / 100
                  const zeroQty = !isReadOnly && (it.shipped_qty || 0) <= 0 && (it.shipped_qty2 || 0) <= 0
                  const overBackorder = !isReadOnly && maxBase > 0 && shipBase > maxBase
                  const overStock = !isReadOnly && it.stock_flag === "Y" && shipBase > stkBase
                  const invalidWarehouse = !isReadOnly && (!it.warehouse.trim() || (warehouses.length > 0 && !warehouses.some((w) => w.code === it.warehouse.trim())))
                  const qtyInvalid = zeroQty || overBackorder || overStock

                  return (
                    <TableRow key={it.id} className="align-top">
                      <TableCell className="text-center font-mono pt-2">{idx + 1}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 pt-2">
                        {it.order_no ? `${formatDocNo(it.order_no)}/${it.seq_no}` : "-"}
                      </TableCell>
                      <TableCell className="py-1.5">
                        <div className="font-semibold text-red-700 dark:text-red-400">
                          <span className="font-mono mr-1.5">{it.product_code}</span>
                          <span className="text-slate-800 dark:text-slate-100">{it.product_name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[11px] text-muted-foreground shrink-0">ตัวถัง/ซีเรียล:</span>
                          <Input
                            maxLength={20}
                            disabled={isReadOnly}
                            value={it.serial_no}
                            onChange={(e) => onUpdateItem(idx, "serial_no", e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.key === "F2" || e.key === "F4") && !isReadOnly && onOpenLineSerialLookup) {
                                e.preventDefault()
                                onOpenLineSerialLookup(idx)
                              }
                            }}
                            className={cn("h-6 text-[11px] font-mono", isReadOnly && LOCKED_INPUT_CLS)}
                          />
                          {!isReadOnly && onOpenLineSerialLookup && (
                            <button
                              type="button"
                              onClick={() => onOpenLineSerialLookup(idx)}
                              className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0"
                            >
                              F2
                            </button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          maxLength={3}
                          disabled={isReadOnly}
                          value={it.warehouse}
                          onChange={(e) => onUpdateItem(idx, "warehouse", e.target.value.toUpperCase())}
                          onBlur={(e) => onWarehouseBlur?.(idx, e.target.value.trim().toUpperCase())}
                          onKeyDown={(e) => {
                            if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                              e.preventDefault()
                              onOpenLineWarehouseLookup(idx)
                            }
                          }}
                          className={cn(
                            "h-7 text-center text-xs font-mono font-bold uppercase",
                            isReadOnly && LOCKED_INPUT_CLS,
                            invalidWarehouse && ERROR_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono pt-2 text-red-700 dark:text-red-400 font-bold">
                        {it.max_qty.toLocaleString()} {it.unit1_name || "ชิ้น"}
                        {hasDualUnit && (it.max_qty2 || 0) > 0 && (
                          <div className="text-[10px]">
                            + {it.max_qty2.toLocaleString()} {it.unit2_name || ""}
                          </div>
                        )}
                        {it.stock_flag === "Y" && (
                          <div className={cn("text-[10px] font-normal", overStock ? "text-rose-600 font-bold" : "text-slate-500")}>
                            คงคลัง: {it.stock_qty1.toLocaleString()}
                            {hasDualUnit && (it.stock_qty2 || 0) > 0 ? ` / ${it.stock_qty2.toLocaleString()}` : ""}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          disabled={isReadOnly}
                          value={it.shipped_qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "shipped_qty", Number(e.target.value) || 0)}
                          onBlur={() => onNormalizeQtyBlur?.(idx)}
                          className={cn(
                            "h-7 text-right text-xs font-mono font-bold",
                            isReadOnly && LOCKED_INPUT_CLS,
                            qtyInvalid && ERROR_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          disabled={isReadOnly || !hasDualUnit}
                          value={it.shipped_qty2}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "shipped_qty2", Number(e.target.value) || 0)}
                          onBlur={() => onNormalizeQtyBlur?.(idx)}
                          className={cn(
                            "h-7 text-right text-xs font-mono",
                            (isReadOnly || !hasDualUnit) && LOCKED_INPUT_CLS,
                            qtyInvalid && hasDualUnit && ERROR_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400 pt-2">
                        {remAfter1.toLocaleString()}
                        {hasDualUnit && remAfter2 > 0 ? ` / ${remAfter2.toLocaleString()}` : ""}
                      </TableCell>
                      <TableCell className="py-1.5 space-y-1">
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={isReadOnly}
                          value={it.unit_price}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "unit_price", Number(e.target.value) || 0)}
                          className={cn(
                            "h-7 text-right text-xs font-mono",
                            isReadOnly && LOCKED_INPUT_CLS
                          )}
                        />
                        {hasDualUnit && (
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            disabled={isReadOnly}
                            value={it.unit_price2}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => onUpdateItem(idx, "unit_price2", Number(e.target.value) || 0)}
                            className={cn(
                              "h-6 text-right text-[11px] font-mono",
                              isReadOnly && LOCKED_INPUT_CLS
                            )}
                          />
                        )}
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="number"
                          min={0}
                          max={99.9}
                          step="0.1"
                          disabled={isReadOnly}
                          value={it.discount_pct}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "discount_pct", Number(e.target.value) || 0)}
                          className={cn(
                            "h-7 text-right text-xs font-mono",
                            isReadOnly && LOCKED_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="py-1.5 space-y-1">
                        <Input
                          maxLength={30}
                          disabled={isReadOnly}
                          value={it.line_remark1}
                          onChange={(e) => onUpdateItem(idx, "line_remark1", e.target.value)}
                          className={cn("h-6 text-[11px]", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                        <Input
                          maxLength={30}
                          disabled={isReadOnly}
                          value={it.line_remark2}
                          onChange={(e) => onUpdateItem(idx, "line_remark2", e.target.value)}
                          className={cn("h-6 text-[11px]", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400 pt-2">
                        {formatCurrency(lineNet)}
                      </TableCell>
                      {!isReadOnly && (
                        <TableCell className="text-center pt-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onRemoveItem(idx)}
                            className="h-7 w-7 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* แท็บที่ 2: ข้อมูลบรรจุหีบห่อและน้ำหนัก */}
      {activeTab === "PACKING" && (
        <div className="overflow-x-auto">
          <Table className="text-xs">
            <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
              <TableRow className="h-8">
                <TableHead className="w-12 text-center font-semibold">ลำดับ</TableHead>
                <TableHead className="font-semibold">รหัสสินค้า / ชื่อสินค้า</TableHead>
                <TableHead className="w-24 text-right font-semibold">จำนวนส่งรวม</TableHead>
                <TableHead className="w-24 text-right font-semibold">กล่องที่เริ่ม</TableHead>
                <TableHead className="w-24 text-right font-semibold">ถึงกล่องที่</TableHead>
                <TableHead className="w-24 text-right font-semibold">จำนวนกล่อง</TableHead>
                <TableHead className="w-24 text-right font-semibold">ชิ้นต่อกล่อง</TableHead>
                <TableHead className="w-28 text-right font-semibold">น้ำหนักสุทธิ (กก.)</TableHead>
                <TableHead className="w-28 text-right font-semibold">น้ำหนักรวม (กก.)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    ยังไม่มีรายการสินค้าสำหรับระบุข้อมูลการบรรจุหีบห่อ
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it, idx) => {
                  const invalidCarton =
                    !isReadOnly && (it.carton_from > 0 || it.carton_to > 0) && it.carton_to < it.carton_from
                  const cartonCount =
                    it.carton_from > 0 && it.carton_to >= it.carton_from
                      ? it.carton_to - it.carton_from + 1
                      : 0
                  return (
                    <TableRow key={it.id}>
                      <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                      <TableCell>
                        <span className="font-mono font-bold text-red-700 dark:text-red-400 mr-1.5">
                          {it.product_code}
                        </span>
                        <span>{it.product_name}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400">
                        {it.shipped_qty.toLocaleString()} {it.unit1_name || "ชิ้น"}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={9999}
                          disabled={isReadOnly}
                          value={it.carton_from}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "carton_from", parseInt(e.target.value, 10) || 0)}
                          className={cn("h-7 text-right text-xs font-mono", isReadOnly && LOCKED_INPUT_CLS, invalidCarton && ERROR_INPUT_CLS)}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={9999}
                          disabled={isReadOnly}
                          value={it.carton_to}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "carton_to", parseInt(e.target.value, 10) || 0)}
                          className={cn("h-7 text-right text-xs font-mono", isReadOnly && LOCKED_INPUT_CLS, invalidCarton && ERROR_INPUT_CLS)}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400">
                        {cartonCount}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={999}
                          disabled={isReadOnly}
                          value={it.package_qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "package_qty", parseInt(e.target.value, 10) || 0)}
                          className={cn("h-7 text-right text-xs font-mono", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={999.99}
                          step="0.01"
                          disabled={isReadOnly}
                          value={it.net_weight}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "net_weight", Number(e.target.value) || 0)}
                          className={cn("h-7 text-right text-xs font-mono", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={999.99}
                          step="0.01"
                          disabled={isReadOnly}
                          value={it.gross_weight}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => onUpdateItem(idx, "gross_weight", Number(e.target.value) || 0)}
                          className={cn("h-7 text-right text-xs font-mono", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* แท็บที่ 3: รายละเอียดเพิ่มเติม / เครื่องหมายหีบห่อ 9 บรรทัด */}
      {activeTab === "MARKS" && (
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {shippingMarks.slice(0, 9).map((val, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-28 text-right font-medium text-muted-foreground shrink-0">
                บรรทัดที่ {idx + 1}
              </span>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={val}
                onChange={(e) => onUpdateShippingMark(idx, e.target.value)}
                className={cn("h-7 text-xs", isReadOnly && LOCKED_INPUT_CLS)}
              />
            </div>
          ))}
        </div>
      )}

      {/* แท็บที่ 4: การลงบัญชีแยกประเภทและทะเบียนภาษีขาย */}
      {activeTab === "GL_TAX" && (
        <div className="p-3 space-y-3 text-xs">
          {taxRecord && (
            <div className="flex flex-wrap items-center gap-4 rounded border bg-slate-50 dark:bg-slate-900 px-3 py-2">
              <div>
                <span className="text-muted-foreground">รหัสทะเบียนภาษีขาย:</span>{" "}
                <span className="font-mono font-bold text-red-700 dark:text-red-400">
                  {taxRecord.tax_doc_code}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">เลขที่ใบสำคัญภาษีขาย:</span>{" "}
                <span className="font-mono font-bold text-red-700 dark:text-red-400">
                  {taxRecord.tax_doc_no}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">วันที่ภาษี:</span>{" "}
                <span className="font-mono">{taxRecord.tax_date_formatted}</span>
              </div>
              <div>
                <span className="text-muted-foreground">ฐานภาษี:</span>{" "}
                <span className="font-mono font-semibold">{formatCurrency(taxRecord.base_amount)}</span>
              </div>
              <div>
                <span className="text-muted-foreground">ภาษีขาย:</span>{" "}
                <span className="font-mono font-semibold">{formatCurrency(taxRecord.vat_amount)}</span>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  taxRecord.is_posted
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-emerald-300 bg-emerald-50 text-emerald-700"
                )}
              >
                {taxRecord.is_posted ? "ยื่นภาษีประจำงวดแล้ว" : "รอยื่นภาษีประจำงวด"}
              </Badge>
            </div>
          )}

          <div className="border rounded overflow-hidden">
            <Table className="text-xs">
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                <TableRow className="h-8">
                  <TableHead className="w-14 text-center font-semibold">ลำดับ</TableHead>
                  <TableHead className="w-28 font-semibold">รหัสบัญชี</TableHead>
                  <TableHead className="font-semibold">ชื่อบัญชีแยกประเภท</TableHead>
                  <TableHead className="font-semibold">คำอธิบายรายการ</TableHead>
                  <TableHead className="w-28 text-right font-semibold">เดบิต</TableHead>
                  <TableHead className="w-28 text-right font-semibold">เครดิต</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {previewGlLines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                      ยังไม่มีรายการลงบัญชีแยกประเภท
                    </TableCell>
                  </TableRow>
                ) : (
                  previewGlLines.map((gl) => (
                    <TableRow key={gl.seq_no}>
                      <TableCell className="text-center font-mono">{gl.seq_no}</TableCell>
                      <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                        {gl.account_code}
                      </TableCell>
                      <TableCell className="font-medium">{gl.account_name}</TableCell>
                      <TableCell className="text-muted-foreground">{gl.narration}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {gl.dr_cr === "D" ? formatCurrency(gl.amount) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {gl.dr_cr === "C" ? formatCurrency(gl.amount) : "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
