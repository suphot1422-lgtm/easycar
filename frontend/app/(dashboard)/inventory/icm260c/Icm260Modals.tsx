"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertCircle, Search, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { Icm260VoucherRecord, LookupOption, PendingGd2Vehicle } from "./types"

interface PendingChassisModalProps {
  open: boolean
  onClose: () => void
  vehicles: PendingGd2Vehicle[]
  loading?: boolean
  onSelect: (v: PendingGd2Vehicle) => void
}

export function Icm260PendingChassisModal({ open, onClose, vehicles, loading, onSelect }: PendingChassisModalProps) {
  const [search, setSearch] = useState("")
  useEffect(() => {
    if (open) setSearch("")
  }, [open])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return vehicles.slice(0, 120)
    return vehicles
      .filter((v) =>
        `${v.frame_no} ${v.engine_no} ${v.ref_doc_no} ${v.from_whs} ${v.from_whs_name} ${v.to_whs} ${v.items.map((i) => `${i.item_code} ${i.item_name}`).join(" ")}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 120)
  }, [vehicles, search])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-5xl max-h-[86vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
          <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
            ค้นหารถยนต์และสินค้ารอรับโอนจากคลังระหว่างทาง
          </DialogTitle>
        </DialogHeader>

        <div className="px-4 py-2 border-b bg-card flex items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7 pl-8 text-xs"
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground shrink-0 tabular-nums">
            {filtered.length} รายการ
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="text-[11px]">
                <TableHead className="w-28 font-bold">เลขที่ใบโอนออก</TableHead>
                <TableHead className="w-24 font-bold">วันที่โอนออก</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี</TableHead>
                <TableHead className="w-36 font-bold">เลขเครื่อง</TableHead>
                <TableHead className="min-w-[160px] font-bold">รุ่นสินค้า</TableHead>
                <TableHead className="w-28 font-bold">ต้นทาง</TableHead>
                <TableHead className="w-28 font-bold">ปลายทาง</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุนรวม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                    กำลังโหลดรายการรถรอรับโอน...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                    ไม่พบรายการรถยนต์หรือสินค้าค้างรับในคลังระหว่างทาง
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((v) => {
                  const firstItem = v.items[0]
                  return (
                    <TableRow
                      key={`${v.company_code}-${v.frame_no}`}
                      onClick={() => {
                        onSelect(v)
                        onClose()
                      }}
                      className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {formatDocNo(v.ref_doc_no)}
                      </TableCell>
                      <TableCell className="font-mono">{v.ref_doc_date_formatted}</TableCell>
                      <TableCell className="font-mono font-semibold">{v.frame_no}</TableCell>
                      <TableCell className="font-mono text-muted-foreground">{v.engine_no || "-"}</TableCell>
                      <TableCell>
                        <div className="font-medium">{firstItem?.item_name || firstItem?.item_code || "-"}</div>
                        {v.items.length > 1 && (
                          <div className="text-[11px] text-muted-foreground">+{v.items.length - 1} รายการต่อเติม</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="font-mono font-semibold mr-1">{v.from_whs}</span>
                        <span className="text-muted-foreground">{v.from_whs_name}</span>
                      </TableCell>
                      <TableCell>
                        <span className="font-mono font-semibold mr-1">{v.to_whs}</span>
                        <span className="text-muted-foreground">{v.to_whs_name}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(v.total_cost)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-muted-foreground">คลิกที่แถวรายการเพื่อดึงข้อมูลเข้าสู่แบบฟอร์ม</span>
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface WhsLookupModalProps {
  open: boolean
  onClose: () => void
  warehouses: LookupOption[]
  onSelect: (w: LookupOption) => void
}

export function Icm260WhsLookupModal({ open, onClose, warehouses, onSelect }: WhsLookupModalProps) {
  const [search, setSearch] = useState("")
  useEffect(() => {
    if (open) setSearch("")
  }, [open])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return warehouses
      .filter((w) => !q || `${w.code} ${w.name}`.toLowerCase().includes(q))
      .slice(0, 120)
  }, [warehouses, search])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
          <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
            ค้นหาคลังสินค้าต้นทาง
          </DialogTitle>
        </DialogHeader>
        <div className="px-4 py-2 border-b bg-card shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7 pl-8 text-xs"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-2">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="text-[11px]">
                <TableHead className="w-28 font-bold">รหัสคลัง</TableHead>
                <TableHead className="font-bold">ชื่อคลังสินค้า / สาขา</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={2} className="h-20 text-center text-muted-foreground">
                    ไม่พบข้อมูลคลังสินค้า
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((w) => (
                  <TableRow
                    key={w.code}
                    onClick={() => {
                      onSelect(w)
                      onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{w.code}</TableCell>
                    <TableCell className="font-medium">{w.name}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-end shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface CancelDialogProps {
  target: Icm260VoucherRecord | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: () => void
}

export function Icm260CancelDialog({ target, cancelling, errorMsg, onClose, onConfirm }: CancelDialogProps) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            ยืนยันการยกเลิกใบโอนรับสินค้าระหว่างสาขา
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs">
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            ต้องการยกเลิกเอกสารเลขที่{" "}
            <span className="font-mono font-bold text-rose-700">{formatDocNo(target?.doc_no)}</span> เลขคัสซี{" "}
            <span className="font-mono font-semibold">{target?.frame_no}</span> ใช่หรือไม่?
          </p>
          <p className="text-[11px] text-muted-foreground">
            ระบบจะปรับสถานะเอกสารเป็นยกเลิก คืนสต็อกกลับคลังระหว่างทาง คืนสถานะใบโอนออกต้นทาง และกลับรายการบัญชีแยกประเภทให้อัตโนมัติ
          </p>
          {errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
        <div className="px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={cancelling} onClick={onClose} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={cancelling}
            onClick={onConfirm}
            className="h-7 px-4 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
