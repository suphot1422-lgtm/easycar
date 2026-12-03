"use client"

import React, { useMemo, useState } from "react"
import { Car, Plus, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StandardGlTabButton, StandardGlTabEntry, StandardGlTabView } from "@/components/StandardGlTabView"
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
  Icm250GlEntry,
  Icm250LineForm,
  LOCKED_INPUT_CLS,
} from "./types"

interface Icm250DetailTableProps {
  isReadOnly: boolean
  items: Icm250LineForm[]
  glEntries: Icm250GlEntry[]
  fromWhs?: string
  fromWhsName?: string
  destBranch?: string
  destBranchName?: string
  onAddLine: () => void
  onRemoveLine: (index: number) => void
  onUpdateLine: <K extends keyof Icm250LineForm>(index: number, key: K, val: Icm250LineForm[K]) => void
  onFrameBlur: (index: number) => void
  onOpenLineFrameLookup: (index: number) => void
  onOpenLineColorLookup: (index: number) => void
  hasItemsError: boolean
}

export function Icm250DetailTable(p: Icm250DetailTableProps) {
  const [tab, setTab] = useState<"ITEMS" | "GL">("ITEMS")

  const displayGlEntries: StandardGlTabEntry[] = useMemo(() => {
    if (p.glEntries.length > 0) return p.glEntries
    const activeItems = p.items.filter((it) => it.frame_no.trim().length > 0)
    const totalCost = Math.round(activeItems.reduce((sum, it) => sum + (Number(it.unit_cost) || 0), 0) * 100) / 100
    if (totalCost <= 0) return []
    const fwh = (p.fromWhs || activeItems[0]?.from_whs || "W00").trim()
    const fwhBrn = fwh.replace(/^W/i, "").slice(-2).padStart(2, "0")
    const fwhPfx = `${fwhBrn}-01`
    const fLabel = (p.fromWhsName || fwh).slice(0, 7)
    const dLabel = (p.destBranchName || p.destBranch || "-").slice(0, 7)
    const nar = `${fLabel} ส่งออก ${dLabel}`
    return [
      { seq_no: 1, prefix_code: "00-01", account_code: "0-7-21-02", account_name: "สินค้าระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์", dcr: "D", amount: totalCost, narration: nar, status: "A" },
      { seq_no: 2, prefix_code: "00-01", account_code: "9-1-21-02", account_name: "ส/ค ระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์", dcr: "C", amount: totalCost, narration: nar, status: "A" },
      { seq_no: 3, prefix_code: "00-01", account_code: "9-1-11-02", account_name: "ต/ทหลัก ระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์", dcr: "D", amount: totalCost, narration: nar, status: "A" },
      { seq_no: 4, prefix_code: fwhPfx, account_code: "9-1-21-00", account_name: "ต้นทุนสินค้าที่ขาย-สินค้าคงเหลือ*รถยนต์*", dcr: "D", amount: totalCost, narration: nar, status: "A" },
      { seq_no: 5, prefix_code: fwhPfx, account_code: "0-7-21-00", account_name: "สินค้า-รถยนต์", dcr: "C", amount: totalCost, narration: nar, status: "A" },
      { seq_no: 6, prefix_code: "00-01", account_code: "9-1-11-00", account_name: "ต้นทุนสินค้าที่ขาย-*รถยนต์*", dcr: "C", amount: totalCost, narration: nar, status: "A" },
    ]
  }, [p.glEntries, p.items, p.fromWhs, p.fromWhsName, p.destBranch, p.destBranchName])

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("ITEMS")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
              tab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            <span>2. รายการสินค้า / รถยนต์ที่โอนออก ({p.items.length})</span>
          </button>

          <StandardGlTabButton
            active={tab === "GL"}
            count={displayGlEntries.length}
            onClick={() => setTab("GL")}
          />
        </div>

        {!p.isReadOnly && tab === "ITEMS" && (
          <Button
            type="button"
            size="sm"
            onClick={p.onAddLine}
            className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            เพิ่มรายการสินค้า
          </Button>
        )}
      </div>

      {tab === "ITEMS" ? (
        <div className="flex-1 min-h-0 overflow-auto bg-card">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
              <TableRow className="hover:bg-transparent text-[11px]">
                <TableHead className="w-8 h-auto py-1 px-1 text-center font-bold">#</TableHead>
                <TableHead className="min-w-[210px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                  เลขคัสซี / ตัวถัง <span className="text-rose-500">*</span>
                </TableHead>
                <TableHead className="min-w-[130px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                  เลขเครื่องยนต์ <span className="text-rose-500">*</span>
                </TableHead>
                <TableHead className="w-32 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">
                  รหัสสี <span className="text-rose-500">*</span>
                </TableHead>
                <TableHead className="w-28 h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[170px] h-auto py-1 px-1.5 font-bold border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า / รุ่นรถ</TableHead>
                <TableHead className="w-20 h-auto py-1 px-1 text-right font-bold border-l border-slate-200 dark:border-slate-700">จำนวน</TableHead>
                <TableHead className="w-28 h-auto py-1 px-1.5 text-right font-bold border-l border-slate-200 dark:border-slate-700">มูลค่าสินค้า (บาท)</TableHead>
                {!p.isReadOnly && (
                  <TableHead className="w-8 h-auto py-1 px-1 text-center font-bold border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={p.isReadOnly ? 8 : 9} className="h-36 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                      <span>ยังไม่มีรายการสินค้า / รถยนต์ที่โอนออก</span>
                      {!p.isReadOnly && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={p.onAddLine}
                          className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          กดเพื่อเลือกสินค้าจากคลังต้นทาง
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                p.items.map((ln, idx) => (
                <TableRow
                  key={ln.id}
                  className="h-8 align-middle border-b border-border/50 divide-x divide-slate-200/70 dark:divide-slate-700/70 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <TableCell className="p-0.5 text-center font-mono text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="p-0.5">
                    <div className="flex items-center gap-0.5">
                      <Input
                        maxLength={20}
                        disabled={p.isReadOnly}
                        value={ln.frame_no}
                        onChange={(e) => p.onUpdateLine(idx, "frame_no", e.target.value.toUpperCase())}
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
                          "h-7 flex-1 min-w-0 px-1.5 font-mono text-xs font-semibold",
                          p.isReadOnly && LOCKED_INPUT_CLS,
                          p.hasItemsError && !ln.frame_no.trim() && ERROR_INPUT_CLS
                        )}
                      />
                      {!p.isReadOnly && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => p.onOpenLineFrameLookup(idx)}
                          className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Search className="w-3 h-3" />
                          ค้นหา
                        </button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      maxLength={20}
                      disabled={p.isReadOnly}
                      value={ln.engine_no}
                      onChange={(e) => p.onUpdateLine(idx, "engine_no", e.target.value.toUpperCase())}
                      className={cn("h-7 px-1.5 font-mono text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <div className="flex items-center gap-0.5">
                      <Input
                        maxLength={4}
                        disabled={p.isReadOnly}
                        value={ln.color_code}
                        onChange={(e) => p.onUpdateLine(idx, "color_code", e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                            e.preventDefault()
                            p.onOpenLineColorLookup(idx)
                          }
                        }}
                        className={cn(
                          "h-7 w-14 px-1.5 font-mono text-xs font-semibold uppercase",
                          p.isReadOnly && LOCKED_INPUT_CLS,
                          p.hasItemsError && !ln.color_code.trim() && ERROR_INPUT_CLS
                        )}
                      />
                      {!p.isReadOnly && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => p.onOpenLineColorLookup(idx)}
                          className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-[11px] shrink-0 cursor-pointer"
                          title="ค้นหารหัสสี"
                        >
                          <Search className="w-3 h-3 text-emerald-600" />
                        </button>
                      )}
                      {ln.color_name && (
                        <span className="text-[11px] text-muted-foreground truncate max-w-[70px]" title={ln.color_name}>
                          {ln.color_name}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={ln.item_code}
                      className={cn("h-7 px-1.5 font-mono text-xs", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={ln.item_name || ""}
                      title={ln.item_name || ""}
                      className={cn("h-7 w-full px-1.5 text-xs", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={ln.item_code ? `${ln.qty.toLocaleString("en-US")} ${ln.unit_name || "คัน"}` : "0"}
                      className={cn("h-7 px-1.5 text-right font-mono text-xs", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  <TableCell className="p-0.5">
                    <Input
                      disabled
                      value={formatCurrency(ln.unit_cost)}
                      className={cn("h-7 px-1.5 text-right font-mono text-xs", LOCKED_INPUT_CLS)}
                    />
                  </TableCell>
                  {!p.isReadOnly && (
                    <TableCell className="p-0.5 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => p.onRemoveLine(idx)}
                        className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-100"
                        title="ลบรายการ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <StandardGlTabView entries={displayGlEntries} isPreview={p.glEntries.length === 0} />
      )}
    </div>
  )
}
