"use client"

import React, { useState } from "react"
import { BookOpen, Car, Plus, Search, Trash2 } from "lucide-react"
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

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
        <div className="flex items-center gap-1">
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

          {p.glEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setTab("GL")}
              className={cn(
                "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
                tab === "GL"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
              )}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>รายการลงบัญชีแยกประเภท ({p.glEntries.length})</span>
            </button>
          )}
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
        <div className="flex-1 min-h-0 overflow-auto bg-card">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
              <TableRow className="h-8">
                <TableHead className="w-14 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-24 font-bold">รหัสบัญชี</TableHead>
                <TableHead className="w-20 font-bold">สาขา/แผนก</TableHead>
                <TableHead className="w-20 text-center font-bold">ด้านบัญชี</TableHead>
                <TableHead className="w-32 text-right font-bold">จำนวนเงิน (บาท)</TableHead>
                <TableHead className="font-bold">คำอธิบายรายการบัญชี</TableHead>
                <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.glEntries.map((g, i) => (
                <TableRow key={`${g.seq_no}-${i}`} className="border-b">
                  <TableCell className="text-center font-mono">{g.seq_no}</TableCell>
                  <TableCell className="font-mono font-bold">{g.account_code}</TableCell>
                  <TableCell className="font-mono">{g.prefix || "-"}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={g.dcr === "D" ? "default" : "secondary"} className="text-[11px]">
                      {g.dcr === "D" ? "เดบิต" : "เครดิต"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold">{formatCurrency(g.amount)}</TableCell>
                  <TableCell>{g.narration}</TableCell>
                  <TableCell className="text-center">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full border text-[11px] font-medium",
                        g.status === "A"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                          : "bg-rose-50 text-rose-700 border-rose-300"
                      )}
                    >
                      {g.status === "A" ? "ปกติ" : "ยกเลิก"}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
