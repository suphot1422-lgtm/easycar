"use client"

import React, { useMemo } from "react"
import { BookOpen, Car, Plus, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  ERROR_INPUT_CLS,
  Icm220GlLine,
  Icm220LineItem,
  LOCKED_INPUT_CLS,
} from "./types"

export type Icm220TabKey = "ITEMS" | "GL"

interface Icm220DetailTabsProps {
  activeTab: Icm220TabKey
  onTabChange: (t: Icm220TabKey) => void
  isReadOnly: boolean
  items: Icm220LineItem[]
  onAddEmptyLine: () => void
  onUpdateItem: <K extends keyof Icm220LineItem>(index: number, key: K, val: Icm220LineItem[K]) => void
  onRemoveItem: (index: number) => void
  onFrameBlur: (index: number) => void
  onOpenLineFrameLookup: (index: number) => void
  glEntries: Icm220GlLine[]
  fromWhs: string
  toWhs: string
  destWhs: string
  headerTransferAmount: number
  hasItemsError: boolean
}

export function Icm220DetailTabs(p: Icm220DetailTabsProps) {
  const activeLines = useMemo(
    () => p.items.filter((it) => it.frame_no.trim().length > 0),
    [p.items]
  )

  const totalQty = useMemo(
    () => activeLines.reduce((sum, it) => sum + (Number(it.qty) || 0), 0),
    [activeLines]
  )

  const totalCost = useMemo(
    () =>
      Math.round(
        activeLines.reduce((sum, it) => sum + (Number(it.unit_cost) || 0) + (Number(it.unit_cost2) || 0), 0) * 100
      ) / 100,
    [activeLines]
  )

  const effectiveTransfer = useMemo(() => {
    const lineSum = activeLines.reduce((sum, it) => sum + (Number(it.transfer_amount) || 0), 0)
    return Math.round((lineSum > 0 ? lineSum : p.headerTransferAmount || 0) * 100) / 100
  }, [activeLines, p.headerTransferAmount])

  const previewGlLines: Icm220GlLine[] = useMemo(() => {
    if (p.glEntries.length > 0) return p.glEntries
    if (totalCost <= 0) return []
    const isGd3 = p.toWhs === "GD3"
    const debitAcc = isGd3 ? "911104" : "911102"
    const debitName = isGd3
      ? "ต/ทหลัก ระหว่างขนส่ง(จากอู่ต่อเติม)-รถยนต์"
      : "ต/ทหลัก ระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์"
    const narration = `โอนรถออกจากอู่ต่อเติม ${p.fromWhs}→${p.toWhs} (${p.destWhs || "-"})`
    const out: Icm220GlLine[] = [
      {
        seq_no: 1,
        account_code: debitAcc,
        account_name: debitName,
        dcr: "D",
        amount: totalCost,
        narration,
      },
    ]
    let mainCost = 0
    let addonCost = 0
    for (const ln of activeLines) {
      const c = (Number(ln.unit_cost) || 0) + (Number(ln.unit_cost2) || 0)
      if (!ln.item_type || ["A", "1", "2", "3", "4", "5", "6"].includes(ln.item_type)) {
        mainCost += c
      } else {
        addonCost += c
      }
    }
    mainCost = Math.round(mainCost * 100) / 100
    addonCost = Math.round(addonCost * 100) / 100
    let seq = 2
    if (mainCost > 0) {
      out.push({
        seq_no: seq++,
        account_code: "911100",
        account_name: "ต้นทุนหลัก *รถยนต์*",
        dcr: "C",
        amount: mainCost,
        narration,
      })
    }
    if (addonCost > 0) {
      out.push({
        seq_no: seq++,
        account_code: "911110",
        account_name: "ต้นทุนหลัก *ต่อเติมรถยนต์*",
        dcr: "C",
        amount: addonCost,
        narration,
      })
    }
    return out
  }, [p.glEntries, totalCost, activeLines, p.fromWhs, p.toWhs, p.destWhs])

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300"
      )}
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => p.onTabChange("ITEMS")}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
              p.activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            <span>1. รายการรถยนต์ที่โอน ({p.items.length})</span>
          </button>

          <button
            type="button"
            onClick={() => p.onTabChange("GL")}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
              p.activeTab === "GL"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>2. การลงบัญชีแยกประเภท</span>
          </button>
        </div>

        {!p.isReadOnly && p.activeTab === "ITEMS" && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => p.onOpenLineFrameLookup(Math.max(0, p.items.findIndex((x) => !x.frame_no.trim())))}
              className="h-7 px-2.5 text-xs border-emerald-500 text-emerald-700 hover:bg-emerald-50 font-semibold gap-1"
            >
              <Search className="w-3.5 h-3.5" />
              เลือกจากสต็อกในคลัง (F2)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={p.onAddEmptyLine}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มแถวรายการ
            </Button>
          </div>
        )}
      </div>

      {p.activeTab === "ITEMS" && (
        <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
              <TableRow className="hover:bg-transparent text-[11px]">
                <TableHead className="w-8 h-auto py-1 px-1 text-center font-bold">#</TableHead>
                <TableHead className="w-48 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                  เลขตัวถัง / คัสซี <span className="text-rose-500">*</span>
                </TableHead>
                <TableHead className="w-36 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">เลขเครื่องยนต์</TableHead>
                <TableHead className="w-32 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[160px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">รุ่นรถ / ชื่อสินค้า</TableHead>
                <TableHead className="w-24 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">สี</TableHead>
                <TableHead className="w-14 h-auto py-1 px-1 text-right font-bold border-l border-slate-200 dark:border-slate-700">จำนวน</TableHead>
                <TableHead className="w-28 h-auto py-1 px-1.5 text-right font-bold border-l border-slate-200 dark:border-slate-700">มูลค่าทุน (บาท)</TableHead>
                <TableHead className="w-28 h-auto py-1 px-1.5 text-right font-bold border-l border-slate-200 dark:border-slate-700">ค่าต่อเติม (บาท)</TableHead>
                {!p.isReadOnly && (
                  <TableHead className="w-8 h-auto py-1 px-1 text-center font-bold border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.items.map((it, idx) => (
                <TableRow
                  key={it.id}
                  className="h-8 align-middle border-b border-border/50 divide-x divide-slate-200/70 dark:divide-slate-700/70"
                >
                  <TableCell className="p-0.5 text-center font-mono font-bold text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="p-0.5">
                    <div className="relative flex items-center">
                      <Input
                        maxLength={20}
                        disabled={p.isReadOnly}
                        value={it.frame_no}
                        onChange={(e) => p.onUpdateItem(idx, "frame_no", e.target.value.toUpperCase())}
                        onBlur={() => p.onFrameBlur(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            p.onFrameBlur(idx)
                          } else if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                            e.preventDefault()
                            p.onOpenLineFrameLookup(idx)
                          }
                        }}
                        className={cn(
                          "h-7 w-full px-1.5 text-xs font-mono font-semibold",
                          !p.isReadOnly && "pr-6",
                          p.isReadOnly && LOCKED_INPUT_CLS,
                          p.hasItemsError && !it.frame_no.trim() && ERROR_INPUT_CLS
                        )}
                      />
                      {!p.isReadOnly && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => p.onOpenLineFrameLookup(idx)}
                          title="ค้นหาเลขตัวถังในคลัง"
                          className="absolute right-1.5 text-slate-400 hover:text-emerald-600 cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={it.engine_no || ""}
                      title={it.engine_no || ""}
                      className={cn("h-7 w-full px-1.5 text-xs font-mono", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={it.item_code || ""}
                      className={cn("h-7 w-full px-1.5 text-xs font-mono", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={it.item_name || ""}
                      title={it.item_name || ""}
                      className={cn("h-7 w-full px-1.5 text-xs", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={it.color_name ? `${it.color_code} ${it.color_name}` : it.color_code || ""}
                      className={cn("h-7 w-full px-1.5 text-xs", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={it.frame_no.trim() ? String(it.qty || 1) : "0"}
                      className={cn("h-7 w-full px-1.5 text-right text-xs font-mono", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={formatCurrency((Number(it.unit_cost) || 0) + (Number(it.unit_cost2) || 0))}
                      className={cn("h-7 w-full px-1.5 text-right text-xs font-mono", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <AS400AmountInput
                      decimals={2}
                      disabled={p.isReadOnly}
                      value={it.transfer_amount}
                      onChange={(v) => p.onUpdateItem(idx, "transfer_amount", Math.max(0, v))}
                      className={cn("h-7 px-1.5 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  {!p.isReadOnly && (
                    <TableCell className="p-0.5 text-center">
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
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {p.activeTab === "GL" && (
        <div className="flex-1 min-h-0 overflow-auto bg-card">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
              <TableRow>
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-32 font-bold">รหัสบัญชี</TableHead>
                <TableHead className="font-bold">ชื่อบัญชีแยกประเภท</TableHead>
                <TableHead className="font-bold">คำอธิบายรายการ</TableHead>
                <TableHead className="w-32 text-right font-bold">เดบิต (บาท)</TableHead>
                <TableHead className="w-32 text-right font-bold">เครดิต (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {previewGlLines.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    ยังไม่มีรายการลงบัญชีแยกประเภท
                  </TableCell>
                </TableRow>
              ) : (
                previewGlLines.map((gl) => (
                  <TableRow key={`${gl.seq_no}-${gl.account_code}-${gl.dcr}`}>
                    <TableCell className="text-center font-mono">{gl.seq_no}</TableCell>
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {gl.account_code}
                    </TableCell>
                    <TableCell className="font-semibold">{gl.account_name || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{gl.narration || "-"}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {gl.dcr === "D" ? formatCurrency(gl.amount) : "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-rose-700 dark:text-rose-400">
                      {gl.dcr === "C" ? formatCurrency(gl.amount) : "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="shrink-0 border-t bg-slate-50/70 dark:bg-slate-900/60 px-4 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="font-semibold text-slate-700 dark:text-slate-300">
          จำนวนรถที่โอนรวม: <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{totalQty}</span> คัน (
          {activeLines.length} รายการ)
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-muted-foreground mr-1.5">มูลค่าทุนรวม:</span>
            <span className="font-mono font-bold text-red-700 dark:text-red-400">
              {formatCurrency(totalCost)} บาท
            </span>
          </div>
          <div className="pl-3 border-l border-border">
            <span className="text-muted-foreground mr-1.5">ค่าใช้จ่ายต่อเติมรวม:</span>
            <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(effectiveTransfer)} บาท
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
