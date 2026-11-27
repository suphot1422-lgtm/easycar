"use client"

import React from "react"
import { ShoppingCart, Plus, Search, Trash2, FileText } from "lucide-react"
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
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  OrderLineItem,
  OrderDeliveryRow,
  VatFlag,
  formatPriceInput,
} from "./types"

interface CalculatedTotals {
  totalOrderQty1: number
  totalOrderQty2: number
  totalProdQty1: number
  totalProdQty2: number
  discountTotal: number
  beforeVat: number
  vat: number
  grandTotal: number
}

interface Arm110ItemsCardProps {
  isReadOnly: boolean
  formItems: OrderLineItem[]
  displayedFormItems: OrderLineItem[]
  itemSearchText: string
  setItemSearchText: (v: string) => void
  formFrameNo?: string
  setFormFrameNo?: (v: string) => void
  onFrameNoBlur?: (lineId?: string, rawCode?: string) => void
  onOpenFrameLookup?: (lineId?: string) => void
  formModelCode?: string
  setFormModelCode?: (v: string) => void
  clearFieldError?: (k: string) => void
  formExchangeRate: number
  formVatFlag: VatFlag
  vatRate: number
  calculatedTotals: CalculatedTotals
  deliveries: OrderDeliveryRow[]
  errorFields: Set<string>
  onAddLineItem: () => void
  onRemoveLineItem: (id: string) => void
  onUpdateItemLine: (id: string, field: keyof OrderLineItem, value: any, rawStr?: string) => void
  onNormalizeLine: (id: string) => void
  onProductCodeBlur: (id: string, code: string) => void
  onColorCodeBlur: (id: string, code: string) => void
  onLineWarehouseBlur: (id: string, code: string) => void
  onOpenProductLookup: (id: string) => void
  onOpenColorLookup: (id: string) => void
  onOpenLineWarehouseLookup: (id: string) => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Arm110ItemsCard(props: Arm110ItemsCardProps) {
  const {
    isReadOnly,
    formItems,
    displayedFormItems,
    itemSearchText,
    setItemSearchText,
    formFrameNo = "",
    setFormFrameNo,
    onFrameNoBlur,
    onOpenFrameLookup,
    formModelCode = "",
    setFormModelCode,
    clearFieldError,
    formExchangeRate,
    formVatFlag,
    vatRate,
    calculatedTotals,
    deliveries,
    errorFields,
    onAddLineItem,
    onRemoveLineItem,
    onUpdateItemLine,
    onNormalizeLine,
    onProductCodeBlur,
    onColorCodeBlur,
    onLineWarehouseBlur,
    onOpenProductLookup,
    onOpenColorLookup,
    onOpenLineWarehouseLookup,
  } = props

  return (
    <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-2">
      <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
        <div className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-blue-600" />
            <span className="font-bold text-slate-800 dark:text-slate-200">
              2. รายการสินค้าในใบสั่งขาย
            </span>
            <Badge variant="outline" className="font-mono text-xs">
              {formItems.length} รายการ
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 dark:text-slate-400">ค้นหาในตาราง:</span>
              <Input
                value={itemSearchText}
                onChange={(e) => setItemSearchText(e.target.value)}
                maxLength={30}
                className="h-7 text-xs w-44 bg-white dark:bg-slate-900 border-slate-300"
              />
            </div>
            {!isReadOnly && (
              <Button
                type="button"
                size="sm"
                onClick={onAddLineItem}
                className="h-7 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มรายการสินค้า
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-auto min-h-0">
          <Table className="text-xs border-collapse">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700 text-[11px]">
                <TableHead rowSpan={2} className="w-8 h-auto px-1 py-1 text-center align-middle font-semibold">ลำดับ</TableHead>
                <TableHead rowSpan={2} className="w-24 h-auto px-1.5 py-1 align-middle font-semibold border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                <TableHead rowSpan={2} className="min-w-[155px] h-auto px-1.5 py-1 align-middle font-semibold border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า</TableHead>
                <TableHead rowSpan={2} className="w-16 h-auto px-1 py-1 text-center align-middle font-semibold border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                <TableHead rowSpan={2} className="w-36 h-auto px-1.5 py-1 align-middle font-semibold border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                <TableHead rowSpan={2} className="w-24 h-auto px-1.5 py-1 align-middle font-semibold border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                <TableHead colSpan={2} className="h-auto px-1 py-0.5 text-center font-semibold border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                <TableHead colSpan={2} className="h-auto px-1 py-0.5 text-center font-semibold border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                <TableHead rowSpan={2} className="w-14 h-auto px-1 py-1 text-right align-middle font-semibold border-l border-slate-200 dark:border-slate-700">ส่วนลด (%)</TableHead>
                <TableHead rowSpan={2} className="w-24 h-auto px-1.5 py-1 text-right align-middle font-semibold border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                <TableHead rowSpan={2} className="w-28 h-auto px-1.5 py-1 align-middle font-semibold border-l border-slate-200 dark:border-slate-700">คำอธิบายรายการ</TableHead>
                <TableHead rowSpan={2} className="w-[72px] h-auto px-1 py-1 text-center align-middle font-semibold border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                {!isReadOnly && <TableHead rowSpan={2} className="w-8 h-auto px-1 py-1 text-center align-middle font-semibold border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>}
              </TableRow>
              <TableRow className="hover:bg-transparent text-[11px]">
                <TableHead className="w-13 h-auto px-1 py-0.5 text-center font-semibold border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                <TableHead className="w-13 h-auto px-1 py-0.5 text-center font-semibold border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                <TableHead className="w-26 h-auto px-1 py-0.5 text-center font-semibold border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                <TableHead className="w-22 h-auto px-1 py-0.5 text-center font-semibold border-l border-slate-200 dark:border-slate-700">#2</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayedFormItems.map((item) => {
                const isRowLocked = Boolean(isReadOnly || item.is_locked)
                const hasUnit2 = Number(item.cvt_qty) > 1 && Boolean(item.unit2)
                const prdErr = errorFields.has(`line_prd_${item.id}`)
                const colErr = errorFields.has(`line_col_${item.id}`)
                const whsErr = errorFields.has(`line_whs_${item.id}`)
                const qtyErr = errorFields.has(`line_qty_${item.id}`)
                const priceErr = errorFields.has(`line_price_${item.id}`)
                const rate = Number(formExchangeRate) > 0 ? Number(formExchangeRate) : 1.0
                const gross =
                  (Number(item.order_qty) || 0) * (Number(item.unit_price) || 0) +
                  (Number(item.qty2) || 0) * (Number(item.price2) || 0)
                const extraProd =
                  (Number(item.prod_qty1) || 0) * (Number(item.unit_price) || 0) +
                  (Number(item.prod_qty2) || 0) * (Number(item.price2) || 0)
                const lineTotal = (gross * (1 - (Number(item.discount_pct) || 0) / 100) + extraProd) * rate
                const prodLabel =
                  hasUnit2 && Number(item.prod_qty2) > 0
                    ? `${item.prod_qty1 || 0}/${item.prod_qty2 || 0}`
                    : `${item.prod_qty1 || 0}`

                return (
                  <TableRow
                    key={item.id}
                    className={cn(
                      "h-8 border-b border-border/50 divide-x divide-slate-200/70 dark:divide-slate-700/70",
                      isRowLocked && "bg-red-50/20 dark:bg-red-950/10"
                    )}
                  >
                    <TableCell className="p-0.5 text-center font-mono text-muted-foreground">
                      {item.seq_no}
                    </TableCell>

                    <TableCell className="p-0.5">
                      <div className="relative flex items-center">
                        <Input
                          maxLength={20}
                          disabled={isRowLocked}
                          value={item.product_code}
                          onChange={(e) =>
                            onUpdateItemLine(item.id, "product_code", e.target.value.toUpperCase())
                          }
                          onBlur={(e) => onProductCodeBlur(item.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "F2" || e.key === "F4") {
                              e.preventDefault()
                              onOpenProductLookup(item.id)
                            }
                          }}
                          className={cn(
                            "h-7 text-xs font-mono font-bold uppercase px-1.5 pr-5 bg-white dark:bg-slate-800 disabled:opacity-100",
                            isRowLocked &&
                              "text-red-700 dark:text-red-400 font-bold bg-red-50/40 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                            prdErr && ERR_CLS
                          )}
                        />
                        {!isRowLocked && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onOpenProductLookup(item.id)}
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                            title="ค้นหาสินค้า (F2)"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="p-0.5">
                      <div className="flex items-center gap-0.5">
                        <Input
                          disabled
                          value={item.product_name}
                          className="h-7 flex-1 min-w-0 px-1.5 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                        {(item.unit1 || item.unit2) && (
                          <span className="shrink-0 px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {item.unit1 || "-"}
                            {hasUnit2 ? ` / ${item.unit2} (1:${item.cvt_qty})` : ""}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="p-0.5">
                      <div className="relative flex items-center" title={item.color_name || undefined}>
                        <Input
                          maxLength={4}
                          disabled={isRowLocked}
                          value={item.color_code}
                          onChange={(e) =>
                            onUpdateItemLine(item.id, "color_code", e.target.value.toUpperCase())
                          }
                          onBlur={(e) => onColorCodeBlur(item.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "F2" || e.key === "F4") {
                              e.preventDefault()
                              onOpenColorLookup(item.id)
                            }
                          }}
                          className={cn(
                            "h-7 text-xs font-mono text-center uppercase px-1 pr-4 bg-white dark:bg-slate-800 disabled:opacity-100",
                            isRowLocked &&
                              "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]",
                            colErr && ERR_CLS
                          )}
                        />
                        {!isRowLocked && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onOpenColorLookup(item.id)}
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                            title="ค้นหารหัสสี (F2)"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="p-0.5">
                      <div className="relative flex items-center">
                        <Input
                          maxLength={20}
                          disabled={isRowLocked}
                          value={item.chassis_no || ""}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase()
                            clearFieldError?.("frame_no")
                            onUpdateItemLine(item.id, "chassis_no", val)
                            if (item.seq_no === 1) setFormFrameNo?.(val)
                          }}
                          onBlur={() => onFrameNoBlur?.(item.id, item.chassis_no || "")}
                          onKeyDown={(e) => {
                            if ((e.key === "F2" || e.key === "F4") && !isRowLocked) {
                              e.preventDefault()
                              onOpenFrameLookup?.(item.id)
                            }
                          }}
                          className={cn(
                            "h-7 text-xs font-mono uppercase px-1.5 pr-5 bg-white dark:bg-slate-800 disabled:opacity-100",
                            isRowLocked &&
                              "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]",
                            errorFields.has("frame_no") && ERR_CLS
                          )}
                        />
                        {!isRowLocked && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onOpenFrameLookup?.(item.id)}
                            className="absolute right-1 text-slate-400 hover:text-blue-600"
                            title="ค้นหาคัสซี / เลขตัวถัง (F2)"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="p-0.5">
                      <Input
                        maxLength={20}
                        disabled={isRowLocked}
                        value={item.engine_no || ""}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase()
                          onUpdateItemLine(item.id, "engine_no", val)
                          if (item.seq_no === 1) setFormModelCode?.(val)
                        }}
                        className={cn(
                          "h-7 text-xs font-mono uppercase px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100",
                          isRowLocked &&
                            "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        )}
                      />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        disabled={isRowLocked}
                        value={item.order_qty}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          onUpdateItemLine(item.id, "order_qty", Math.max(0, parseInt(e.target.value) || 0))
                        }
                        onBlur={() => onNormalizeLine(item.id)}
                        className={cn(
                          "h-7 text-xs font-mono font-bold text-right px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                          isRowLocked && "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                          qtyErr && ERR_CLS
                        )}
                      />
                    </TableCell>

                    <TableCell className="p-0.5">
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        disabled={isRowLocked || !hasUnit2}
                        value={item.qty2}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          onUpdateItemLine(item.id, "qty2", Math.max(0, parseInt(e.target.value) || 0))
                        }
                        onBlur={() => onNormalizeLine(item.id)}
                        className={cn(
                          "h-7 text-xs font-mono text-right px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                          (isRowLocked || !hasUnit2) &&
                            "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        )}
                      />
                    </TableCell>

                    <TableCell className="p-0.5">
                      <Input
                        type="text"
                        disabled={isRowLocked}
                        value={item.unit_price_str ?? formatPriceInput(item.unit_price)}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const raw = e.target.value
                          const num = parseFloat(raw.replace(/,/g, "")) || 0
                          onUpdateItemLine(item.id, "unit_price", num, raw)
                        }}
                        onBlur={() => onNormalizeLine(item.id)}
                        className={cn(
                          "h-7 text-xs font-mono font-bold text-right px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100",
                          isRowLocked && "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                          priceErr && ERR_CLS
                        )}
                      />
                    </TableCell>

                    <TableCell className="p-0.5">
                      <Input
                        type="text"
                        disabled={isRowLocked || !hasUnit2}
                        value={item.price2_str ?? formatPriceInput(item.price2)}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const raw = e.target.value
                          const num = parseFloat(raw.replace(/,/g, "")) || 0
                          onUpdateItemLine(item.id, "price2", num, raw)
                        }}
                        onBlur={() => onNormalizeLine(item.id)}
                        className={cn(
                          "h-7 text-xs font-mono text-right px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100",
                          (isRowLocked || !hasUnit2) &&
                            "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                          priceErr && hasUnit2 && ERR_CLS
                        )}
                      />
                    </TableCell>

                    <TableCell className="p-0.5">
                      <Input
                        type="number"
                        min="0"
                        max="99.9"
                        step="0.1"
                        disabled={isRowLocked}
                        value={item.discount_pct}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          onUpdateItemLine(item.id, "discount_pct", parseFloat(e.target.value) || 0)
                        }
                        className={cn(
                          "h-7 text-xs font-mono text-right px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                          isRowLocked &&
                            "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        )}
                      />
                    </TableCell>

                    <TableCell
                      className={cn(
                        "text-right font-mono font-bold px-1.5 py-0.5 whitespace-nowrap",
                        isRowLocked ? "text-red-700 dark:text-red-400" : "text-slate-900 dark:text-slate-100"
                      )}
                    >
                      {formatCurrency(lineTotal)}
                    </TableCell>

                    <TableCell className="p-0.5">
                      <Input
                        maxLength={25}
                        disabled={isRowLocked}
                        value={item.note}
                        onChange={(e) => onUpdateItemLine(item.id, "note", e.target.value)}
                        className={cn(
                          "h-7 text-xs px-1.5 bg-white dark:bg-slate-800 disabled:opacity-100",
                          isRowLocked &&
                            "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        )}
                      />
                    </TableCell>

                    <TableCell className="p-0.5 text-center">
                      {isRowLocked ? (
                        item.status === "I" || item.status === "C" ? (
                          <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ยกเลิก
                          </span>
                        ) : (
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ปกติ
                          </span>
                        )
                      ) : (
                        <select
                          value={item.status || "A"}
                          onChange={(e) => onUpdateItemLine(item.id, "status", e.target.value)}
                          className={cn(
                            "h-7 text-[11px] font-semibold rounded-full border px-1.5 w-full",
                            item.status === "I"
                              ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                              : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                          )}
                        >
                          <option value="A">ปกติ</option>
                          <option value="I">ยกเลิก</option>
                        </select>
                      )}
                    </TableCell>

                    {!isReadOnly && (
                      <TableCell className="text-center p-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isRowLocked}
                          onClick={() => onRemoveLineItem(item.id)}
                          title={isRowLocked ? "รายการที่ส่งของแล้วไม่สามารถลบได้" : "ลบรายการสินค้า"}
                          className="h-6 w-6 p-0 text-red-600 hover:bg-red-50 disabled:opacity-30"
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

        {deliveries.length > 0 && (
          <div className="shrink-0 border-t border-slate-200 dark:border-slate-700 bg-amber-50/40 dark:bg-amber-950/20 px-4 py-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" /> ประวัติการส่งของ/ออกใบกำกับ ({deliveries.length} รายการ):
              </span>
              {deliveries.slice(0, 5).map((d, i) => (
                <span key={i} className="font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-slate-700 dark:text-slate-200">
                  เลขที่ {String(d.delivery_no).padStart(6, "0")} ({d.delivery_date_formatted}) · {d.product_code} จำนวน {d.shipped_qty}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-4 py-2">
          <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                  ( {thaiBahtText(calculatedTotals.grandTotal)} )
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 w-full xl:w-auto text-xs">
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                <span className="text-[10px] text-slate-500">รวมจำนวนสั่ง (#1 / #2)</span>
                <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                  {calculatedTotals.totalOrderQty1} / {calculatedTotals.totalOrderQty2}
                </span>
              </div>
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                <span className="text-[10px] text-slate-500">รวมเงินก่อนภาษี</span>
                <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                  {formatCurrency(calculatedTotals.beforeVat)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                <span className="text-[10px] text-slate-500">ส่วนลด</span>
                <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                  {formatCurrency(calculatedTotals.discountTotal)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                <span className="text-[10px] text-slate-500">
                  ภาษีมูลค่าเพิ่ม ({formVatFlag === "N" ? "0%" : formVatFlag === "I" ? `รวม ${vatRate}%` : `แยก ${vatRate}%`})
                </span>
                <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                  {formatCurrency(calculatedTotals.vat)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                  {formatCurrency(calculatedTotals.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
