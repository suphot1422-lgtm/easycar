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
import { ChassisStockItem, Icm220Document } from "./types"

interface Icm220ChassisLookupModalProps {
  open: boolean
  onClose: () => void
  fromWhs: string
  chassisStock: ChassisStockItem[]
  loading?: boolean
  onSelectChassis: (item: ChassisStockItem) => void
}

export function Icm220ChassisLookupModal({
  open,
  onClose,
  fromWhs,
  chassisStock,
  loading,
  onSelectChassis,
}: Icm220ChassisLookupModalProps) {
  const [search, setSearch] = useState("")

  useEffect(() => {
    if (open) setSearch("")
  }, [open])

  const q = search.trim().toLowerCase()
  const filtered = useMemo(() => {
    if (!q) return chassisStock.slice(0, 150)
    return chassisStock
      .filter((x) =>
        `${x.frame_no} ${x.engine_no} ${x.item_code} ${x.item_name} ${x.color_code} ${x.color_name}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 150)
  }, [chassisStock, q])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
              ค้นหารถยนต์คงเหลือในคลัง {fromWhs}
            </DialogTitle>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {loading ? "กำลังโหลด..." : `${filtered.length} รายการ`}
            </span>
          </div>
        </DialogHeader>

        <div className="px-4 py-2 border-b bg-card shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์เลขตัวถัง, เลขเครื่องยนต์, รหัสสินค้า หรือรุ่นรถ..."
              className="h-7 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto px-4 py-2">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
              <TableRow>
                <TableHead className="font-bold">เลขตัวถัง / คัสซี</TableHead>
                <TableHead className="font-bold">เลขเครื่องยนต์</TableHead>
                <TableHead className="font-bold">รหัสสินค้า</TableHead>
                <TableHead className="font-bold">รุ่นรถ / ชื่อสินค้า</TableHead>
                <TableHead className="font-bold">สี</TableHead>
                <TableHead className="text-right font-bold">จำนวน</TableHead>
                <TableHead className="text-right font-bold">มูลค่าทุน (บาท)</TableHead>
                <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {loading ? "กำลังค้นหาข้อมูล..." : `ไม่พบรายการรถคงเหลือในคลัง ${fromWhs}`}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((item) => (
                  <TableRow
                    key={`${item.warehouse}-${item.frame_no}-${item.item_code}-${item.color_code}`}
                    onClick={() => {
                      onSelectChassis(item)
                      onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {item.frame_no}
                    </TableCell>
                    <TableCell className="font-mono">{item.engine_no || "-"}</TableCell>
                    <TableCell className="font-mono font-semibold">{item.item_code}</TableCell>
                    <TableCell>{item.item_name || "-"}</TableCell>
                    <TableCell>{item.color_name ? `${item.color_code} ${item.color_name}` : item.color_code || "-"}</TableCell>
                    <TableCell className="text-right font-mono">{item.qty}</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency((item.unit_cost || 0) + (item.unit_cost2 || 0))}
                    </TableCell>
                    <TableCell className="text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectChassis(item)
                          onClose()
                        }}
                        className="h-6 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        เลือก
                      </button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-muted-foreground">คลิกที่แถวรายการเพื่อเลือกข้อมูลเข้าสู่แบบฟอร์ม</span>
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface Icm220CancelDialogProps {
  target: Icm220Document | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: () => void
}

export function Icm220CancelDialog({ target, cancelling, errorMsg, onClose, onConfirm }: Icm220CancelDialogProps) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            ยืนยันการยกเลิกใบโอนรถออกจากอู่ต่อเติม
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs">
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
            ต้องการยกเลิกเอกสารเลขที่{" "}
            <span className="font-mono font-bold text-rose-700">{formatDocNo(target?.doc_no)}</span>{" "}
            (เลขตัวถัง <span className="font-mono font-semibold">{target?.frame_no || "-"}</span>) มูลค่าทุน{" "}
            <span className="font-mono font-bold">{formatCurrency(target?.total_amount || 0)}</span> บาท ใช่หรือไม่?
          </p>
          <p className="text-[11px] text-muted-foreground">
            ระบบจะปรับสถานะเอกสารเป็นยกเลิก คืนสต็อกรถยนต์กลับคลังต้นทาง และกลับรายการบัญชีแยกประเภทให้อัตโนมัติ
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
