"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type MainCodeCategory, createMainCode, updateMainCode } from "@/lib/api"

interface MainCodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: MainCodeCategory | null
  onSuccess: () => void
}

type FormData = {
  main_code: string
  thai_name: string
  eng_name: string
}

const DEFAULT_FORM: FormData = {
  main_code: "",
  thai_name: "",
  eng_name: "",
}

export function MainCodeDialog({
  open, onOpenChange, editTarget, onSuccess,
}: MainCodeDialogProps) {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({
          main_code: editTarget.main_code,
          thai_name: editTarget.thai_name || "",
          eng_name: editTarget.eng_name || "",
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.main_code.trim()) {
      setError("กรุณาระบุรหัสหลัก")
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (isEdit) {
        await updateMainCode(editTarget!.main_code, form)
      } else {
        await createMainCode(form)
      }
      onSuccess()
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาด")
    } finally {
      setSaving(false)
    }
  }

  const set = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `แก้ไขรหัสหลัก: ${editTarget?.main_code}` : "เพิ่มรหัสหลักใหม่"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Main Code */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              รหัสหลัก *
            </label>
            <Input
              value={form.main_code}
              onChange={(e) => setForm((f) => ({ ...f, main_code: e.target.value.toUpperCase() }))}
              disabled={isEdit}
              placeholder="เช่น AT, BK, BN"
              className="font-mono uppercase"
              maxLength={10}
            />
          </div>

          {/* Thai Name */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              ชื่อภาษาไทย
            </label>
            <Input value={form.thai_name} onChange={set("thai_name")} placeholder="ชื่อภาษาไทย" />
          </div>

          {/* Eng Name */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              ชื่อภาษาอังกฤษ
            </label>
            <Input value={form.eng_name} onChange={set("eng_name")} placeholder="ชื่อภาษาอังกฤษ" />
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <RefreshCw className="h-3 w-3 animate-spin mr-1.5" />}
              {isEdit ? "บันทึกการแก้ไข" : "เพิ่มรหัสหลัก"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
