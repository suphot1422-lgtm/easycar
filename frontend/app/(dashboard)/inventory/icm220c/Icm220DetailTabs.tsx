"use client"

import React, { useMemo, useState } from "react"
import { BookOpen, Car, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StandardGlTabView } from "@/components/StandardGlTabView"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { ChassisStockItem, Icm220GlLine, Icm220LineItem } from "./types"

export type Icm220TabKey = "ITEMS" | "GL"

interface Icm220DetailTabsProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  activeTab: Icm220TabKey
  onTabChange: (t: Icm220TabKey) => void
  isReadOnly: boolean
  stockVehicles: ChassisStockItem[]
  loadingStock: boolean
  selectedItems: Icm220LineItem[]
  onToggleVehicle: (v: ChassisStockItem) => void
  onToggleAllVisible: (visible: ChassisStockItem[], checked: boolean) => void
  onOpenStockLookup: () => void
  glEntries: Icm220GlLine[]
  fromWhs: string
  fromWhsName: string
  toWhs: string
  destWhs: string
  destWhsName: string
  headerTransferAmount: number
  hasItemsError: boolean
}

export function Icm220DetailTabs(p: Icm220DetailTabsProps) {
  const [filterText, setFilterText] = useState("")

  const makeItemKey = (frameNo?: string, itemCode?: string) =>
    `${(frameNo || "").trim().toUpperCase()}|${(itemCode || "").trim().toUpperCase()}`

  const activeLines = useMemo(
    () => p.selectedItems.filter((it) => it.frame_no.trim().length > 0),
    [p.selectedItems]
  )

  const selectedSet = useMemo(
    () => new Set(activeLines.map((it) => makeItemKey(it.frame_no, it.item_code))),
    [activeLines]
  )

  const baseRows = useMemo<ChassisStockItem[]>(() => {
    if (p.isReadOnly) {
      return activeLines.map((it) => ({
        company_code: "",
        warehouse: it.from_whs || p.fromWhs,
        frame_no: it.frame_no,
        engine_no: it.engine_no,
        item_code: it.item_code,
        item_name: it.item_name,
        unit_name: it.unit_name || "คัน",
        color_code: it.color_code,
        color_name: it.color_name,
        item_type: it.item_type,
        qty: it.qty || 1,
        qty2: it.qty2 || 0,
        unit_cost: it.unit_cost,
        unit_cost2: it.unit_cost2,
        reserve_status: "",
        receipt_doc_no_formatted: it.receipt_doc_no_formatted || "",
        receipt_date_formatted: it.receipt_date_formatted || "",
      }))
    }
    return p.stockVehicles
  }, [p.isReadOnly, activeLines, p.stockVehicles, p.fromWhs])

  const filteredRows = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return baseRows
    return baseRows.filter((v) =>
      [
        v.frame_no,
        v.engine_no,
        v.item_code,
        v.item_name,
        v.color_code,
        v.color_name,
        v.receipt_doc_no_formatted || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
  }, [baseRows, filterText])

  const allVisibleSelected = useMemo(() => {
    if (p.isReadOnly || filteredRows.length === 0) return false
    return filteredRows.every((v) => selectedSet.has(makeItemKey(v.frame_no, v.item_code)))
  }, [p.isReadOnly, filteredRows, selectedSet])

  const totalQty = useMemo(
    () => activeLines.reduce((sum, it) => sum + (Number(it.qty) || 1), 0),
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
      { seq_no: 1, status: "A", prefix_code: "00-01", account_code: debitAcc, account_name: debitName, dcr: "D", amount: totalCost, narration },
    ]
    let mainCost = 0
    let addonCost = 0
    for (const ln of activeLines) {
      const c = (Number(ln.unit_cost) || 0) + (Number(ln.unit_cost2) || 0)
      if (!ln.item_type || ["A", "1", "2", "3", "4", "5", "6"].includes(ln.item_type)) mainCost += c
      else addonCost += c
    }
    mainCost = Math.round(mainCost * 100) / 100
    addonCost = Math.round(addonCost * 100) / 100
    let seq = 2
    if (mainCost > 0) {
      out.push({ seq_no: seq++, status: "A", prefix_code: "00-01", account_code: "911100", account_name: "ต้นทุนหลัก *รถยนต์*", dcr: "C", amount: mainCost, narration })
    }
    if (addonCost > 0) {
      out.push({ seq_no: seq++, status: "A", prefix_code: "00-01", account_code: "911110", account_name: "ต้นทุนหลัก ต่อเติมรถยนต์", dcr: "C", amount: addonCost, narration })
    }
    return out
  }, [p.glEntries, totalCost, p.toWhs, p.fromWhs, p.destWhs, activeLines])

  const destDisplay = p.destWhs || p.toWhs || "GD3"

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-700"
      )}
    >
      {/* แถบแท็บด้านบนเหมือนหน้า โอนออกระหว่างสาขา / รับจากขนส่ง */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b bg-slate-50/70 dark:bg-slate-900/40">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => p.onTabChange("ITEMS")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
              p.activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            {p.isReadOnly
              ? `2. รายการรถยนต์ที่โอนออกจากอู่ (${baseRows.length} คัน)`
              : `2. เลือกรถยนต์ในคลังต้นทาง (${baseRows.length} คัน)`}
            {!p.isReadOnly && (
              <span
                className={cn(
                  "ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                  p.activeTab === "ITEMS"
                    ? "bg-white/20 text-white"
                    : "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300"
                )}
              >
                เลือกแล้ว {selectedSet.size}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => p.onTabChange("GL")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
              p.activeTab === "GL"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            การลงบัญชีแยกประเภท
            <span
              className={cn(
                "px-1.5 rounded-full text-[10px] font-bold",
                p.activeTab === "GL"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              )}
            >
              {previewGlLines.length}
            </span>
          </button>
        </div>

        {p.activeTab === "ITEMS" && (
          <div className="flex items-center gap-2">
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="กรองเลขคัสซี เลขเครื่อง รุ่นรถ สี..."
                className="h-7 pl-7 pr-2 text-xs bg-white dark:bg-slate-800"
              />
            </div>
            {!p.isReadOnly && (
              <Button
                type="button"
                size="sm"
                onClick={p.onOpenStockLookup}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหารถในคลัง (F4)
              </Button>
            )}
          </div>
        )}
      </div>

      {p.activeTab === "ITEMS" ? (
        <div className="flex-1 min-h-0 overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="w-12 text-center py-2 font-bold">
                  {p.isReadOnly ? (
                    "ลำดับ"
                  ) : (
                    <div className="flex items-center justify-center">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={(e) => p.onToggleAllVisible(filteredRows, e.target.checked)}
                        aria-label="เลือกทั้งหมด"
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                      />
                    </div>
                  )}
                </TableHead>
                <TableHead className="py-2 font-bold">เลขเครื่องยนต์</TableHead>
                <TableHead className="py-2 font-bold">รหัสสินค้า / รุ่นรถ</TableHead>
                <TableHead className="py-2 font-bold">เลขคัสซี / ตัวถัง</TableHead>
                <TableHead className="py-2 font-bold">สี</TableHead>
                <TableHead className="py-2 font-bold text-right">มูลค่าทุน (บาท)</TableHead>
                <TableHead className="py-2 font-bold text-center">ต้นทาง</TableHead>
                <TableHead className="py-2 font-bold text-center">ปลายทาง</TableHead>
                <TableHead className="py-2 font-bold text-center">เลขที่ใบรับ</TableHead>
                <TableHead className="py-2 font-bold text-center">วันที่รับ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.loadingStock && !p.isReadOnly && baseRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-600" />
                    กำลังโหลดรายการรถยนต์คงเหลือในคลัง {p.fromWhs}...
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    {filterText.trim()
                      ? `ไม่พบรถยนต์ที่ตรงกับ "${filterText.trim()}"`
                      : `ไม่พบรถยนต์คงเหลือในคลัง ${p.fromWhs}`}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((v, idx) => {
                  const key = makeItemKey(v.frame_no, v.item_code)
                  const checked = selectedSet.has(key)
                  const totalUnitCost = Math.round(((Number(v.unit_cost) || 0) + (Number(v.unit_cost2) || 0)) * 100) / 100
                  return (
                    <TableRow
                      key={`${v.frame_no}-${v.item_code}-${idx}`}
                      onClick={() => {
                        if (!p.isReadOnly) p.onToggleVehicle(v)
                      }}
                      className={cn(
                        "text-xs transition-colors",
                        !p.isReadOnly && "cursor-pointer",
                        checked && !p.isReadOnly
                          ? "bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100/70 dark:hover:bg-blue-950/60"
                          : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      )}
                    >
                      <TableCell
                        className="py-1.5 text-center"
                        onClick={(e) => {
                          if (!p.isReadOnly) e.stopPropagation()
                        }}
                      >
                        {p.isReadOnly ? (
                          <span className="font-mono text-muted-foreground">{idx + 1}</span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => p.onToggleVehicle(v)}
                            aria-label={`เลือก ${v.frame_no}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                          />
                        )}
                      </TableCell>

                      <TableCell className="py-1.5 font-mono text-slate-700 dark:text-slate-300">
                        {v.engine_no || "-"}
                      </TableCell>

                      <TableCell className="py-1.5">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100 leading-tight">
                          {v.item_code || "-"}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                          {v.item_name || "-"}
                        </div>
                      </TableCell>

                      <TableCell className="py-1.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {v.frame_no}
                      </TableCell>

                      <TableCell className="py-1.5">
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-1.5">
                          {v.color_code || "-"}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {v.color_name && v.color_name !== v.color_code ? v.color_name : ""}
                        </span>
                      </TableCell>

                      <TableCell className="py-1.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(totalUnitCost)}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.warehouse || p.fromWhs}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {destDisplay}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.receipt_doc_no_formatted || "-"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.receipt_date_formatted || "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <StandardGlTabView entries={previewGlLines} isPreview={p.glEntries.length === 0} />
      )}

      {/* แถบสรุปยอดท้ายตาราง (สไตล์เดียวกับหน้า โอนออกระหว่างสาขา) */}
      <div className="shrink-0 border-t bg-slate-50/70 dark:bg-slate-900/60 px-4 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <span>
            คลังต้นทาง:{" "}
            <strong className="text-slate-900 dark:text-slate-100">
              {p.fromWhsName && p.fromWhsName !== p.fromWhs ? `${p.fromWhs} — ${p.fromWhsName}` : p.fromWhs}
            </strong>
          </span>
          <span className="text-muted-foreground">→</span>
          <span>
            ปลายทาง:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {p.destWhs
                ? p.destWhsName && p.destWhsName !== p.destWhs
                  ? `${p.destWhs} — ${p.destWhsName}`
                  : p.destWhs
                : "ยังไม่ระบุ"}
            </strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-muted-foreground mr-1">จำนวนรถ:</span>
            <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
              {totalQty.toLocaleString("en-US")} คัน
            </span>
          </div>
          <div>
            <span className="text-muted-foreground mr-1">มูลค่าทุนรวม:</span>
            <span className="font-mono font-bold text-foreground">
              {formatCurrency(totalCost)} บาท
            </span>
          </div>
          <div>
            <span className="text-muted-foreground mr-1">ค่าต่อเติม:</span>
            <span className="font-mono font-bold text-foreground">
              {formatCurrency(effectiveTransfer)} บาท
            </span>
          </div>
          <div className="pl-3 border-l border-border">
            <span className="text-muted-foreground mr-1">มูลค่ารวมทั้งสิ้น:</span>
            <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalCost + effectiveTransfer)} บาท
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
