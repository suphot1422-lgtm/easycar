"use client"

import React from "react"
import { AlertCircle, Ban, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"

interface CancelPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  paymentNo: number | string
  vendorCode: string
  vendorName: string
  netAmount: number
  loading?: boolean
  onConfirm: () => void
}

export function CancelPaymentDialog({
  open,
  onOpenChange,
  paymentNo,
  vendorCode,
  vendorName,
  netAmount,
  loading,
  onConfirm,
}: CancelPaymentDialogProps) {
  const docStr = String(paymentNo || "").padStart(6, "0")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-600" />
            <span>ยืนยันการยกเลิกใบจ่ายเงิน #{docStr}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 pt-1 space-y-1.5">
            <span className="block">
              ผู้รับเงิน / เจ้าหนี้: <strong className="text-slate-900 dark:text-slate-100">{vendorCode} {vendorName}</strong>
            </span>
            <span className="block">
              ยอดจ่ายสุทธิ: <strong className="font-mono text-rose-700 dark:text-rose-400">{formatCurrency(netAmount)} บาท</strong>
            </span>
            <span className="block rounded border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
              เมื่อยืนยันยกเลิก ระบบจะเปลี่ยนสถานะใบจ่ายเงินและการลงบัญชีแยกประเภทเป็น &ldquo;ยกเลิก&rdquo; พร้อมคืนยอดหนี้คงค้างและคืนใบอนุมัติการจ่ายเงินกลับเข้าคิวรอจ่ายโดยอัตโนมัติ
            </span>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs"
          >
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={loading}
            onClick={onConfirm}
            className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{loading ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบจ่ายเงิน"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ResetFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isEditMode: boolean
  paymentNo: number | string
  onConfirm: () => void
}

export function ResetFormDialog({
  open,
  onOpenChange,
  isEditMode,
  paymentNo,
  onConfirm,
}: ResetFormDialogProps) {
  const docStr = String(paymentNo || "").padStart(6, "0")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-blue-600" />
            <span>ยืนยันการคืนค่าข้อมูล</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 pt-1">
            {isEditMode && paymentNo
              ? `ต้องการคืนค่าข้อมูลเดิมของใบจ่ายเงินเลขที่ #${docStr} ใช่หรือไม่?`
              : "ต้องการล้างค่าและเริ่มต้นแบบฟอร์มใบจ่ายเงินใหม่ใช่หรือไม่?"}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
            ปิด
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ยืนยันคืนค่า</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
