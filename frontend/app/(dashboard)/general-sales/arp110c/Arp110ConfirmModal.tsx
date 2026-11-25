"use client"

import React from "react"
import { AlertTriangle, Play, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"
import { Arp110Status } from "./types"

interface Arp110ConfirmModalProps {
  mode: "EXECUTE" | "RESET" | null
  status: Arp110Status | null
  selectedCount: number
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}

export function Arp110ConfirmModal({
  mode,
  status,
  selectedCount,
  busy,
  onClose,
  onConfirm,
}: Arp110ConfirmModalProps) {
  if (!mode || !status) return null
  const isExecute = mode === "EXECUTE"

  return (
    <Dialog open={Boolean(mode)} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-slate-100">
            {isExecute ? (
              <Play className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            )}
            {isExecute
              ? "ยืนยันเริ่มประมวลผลข้อมูลเข้าแฟ้มวิเคราะห์ขาย"
              : "ยืนยันการคืนค่ากลับไปรอประมวลผล"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
          <div className="rounded border bg-slate-50 dark:bg-slate-900 p-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">บริษัท / สาขา:</span>
              <span className="font-semibold">
                {status.company_code} — {status.company_name} ({status.branch_code})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">เดือนที่ประมวลผล:</span>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                {status.month}
              </span>
            </div>
            {isExecute ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">รายการที่จะประมวลผล:</span>
                  <span className="font-mono font-bold text-amber-700">
                    {selectedCount > 0
                      ? `${selectedCount.toLocaleString()} รายการ (ที่เลือก)`
                      : `${status.pending_count.toLocaleString()} รายการ (ทั้งหมดที่รอโอน)`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ยอดขายสุทธิรอโอนทั้งเดือน:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatCurrency(status.pending_amount)} บาท
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between">
                <span className="text-muted-foreground">รายการที่จะคืนค่า:</span>
                <span className="font-mono font-bold text-rose-700">
                  {selectedCount > 0
                    ? `${selectedCount.toLocaleString()} รายการ (ที่เลือก)`
                    : `${status.posted_source_count.toLocaleString()} รายการ (ทั้งหมดที่โอนแล้ว)`}
                </span>
              </div>
            )}
          </div>

          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            {isExecute
              ? "ระบบจะรวบรวมยอดขายและยอดรับคืน/ลดหนี้ทั้งหมดในเดือนที่เลือก เพื่อสรุปยอดรายเดือน รายวัน และรายละเอียดเข้าสู่แฟ้มระบบวิเคราะห์ขาย พร้อมปรับสถานะเอกสารเป็นโอนแล้ว"
              : "ระบบจะล้างข้อมูลวิเคราะห์ขายของเดือนที่เลือก และคืนสถานะรายการขายกลับเป็นรอโอน เพื่อให้สามารถประมวลผลใหม่ได้"}
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose} className="h-7 text-xs">
            ยกเลิก (Esc)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={onConfirm}
            className={
              isExecute
                ? "h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
                : "h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1"
            }
          >
            {isExecute ? <Play className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
            {busy ? "กำลังดำเนินการ..." : isExecute ? "ยืนยันเริ่มประมวลผล" : "ยืนยันคืนค่ากลับไปรอประมวลผล"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
