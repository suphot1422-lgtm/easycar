"use client"

import React from "react"
import { Plus, RotateCcw, Search, Trash2, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn } from "@/lib/utils"
import {
  DCD_MOV_SOH,
  ERROR_INPUT_CLS,
  Icm110LineItem,
  LOCKED_INPUT_CLS,
  LookupOption,
} from "./types"

interface Icm110ItemsTableProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  docCode: string
  items: Icm110LineItem[]
  movements: LookupOption[]
  warehouses: LookupOption[]
  hasItemsError: boolean
  onAddLine: () => void
  onUpdateItem: (idx: number, patch: Partial<Icm110LineItem>) => void
  onRemoveOrToggleLine: (idx: number) => void
  onItemBlur: (idx: number) => void
  onWhsChange: (idx: number, field: "from_whs" | "to_whs", val: string) => void
  onQtyOrCostChange: (idx: number, field: "qty" | "qty2" | "unit_cost" | "total_amount", val: number) => void
  onNormalizeQtyBlur?: (idx: number) => void
  onOpenProductLookup: (idx: number) => void
  onOpenColorLookup: (idx: number) => void
  onOpenSerialLookup: (idx: number, target: "SER1" | "SER2") => void
}

export function Icm110ItemsTable(p: Icm110ItemsTableProps) {
  const validMovs = p.movements.filter((m) => Object.prototype.hasOwnProperty.call(DCD_MOV_SOH[p.docCode] || {}, m.code))
  const is222 = p.docCode === "222"
  const isTransferDoc = p.docCode === "221" || p.docCode === "222"

  return (
    <div
      className={cn(
        "rounded-md border bg-card shadow-xs flex-1 min-h-0 flex flex-col overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-700"
      )}
    >
      <div className="px-3.5 py-2 border-b bg-slate-50/80 dark:bg-slate-900/50 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800 dark:text-slate-100">2. รายการสินค้าในเอกสาร</span>
          <span className="text-[11px] text-muted-foreground">
            ({p.items.filter((i) => i.item_code.trim()).length} รายการ)
          </span>
        </div>
        {!p.isReadOnly && (
          <Button
            type="button"
            size="sm"
            onClick={p.onAddLine}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายการสินค้า</span>
          </Button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 border-b border-slate-300 dark:border-slate-700 shadow-xs">
            <TableRow className="hover:bg-transparent text-[11px]">
              <TableHead className="w-8 h-auto py-1 px-1 text-center font-bold">#</TableHead>
              <TableHead className="w-16 h-auto py-1 px-1 text-center font-bold border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
              <TableHead className="w-36 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                เคลื่อนไหว <span className="text-rose-500">*</span>
              </TableHead>
              <TableHead className="w-28 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">คลังต้นทาง</TableHead>
              <TableHead className="w-28 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">คลังปลายทาง</TableHead>
              <TableHead className="min-w-[200px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                รหัสสินค้า / รายละเอียด <span className="text-rose-500">*</span>
              </TableHead>
              <TableHead className="w-28 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">สี</TableHead>
              <TableHead className="min-w-[165px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                {is222 ? "เลขคัสซีต้นทาง *" : "เลขคัสซี / ตัวถัง"}
              </TableHead>
              {is222 && (
                <TableHead className="min-w-[165px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                  เลขคัสซีปลายทาง <span className="text-rose-500">*</span>
                </TableHead>
              )}
              <TableHead className="w-24 h-auto py-1 px-1 text-right font-bold border-l border-slate-200 dark:border-slate-700">
                จำนวน 1 <span className="text-rose-500">*</span>
              </TableHead>
              <TableHead className="w-20 h-auto py-1 px-1 text-right font-bold border-l border-slate-200 dark:border-slate-700">จำนวน 2</TableHead>
              <TableHead className="w-28 h-auto py-1 px-1.5 text-right font-bold border-l border-slate-200 dark:border-slate-700">ต้นทุน/หน่วย</TableHead>
              <TableHead className="w-32 h-auto py-1 px-1.5 text-right font-bold border-l border-slate-200 dark:border-slate-700">มูลค่ารวม</TableHead>
              {!p.isReadOnly && (
                <TableHead className="w-20 h-auto py-1 px-1 text-center font-bold border-l border-slate-200 dark:border-slate-700">จัดการ</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {p.items.map((ln, idx) => {
              const soh = DCD_MOV_SOH[p.docCode]?.[ln.movement_code] || "+"
              const isVoided = ln.status === "I"
              const lineLocked = p.isReadOnly || ln.orig_status === "I" || isVoided
              const lockMov = lineLocked || isTransferDoc
              const curMovName = validMovs.find((m) => m.code === ln.movement_code)?.name || ""

              const lockFwh =
                lineLocked ||
                p.docCode === "211" ||
                ((p.docCode === "213" || p.docCode === "214") && soh === "+")
              const lockTwh =
                lineLocked ||
                p.docCode === "212" ||
                ((p.docCode === "213" || p.docCode === "214") && soh === "-")
              const lockCost =
                lineLocked ||
                p.docCode === "212" ||
                p.docCode === "221" ||
                p.docCode === "222" ||
                (p.docCode === "213" && soh === "-")

              return (
                <TableRow
                  key={ln.id}
                  className={cn(
                    "align-top border-b border-border/50 divide-x divide-slate-200/70 dark:divide-slate-700/70",
                    isVoided && "bg-rose-50/40 dark:bg-rose-950/20 opacity-75"
                  )}
                >
                  <TableCell className="px-1 py-2 text-center font-mono text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="px-1 py-1.5 text-center">
                    {isVoided ? (
                      <Badge className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                        ยกเลิก
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                        ปกติ
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <select
                      disabled={lockMov}
                      value={ln.movement_code}
                      title={ln.movement_code ? `${ln.movement_code}${curMovName ? ` — ${curMovName}` : ""}` : ""}
                      onChange={(e) => {
                        const mv = e.target.value
                        const nextSoh = DCD_MOV_SOH[p.docCode]?.[mv] || "+"
                        const patch: Partial<Icm110LineItem> = { movement_code: mv }
                        if (p.docCode === "213" || p.docCode === "214") {
                          if (nextSoh === "+") patch.from_whs = ""
                          else patch.to_whs = ""
                        }
                        p.onUpdateItem(idx, patch)
                      }}
                      className={cn(
                        "h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 text-xs",
                        lockMov && LOCKED_INPUT_CLS,
                        isTransferDoc && "appearance-none"
                      )}
                    >
                      {validMovs.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.code} — {m.name}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <select
                      disabled={lockFwh}
                      value={lockFwh && p.docCode === "211" ? "" : ln.from_whs}
                      onChange={(e) => p.onWhsChange(idx, "from_whs", e.target.value)}
                      className={cn(
                        "h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 text-xs",
                        lockFwh && LOCKED_INPUT_CLS
                      )}
                    >
                      <option value="">{lockFwh ? "-" : "เลือกคลัง"}</option>
                      {p.warehouses.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <select
                      disabled={lockTwh}
                      value={lockTwh && p.docCode === "212" ? "" : ln.to_whs}
                      onChange={(e) => p.onWhsChange(idx, "to_whs", e.target.value)}
                      className={cn(
                        "h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 text-xs",
                        lockTwh && LOCKED_INPUT_CLS
                      )}
                    >
                      <option value="">{lockTwh ? "-" : "เลือกคลัง"}</option>
                      {p.warehouses.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <div className="flex items-center gap-0.5">
                      <Input
                        disabled={lineLocked}
                        maxLength={20}
                        value={ln.item_code}
                        onChange={(e) => p.onUpdateItem(idx, { item_code: e.target.value.toUpperCase() })}
                        onBlur={() => p.onItemBlur(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "F2" || e.key === "F4") {
                            e.preventDefault()
                            p.onOpenProductLookup(idx)
                          }
                        }}
                        className={cn(
                          "h-7 px-1.5 font-mono text-xs",
                          lineLocked && LOCKED_INPUT_CLS,
                          p.hasItemsError && !ln.item_code.trim() && ERROR_INPUT_CLS
                        )}
                      />
                      {!lineLocked && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => p.onOpenProductLookup(idx)}
                          className="h-7 w-7 p-0 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                          title="ค้นหาสินค้า (F2)"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                    {ln.item_name && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[240px] mt-0.5">
                        {ln.item_name}
                        {ln.on_hand_qty > 0 || ln.on_hand_qty2 > 0 ? (
                          <span className="ml-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                            (คงเหลือ {ln.on_hand_qty} {ln.unit}{ln.on_hand_qty2 > 0 ? ` ${ln.on_hand_qty2} ${ln.unit2}` : ""})
                          </span>
                        ) : null}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <div className="flex items-center gap-0.5">
                      <Input
                        disabled={lineLocked}
                        maxLength={4}
                        value={ln.color_code}
                        onChange={(e) => p.onUpdateItem(idx, { color_code: e.target.value.toUpperCase() })}
                        onBlur={() => p.onItemBlur(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "F2" || e.key === "F4") {
                            e.preventDefault()
                            p.onOpenColorLookup(idx)
                          }
                        }}
                        className={cn("h-7 px-1.5 font-mono text-xs", lineLocked && LOCKED_INPUT_CLS)}
                      />
                      {!lineLocked && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => p.onOpenColorLookup(idx)}
                          className="h-7 w-7 p-0 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                          title="ค้นหาสี (F2)"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                    {ln.color_name && (
                      <div className="text-[11px] text-muted-foreground truncate max-w-[100px] mt-0.5">
                        {ln.color_name}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <div className="flex items-center gap-0.5">
                      <Input
                        disabled={lineLocked}
                        maxLength={20}
                        value={ln.serial_no}
                        onChange={(e) => p.onUpdateItem(idx, { serial_no: e.target.value.toUpperCase() })}
                        onBlur={() => p.onItemBlur(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "F2" || e.key === "F4") {
                            e.preventDefault()
                            p.onOpenSerialLookup(idx, "SER1")
                          }
                        }}
                        className={cn("h-7 px-1.5 font-mono text-xs", lineLocked && LOCKED_INPUT_CLS)}
                      />
                      {!lineLocked && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => p.onOpenSerialLookup(idx, "SER1")}
                          className="h-7 w-7 p-0 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                          title="ค้นหาเลขคัสซี (F2)"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                    {ln.engine_no && (
                      <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[160px] mt-0.5">
                        เครื่อง: {ln.engine_no}
                      </div>
                    )}
                  </TableCell>
                  {is222 && (
                    <TableCell className="px-0.5 py-1">
                      <div className="flex items-center gap-0.5">
                        <Input
                          disabled={lineLocked}
                          maxLength={20}
                          value={ln.serial_no_to}
                          onChange={(e) => p.onUpdateItem(idx, { serial_no_to: e.target.value.toUpperCase() })}
                          onKeyDown={(e) => {
                            if (e.key === "F2" || e.key === "F4") {
                              e.preventDefault()
                              p.onOpenSerialLookup(idx, "SER2")
                            }
                          }}
                          className={cn("h-7 px-1.5 font-mono text-xs", lineLocked && LOCKED_INPUT_CLS)}
                        />
                        {!lineLocked && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => p.onOpenSerialLookup(idx, "SER2")}
                            className="h-7 w-7 p-0 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                            title="ค้นหาเลขคัสซีปลายทาง (F2)"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                      {ln.engine_no_to && (
                        <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[160px] mt-0.5">
                          เครื่อง: {ln.engine_no_to}
                        </div>
                      )}
                    </TableCell>
                  )}
                  <TableCell className="px-0.5 py-1">
                    <AS400AmountInput
                      decimals={0}
                      disabled={lineLocked}
                      value={ln.qty}
                      onChange={(v) => p.onQtyOrCostChange(idx, "qty", Math.max(0, Math.round(v)))}
                      className={cn("h-7 px-1.5 text-xs", lineLocked && LOCKED_INPUT_CLS)}
                    />
                    <div className="text-[10px] text-right text-muted-foreground mt-0.5">{ln.unit || "ชิ้น"}</div>
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <AS400AmountInput
                      decimals={0}
                      disabled={lineLocked || (ln.conv_factor || 1) <= 1}
                      value={ln.qty2}
                      onChange={(v) => p.onQtyOrCostChange(idx, "qty2", Math.max(0, Math.round(v)))}
                      onBlur={() => p.onNormalizeQtyBlur?.(idx)}
                      className={cn(
                        "h-7 px-1.5 text-xs",
                        (lineLocked || (ln.conv_factor || 1) <= 1) && LOCKED_INPUT_CLS
                      )}
                    />
                    {ln.unit2 && (
                      <div className="text-[10px] text-right text-muted-foreground mt-0.5">{ln.unit2}</div>
                    )}
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <AS400AmountInput
                      decimals={2}
                      disabled={lockCost}
                      value={ln.unit_cost}
                      onChange={(v) => p.onQtyOrCostChange(idx, "unit_cost", Math.max(0, v))}
                      className={cn("h-7 px-1.5 text-xs", lockCost && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="px-0.5 py-1">
                    <AS400AmountInput
                      decimals={2}
                      disabled={lockCost}
                      value={ln.total_amount}
                      onChange={(v) => p.onQtyOrCostChange(idx, "total_amount", Math.max(0, v))}
                      className={cn("h-7 px-1.5 text-xs font-bold", lockCost && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  {!p.isReadOnly && (
                    <TableCell className="px-0.5 py-1 text-center">
                      {p.mode === "EDIT" && ln.seq_no ? (
                        ln.orig_status === "I" ? (
                          <span className="text-[11px] text-rose-600 font-medium">ยกเลิกแล้ว</span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => p.onRemoveOrToggleLine(idx)}
                            title={isVoided ? "คืนสถานะปกติ" : "ยกเลิกรายการนี้"}
                            className={cn(
                              "h-7 px-2 text-[11px] gap-1",
                              isVoided
                                ? "text-emerald-700 hover:bg-emerald-50"
                                : "text-rose-600 hover:bg-rose-50"
                            )}
                          >
                            {isVoided ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" /> คืนค่า
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3.5 h-3.5" /> ยกเลิก
                              </>
                            )}
                          </Button>
                        )
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={p.items.length <= 1}
                          onClick={() => p.onRemoveOrToggleLine(idx)}
                          title="ลบแถว"
                          className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
