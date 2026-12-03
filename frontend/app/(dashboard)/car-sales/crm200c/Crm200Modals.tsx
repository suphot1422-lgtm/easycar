"use client"

import { useState, useEffect } from "react"
import { Search, AlertTriangle, Printer, X } from "lucide-react"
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import type { CouponItem } from "./types"

interface OrderSearchModalProps {
  open: boolean
  companyCode: string
  branchCode: string
  onClose: () => void
  onSelect: (item: CouponItem) => void
}

export function OrderSearchModal({
  open,
  companyCode,
  branchCode,
  onClose,
  onSelect,
}: OrderSearchModalProps) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<CouponItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (companyCode && companyCode !== "ALL") params.append("company_code", companyCode)
        if (branchCode && branchCode !== "ALL") params.append("branch_code", branchCode)
        if (query.trim()) params.append("search", query.trim())
        const res = await fetch(`/api/car/crm200c/pending-orders?${params.toString()}`)
        if (res.ok) {
          const data = await res.json()
          setItems(data.items || [])
        }
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, query, companyCode, branchCode])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold">
            ค้นหาใบขอซื้อรถยนต์ที่รอตัดคูปองน้ำมัน
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 border-b border-border bg-muted/20 shrink-0">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="พิมพ์เลขที่ใบขอซื้อ, ชื่อลูกค้า, เลขคัสซี, รหัสคูปอง เพื่อกรองทันที..."
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-muted/60 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1.5 px-2 font-bold">เลขที่ใบขอซื้อ</TableHead>
                <TableHead className="py-1.5 px-2 font-bold text-center">วันที่ขอซื้อ</TableHead>
                <TableHead className="py-1.5 px-2 font-bold">ลูกค้า</TableHead>
                <TableHead className="py-1.5 px-2 font-bold">เลขคัสซี / เครื่อง</TableHead>
                <TableHead className="py-1.5 px-2 font-bold">คูปอง</TableHead>
                <TableHead className="py-1.5 px-2 font-bold text-right">จำนวนเงิน</TableHead>
                <TableHead className="py-1.5 px-2 font-bold text-center w-20">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    ไม่พบใบขอซื้อที่รอตัดคูปอง
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it, idx) => (
                  <TableRow
                    key={`${it.order_no}-${it.seq_no}-${it.coupon_code}-${idx}`}
                    onDoubleClick={() => onSelect(it)}
                    className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 cursor-pointer"
                  >
                    <TableCell className="py-1.5 px-2 font-mono font-semibold">
                      {it.order_no}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-center font-mono">
                      {it.order_date}
                    </TableCell>
                    <TableCell className="py-1.5 px-2">
                      <div className="font-medium">{it.customer_name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {it.customer_code}
                      </div>
                    </TableCell>
                    <TableCell className="py-1.5 px-2 font-mono text-[11px]">
                      <div>{it.chassis_no || "-"}</div>
                      <div className="text-muted-foreground">{it.engine_no || "-"}</div>
                    </TableCell>
                    <TableCell className="py-1.5 px-2">
                      <div className="font-mono">{it.coupon_code}</div>
                      <div className="text-[11px] text-muted-foreground">{it.coupon_name}</div>
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-right font-mono font-semibold">
                      {formatCurrency(it.amount)}
                    </TableCell>
                    <TableCell className="py-1.5 px-2 text-center">
                      <Button
                        size="sm"
                        onClick={() => onSelect(it)}
                        className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                      >
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="px-4 py-2 border-t border-border bg-muted/20 shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


interface CancelConfirmModalProps {
  open: boolean
  target: CouponItem | null
  cancelling: boolean
  onClose: () => void
  onConfirm: () => void
}

export function CancelConfirmModal({
  open,
  target,
  cancelling,
  onClose,
  onConfirm,
}: CancelConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm text-rose-700">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            ยืนยันการยกเลิกตัดคูปองน้ำมัน
          </DialogTitle>
        </DialogHeader>
        {target && (
          <div className="text-xs space-y-2 py-2">
            <p>
              คุณต้องการยกเลิกการตัดคูปองของใบขอซื้อเลขที่{" "}
              <strong className="font-mono">{target.order_no}</strong> ใช่หรือไม่?
            </p>
            <div className="rounded border border-border bg-muted/30 p-2.5 space-y-1">
              <div>
                ลูกค้า: <strong>{target.customer_name}</strong>
              </div>
              <div>
                คูปอง: <strong className="font-mono">{target.coupon_code}</strong> ({target.coupon_name})
              </div>
              <div>
                เลขที่คูปองเดิม: <strong className="font-mono text-rose-600">{target.coupon_no}</strong>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              เมื่อยกเลิกแล้ว รายการนี้จะกลับสู่สถานะ &quot;รอตัดคูปอง&quot; ทันที
            </p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            ยกเลิก (F12)
          </Button>
          <Button
            size="sm"
            disabled={cancelling}
            onClick={onConfirm}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
          >
            {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกการตัดคูปอง"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface PrintVoucherModalProps {
  open: boolean
  target: CouponItem | null
  onClose: () => void
  onPrint: () => void
}

export function PrintVoucherModal({
  open,
  target,
  onClose,
  onPrint,
}: PrintVoucherModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="h-4 w-4 text-slate-700" />
            ตัวอย่างก่อนพิมพ์ — ใบสำคัญตัดคูปองน้ำมัน/ของแถม
          </DialogTitle>
        </DialogHeader>

        {target && (
          <div
            id="printable-coupon-voucher"
            className="flex-1 overflow-auto border border-border rounded p-4 bg-white text-slate-900 text-xs"
          >
            <div className="header text-center border-b-2 border-slate-900 pb-2 mb-3">
              <h1 className="text-base font-bold m-0">
                {target.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
              </h1>
              <h2 className="text-sm font-semibold m-0 mt-0.5 text-slate-700">
                ใบสำคัญตัดคูปองน้ำมัน / ของแถมจากใบขอซื้อรถยนต์
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded p-2.5 mb-3 text-xs">
              <div>
                <span className="text-slate-500">เลขที่ใบขอซื้อ:</span>{" "}
                <strong className="font-mono">{target.order_no}</strong>
              </div>
              <div>
                <span className="text-slate-500">วันที่ขอซื้อ:</span>{" "}
                <strong className="font-mono">{target.order_date}</strong>
              </div>
              <div>
                <span className="text-slate-500">ลูกค้า:</span>{" "}
                <strong>
                  {target.customer_code} — {target.customer_name}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">สาขา / แผนก:</span>{" "}
                <strong>
                  {target.branch_code} {target.branch_name} / {target.department_code || "-"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">เลขคัสซี:</span>{" "}
                <strong className="font-mono">{target.chassis_no || "-"}</strong>
              </div>
              <div>
                <span className="text-slate-500">เลขเครื่อง:</span>{" "}
                <strong className="font-mono">{target.engine_no || "-"}</strong>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-300 text-xs mb-3">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">รหัสคูปอง</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">รายละเอียด</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">เลขที่คูปอง</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">วันที่ตัด</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">
                    {target.coupon_code}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">{target.coupon_name}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono font-bold">
                    {target.coupon_no || "-"}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                    {target.cut_date || "-"}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">
                    {formatCurrency(target.amount)}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="text-xs font-medium mb-8">
              จำนวนเงินตัวอักษร: <strong>{thaiBahtText(target.amount || 0)}</strong>
            </div>

            <div className="grid grid-cols-3 gap-8 text-center pt-6 text-[11px]">
              <div>
                <div className="border-b border-dashed border-slate-400 h-8 mb-1" />
                <div>ผู้บันทึกตัดคูปอง</div>
              </div>
              <div>
                <div className="border-b border-dashed border-slate-400 h-8 mb-1" />
                <div>ผู้ตรวจสอบ</div>
              </div>
              <div>
                <div className="border-b border-dashed border-slate-400 h-8 mb-1" />
                <div>ผู้รับคูปอง</div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            <X className="h-3.5 w-3.5 mr-1" /> ปิด (F12)
          </Button>
          <Button
            size="sm"
            onClick={onPrint}
            className="h-7 text-xs bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 mr-1" /> พิมพ์เอกสาร
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
