"use client"

import React from "react"
import { Trash2, Package, PackageCheck, FileText, BookOpen, Layers, Search } from "lucide-react"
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
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { formatDecimal } from "@/lib/unit-conversion"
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
  onOpenLineColorLookup?: (index: number) => void
  onOpenLineSerialLookup?: (index: number) => void
  onOpenPendingSoModal?: () => void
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
  onOpenLineColorLookup,
  onOpenLineSerialLookup,
  onOpenPendingSoModal,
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
          ...(vatStatus !== "N" && vatAmount > 0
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
            onClick={() => onTabChange("GL_TAX")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              activeTab === "GL_TAX"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            2. การลงบัญชีแยกประเภทและภาษีขาย ({previewGlLines.length})
          </button>
        </div>
        {!isReadOnly && onOpenPendingSoModal && (
          <Button
            type="button"
            size="sm"
            onClick={onOpenPendingSoModal}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <PackageCheck className="w-3.5 h-3.5" />
            ดึงใบคำสั่งซื้อค้างส่ง (F4)
          </Button>
        )}
      </div>

      {/* แท็บที่ 1: รายการสินค้าตัดส่งจากใบสั่งขาย */}
      {activeTab === "ITEMS" && (
        <div className="w-full">
          <Table containerClassName="overflow-x-hidden" className="w-full table-fixed text-xs">
            <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
              <TableRow className="h-8">
                <TableHead className="w-[32px] px-1 text-center font-semibold">ลำดับ</TableHead>
                <TableHead className="w-[56px] px-1 text-center font-semibold">ใบสั่งขาย</TableHead>
                <TableHead className="w-[140px] px-1.5 font-semibold">รหัสสินค้า / ชื่อสินค้า</TableHead>
                <TableHead className="w-[58px] px-1 font-semibold">รหัสสี</TableHead>
                <TableHead className="w-[114px] px-1 font-semibold">คัสซี / เลขตัวถัง</TableHead>
                <TableHead className="w-[68px] px-1 font-semibold">เลขเครื่อง</TableHead>
                <TableHead className="w-[46px] px-1 text-center font-semibold">คลังจ่าย</TableHead>
                <TableHead className="w-[56px] px-1 text-right font-semibold leading-tight">ค้างส่งก่อนตัด #1</TableHead>
                <TableHead className="w-[54px] px-1 text-right font-semibold leading-tight">ค้างส่งก่อนตัด #2</TableHead>
                <TableHead className="w-[50px] px-1 text-right font-semibold leading-tight">จำนวนส่ง #1</TableHead>
                <TableHead className="w-[48px] px-1 text-right font-semibold leading-tight">จำนวนส่ง #2</TableHead>
                <TableHead className="w-[96px] px-1 text-right font-semibold leading-tight">ราคาต่อหน่วย</TableHead>
                <TableHead className="w-[44px] px-1 text-right font-semibold">ส่วนลด%</TableHead>
                <TableHead className="w-[96px] px-1.5 text-right font-semibold">จำนวนเงิน</TableHead>
                <TableHead className="px-1 font-semibold">หมายเหตุรายการ</TableHead>
                {!isReadOnly && <TableHead className="w-[28px] px-0.5 text-center font-semibold">ลบ</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isReadOnly ? 15 : 16}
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
                  const isSerialLocked = isReadOnly || Boolean(it.serial_locked)

                  return (
                    <TableRow key={it.id} className="align-middle">
                      <TableCell className="px-1 py-1.5 text-center font-mono">{idx + 1}</TableCell>
                      <TableCell className="px-1 py-1.5 text-center font-mono font-bold text-red-700 dark:text-red-400">
                        {it.order_no ? formatDocNo(it.order_no) : "-"}
                      </TableCell>
                      <TableCell className="px-1.5 py-1.5 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-semibold text-red-700 dark:text-red-400 shrink-0">
                            {it.product_code}
                          </span>
                          <span
                            className="truncate font-semibold text-slate-800 dark:text-slate-100 min-w-0 flex-1"
                            title={`${it.product_code} ${it.product_name}`}
                          >
                            {it.product_name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <div className="relative flex items-center">
                          <Input
                            maxLength={4}
                            disabled={isReadOnly}
                            value={it.color_code || ""}
                            onChange={(e) => onUpdateItem(idx, "color_code", e.target.value.toUpperCase())}
                            onKeyDown={(e) => {
                              if ((e.key === "F2" || e.key === "F4") && !isReadOnly && onOpenLineColorLookup) {
                                e.preventDefault()
                                onOpenLineColorLookup(idx)
                              }
                            }}
                            className={cn(
                              "h-7 w-full px-1 text-[11px] font-mono uppercase",
                              !isReadOnly && onOpenLineColorLookup && "pr-5",
                              isReadOnly && LOCKED_INPUT_CLS
                            )}
                          />
                          {!isReadOnly && onOpenLineColorLookup && (
                            <button
                              type="button"
                              onClick={() => onOpenLineColorLookup(idx)}
                              title="ค้นหารหัสสีสินค้า (F2)"
                              className="absolute right-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                            >
                              <Search className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <div className="relative flex items-center">
                          <Input
                            maxLength={20}
                            disabled={isSerialLocked}
                            value={it.serial_no}
                            onChange={(e) => onUpdateItem(idx, "serial_no", e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.key === "F2" || e.key === "F4") && !isSerialLocked && onOpenLineSerialLookup) {
                                e.preventDefault()
                                onOpenLineSerialLookup(idx)
                              }
                            }}
                            className={cn(
                              "h-7 w-full px-1.5 text-[11px] font-mono",
                              !isSerialLocked && onOpenLineSerialLookup && "pr-6",
                              isSerialLocked && LOCKED_INPUT_CLS
                            )}
                          />
                          {!isSerialLocked && onOpenLineSerialLookup && (
                            <button
                              type="button"
                              onClick={() => onOpenLineSerialLookup(idx)}
                              title="ค้นหาเลขตัวถัง/คัสซี (F2)"
                              className="absolute right-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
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
                          className={cn("h-7 w-full px-1.5 text-[11px] font-mono", LOCKED_INPUT_CLS)}
                        />
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <Input
                          maxLength={3}
                          disabled
                          value={it.warehouse}
                          title={it.warehouse}
                          className={cn(
                            "h-7 px-1 text-center text-xs font-mono font-bold uppercase",
                            LOCKED_INPUT_CLS,
                            invalidWarehouse && ERROR_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="px-1 py-1.5 text-right font-mono text-red-700 dark:text-red-400 font-bold whitespace-nowrap truncate" title={`${it.max_qty.toLocaleString()} ${it.unit1_name || ""}`}>
                        {it.max_qty.toLocaleString()} {it.unit1_name || ""}
                      </TableCell>
                      <TableCell className="px-1 py-1.5 text-right font-mono text-red-700 dark:text-red-400 font-bold whitespace-nowrap truncate" title={`${(it.max_qty2 || 0).toLocaleString()} ${it.unit2_name || ""}`}>
                        {(it.max_qty2 || 0).toLocaleString()} {hasDualUnit && it.unit2_name ? it.unit2_name : ""}
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <AS400AmountInput
                          decimals={0}
                          disabled={isReadOnly}
                          value={it.shipped_qty}
                          onChange={(v) => onUpdateItem(idx, "shipped_qty", Math.max(0, Math.round(v)))}
                          onBlur={() => onNormalizeQtyBlur?.(idx)}
                          className={cn(
                            "h-7 px-1.5 text-right text-xs font-mono font-bold",
                            isReadOnly && LOCKED_INPUT_CLS,
                            qtyInvalid && ERROR_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <AS400AmountInput
                          decimals={0}
                          disabled={isReadOnly || !hasDualUnit}
                          value={it.shipped_qty2}
                          onChange={(v) => onUpdateItem(idx, "shipped_qty2", Math.max(0, Math.round(v)))}
                          onBlur={() => onNormalizeQtyBlur?.(idx)}
                          className={cn(
                            "h-7 px-1.5 text-right text-xs font-mono",
                            (isReadOnly || !hasDualUnit) && LOCKED_INPUT_CLS,
                            qtyInvalid && hasDualUnit && ERROR_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <Input
                          disabled
                          value={hasDualUnit && it.unit_price2 > 0
                            ? `${formatCurrency(it.unit_price)} / ${formatDecimal(it.unit_price2, 3)}`
                            : formatCurrency(it.unit_price)}
                          title={hasDualUnit && it.unit_price2 > 0
                            ? `${formatCurrency(it.unit_price)} / ${formatDecimal(it.unit_price2, 3)}`
                            : formatCurrency(it.unit_price)}
                          className={cn(
                            "h-7 px-1.5 text-right text-xs font-mono",
                            LOCKED_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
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
                            "h-7 px-1.5 text-right text-xs font-mono",
                            isReadOnly && LOCKED_INPUT_CLS
                          )}
                        />
                      </TableCell>
                      <TableCell className="px-1.5 py-1.5 text-right font-mono font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                        {formatCurrency(lineNet)}
                      </TableCell>
                      <TableCell className="px-1 py-1.5">
                        <Input
                          maxLength={30}
                          disabled={isReadOnly}
                          value={it.line_remark1}
                          onChange={(e) => onUpdateItem(idx, "line_remark1", e.target.value)}
                          className={cn("h-7 px-1.5 text-[11px]", isReadOnly && LOCKED_INPUT_CLS)}
                        />
                      </TableCell>
                      {!isReadOnly && (
                        <TableCell className="px-0.5 py-1.5 text-center">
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
