"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Lock, Save } from "lucide-react"
import { cn } from "@/lib/utils"
import { ERROR_INPUT_CLASS } from "../_shared/glUtils"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

interface Glp210LockDateSectionProps {
  currentLockDate: string
  lockDateInput: string
  onLockDateChange: (val: string) => void
  savingLockDate: boolean
  hasError: boolean
  onSaveLockDate: () => void
}

export function Glp210LockDateSection({
  currentLockDate,
  lockDateInput,
  onLockDateChange,
  savingLockDate,
  hasError,
  onSaveLockDate,
}: Glp210LockDateSectionProps) {
  return (
    <div className="shrink-0 bg-card border border-border rounded-lg px-3.5 py-2 shadow-xs space-y-1.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <Lock className="h-3.5 w-3.5 text-rose-600 shrink-0" />
          <label className={LBL}>วันที่ห้ามแก้ไขปัจจุบัน</label>
          <Input
            value={currentLockDate || "-"}
            disabled
            className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center text-red-700 dark:text-red-400 bg-muted/50 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
          />
        </div>

        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className={LBL}>กำหนดวันที่ห้ามแก้ไขข้อมูลระบบบัญชี</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              value={lockDateInput}
              onChange={onLockDateChange}
              inputClassName={cn(
                "h-7 text-xs font-mono font-semibold",
                hasError && ERROR_INPUT_CLASS
              )}
            />
          </div>
        </div>

        <div className="md:col-span-3 flex items-center justify-end gap-2 min-w-0">
          <Button
            type="button"
            size="sm"
            disabled={savingLockDate || !lockDateInput.trim()}
            onClick={onSaveLockDate}
            className="h-7 px-3 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white shrink-0"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            {savingLockDate ? "กำลังบันทึก..." : "บันทึกวันที่ล็อก"}
          </Button>
        </div>
      </div>

      <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
        หมายเหตุ: ใบสำคัญที่มีวันที่น้อยกว่าหรือเท่ากับวันที่ห้ามแก้ไขข้อมูลระบบบัญชีจะถูกล็อกไม่ให้แก้ไขหรือยกเลิก
      </p>
    </div>
  )
}
