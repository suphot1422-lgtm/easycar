"use client"

import { Fuel, CheckCircle2, Clock } from "lucide-react"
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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import type { CouponItem } from "./types"

interface Crm200DetailTabsProps {
  items: CouponItem[]
  activeItem: CouponItem | null
  couponNo: string
  cutDate: string
  couponNoError: boolean
  cutDateError: boolean
  onSelectActiveItem: (item: CouponItem) => void
  onCouponNoChange: (val: string) => void
  onCutDateChange: (val: string) => void
}

export function Crm200DetailTabs({
  items,
  activeItem,
  couponNo,
  cutDate,
  couponNoError,
  cutDateError,
  onSelectActiveItem,
  onCouponNoChange,
  onCutDateChange,
}: Crm200DetailTabsProps) {
  const totalAmount = items.reduce((acc, it) => acc + (it.amount || 0), 0)

  return (
    <div className="mx-3.5 my-2.5 flex-1 min-h-0 flex flex-col rounded-lg border border-border bg-card overflow-hidden shadow-2xs">
      {/* Toolbar หัวส่วนที่ 2 */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Fuel className="h-4 w-4 text-emerald-600" />
          <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
            2. รายการคูปองน้ำมัน / ของแถมจากใบขอซื้อ และบันทึกเลขที่คูปอง
          </span>
        </div>
        {activeItem && (
          <Badge
            variant="outline"
            className={cn(
              "text-[11px]",
              activeItem.is_cut
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-amber-300 bg-amber-50 text-amber-700"
            )}
          >
            {activeItem.is_cut ? "ตัดคูปองแล้ว (โหมดแก้ไข)" : "รอตัดคูปอง (โหมดบันทึกใหม่)"}
          </Badge>
        )}
      </div>

      {/* ฟอร์มกรอกเลขที่คูปอง + วันที่ตัดคูปอง (Inline Horizontal) */}
      {activeItem && (
        <div className="px-3.5 py-2.5 border-b border-border/60 bg-emerald-50/40 dark:bg-emerald-950/20 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
            <div className="md:col-span-4 flex items-center gap-2">
              <span className="text-muted-foreground font-medium whitespace-nowrap">
                รายการคูปอง:
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {activeItem.coupon_code} — {activeItem.coupon_name}
              </span>
            </div>

            <div className="md:col-span-4 flex items-center gap-2">
              <span className="text-muted-foreground font-medium whitespace-nowrap">
                เลขที่คูปอง *
              </span>
              <Input
                value={couponNo}
                maxLength={13}
                onChange={(e) => onCouponNoChange(e.target.value)}
                placeholder="กรอกเลขที่คูปอง (ไม่เกิน 13 หลัก)"
                className={cn(
                  "h-7 text-xs font-mono bg-background flex-1",
                  couponNoError &&
                    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                )}
              />
            </div>

            <div className="md:col-span-4 flex items-center gap-2">
              <span className="text-muted-foreground font-medium whitespace-nowrap">
                วันที่ตัดคูปอง *
              </span>
              <div
                className={cn(
                  "w-32 rounded",
                  cutDateError &&
                    "ring-1 ring-rose-400 bg-rose-50 dark:bg-rose-950/50"
                )}
              >
                <AS400DatePicker value={cutDate} onChange={onCutDateChange} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ตารางรายการคูปองในใบขอซื้อ */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-muted/50 sticky top-0 z-10 border-b border-border">
            <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
              <TableHead className="w-10 text-center py-1.5 px-1 font-bold">#</TableHead>
              <TableHead className="py-1.5 px-2 font-bold">รหัสคูปอง</TableHead>
              <TableHead className="py-1.5 px-2 font-bold">รายละเอียด</TableHead>
              <TableHead className="py-1.5 px-2 font-bold text-right">จำนวน</TableHead>
              <TableHead className="py-1.5 px-2 font-bold text-right">ราคา/หน่วย</TableHead>
              <TableHead className="py-1.5 px-2 font-bold text-right">รวมเงิน (บาท)</TableHead>
              <TableHead className="py-1.5 px-2 font-bold">เลขที่คูปอง</TableHead>
              <TableHead className="py-1.5 px-2 font-bold text-center">วันที่ตัด</TableHead>
              <TableHead className="py-1.5 px-2 font-bold text-center">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  กรุณาเลือกใบขอซื้อรถยนต์จากปุ่ม &quot;ค้นหา&quot; ด้านบน เพื่อแสดงรายการคูปอง
                </TableCell>
              </TableRow>
            ) : (
              items.map((it, idx) => {
                const isSelected =
                  activeItem &&
                  activeItem.order_no === it.order_no &&
                  activeItem.seq_no === it.seq_no &&
                  activeItem.coupon_code === it.coupon_code
                return (
                  <TableRow
                    key={`${it.order_no}-${it.seq_no}-${it.coupon_code}-${idx}`}
                    onClick={() => onSelectActiveItem(it)}
                    className={cn(
                      "cursor-pointer divide-x divide-slate-200/70 dark:divide-slate-700/70 transition-colors",
                      isSelected
                        ? "bg-emerald-50/80 dark:bg-emerald-950/30 font-medium"
                        : "hover:bg-blue-50/60 dark:hover:bg-slate-800/60"
                    )}
                  >
                    <TableCell className="text-center py-1.5 px-1 font-mono text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 font-mono">{it.coupon_code}</TableCell>
                    <TableCell className="py-1.5 px-2">{it.coupon_name}</TableCell>
                    <TableCell className="py-1.5 px-2 text-right font-mono">
                      {it.qty}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-right font-mono">
                      {formatCurrency(it.unit_price)}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-right font-mono font-semibold">
                      {formatCurrency(it.amount)}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 font-mono">
                      {it.coupon_no || "-"}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-center font-mono">
                      {it.cut_date || "-"}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-center">
                      {it.is_cut ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" /> ตัดแล้ว
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                          <Clock className="h-3.5 w-3.5" /> รอตัดคูปอง
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* แถบสรุปยอดท้ายตาราง */}
      <div className="flex flex-wrap items-center justify-between px-3.5 py-2 border-t border-border bg-muted/30 shrink-0 text-xs">
        <div className="text-muted-foreground">
          จำนวนเงินตัวอักษร:{" "}
          <span className="font-semibold text-foreground">
            {totalAmount > 0 ? thaiBahtText(totalAmount) : "ศูนย์บาทถ้วน"}
          </span>
        </div>
        <div className="flex items-center gap-4 font-medium">
          <span>
            จำนวนรายการ: <strong className="font-mono">{items.length}</strong> รายการ
          </span>
          <span>
            รวมมูลค่าคูปอง:{" "}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400 text-sm">
              {formatCurrency(totalAmount)}
            </strong>{" "}
            บาท
          </span>
        </div>
      </div>
    </div>
  )
}
