"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertCircle, Car, Search, XCircle } from "lucide-react"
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
import { formatCurrency } from "@/lib/utils"
import { Icm270DocumentSummary, PendingVehicleItem } from "./types"

interface Icm270PendingVehicleModalProps {
  open: boolean
  onClose: () => void
  vehicles: PendingVehicleItem[]
  onSelectVehicle: (v: PendingVehicleItem) => void
}

export function Icm270PendingVehicleModal(p: Icm270PendingVehicleModalProps) {
  const [search, setSearch] = useState("")

  useEffect(() => {
    if (p.open) setSearch("")
  }, [p.open])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return p.vehicles
    return p.vehicles.filter((v) =>
      `${v.engine_no} ${v.item_code} ${v.item_name} ${v.chassis_no} ${v.color_code} ${v.color_name} ${v.ref_po_no_formatted}`
        .toLowerCase()
        .includes(q)
    )
  }, [p.vehicles, search])

  return (
    <Dialog open={p.open} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-blue-700 text-white shrink-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Car className="w-4 h-4" />
            ค้นหารถยนต์ค้างรับจากคลังขนส่ง
          </DialogTitle>
        </DialogHeader>

        <div className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              maxLength={30}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="พิมพ์เลขคัสซี เลขเครื่อง รหัสสินค้า รุ่นรถ หรือเลขที่ใบรับเพื่อกรองทันที"
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs">
              <TableRow>
                <TableHead className="w-28 font-bold">เลขเครื่อง</TableHead>
                <TableHead className="font-bold">รหัสสินค้า / รุ่นรถ</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี / ตัวถัง</TableHead>
                <TableHead className="w-24 font-bold">สี</TableHead>
                <TableHead className="w-28 text-right font-bold">มูลค่าทุน</TableHead>
                <TableHead className="w-24 text-center font-bold">เลขที่ใบรับ</TableHead>
                <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                    ไม่พบรายการรถยนต์ค้างรับที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((v) => (
                  <TableRow
                    key={`${v.item_code}-${v.color_code}-${v.chassis_no}`}
                    onClick={() => {
                      p.onSelectVehicle(v)
                      p.onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono">{v.engine_no || "-"}</TableCell>
                    <TableCell>
                      <span className="font-mono font-bold mr-1.5">{v.item_code}</span>
                      <span className="text-muted-foreground">{v.item_name}</span>
                    </TableCell>
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{v.chassis_no}</TableCell>
                    <TableCell className="font-mono">{v.color_code}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(v.unit_cost)}</TableCell>
                    <TableCell className="text-center font-mono">{v.ref_po_no_formatted || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        size="sm"
                        className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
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

        <div className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-between shrink-0 text-xs">
          <span className="text-[11px] text-muted-foreground">คลิกที่แถวรายการเพื่อเลือกรถยนต์เข้าสู่เอกสาร</span>
          <Button type="button" variant="outline" size="sm" onClick={p.onClose} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface Icm270CancelDialogProps {
  target: Icm270DocumentSummary | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: () => void
}

export function Icm270CancelDialog({ target, cancelling, errorMsg, onClose, onConfirm }: Icm270CancelDialogProps) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            ยืนยันการยกเลิกเอกสารรับรถจากขนส่ง
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs">
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            ต้องการยกเลิกเอกสารเลขที่{" "}
            <span className="font-mono font-bold text-rose-700">{target?.doc_no_formatted}</span>{" "}
            เลขคัสซี <span className="font-mono font-bold">{target?.chassis_no}</span>{" "}
            มูลค่า <span className="font-mono font-bold">{formatCurrency(target?.total_amount || 0)}</span> บาท ใช่หรือไม่?
          </p>
          <p className="text-[11px] text-muted-foreground">
            ระบบจะปรับสถานะเอกสารเป็นยกเลิก คืนสต็อกรถยนต์กลับเข้าคลังขนส่ง และยกเลิกรายการลงบัญชีให้อัตโนมัติ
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
