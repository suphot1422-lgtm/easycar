"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AlertCircle, CheckCircle2, Printer, ShieldCheck, Unlock, X } from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import {
  APPROVE_REMARK_CHIPS,
  CarOrder,
  MasterOption,
  OrderDetail,
  RELEASE_REMARK_CHIPS,
} from "./types"
import { Crm290HeaderCard } from "./Crm290HeaderCard"
import { Crm290DetailTabs } from "./Crm290DetailTabs"

interface DetailModalProps {
  open: boolean
  detail: OrderDetail | null
  activeTab: "general" | "pricing" | "accessories" | "deposits"
  onTabChange: (tab: "general" | "pricing" | "accessories" | "deposits") => void
  onClose: () => void
  onOpenRelease: (order: CarOrder) => void
  onOpenApprove: (order: CarOrder) => void
  onOpenPrint: (order: CarOrder) => void
}

export function Crm290DetailModal({
  open,
  detail,
  activeTab,
  onTabChange,
  onClose,
  onOpenRelease,
  onOpenApprove,
  onOpenPrint,
}: DetailModalProps) {
  if (!detail) return null
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <span>รายละเอียดใบสั่งจองรถยนต์ — เลขที่ {detail.order_no}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          <Crm290HeaderCard detail={detail} />

          {detail.release_block_reason && (
            <div className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{detail.release_block_reason}</span>
            </div>
          )}

          <Crm290DetailTabs detail={detail} activeTab={activeTab} onTabChange={onTabChange} />
        </div>

        <DialogFooter className="gap-2 border-t pt-2">
          <Button variant="outline" size="sm" onClick={() => onOpenPrint(detail)}>
            <Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์เอกสาร (F2)
          </Button>
          {detail.can_approve && (
            <Button
              size="sm"
              onClick={() => onOpenApprove(detail)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ShieldCheck className="w-3.5 h-3.5 mr-1" /> อนุมัติพิเศษ (F1)
            </Button>
          )}
          {detail.can_release && (
            <Button
              size="sm"
              onClick={() => onOpenRelease(detail)}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Unlock className="w-3.5 h-3.5 mr-1" /> ปล่อยการอนุมัติ (F4)
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose}>
            <X className="w-3.5 h-3.5 mr-1" /> ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ReleaseModalProps {
  open: boolean
  targets: CarOrder[]
  releaseDate: string
  note1: string
  note2: string
  note3: string
  submitting: boolean
  error: string | null
  onDateChange: (v: string) => void
  onNote1Change: (v: string) => void
  onNote2Change: (v: string) => void
  onNote3Change: (v: string) => void
  onSubmit: () => void
  onClose: () => void
}

export function Crm290ReleaseModal({
  open,
  targets,
  releaseDate,
  note1,
  note2,
  note3,
  submitting,
  error,
  onDateChange,
  onNote1Change,
  onNote2Change,
  onNote3Change,
  onSubmit,
  onClose,
}: ReleaseModalProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <Unlock className="w-4 h-4" />
            <span>ปล่อยการอนุมัติขายรถยนต์ ({targets.length} รายการ)</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2.5 max-h-28 overflow-y-auto space-y-1">
            {targets.map((t) => (
              <div key={t.order_no} className="flex justify-between">
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">#{t.order_no}</span>
                <span className="truncate max-w-[220px]">{t.customer_name}</span>
                <span className="font-mono font-semibold">{formatCurrency(t.net_amount)}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <label className="w-28 text-slate-600 font-medium shrink-0">วันที่ปล่อยอนุมัติ:</label>
            <div className="w-36">
              <AS400DatePicker value={releaseDate} onChange={onDateChange} />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-slate-600 font-medium">เลือกเหตุผลด่วน:</div>
            <div className="flex flex-wrap gap-1">
              {RELEASE_REMARK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onNote1Change(chip.slice(0, 30))}
                  className="px-2 py-0.5 rounded-full border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-[11px] text-slate-700"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Input value={note1} onChange={(e) => onNote1Change(e.target.value)} maxLength={30} placeholder="หมายเหตุ 1" className="h-7 text-xs" />
            <Input value={note2} onChange={(e) => onNote2Change(e.target.value)} maxLength={30} placeholder="หมายเหตุ 2" className="h-7 text-xs" />
            <Input value={note3} onChange={(e) => onNote3Change(e.target.value)} maxLength={30} placeholder="หมายเหตุ 3" className="h-7 text-xs" />
          </div>

          {error && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            ยกเลิก (F12)
          </Button>
          <Button size="sm" onClick={onSubmit} disabled={submitting} className="bg-rose-600 hover:bg-rose-700 text-white">
            <Unlock className="w-3.5 h-3.5 mr-1" /> {submitting ? "กำลังดำเนินการ..." : "ยืนยันปล่อยการอนุมัติ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


interface ApproveModalProps {
  open: boolean
  targets: CarOrder[]
  approved: "Y" | "N"
  rejectCode: string
  rejectReasons: MasterOption[]
  approveDate: string
  note1: string
  note2: string
  note3: string
  submitting: boolean
  error: string | null
  onApprovedChange: (v: "Y" | "N") => void
  onRejectCodeChange: (v: string) => void
  onDateChange: (v: string) => void
  onNote1Change: (v: string) => void
  onNote2Change: (v: string) => void
  onNote3Change: (v: string) => void
  onSubmit: () => void
  onClose: () => void
}

export function Crm290ApproveModal({
  open,
  targets,
  approved,
  rejectCode,
  rejectReasons,
  approveDate,
  note1,
  note2,
  note3,
  submitting,
  error,
  onApprovedChange,
  onRejectCodeChange,
  onDateChange,
  onNote1Change,
  onNote2Change,
  onNote3Change,
  onSubmit,
  onClose,
}: ApproveModalProps) {
  const rejectMissing = approved === "N" && !rejectCode && Boolean(error)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>อนุมัติพิเศษการขายรถยนต์ (กรณีไม่ผ่านเงื่อนไข — {targets.length} รายการ)</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2.5 max-h-28 overflow-y-auto space-y-1">
            {targets.map((t) => (
              <div key={t.order_no} className="flex justify-between">
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">#{t.order_no}</span>
                <span className="truncate max-w-[220px]">{t.customer_name}</span>
                <span className="font-mono font-semibold">{formatCurrency(t.net_amount)}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-medium whitespace-nowrap">ผลการพิจารณา:</label>
              <select
                value={approved}
                onChange={(e) => {
                  const val = e.target.value as "Y" | "N"
                  onApprovedChange(val)
                  if (val === "Y") onRejectCodeChange("")
                }}
                className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
              >
                <option value="Y">อนุมัติพิเศษ (Y)</option>
                <option value="N">ไม่อนุมัติ (N)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-medium whitespace-nowrap">วันที่อนุมัติ:</label>
              <div className="flex-1">
                <AS400DatePicker value={approveDate} onChange={onDateChange} />
              </div>
            </div>
          </div>

          {approved === "N" && (
            <div className="flex items-center gap-2">
              <label className="w-28 text-slate-600 font-medium shrink-0">รหัสเหตุผล *:</label>
              <select
                value={rejectCode}
                onChange={(e) => onRejectCodeChange(e.target.value)}
                className={cn(
                  "h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs",
                  rejectMissing && "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
                )}
              >
                <option value="">-- เลือกเหตุผล --</option>
                {rejectReasons.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-slate-600 font-medium">เลือกหมายเหตุด่วน:</div>
            <div className="flex flex-wrap gap-1">
              {APPROVE_REMARK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onNote1Change(chip.slice(0, 30))}
                  className="px-2 py-0.5 rounded-full border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-[11px] text-slate-700"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Input value={note1} onChange={(e) => onNote1Change(e.target.value)} maxLength={30} placeholder="หมายเหตุ 1" className="h-7 text-xs" />
            <Input value={note2} onChange={(e) => onNote2Change(e.target.value)} maxLength={30} placeholder="หมายเหตุ 2" className="h-7 text-xs" />
            <Input value={note3} onChange={(e) => onNote3Change(e.target.value)} maxLength={30} placeholder="หมายเหตุ 3" className="h-7 text-xs" />
          </div>

          {error && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            ยกเลิก (F12)
          </Button>
          <Button size="sm" onClick={onSubmit} disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {submitting ? "กำลังบันทึก..." : "ยืนยันอนุมัติพิเศษ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
