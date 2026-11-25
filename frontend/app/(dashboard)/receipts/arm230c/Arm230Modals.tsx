"use client"

import React, { useMemo, useState } from "react"
import { Search, X, AlertCircle, CheckCircle2, Printer, Coins } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm230AdvanceItem,
  Arm230CustomerItem,
  Arm230Detail,
  Arm230InvoiceItem,
  Arm230SettlementMode,
} from "./types"

interface Arm230CustomerSearchModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  customers: Arm230CustomerItem[]
  onSelect: (cust: Arm230CustomerItem) => void
}

export function Arm230CustomerSearchModal({
  open,
  onOpenChange,
  customers,
  onSelect,
}: Arm230CustomerSearchModalProps) {
  const [query, setQuery] = useState("")
  const [groupFilter, setGroupFilter] = useState<"ALL" | "1" | "2">("ALL")

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const qNoDash = q.replace(/-/g, "")
    return customers
      .filter((c) => {
        if (groupFilter !== "ALL" && c.customer_group !== groupFilter) return false
        if (!q) return true
        const hay = `${c.customer_code} ${c.customer_code_formatted} ${c.customer_name} ${c.address || ""}`.toLowerCase()
        return hay.includes(q) || hay.includes(qNoDash)
      })
      .slice(0, 150)
  }, [customers, query, groupFilter])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden text-xs">
        <DialogHeader className="px-4 py-3 border-b border-border bg-card">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-600" />
            ค้นหาข้อมูลลูกหนี้
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 border-b border-border bg-muted/30 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="พิมพ์รหัสลูกหนี้ หรือชื่อลูกหนี้..."
              className="h-7 pl-8 text-xs"
            />
          </div>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as "ALL" | "1" | "2")}
            className="h-7 px-2 rounded border border-border bg-background text-xs"
          >
            <option value="ALL">ทุกกลุ่มลูกหนี้</option>
            <option value="1">บุคคลธรรมดา</option>
            <option value="2">บริษัท / นิติบุคคล</option>
          </select>
        </div>

        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader className="bg-muted/70 sticky top-0">
              <TableRow>
                <TableHead className="w-28 font-bold">รหัสลูกหนี้</TableHead>
                <TableHead className="w-32 font-bold">ประเภท</TableHead>
                <TableHead className="font-bold">ชื่อลูกหนี้</TableHead>
                <TableHead className="font-bold">ที่อยู่</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    ไม่พบข้อมูลลูกหนี้ที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((c) => (
                  <TableRow
                    key={c.customer_code}
                    onClick={() => {
                      onSelect(c)
                      onOpenChange(false)
                    }}
                    className="cursor-pointer hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">
                      {c.customer_code_formatted}
                    </TableCell>
                    <TableCell className="py-1.5 text-muted-foreground">
                      {c.customer_group_label}
                    </TableCell>
                    <TableCell className="py-1.5 font-medium">{c.customer_name}</TableCell>
                    <TableCell className="py-1.5 text-muted-foreground truncate max-w-[240px]">
                      {c.address || "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-border bg-card">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            <X className="w-3.5 h-3.5 mr-1" /> ปิด
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


interface Arm230DetailModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  detail: Arm230Detail | null
  loading: boolean
  onPrint: () => void
  onMatchMore: (detail: Arm230Detail) => void
}

export function Arm230DetailModal({
  open,
  onOpenChange,
  detail,
  loading,
  onPrint,
  onMatchMore,
}: Arm230DetailModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[88vh] flex flex-col p-0 overflow-hidden text-xs">
        <DialogHeader className="px-4 py-3 border-b border-border bg-card">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-600" />
            รายละเอียดใบรับเงินล่วงหน้า / เครดิตโน๊ต และประวัติการตัดยอด
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-muted-foreground">กำลังโหลดรายละเอียดเอกสาร...</div>
          ) : !detail ? (
            <div className="py-12 text-center text-muted-foreground">ไม่พบข้อมูลเอกสาร</div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-muted/40 border border-border rounded-lg p-3">
                <div>
                  <div className="text-[11px] text-muted-foreground">ประเภทเอกสาร</div>
                  <div className="font-semibold">{detail.doc_code} — {detail.doc_name}</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">ปี / เลขที่ / ลำดับ</div>
                  <div className="font-mono font-bold text-blue-700 dark:text-blue-400">
                    {detail.year_2d}/{detail.advance_no}-{detail.seq_no}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">วันที่รับเงิน</div>
                  <div className="font-mono font-semibold">{detail.receipt_date || "-"}</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">สถานะ</div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">{detail.status_label}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-[11px] text-muted-foreground">ลูกหนี้</div>
                  <div className="font-semibold">
                    <span className="font-mono mr-1.5">{detail.customer_code_formatted}</span>
                    {detail.customer_name}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">ยอดรับเต็ม</div>
                  <div className="font-mono font-bold">{formatCurrency(detail.amount)} บาท</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">ยอดคงเหลือรอตัด</div>
                  <div className="font-mono font-bold text-emerald-600">{formatCurrency(detail.balance)} บาท</div>
                </div>
              </div>

              <div className="border border-border rounded-lg overflow-hidden">
                <div className="bg-muted/60 px-3 py-1.5 font-bold border-b border-border">
                  ประวัติการนำไปตัดยอดใบกำกับภาษี ({detail.allocations.length} รายการ)
                </div>
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                      <TableHead className="w-20 text-center font-bold">วันที่ตัดยอด</TableHead>
                      <TableHead className="w-40 font-bold">ประเภทรายการตัด</TableHead>
                      <TableHead className="w-36 font-bold">ใบกำกับภาษี</TableHead>
                      <TableHead className="w-24 font-bold">แผนก</TableHead>
                      <TableHead className="w-28 text-right font-bold">จำนวนเงินตัด</TableHead>
                      <TableHead className="font-bold">หมายเหตุ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.allocations.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-20 text-center text-muted-foreground">
                          ยังไม่มีประวัติการตัดยอดใบกำกับภาษี
                        </TableCell>
                      </TableRow>
                    ) : (
                      detail.allocations.map((al, i) => (
                        <TableRow key={`${al.seq_no}-${al.invoice_no}-${i}`}>
                          <TableCell className="text-center font-mono py-1.5">{i + 1}</TableCell>
                          <TableCell className="text-center font-mono py-1.5">{al.applied_date || "-"}</TableCell>
                          <TableCell className="py-1.5">{al.apply_doc_code} {al.apply_doc_name}</TableCell>
                          <TableCell className="font-mono font-semibold py-1.5">{al.invoice_doc_code} / {al.invoice_no}</TableCell>
                          <TableCell className="py-1.5">{al.dept_code} {al.dept_name}</TableCell>
                          <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(al.applied_amount)}</TableCell>
                          <TableCell className="py-1.5 text-muted-foreground">{al.remark || "-"}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-border bg-card flex items-center justify-between">
          <div className="flex items-center gap-2">
            {detail && detail.balance > 0 && detail.status_code !== "CANCELLED" && (
              <Button
                type="button"
                size="sm"
                onClick={() => onMatchMore(detail)}
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> นำไปตัดยอดใบกำกับภาษี
              </Button>
            )}
            {detail && (
              <Button type="button" variant="outline" size="sm" onClick={onPrint} className="h-7 text-xs gap-1">
                <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสำคัญ
              </Button>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            <X className="w-3.5 h-3.5 mr-1" /> ปิด
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface Arm230SaveConfirmModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  advance: Arm230AdvanceItem | null
  invoices: Arm230InvoiceItem[]
  settlementMode: Arm230SettlementMode
  settleDate: string
  remark: string
  setRemark: (v: string) => void
  saving: boolean
  modalError: string | null
  onConfirm: () => void
}

const MODE_LABELS: Record<Arm230SettlementMode, string> = {
  NORMAL: "ตัดยอดปกติ",
  F1_ADV_OVER: "ปรับยอดรับล่วงหน้าเกินปิดใบกำกับ",
  F2_CN_BAL: "ออกลดหนี้ปิดยอดคงเหลือใบกำกับ",
  F3_CN_DISC: "ให้ส่วนลดเงินสดปิดยอดใบกำกับ",
}

export function Arm230SaveConfirmModal({
  open,
  onOpenChange,
  advance,
  invoices,
  settlementMode,
  settleDate,
  remark,
  setRemark,
  saving,
  modalError,
  onConfirm,
}: Arm230SaveConfirmModalProps) {
  const selected = invoices.filter((x) => x.selected && x.apply_amount > 0)
  const totalApply = selected.reduce((s, x) => s + Number(x.apply_amount || 0), 0)
  const advBefore = advance ? Number(advance.balance || 0) : 0
  const advAfter = Math.max(0, Math.round((advBefore - totalApply) * 100) / 100)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden text-xs">
        <DialogHeader className="px-4 py-3 border-b border-border bg-card">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ยืนยันการบันทึกตัดยอดเงินรับล่วงหน้า / เครดิตโน๊ต
          </DialogTitle>
        </DialogHeader>

        <div className="p-4 space-y-3">
          {advance && (
            <div className="bg-muted/40 border border-border rounded-lg p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">ใบรับล่วงหน้า / เครดิตโน๊ต:</span>
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                  {advance.doc_code} {advance.year_2d}/{advance.advance_no}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">วันที่ตัดยอด / รูปแบบ:</span>
                <span className="font-medium">{settleDate} · {MODE_LABELS[settlementMode]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">ยอดคงเหลือก่อนตัด:</span>
                <span className="font-mono font-semibold">{formatCurrency(advBefore)} บาท</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">ยอดตัดใบกำกับรวม ({selected.length} ฉบับ):</span>
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{formatCurrency(totalApply)} บาท</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1">
                <span className="font-semibold">ยอดรับล่วงหน้าคงเหลือหลังตัด:</span>
                <span className="font-mono font-bold text-emerald-600">{formatCurrency(advAfter)} บาท</span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              หมายเหตุการตัดยอด (ถ้ามี)
            </label>
            <Input
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              maxLength={60}
              placeholder="ระบุหมายเหตุเพิ่มเติม..."
              className="h-7 text-xs"
            />
          </div>

          {modalError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-border bg-card">
          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ยกเลิก
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={onConfirm}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกตัดยอด"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
