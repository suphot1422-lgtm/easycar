"use client"

import React from "react"
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw } from "lucide-react"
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
import type { Icp120Summary } from "./types"

interface ConfirmProcessModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyLabel: string
  periodLabel: string
  nextPeriodLabel: string
  summary: Icp120Summary
  processing: boolean
  onConfirm: () => void
}

export function ConfirmProcessModal({
  open,
  onOpenChange,
  companyLabel,
  periodLabel,
  nextPeriodLabel,
  summary,
  processing,
  onConfirm,
}: ConfirmProcessModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>ยืนยันการปิดสิ้นเดือนและยกยอดสินค้าคงคลัง</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            ระบบจะบันทึกยอดคงเหลือปลายงวดและสร้างยอดยกมาสำหรับเดือนถัดไปในขั้นตอนเดียว โดยไม่กระทบรายการเคลื่อนไหวประจำวัน
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 text-xs">
          <div className="rounded-md border bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">บริษัท:</span>
              <span className="font-semibold">{companyLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">งวดที่ปิดสิ้นเดือน:</span>
              <span className="font-semibold text-blue-700 dark:text-blue-400">{periodLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">ยกยอดไปเป็นยอดยกมางวด:</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">{nextPeriodLabel}</span>
            </div>
            <div className="flex justify-between border-t pt-1.5">
              <span className="text-muted-foreground">จำนวนรายการคงเหลือที่จะยกยอด:</span>
              <span className="font-semibold">{summary.total_rows.toLocaleString("th-TH")} รายการ</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">มูลค่าทุนรวม:</span>
              <span className="font-semibold">{formatCurrency(summary.total_cost1)} บาท</span>
            </div>
          </div>

          {summary.already_closed && (
            <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                งวด <strong>{periodLabel}</strong> มีการปิดสิ้นเดือนไว้แล้ว ({summary.im5_rows.toLocaleString("th-TH")} รายการ) หากยืนยัน ระบบจะบันทึกยอดยกไป–ยกมาของงวดนี้ทับใหม่ทั้งหมด
              </span>
            </div>
          )}

          {summary.transit_rows > 0 && (
            <div className="rounded-md border border-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                พบสินค้าค้างรับในคลังระหว่างทาง <strong>{summary.transit_rows.toLocaleString("th-TH")} รายการ</strong> (มูลค่า {formatCurrency(summary.transit_cost)} บาท) กรุณาตรวจสอบก่อนดำเนินการ
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={processing}>
            ยกเลิก
          </Button>
          <Button size="sm" onClick={onConfirm} disabled={processing} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            {processing && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            {summary.already_closed ? "ยืนยันปิดงวดทับใหม่" : "ยืนยันปิดสิ้นเดือน"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ConfirmRollbackModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyLabel: string
  periodLabel: string
  processing: boolean
  onConfirm: () => void
}

export function ConfirmRollbackModal({
  open,
  onOpenChange,
  companyLabel,
  periodLabel,
  processing,
  onConfirm,
}: ConfirmRollbackModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base text-rose-700 dark:text-rose-400">
            <RotateCcw className="w-4 h-4" />
            <span>ยืนยันยกเลิกการปิดสิ้นเดือน</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            ระบบจะลบข้อมูลยอดยกไปและยอดยกมาของงวดที่เลือกเท่านั้น โดยไม่กระทบยอดคงเหลือปัจจุบันและรายการเคลื่อนไหวประจำวัน
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-rose-200 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs space-y-1">
          <div>
            บริษัท: <strong>{companyLabel}</strong>
          </div>
          <div>
            งวดที่จะยกเลิกการปิด: <strong className="text-rose-700 dark:text-rose-300">{periodLabel}</strong>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={processing}>
            ปิดหน้าต่าง
          </Button>
          <Button variant="destructive" size="sm" onClick={onConfirm} disabled={processing}>
            {processing && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            ยืนยันยกเลิกการปิดงวด
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
