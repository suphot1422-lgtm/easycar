"use client"

import { useEffect } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"

interface KbReportPrintModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}

export function KbReportPrintModal({
  open,
  title,
  subtitle,
  onClose,
  children,
}: KbReportPrintModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "Escape") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="no-print flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <div>
            <h3 className="text-sm font-bold">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-300">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => window.print()}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              พิมพ์รายงาน
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={onClose}
              className="h-7 text-xs font-semibold"
            >
              <X className="w-3.5 h-3.5 mr-1" />
              ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          <div
            id="printable-area"
            className="bg-white text-slate-900 mx-auto p-6 shadow-sm border border-slate-200 max-w-[297mm] min-h-[200mm] text-xs"
          >
            <div className="border-b-2 border-slate-800 pb-2 mb-3 flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                <p className="text-xs font-semibold text-slate-700 mt-0.5">{title}</p>
              </div>
              {subtitle && <div className="text-right text-[11px] text-slate-600">{subtitle}</div>}
            </div>
            {children}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
