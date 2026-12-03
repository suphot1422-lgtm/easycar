"use client"

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Search, AlertTriangle } from "lucide-react"
import { BookingLookupItem, VendorLookupItem, Crm250OrderSummary } from "./types"

interface BookingModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  search: string
  onSearchChange: (v: string) => void
  loading: boolean
  items: BookingLookupItem[]
  onSelect: (b: BookingLookupItem) => void
}

export function Crm250BookingLookupModal({
  open,
  onOpenChange,
  search,
  onSearchChange,
  loading,
  items,
  onSelect,
}: BookingModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[82vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-blue-900 dark:text-blue-300">
            ค้นหาใบสั่งจองรถยนต์
          </DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            autoFocus
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="พิมพ์เลขที่ใบจอง / ชื่อลูกค้า / เลขตัวถัง / แบบรถ เพื่อค้นหาทันที..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="flex-1 min-h-0 overflow-auto border rounded-md">
          <Table className="text-xs">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0">
              <TableRow>
                <TableHead className="py-1.5">ปี/เลขที่จอง</TableHead>
                <TableHead className="py-1.5">วันที่</TableHead>
                <TableHead className="py-1.5">ลูกค้า</TableHead>
                <TableHead className="py-1.5">แบบรถ / สี</TableHead>
                <TableHead className="py-1.5">เลขตัวถัง</TableHead>
                <TableHead className="py-1.5 text-center">รอสั่ง</TableHead>
                <TableHead className="py-1.5 text-right">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-slate-400">
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-slate-400">
                    ไม่พบใบสั่งจองที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                items.map((b) => (
                  <TableRow
                    key={`${b.booking_year}-${b.booking_order_no}`}
                    className="hover:bg-blue-50/70 cursor-pointer"
                    onDoubleClick={() => onSelect(b)}
                  >
                    <TableCell className="py-1.5 font-mono font-semibold">
                      {b.booking_year}/{b.booking_order_no}
                    </TableCell>
                    <TableCell className="py-1.5 font-mono">{b.booking_date_formatted}</TableCell>
                    <TableCell className="py-1.5">{b.customer_name}</TableCell>
                    <TableCell className="py-1.5">
                      {b.model_name} ({b.color_name || b.color_code})
                    </TableCell>
                    <TableCell className="py-1.5 font-mono">{b.chassis_no}</TableCell>
                    <TableCell className="py-1.5 text-center font-semibold text-emerald-700">
                      {b.pending_count}
                    </TableCell>
                    <TableCell className="py-1.5 text-right">
                      <Button
                        size="sm"
                        onClick={() => onSelect(b)}
                        className="h-6 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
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
      </DialogContent>
    </Dialog>
  )
}

interface VendorModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  search: string
  onSearchChange: (v: string) => void
  loading: boolean
  items: VendorLookupItem[]
  onSelect: (v: VendorLookupItem) => void
}

export function Crm250VendorLookupModal({
  open,
  onOpenChange,
  search,
  onSearchChange,
  loading,
  items,
  onSelect,
}: VendorModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-blue-900 dark:text-blue-300">
            ค้นหาผู้จำหน่าย / ร้านค้า
          </DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            autoFocus
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="พิมพ์รหัส / ชื่อผู้จำหน่าย / ที่อยู่ เพื่อค้นหาทันที..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="flex-1 min-h-0 overflow-auto border rounded-md">
          <Table className="text-xs">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0">
              <TableRow>
                <TableHead className="py-1.5 w-24">รหัส</TableHead>
                <TableHead className="py-1.5">ชื่อผู้จำหน่าย / ร้านค้า</TableHead>
                <TableHead className="py-1.5">ที่อยู่</TableHead>
                <TableHead className="py-1.5 text-right w-20">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                    ไม่พบผู้จำหน่ายที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                items.map((v) => (
                  <TableRow
                    key={v.code}
                    className="hover:bg-blue-50/70 cursor-pointer"
                    onDoubleClick={() => onSelect(v)}
                  >
                    <TableCell className="py-1.5 font-mono font-semibold">{v.code}</TableCell>
                    <TableCell className="py-1.5">{v.name}</TableCell>
                    <TableCell className="py-1.5 text-slate-500">
                      {[v.addr1, v.addr2].filter(Boolean).join(" ")}
                    </TableCell>
                    <TableCell className="py-1.5 text-right">
                      <Button
                        size="sm"
                        onClick={() => onSelect(v)}
                        className="h-6 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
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
      </DialogContent>
    </Dialog>
  )
}

interface CancelModalProps {
  target: Crm250OrderSummary | null
  submitting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function Crm250CancelConfirmModal({ target, submitting, onClose, onConfirm }: CancelModalProps) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            ยืนยันการยกเลิกเอกสาร
          </DialogTitle>
        </DialogHeader>
        {target && (
          <div className="text-xs space-y-2 text-slate-700 dark:text-slate-200">
            <p>
              คุณต้องการยกเลิก <span className="font-bold">{target.doc_type_name}</span> เลขที่{" "}
              <span className="font-mono font-bold text-rose-700">{target.doc_no}</span> ใช่หรือไม่?
            </p>
            <p className="text-slate-500">
              ระบบจะเปลี่ยนสถานะเอกสารเป็นยกเลิก และคืนสิทธิ์รายการอุปกรณ์ตกแต่งกลับเข้าสู่ใบสั่งจอง #{target.booking_order_no}
            </p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={submitting} className="h-8 text-xs">
            ไม่ยกเลิก
          </Button>
          <Button
            size="sm"
            onClick={onConfirm}
            disabled={submitting}
            className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white"
          >
            {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
