"use client"

import { Button } from "@/components/ui/button"
import { CheckCircle2, XCircle, Printer, RotateCcw, ArrowLeft, RefreshCw } from "lucide-react"
import { Crm260OrderDetail, LookupOption } from "./types"
import { Crm260DetailTabs } from "./Crm260DetailTabs"

interface Crm260Screen2Props {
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
  onRequestCancelApproval: (order: Crm260OrderDetail) => void
  onRequestResetPrint: (order: Crm260OrderDetail) => void
  onOpenPrint: (order: Crm260OrderDetail) => void
  onBack: () => void
}

export function Crm260Screen2({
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
  onRequestResetPrint,
  onOpenPrint,
  onBack,
}: Crm260Screen2Props) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {loadingDetail || !detail ? (
        <div className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center gap-2 text-xs text-slate-500 shadow-sm">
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

      <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2">
          {detail && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenPrint(detail)}
              className="h-7 text-xs gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสั่งติดตั้ง
            </Button>
          )}
          {detail && detail.status === "A" && detail.prt_code === "Y" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={() => onRequestResetPrint(detail)}
              className="h-7 text-xs gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              รีเซ็ตสถานะพิมพ์
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {detail?.is_unapprovable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={() => onRequestCancelApproval(detail)}
              className="h-7 text-xs gap-1.5 text-rose-600 border-rose-300 hover:bg-rose-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              ยกเลิกอนุมัติ
            </Button>
          )}
          {detail?.is_approvable && (
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={onConfirmApprove}
              className="h-7 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isProcessing ? "กำลังบันทึก..." : approveCode === "Y" ? "อนุมัติ" : "บันทึกไม่อนุมัติ"}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBack}
            className="h-7 text-xs gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับหน้ารายการ (F12)
          </Button>
        </div>
      </div>
    </div>
  )
}
