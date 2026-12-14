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
import { cn, formatCurrency, formatDocNo } from "@/lib/utils"
import { Icm230GlLine, WorkshopVehicleLookupItem } from "./types"

export type Icm230TabKey = "ITEMS" | "GL"

interface Icm230DetailTableProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  activeTab: Icm230TabKey
  onTabChange: (t: Icm230TabKey) => void
  vehicles: WorkshopVehicleLookupItem[]
  loadingVehicles: boolean
  selectedVehicles: WorkshopVehicleLookupItem[]
  glEntries: Icm230GlLine[]
  fromWhs: string
  fromWhsName: string
  toWhs: string
  toWhsName: string
  transferAmount: number
  onToggleVehicle: (v: WorkshopVehicleLookupItem) => void
  onToggleAllVisible: (visible: WorkshopVehicleLookupItem[], checked: boolean) => void
  onOpenVehicleLookup: () => void
  hasItemsError?: boolean
}

export function Icm230DetailTable(p: Icm230DetailTableProps) {
  const [filterText, setFilterText] = useState("")

  const makeItemKey = (frameNo?: string, itemCode?: string) =>
    `${(frameNo || "").trim().toUpperCase()}|${(itemCode || "").trim().toUpperCase()}`

  const selectedSet = useMemo(
    () => new Set(p.selectedVehicles.map((v) => makeItemKey(v.frame_no, v.item_code)).filter((k) => k !== "|")),
    [p.selectedVehicles]
  )

  const baseRows = useMemo(
    () => (p.isReadOnly ? p.selectedVehicles : p.vehicles),
    [p.isReadOnly, p.selectedVehicles, p.vehicles]
  )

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
        v.current_whs,
        v.expected_to_whs,
        v.ref_doc,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
  }, [baseRows, filterText])

  const allVisibleSelected = useMemo(() => {
    if (p.isReadOnly || p.mode === "EDIT" || filteredRows.length === 0) return false
    return filteredRows.every((v) => selectedSet.has(makeItemKey(v.frame_no, v.item_code)))
  }, [p.isReadOnly, p.mode, filteredRows, selectedSet])

  const totalCount = p.selectedVehicles.length
  const totalCost = useMemo(
    () =>
      Math.round(
        p.selectedVehicles.reduce((s, v) => s + (Number(v.unit_cost) || 0), 0) * 100
      ) / 100,
    [p.selectedVehicles]
  )

  const previewGlLines: Icm230GlLine[] = useMemo(() => {
    if (p.glEntries.length > 0) return p.glEntries
    if (totalCost <= 0) return []
    const fwh = (p.fromWhs || "GD3").trim()
    const twh = (p.toWhs || "W00").trim()
    const twhBrn = twh.replace(/^W/i, "").slice(-2).padStart(2, "0")
    const twhPfx = `${twhBrn}-01`
    const nar = `โอนสินค้าระหว่างคลัง ${fwh}->${twh}`
    return [
      { seq_no: 1, status: "A", prefix_code: twhPfx, account_code: "0-7-21-00", account_name: "สินค้า-รถยนต์", dcr: "D", amount: totalCost, narration: nar },
      { seq_no: 2, status: "A", prefix_code: twhPfx, account_code: "9-1-21-00", account_name: "สินค้าคงเหลือ*รถยนต์*", dcr: "C", amount: totalCost, narration: nar },
      { seq_no: 3, status: "A", prefix_code: "00-01", account_code: "9-1-11-00", account_name: "ต้นทุนหลัก *รถยนต์*", dcr: "D", amount: totalCost, narration: nar },
      { seq_no: 4, status: "A", prefix_code: "00-01", account_code: "9-1-21-04", account_name: "ส/ค ระหว่างขนส่ง(จากอู่ต่อเติม)-รถยนต์", dcr: "D", amount: totalCost, narration: nar },
      { seq_no: 5, status: "A", prefix_code: "00-01", account_code: "0-7-21-04", account_name: "สินค้าระหว่างขนส่ง(จากอู่ต่อเติม)-รถยนต์", dcr: "C", amount: totalCost, narration: nar },
      { seq_no: 6, status: "A", prefix_code: "00-01", account_code: "9-1-11-04", account_name: "ต/ทหลัก ระหว่างขนส่ง(จากอู่ต่อเติม)-รถยนต์", dcr: "C", amount: totalCost, narration: nar },
    ]
  }, [p.glEntries, totalCost, p.fromWhs, p.toWhs])

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-700"
      )}
    >
      {/* แถบแท็บด้านบนเหมือนหน้า โอนรับระหว่างสาขา */}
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
              ? `2. รายการรถยนต์ที่รับจากอู่ต่อเติม (${baseRows.length} คัน)`
              : `2. เลือกรถยนต์ค้างรับจากคลังอู่ต่อเติม (${baseRows.length} คัน)`}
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
                onClick={p.onOpenVehicleLookup}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหารถรอรับคืน (F4)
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
                  ) : p.mode === "EDIT" ? (
                    "เลือก"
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
                <TableHead className="py-2 font-bold text-center">เลขที่ใบโอน</TableHead>
                <TableHead className="py-2 font-bold text-center">วันที่โอน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.loadingVehicles && !p.isReadOnly && baseRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-600" />
                    กำลังโหลดรายการรถยนต์ค้างรับจากคลัง {p.fromWhs || "GD3"}...
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    {filterText.trim()
                      ? `ไม่พบรถยนต์ที่ตรงกับ "${filterText.trim()}"`
                      : `ไม่มีรายการรถยนต์ค้างรับจากคลังอู่ต่อเติม (${p.fromWhs || "GD3"})`}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((v, idx) => {
                  const key = makeItemKey(v.frame_no, v.item_code)
                  const checked = selectedSet.has(key)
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
                          {(v.stock_line_count || 0) > 1 && (
                            <span className="ml-1 text-[10px] text-blue-600 font-semibold">
                              (+{v.stock_line_count - 1} รายการ)
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="py-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {v.frame_no}
                          </span>
                          {!p.isReadOnly && v.is_locked_stock && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-semibold">
                              จองแล้ว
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
                        {v.current_whs || p.fromWhs || "GD3"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {v.expected_to_whs || p.toWhs || "W00"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.ref_doc ? formatDocNo(v.ref_doc) : "-"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.ref_date || "-"}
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

      {/* แถบสรุปยอดท้ายตาราง (สไตล์เดียวกับหน้า โอนรับระหว่างสาขา) */}
      <div className="shrink-0 px-4 py-2 border-t bg-slate-50/80 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <span>
            คลังต้นทาง:{" "}
            <strong className="text-slate-900 dark:text-slate-100">
              {p.fromWhsName && p.fromWhsName !== p.fromWhs
                ? `${p.fromWhs} — ${p.fromWhsName}`
                : `${p.fromWhs || "GD3"} — คลังระหว่างโอนอู่ต่อเติม`}
            </strong>
          </span>
          <span className="text-muted-foreground">→</span>
          <span>
            คลังปลายทาง:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {p.toWhsName && p.toWhsName !== p.toWhs ? `${p.toWhs} — ${p.toWhsName}` : p.toWhs || "-"}
            </strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-muted-foreground mr-1">จำนวนรถ:</span>
            <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
              {totalCount.toLocaleString("en-US")} คัน
            </span>
          </div>
          {p.transferAmount > 0 && (
            <div>
              <span className="text-muted-foreground mr-1">ค่าขนส่ง:</span>
              <span className="font-mono font-bold text-foreground">
                {formatCurrency(p.transferAmount)} บาท
              </span>
            </div>
          )}
          <div>
            <span className="text-muted-foreground mr-1">มูลค่าทุนรวม:</span>
            <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalCost)} บาท
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
