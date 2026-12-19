"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { CheckCircle2, AlertTriangle, RotateCcw } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Crm260OrderDetail, Crm260OrderSummary } from "./types"

interface Crm260ModalsProps {
  isProcessing: boolean
  cancelTarget: Crm260OrderSummary | Crm260OrderDetail | null
  onCloseCancel: () => void
  onConfirmCancelApproval: () => void

  resetPrintTarget: Crm260OrderSummary | Crm260OrderDetail | null
  onCloseResetPrint: () => void
  onConfirmResetPrint: () => void

  openBatchConfirm: boolean
  batchCount: number
  onCloseBatchConfirm: () => void
  onConfirmBatchApprove: () => void
}

export function Crm260Modals({
  isProcessing,
  cancelTarget,
  onCloseCancel,
  onConfirmCancelApproval,
  resetPrintTarget,
  onCloseResetPrint,
  onConfirmResetPrint,
  openBatchConfirm,
  batchCount,
  onCloseBatchConfirm,
  onConfirmBatchApprove,
}: Crm260ModalsProps) {
  return (
    <>
      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && onCloseCancel()}>
        <DialogContent className="max-w-md p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-rose-700">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              ยืนยันการยกเลิกอนุมัติใบสั่งติดตั้ง
            </DialogTitle>
          </DialogHeader>
          {cancelTarget && (
            <div className="text-xs space-y-2 py-2 text-slate-700 dark:text-slate-300">
              <p>
                คุณต้องการยกเลิกการอนุมัติใบสั่งติดตั้งเลขที่{" "}
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {cancelTarget.order_no}
                </span>{" "}
                ใช่หรือไม่?
              </p>
              <div className="rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                <div>ผู้จำหน่าย/ติดตั้ง: {cancelTarget.vendor_name || "-"}</div>
                <div>
                  จำนวนเงินรวม:{" "}
                  <span className="font-mono font-bold">
                    {formatCurrency(cancelTarget.total_amount)} บาท
                  </span>
                </div>
                <div className="text-slate-500">
                  ({thaiBahtText(cancelTarget.total_amount)})
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCloseCancel}
              className="h-7 text-xs"
            >
              ไม่ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={onConfirmCancelApproval}
              className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              {isProcessing ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกการอนุมัติ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetPrintTarget} onOpenChange={(o) => !o && onCloseResetPrint()}>
        <DialogContent className="max-w-md p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-amber-700">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              ยืนยันการรีเซ็ตสถานะการพิมพ์
            </DialogTitle>
          </DialogHeader>
          {resetPrintTarget && (
            <div className="text-xs space-y-2 py-2 text-slate-700 dark:text-slate-300">
              <p>
                คุณต้องการรีเซ็ตสถานะการพิมพ์ของใบสั่งติดตั้งเลขที่{" "}
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {resetPrintTarget.order_no}
                </span>{" "}
                (สาขา {resetPrintTarget.branch_code}) เพื่อให้สามารถพิมพ์ซ้ำได้ใช่หรือไม่?
              </p>
              <div className="rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                <div>ผู้จำหน่าย/ติดตั้ง: {resetPrintTarget.vendor_name || "-"}</div>
                <div>
                  จำนวนเงินรวม:{" "}
                  <span className="font-mono font-bold">
                    {formatCurrency(resetPrintTarget.total_amount)} บาท
                  </span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCloseResetPrint}
              className="h-7 text-xs"
            >
              ปิด
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={onConfirmResetPrint}
              className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isProcessing ? "กำลังรีเซ็ต..." : "ยืนยันรีเซ็ตสถานะพิมพ์"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openBatchConfirm} onOpenChange={(o) => !o && onCloseBatchConfirm()}>
        <DialogContent className="max-w-md p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ยืนยันอนุมัติใบสั่งติดตั้งที่เลือก
            </DialogTitle>
          </DialogHeader>
          <div className="text-xs py-2 text-slate-700 dark:text-slate-300">
            ต้องการอนุมัติใบสั่งติดตั้งอุปกรณ์ตกแต่งจำนวน{" "}
            <span className="font-bold text-emerald-700">{batchCount}</span>{" "}
            รายการที่เลือกไว้ใช่หรือไม่?
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCloseBatchConfirm}
              className="h-7 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={onConfirmBatchApprove}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isProcessing ? "กำลังอนุมัติ..." : "ยืนยันอนุมัติทั้งหมด"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
