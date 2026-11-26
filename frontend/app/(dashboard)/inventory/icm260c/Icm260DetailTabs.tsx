"use client"

import React, { useMemo } from "react"
import { BookOpen, Package } from "lucide-react"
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
import { Icm260GlLine, PendingGd2ItemLine } from "./types"

export type Icm260TabKey = "ITEMS" | "GL"

interface Icm260DetailTabsProps {
  activeTab: Icm260TabKey
  onTabChange: (t: Icm260TabKey) => void
  items: PendingGd2ItemLine[]
  glEntries: Icm260GlLine[]
  hasItemsError?: boolean
}

const COG_CATS = new Set(["1", "2", "3", "4", "5", "6", "7", "11"])
const VEHICLE_CATS = new Set(["A", "1", "2", "3", "4", "5", "6"])

export function Icm260DetailTabs(p: Icm260DetailTabsProps) {
  const previewGlLines: Icm260GlLine[] = useMemo(() => {
    if (p.glEntries.length > 0) return p.glEntries
    if (p.items.length === 0) return []
    let wrkvat = 0
    let wrkcst = 0
    let wrkadd = 0
    for (const it of p.items) {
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

    const twh = (p.items[0]?.to_whs || "").trim().toUpperCase()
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
  }, [p.glEntries, p.items])

  const totalQty = useMemo(
    () => p.items.reduce((acc, it) => acc + (it.qty1 || 0) + (it.qty2 || 0), 0),
    [p.items]
  )
  const totalCost = useMemo(
    () => p.items.reduce((acc, it) => acc + (it.cost1 || 0) + (it.cost2 || 0), 0),
    [p.items]
  )
  const totalDr = useMemo(
    () => previewGlLines.filter((g) => g.dcr === "D").reduce((a, g) => a + (g.amount || 0), 0),
    [previewGlLines]
  )
  const totalCr = useMemo(
    () => previewGlLines.filter((g) => g.dcr === "C").reduce((a, g) => a + (g.amount || 0), 0),
    [previewGlLines]
  )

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
            onClick={() => p.onTabChange("ITEMS")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              p.activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <Package className="w-3.5 h-3.5" />
            <span>1. รายการสินค้าที่จะรับโอนเข้าคลัง ({p.items.length})</span>
          </button>

          <button
            type="button"
            onClick={() => p.onTabChange("GL")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
              p.activeTab === "GL"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>2. การลงบัญชีแยกประเภท ({previewGlLines.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
          <span>
            จำนวนรวม: <strong className="font-mono text-foreground">{totalQty.toLocaleString("en-US")}</strong>
          </span>
          <span>
            ต้นทุนรวม:{" "}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalCost)}
            </strong>{" "}
            บาท
          </span>
        </div>
      </div>

      {p.activeTab === "ITEMS" && (
        <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
          <Table className="w-full text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
              <TableRow className="text-[11px]">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-32 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[200px] font-bold">ชื่อสินค้า / รุ่นรถยนต์</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี</TableHead>
                <TableHead className="w-36 font-bold">เลขเครื่อง</TableHead>
                <TableHead className="w-24 text-center font-bold">คลังต้นทาง</TableHead>
                <TableHead className="w-24 text-center font-bold">คลังปลายทาง</TableHead>
                <TableHead className="w-16 text-right font-bold">จำนวน 1</TableHead>
                <TableHead className="w-16 text-right font-bold">จำนวน 2</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุนหลัก</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุนเพิ่มเติม</TableHead>
                <TableHead className="w-32 text-right font-bold">รวมต้นทุน (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
                    กรุณาเลือกเลขคัสซีรถรอรับโอนจากปุ่มค้นหาด้านบน เพื่อโหลดรายการสินค้าเข้าตาราง
                  </TableCell>
                </TableRow>
              ) : (
                p.items.map((it, idx) => (
                  <TableRow key={`${it.seq_no}-${it.item_code}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <TableCell className="text-center font-mono font-bold">{idx + 1}</TableCell>
                    <TableCell className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {it.item_code}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{it.item_name || "-"}</div>
                      {it.color_name && (
                        <div className="text-[11px] text-muted-foreground">
                          สี: {it.color_code} {it.color_name}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono">{it.frame_no}</TableCell>
                    <TableCell className="font-mono text-muted-foreground">{it.engine_no || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px]">
                        {it.from_whs === "GD2" ? "ระหว่างทาง" : it.from_whs}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge className="bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-50 text-[10px]">
                        {it.to_whs}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">{it.qty1.toLocaleString("en-US")}</TableCell>
                    <TableCell className="text-right font-mono">{it.qty2.toLocaleString("en-US")}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(it.cost1)}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(it.cost2)}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(it.total_cost)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {p.activeTab === "GL" && (
        <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
          <Table className="w-full text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
              <TableRow className="text-[11px]">
                <TableHead className="w-14 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-28 font-bold">รหัสบัญชี</TableHead>
                <TableHead className="min-w-[220px] font-bold">ชื่อบัญชีแยกประเภท</TableHead>
                <TableHead className="w-24 text-center font-bold">คำนำหน้า</TableHead>
                <TableHead className="w-28 text-right font-bold">เดบิต (บาท)</TableHead>
                <TableHead className="w-28 text-right font-bold">เครดิต (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {previewGlLines.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    ไม่มีรายการลงบัญชีแยกประเภท
                  </TableCell>
                </TableRow>
              ) : (
                previewGlLines.map((gl) => (
                  <TableRow key={`${gl.seq_no}-${gl.account_code}-${gl.dcr}`} className={gl.status === "I" ? "opacity-50" : ""}>
                    <TableCell className="text-center font-mono">{gl.seq_no}</TableCell>
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {gl.account_code}
                    </TableCell>
                    <TableCell className="font-medium">{gl.account_name || "-"}</TableCell>
                    <TableCell className="text-center font-mono text-muted-foreground">{gl.prefix_code || "-"}</TableCell>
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

      {p.activeTab === "GL" && previewGlLines.length > 0 && (
        <div className="px-4 py-1.5 border-t bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-end gap-6 text-xs shrink-0">
          <span>
            รวมเดบิต:{" "}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalDr)}
            </strong>
          </span>
          <span>
            รวมเครดิต:{" "}
            <strong className="font-mono text-rose-700 dark:text-rose-400">
              {formatCurrency(totalCr)}
            </strong>
          </span>
        </div>
      )}
    </div>
  )
}
