"use client"

import React, { useMemo } from "react"
import { Car } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { StandardGlTabButton, StandardGlTabView } from "@/components/StandardGlTabView"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { Icm230GlLine, Icm230LineItem } from "./types"

export type Icm230TabKey = "ITEMS" | "GL"

interface Icm230DetailTableProps {
  activeTab: Icm230TabKey
  onTabChange: (t: Icm230TabKey) => void
  items: Icm230LineItem[]
  glEntries: Icm230GlLine[]
  transferAmount: number
  loadingItems?: boolean
}

export function Icm230DetailTable(p: Icm230DetailTableProps) {
  const totalQty = p.items.reduce((s, it) => s + (it.qty || 0), 0)
  const totalCost = Math.round(p.items.reduce((s, it) => s + (it.total_amount || it.unit_cost || 0), 0) * 100) / 100

  const previewGlLines: Icm230GlLine[] = useMemo(() => {
    if (p.glEntries.length > 0) return p.glEntries
    if (totalCost <= 0) return []
    const fwh = (p.items[0]?.from_whs || "GD3").trim()
    const twh = (p.items[0]?.to_whs || "W00").trim()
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
  }, [p.glEntries, p.items, totalCost])

  return (
    <div className="flex-1 min-h-0 flex flex-col rounded-md border bg-card shadow-xs overflow-hidden text-xs">
      {/* แถบแท็บด้านบนตาราง */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => p.onTabChange("ITEMS")}
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
              p.activeTab === "ITEMS"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            )}
          >
            <Car className="w-3.5 h-3.5" />
            <span>2. รายการสินค้าและอุปกรณ์ในตัวรถ ({p.items.length})</span>
          </button>

          <StandardGlTabButton
            active={p.activeTab === "GL"}
            count={previewGlLines.length}
            onClick={() => p.onTabChange("GL")}
          />
        </div>

        <span className="text-[11px] text-muted-foreground">
          {p.activeTab === "ITEMS"
            ? "รายการดึงอัตโนมัติจากยอดคงเหลือในคลังอู่ต่อเติมตามเลขคัสซีที่เลือก"
            : "คู่บัญชีแยกประเภทที่ระบบบันทึกอัตโนมัติเมื่อโอนรถกลับคลังสาขา"}
        </span>
      </div>

      {/* พื้นที่ตารางเลื่อน Scroll ภายในเท่านั้น */}
      {p.activeTab === "ITEMS" ? (
        <div className="flex-1 min-h-0 overflow-auto bg-card">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
              <TableRow className="text-[11px]">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                <TableHead className="w-16 text-center font-bold">ต้นทาง</TableHead>
                <TableHead className="w-16 text-center font-bold">ปลายทาง</TableHead>
                <TableHead className="w-36 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">ชื่อรุ่น / รายละเอียด</TableHead>
                <TableHead className="w-40 font-bold">เลขคัสซี</TableHead>
                <TableHead className="w-32 font-bold">เลขเครื่อง</TableHead>
                <TableHead className="w-16 text-center font-bold">สี</TableHead>
                <TableHead className="w-20 text-right font-bold">จำนวนหลัก</TableHead>
                <TableHead className="w-20 text-right font-bold">จำนวนรอง</TableHead>
                <TableHead className="w-28 text-right font-bold">มูลค่าทุน (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.loadingItems ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-28 text-center text-muted-foreground">
                    กำลังดึงรายการรถยนต์จากคลังอู่ต่อเติม...
                  </TableCell>
                </TableRow>
              ) : p.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-28 text-center text-muted-foreground">
                    กรุณาระบุหรือค้นหาเลขคัสซีรถยนต์จากคลังต้นทาง เพื่อดึงรายการรับเข้าคลังปลายทาง
                  </TableCell>
                </TableRow>
              ) : (
                p.items.map((it, idx) => (
                  <TableRow key={`${it.seq_no}-${it.item_code}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <TableCell className="text-center font-mono font-semibold">{idx + 1}</TableCell>
                    <TableCell className="text-center">
                      {it.status === "I" ? (
                        <Badge className="bg-rose-50 text-rose-700 border-rose-300 text-[10px] px-2 py-0 rounded-full border">ยกเลิก</Badge>
                      ) : (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-2 py-0 rounded-full border">ปกติ</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono">{it.from_whs}</TableCell>
                    <TableCell className="text-center font-mono font-semibold text-blue-700 dark:text-blue-400">{it.to_whs}</TableCell>
                    <TableCell className="font-mono font-semibold">{it.item_code}</TableCell>
                    <TableCell>{it.item_name || "-"}</TableCell>
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{it.frame_no}</TableCell>
                    <TableCell className="font-mono">{it.engine_no || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{it.color_code || "-"}</TableCell>
                    <TableCell className="text-right font-mono">{(it.qty || 0).toLocaleString("th-TH")}</TableCell>
                    <TableCell className="text-right font-mono">{(it.qty2 || 0).toLocaleString("th-TH")}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">{formatCurrency(it.total_amount || it.unit_cost)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <StandardGlTabView entries={previewGlLines} isPreview={p.glEntries.length === 0} />
      )}

      {/* แถบสรุปยอดท้ายตาราง (shrink-0) */}
      <div className="shrink-0 px-4 py-2 border-t bg-slate-50/80 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="text-muted-foreground">
          จำนวนรายการทั้งหมด <span className="font-semibold text-foreground">{p.items.length}</span> รายการ · รวมจำนวน{" "}
          <span className="font-mono font-bold text-foreground">{totalQty.toLocaleString("th-TH")}</span> คัน
        </div>
        <div className="flex items-center gap-4">
          <div>
            <span className="text-muted-foreground mr-1.5">ค่าขนส่ง:</span>
            <span className="font-mono font-semibold text-foreground">{formatCurrency(p.transferAmount)} บาท</span>
          </div>
          <div className="pl-3 border-l border-border">
            <span className="text-muted-foreground mr-1.5">มูลค่าทุนรวม:</span>
            <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalCost)} บาท
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
