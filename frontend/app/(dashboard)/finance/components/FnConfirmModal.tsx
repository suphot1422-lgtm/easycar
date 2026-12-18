"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { AlertTriangle, RefreshCw } from "lucide-react"

interface FnConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: "danger" | "primary"
  loading?: boolean
  onConfirm: () => void | Promise<void>
}

export function FnConfirmModal({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "ยืนยัน",
  cancelLabel = "ยกเลิก",
  variant = "danger",
  loading = false,
  onConfirm,
}: FnConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent
        showClose={false}
        className="max-w-md p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
      >
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${
                variant === "danger" ? "text-rose-400" : "text-amber-400"
              }`}
            />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
            กรุณาตรวจสอบรายละเอียดก่อนยืนยันการทำรายการ
          </DialogDescription>
        </DialogHeader>

        <div className="p-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {description}
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="h-7 px-3 text-xs font-semibold"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={loading}
            onClick={onConfirm}
            className={`h-7 px-4 text-xs font-semibold text-white ${
              variant === "danger"
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-slate-900 hover:bg-slate-800"
            }`}
          >
            {loading && <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
