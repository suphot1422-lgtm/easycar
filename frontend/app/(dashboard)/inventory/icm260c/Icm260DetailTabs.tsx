"use client"

import React, { useMemo, useState } from "react"
import { BookOpen, Car, Loader2, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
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
import { Icm260GlLine, PendingGd2ItemLine, PendingGd2Vehicle } from "./types"

export type Icm260TabKey = "ITEMS" | "GL"

interface Icm260DetailTabsProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  activeTab: Icm260TabKey
  onTabChange: (t: Icm260TabKey) => void
  vehicles: PendingGd2Vehicle[]
  loadingPending: boolean
  selectedVehicles: PendingGd2Vehicle[]
  glEntries: Icm260GlLine[]
  toWhs: string
  onToggleVehicle: (v: PendingGd2Vehicle) => void
  onToggleAllVisible: (visible: PendingGd2Vehicle[], checked: boolean) => void
  onOpenPendingModal: () => void
  hasItemsError?: boolean
}

const COG_CATS = new Set(["1", "2", "3", "4", "5", "6", "7", "11"])
const VEHICLE_CATS = new Set(["A", "1", "2", "3", "4", "5", "6"])

export function Icm260DetailTabs(p: Icm260DetailTabsProps) {
  const [filterText, setFilterText] = useState("")

  const selectedSet = useMemo(
    () => new Set(p.selectedVehicles.map((v) => v.frame_no.trim().toUpperCase()).filter(Boolean)),
    [p.selectedVehicles]
  )

  const baseRows = useMemo(
    () => (p.isReadOnly ? p.selectedVehicles : p.vehicles),
    [p.isReadOnly, p.selectedVehicles, p.vehicles]
  )

  const filteredRows = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return baseRows
    return baseRows.filter((v) => {
      const firstItem = v.items?.[0]
      return [
        v.frame_no,
        v.engine_no,
        firstItem?.item_code || "",
        firstItem?.item_name || "",
        v.color_code,
        v.color_name,
        v.from_whs,
        v.to_whs,
        v.ref_doc_no,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    })
  }, [baseRows, filterText])

  const allVisibleSelected = useMemo(() => {
    if (p.isReadOnly || p.mode === "EDIT" || filteredRows.length === 0) return false
    return filteredRows.every((v) => selectedSet.has(v.frame_no.trim().toUpperCase()))
  }, [p.isReadOnly, p.mode, filteredRows, selectedSet])

  const selectedItems = useMemo<PendingGd2ItemLine[]>(
    () => p.selectedVehicles.flatMap((v) => v.items || []),
    [p.selectedVehicles]
  )

  const previewGlLines: Icm260GlLine[] = useMemo(() => {
    if (p.glEntries.length > 0) return p.glEntries
    if (selectedItems.length === 0) return []
    let wrkvat = 0
    let wrkcst = 0
    let wrkadd = 0
    for (const it of selectedItems) {
      const cat = (it.item_cat || "").trim()
      if (COG_CATS.has(cat) || !cat) {
        const amt = (it.cost1 || 0) + (it.cost2 || 0)
        wrkvat += amt
        if (VEHICLE_CATS.has(cat) || !cat) wrkcst += amt
        else wrkadd += amt
      }
    }
    wrkvat = Math.round(wrkvat * 100) / 100
    wrkcst = Math.round(wrkcst * 100) / 100
    wrkadd = Math.round(wrkadd * 100) / 100
    if (wrkvat === 0) return []

    const twh = (selectedItems[0]?.to_whs || p.toWhs || "").trim().toUpperCase()
    const twhBrn = twh.startsWith("W") && twh.length >= 3 ? twh.slice(1, 3) : "00"
    const twhPfx = `${twhBrn}01`

    const out: Icm260GlLine[] = [
      { seq_no: 1, account_code: "072100", account_name: "สินค้า-รถยนต์", prefix_code: twhPfx, dcr: "D", amount: wrkvat, narration: "รับโอนสินค้าระหว่างสาขา" },
      { seq_no: 2, account_code: "912100", account_name: "สินค้าคงเหลือ-รถยนต์", prefix_code: twhPfx, dcr: "C", amount: wrkvat, narration: "โอนกลับบัญชีคุมสินค้าคงเหลือ" },
    ]
    let seq = 3
    if (wrkcst !== 0) {
      out.push({ seq_no: seq++, account_code: "911100", account_name: "ต้นทุนหลัก-รถยนต์", prefix_code: twhPfx, dcr: "D", amount: wrkcst, narration: "บันทึกต้นทุนหลักรถยนต์" })
    }
    if (wrkadd !== 0) {
      out.push({ seq_no: seq++, account_code: "911110", account_name: "ต้นทุนหลัก-ต่อเติมรถยนต์", prefix_code: twhPfx, dcr: "D", amount: wrkadd, narration: "บันทึกต้นทุนต่อเติมรถยนต์" })
    }
    out.push(
      { seq_no: seq++, account_code: "912102", account_name: "สินค้าระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์", prefix_code: "0001", dcr: "D", amount: wrkvat, narration: "ปิดบัญชีสินค้าระหว่างขนส่ง" },
      { seq_no: seq++, account_code: "072102", account_name: "สินค้าระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์", prefix_code: "0001", dcr: "C", amount: wrkvat, narration: "ตัดสินค้าระหว่างขนส่งออก" },
      { seq_no: seq++, account_code: "911102", account_name: "ต้นทุนหลัก ระหว่างขนส่ง(ระหว่างสาขา)-รถยนต์", prefix_code: "0001", dcr: "C", amount: wrkvat, narration: "ล้างต้นทุนระหว่างขนส่ง" }
    )
    return out
  }, [p.glEntries, selectedItems, p.toWhs])

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs",
        p.hasItemsError && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-700"
      )}
    >
      {/* แถบแท็บด้านบนเหมือนหน้า รับจากบริษัทขนส่ง */}
      <div className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => p.onTabChange("ITEMS")}
            className={cn(
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
              p.activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 border text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            {p.isReadOnly
              ? `2. รายการรถยนต์ที่โอนรับเข้าคลัง (${baseRows.length} คัน)`
              : `2. เลือกรถยนต์ค้างรับจากคลังระหว่างทาง (${baseRows.length} คัน)`}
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
              "h-7 px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors",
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
                onClick={p.onOpenPendingModal}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                ค้นหารถรอรับโอน (F4)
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
              {p.loadingPending && !p.isReadOnly && baseRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-600" />
                    กำลังโหลดรายการรถยนต์ค้างรับโอนเข้าคลัง {p.toWhs}...
                  </TableCell>
                </TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-12 text-center text-muted-foreground">
                    {filterText.trim()
                      ? `ไม่พบรถยนต์ที่ตรงกับ "${filterText.trim()}"`
                      : `ไม่มีรายการรถยนต์ค้างรับโอนสำหรับคลังปลายทาง ${p.toWhs}`}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((v, idx) => {
                  const key = v.frame_no.trim().toUpperCase()
                  const checked = selectedSet.has(key)
                  const firstItem = v.items?.[0]
                  return (
                    <TableRow
                      key={`${v.frame_no}-${idx}`}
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
                          {firstItem?.item_code || "-"}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                          {firstItem?.item_name || "-"}
                          {(v.items?.length || 0) > 1 && (
                            <span className="ml-1 text-[10px] text-blue-600 font-semibold">
                              (+{v.items.length - 1} รายการ)
                            </span>
                          )}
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
                        {formatCurrency(v.total_cost)}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.from_whs || "GD2"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {v.to_whs || p.toWhs}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.ref_doc_no ? formatDocNo(v.ref_doc_no) : "-"}
                      </TableCell>

                      <TableCell className="py-1.5 text-center font-mono text-slate-700 dark:text-slate-300">
                        {v.ref_doc_date_formatted || "-"}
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
    </div>
  )
}
