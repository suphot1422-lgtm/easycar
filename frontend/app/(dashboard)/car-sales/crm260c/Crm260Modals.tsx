"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { CheckCircle2, XCircle, Printer, AlertTriangle, RefreshCw } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Crm260OrderDetail, Crm260OrderSummary, LookupOption } from "./types"
import { Crm260DetailTabs } from "./Crm260DetailTabs"

interface Crm260ModalsProps {
  openDetail: boolean
  onCloseDetail: () => void
  loadingDetail: boolean
  detail: Crm260OrderDetail | null
  rejectReasons: LookupOption[]
  approveCode: "Y" | "N"
  setApproveCode: (v: "Y" | "N") => void
  rejectReason: string
  setRejectReason: (v: string) => void
  note1: string
  setNote1: (v: string) => void
  formError: string | null
  clearError: () => void
  isProcessing: boolean
  onConfirmApprove: () => void
  onRequestCancelApproval: (orderNo: number) => void
  onOpenPrint: (order: Crm260OrderDetail) => void

  cancelTarget: Crm260OrderSummary | Crm260OrderDetail | null
  onCloseCancel: () => void
  onConfirmCancelApproval: () => void

  openBatchConfirm: boolean
  batchCount: number
  onCloseBatchConfirm: () => void
  onConfirmBatchApprove: () => void
}

export function Crm260Modals({
  openDetail,
  onCloseDetail,
  loadingDetail,
  detail,
  rejectReasons,
  approveCode,
  setApproveCode,
  rejectReason,
  setRejectReason,
  note1,
  setNote1,
  formError,
  clearError,
  isProcessing,
  onConfirmApprove,
  onRequestCancelApproval,
  onOpenPrint,
  cancelTarget,
  onCloseCancel,
  onConfirmCancelApproval,
  openBatchConfirm,
  batchCount,
  onCloseBatchConfirm,
  onConfirmBatchApprove,
}: Crm260ModalsProps) {
  return (
    <>
      <Dialog open={openDetail} onOpenChange={(o) => !o && onCloseDetail()}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto p-4">
          <DialogHeader className="pb-2 border-b border-slate-200 dark:border-slate-800">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              รายละเอียดและอนุมัติใบสั่งติดตั้งอุปกรณ์ตกแต่ง
              {detail ? ` — เลขที่ ${detail.order_no}` : ""}
            </DialogTitle>
          </DialogHeader>

          {loadingDetail || !detail ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin" />
              กำลังโหลดข้อมูลใบสั่งติดตั้ง...
            </div>
          ) : (
            <Crm260DetailTabs
              detail={detail}
              rejectReasons={rejectReasons}
              approveCode={approveCode}
              setApproveCode={setApproveCode}
              rejectReason={rejectReason}
              setRejectReason={setRejectReason}
              note1={note1}
              setNote1={setNote1}
              formError={formError}
              clearError={clearError}
            />
          )}

          <DialogFooter className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {detail && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenPrint(detail)}
                  className="h-8 text-xs gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบสั่งติดตั้ง
                </Button>
              )}
              {detail?.is_unapprovable && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => onRequestCancelApproval(detail.order_no)}
                  className="h-8 text-xs gap-1.5 text-rose-600 border-rose-300 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  ยกเลิกการอนุมัติ (F4)
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {detail?.is_approvable && (
                <Button
                  type="button"
                  size="sm"
                  disabled={isProcessing}
                  onClick={onConfirmApprove}
                  className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isProcessing ? "กำลังบันทึก..." : "ยืนยันบันทึกผลการอนุมัติ"}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCloseDetail}
                className="h-8 text-xs"
              >
                ปิด (F12)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
              className="h-8 text-xs"
            >
              ไม่ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={onConfirmCancelApproval}
              className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              {isProcessing ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกการอนุมัติ"}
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
              className="h-8 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={onConfirmBatchApprove}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isProcessing ? "กำลังอนุมัติ..." : "ยืนยันอนุมัติทั้งหมด"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
