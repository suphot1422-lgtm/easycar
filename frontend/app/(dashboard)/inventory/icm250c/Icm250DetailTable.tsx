"use client"

import React, { useMemo, useState } from "react"
import { BookOpen, Car, Loader2, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { Icm250GlEntry, Icm250LineForm, StockVehicleLookupItem } from "./types"

interface Icm250DetailTableProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  stockVehicles: StockVehicleLookupItem[]
  loadingStock: boolean
  selectedItems: Icm250LineForm[]
  glEntries: Icm250GlEntry[]
  fromWhs: string
  destBranch: string
  onToggleVehicle: (v: StockVehicleLookupItem) => void
  onToggleAllVisible: (visible: StockVehicleLookupItem[], checked: boolean) => void
  onOpenStockLookup: () => void
  hasItemsError?: boolean
}

export function Icm250DetailTable({
  mode,
  isReadOnly,
  stockVehicles,
  loadingStock,
  selectedItems,
  glEntries,
  fromWhs,
  destBranch,
  onToggleVehicle,
  onToggleAllVisible,
  onOpenStockLookup,
  hasItemsError,
}: Icm250DetailTableProps) {
  const [activeTab, setActiveTab] = useState<"ITEMS" | "GL">("ITEMS")
  const [filterText, setFilterText] = useState("")

  const selectedSet = useMemo(
    () => new Set(selectedItems.map((it) => it.frame_no.trim().toUpperCase()).filter(Boolean)),
    [selectedItems]
  )

  // รวมรายการที่จะแสดง: โหมดดูใช้รายการในเอกสาร, โหมดสร้าง/แก้ไขใช้รถคงเหลือในคลังต้นทาง
  const baseRows = useMemo<StockVehicleLookupItem[]>(() => {
    if (isReadOnly) {
      return selectedItems.map((it) => ({
        company_code: "",
        from_whs: it.from_whs || fromWhs,
        frame_no: it.frame_no,
        engine_no: it.engine_no,
        in_biksty: true,
        item_code: it.item_code,
        item_name: it.item_name,
        unit_name: it.unit_name || "คัน",
        itc_code: "",
        color_code: it.color_code,
        color_name: it.color_name,
        qty1: it.qty || 1,
        qty2: 0,
        cost1: it.unit_cost,
        cost2: 0,
        unit_cost: it.unit_cost,
        freight_amount: it.freight_amount || 0,
        ref_po_no_formatted: it.ref_po_no_formatted || "",
        ref_po_date_formatted: it.ref_po_date_formatted || "",
        is_approved_order: false,
        in_transit_gd2: false,
      }))
    }
    return stockVehicles
  }, [isReadOnly, selectedItems, stockVehicles, fromWhs])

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
        v.ref_po_no_formatted || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
  }, [baseRows, filterText])

  const allVisibleSelected = useMemo(() => {
    if (isReadOnly || filteredRows.length === 0) return false
    return filteredRows.every((v) => selectedSet.has(v.frame_no.trim().toUpperCase()))
  }, [isReadOnly, filteredRows, selectedSet])

  const glTotals = useMemo(() => {
    const dr = glEntries.reduce(
      (s, g) => s + (g.dcr === "D" ? Number(g.debit ?? g.amount) || 0 : 0),
      0
    )
    const cr = glEntries.reduce(
      (s, g) => s + (g.dcr === "C" ? Number(g.credit ?? g.amount) || 0 : 0),
      0
    )
    return { dr, cr }
  }, [glEntries])

  const destDisplay = destBranch || "GD2"

  return (
    <div
      className={cn(
        "rounded-md border bg-card shadow-xs flex flex-col flex-1 min-h-0 overflow-hidden",
        hasItemsError && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-700"
      )}
    >
      {/* แถบแท็บด้านบนเหมือนหน้า รับจากบริษัทขนส่ง */}
      <div className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("ITEMS")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
              activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            {isReadOnly
              ? `2. รายการรถยนต์ที่โอนออก (${baseRows.length} คัน)`
              : `2. เลือกรถยนต์ในคลังต้นทาง (${baseRows.length} คัน)`}
            {!isReadOnly && (
              <span
                className={cn(
                  "ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                  activeTab === "ITEMS"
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
            onClick={() => setActiveTab("GL")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
              activeTab === "GL"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            การลงบัญชีแยกประเภท
            <span
              className={cn(
                "px-1.5 rounded-full text-[10px] font-bold",
                activeTab === "GL"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              )}
            >
              {glEntries.length}
            </span>
          </button>
        </div>

        {activeTab === "ITEMS" && (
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
            {!isReadOnly && (
              <Button
                type="button"
                size="sm"
                onClick={onOpenStockLookup}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหารถในคลัง (F4)
              </Button>
            )}
          </div>
        )}
      </div>

      {activeTab === "ITEMS" ? (
        <div className="flex-1 overflow-auto min-h-0">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="w-12 text-center py-2 font-bold">
                  {isReadOnly ? (
                    "ลำดับ"
                  ) : (
                    <div className="flex items-center justify-center gap-1">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={(e) => onToggleAllVisible(filteredRows, e.target.checked)}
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
              {loadingStock && !isReadOnly && baseRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-600" />
                    กำลังโหลดรายการรถยนต์คงเหลือในคลัง {fromWhs}...
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    {filterText.trim()
                      ? `ไม่พบรถยนต์ที่ตรงกับ "${filterText.trim()}"`
                      : `ไม่พบรถยนต์คงเหลือในคลัง ${fromWhs}`}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((v, idx) => {
                  const key = v.frame_no.trim().toUpperCase()
                  const checked = selectedSet.has(key)
                  return (
                    <TableRow
                      key={`${v.frame_no}-${v.item_code}-${idx}`}
                      onClick={() => {
                        if (!isReadOnly) onToggleVehicle(v)
                      }}
                      className={cn(
                        "text-xs transition-colors",
                        !isReadOnly && "cursor-pointer",
                        checked && !isReadOnly
                          ? "bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100/70 dark:hover:bg-blue-950/60"
                          : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      )}
                    >
                      <TableCell
                        className="py-1.5 text-center"
                        onClick={(e) => {
                          if (!isReadOnly) e.stopPropagation()
                        }}
                      >
                        {isReadOnly ? (
                          <span className="font-mono text-muted-foreground">{idx + 1}</span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleVehicle(v)}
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

                      <TableCell className="py-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {v.frame_no}
                          </span>
                          {!isReadOnly && v.is_approved_order && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-semibold">
                              จองแล้ว
                            </span>
                          )}
                          {!isReadOnly && v.in_transit_gd2 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-200 text-[10px] font-semibold">
                              ระหว่างโอน
                            </span>
                          )}
                        </div>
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
                        {formatCurrency(v.unit_cost)}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.from_whs || fromWhs}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {destDisplay}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.ref_po_no_formatted || "-"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.ref_po_date_formatted || "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="flex-1 overflow-auto min-h-0">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="w-12 text-center py-2 font-bold">ลำดับ</TableHead>
                <TableHead className="py-2 font-bold">รหัสบัญชี</TableHead>
                <TableHead className="py-2 font-bold">ชื่อบัญชี</TableHead>
                <TableHead className="py-2 font-bold">คำอธิบาย</TableHead>
                <TableHead className="py-2 font-bold text-right">เดบิต (บาท)</TableHead>
                <TableHead className="py-2 font-bold text-right">เครดิต (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {glEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    {mode === "CREATE"
                      ? "รายการลงบัญชีแยกประเภทจะสร้างอัตโนมัติเมื่อบันทึกเอกสาร"
                      : "ไม่มีรายการลงบัญชีแยกประเภทสำหรับเอกสารนี้"}
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {glEntries.map((g, i) => (
                    <TableRow key={`${g.seq_no}-${i}`} className="text-xs">
                      <TableCell className="py-1.5 text-center font-mono text-muted-foreground">
                        {i + 1}
                      </TableCell>
                      <TableCell className="py-1.5 font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {g.account_code}
                      </TableCell>
                      <TableCell className="py-1.5 text-slate-800 dark:text-slate-200">
                        {g.account_name || "-"}
                      </TableCell>
                      <TableCell className="py-1.5 text-muted-foreground">
                        {g.narration || "-"}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono font-semibold">
                        {g.dcr === "D" ? formatCurrency(g.debit ?? g.amount) : ""}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono font-semibold">
                        {g.dcr === "C" ? formatCurrency(g.credit ?? g.amount) : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-slate-50 dark:bg-slate-900/50 font-bold text-xs">
                    <TableCell colSpan={4} className="py-2 text-right">
                      รวมยอดเดบิต / เครดิต
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-blue-700 dark:text-blue-400">
                      {formatCurrency(glTotals.dr)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(glTotals.cr)}
                    </TableCell>
                  </TableRow>
                </>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
