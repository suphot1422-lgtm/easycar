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
  main_code: string   // CIDCDE — รหัสหลัก (2 chars)
  thai_name: string   // TNMCDE — คำอธิบายภาษาไทย (30 chars)
  eng_name: string    // ENMCDE — คำอธิบายภาษาอังกฤษ (25 chars)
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
      setError("กรุณาระบุรหัสหลัก (CIDCDE)")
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold">
            {isEdit ? "แก้ไข รหัสหลัก" : "เพิ่ม รหัสหลัก"}
          </DialogTitle>
          <p className="text-[10px] text-muted-foreground">
            {isEdit ? `กำลังแก้ไข: ${editTarget?.main_code}` : "SSM110 — Maintain Bicarsa Coding Table"}
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          {/* CIDCDE — รหัสหลัก */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              รหัสหลัก <span className="text-destructive">*</span>
              <span className="text-[10px] text-muted-foreground font-normal ml-1">(CIDCDE — สูงสุด 2 ตัวอักษร)</span>
            </label>
            <Input
              id="main-code-cidcde"
              value={form.main_code}
              onChange={(e) => setForm(f => ({ ...f, main_code: e.target.value.toUpperCase().slice(0, 2) }))}
              disabled={isEdit}
              placeholder="เช่น IM, IT, PT"
              className="font-mono uppercase h-8 text-sm tracking-widest"
              maxLength={2}
              autoFocus={!isEdit}
            />
          </div>

          {/* TNMCDE — คำอธิบายภาษาไทย */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              คำอธิบายภาษาไทย
              <span className="text-[10px] text-muted-foreground font-normal ml-1">(TNMCDE — สูงสุด 30 ตัวอักษร)</span>
            </label>
            <Input
              id="main-code-tnmcde"
              value={form.thai_name}
              onChange={(e) => setForm(f => ({ ...f, thai_name: e.target.value.slice(0, 30) }))}
              placeholder="ชื่อภาษาไทย"
              className="h-8 text-xs"
              maxLength={30}
              autoFocus={isEdit}
            />
          </div>

          {/* ENMCDE — คำอธิบายภาษาอังกฤษ */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              คำอธิบายภาษาอังกฤษ
              <span className="text-[10px] text-muted-foreground font-normal ml-1">(ENMCDE — สูงสุด 25 ตัวอักษร)</span>
            </label>
            <Input
              id="main-code-enmcde"
              value={form.eng_name}
              onChange={(e) => setForm(f => ({ ...f, eng_name: e.target.value.slice(0, 25) }))}
              placeholder="English description"
              className="h-8 text-xs"
              maxLength={25}
            />
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {/* ยืนยัน / ยกเลิก — ตาม AS/400 */}
          <DialogFooter className="gap-2 pt-2">
            <Button
              id="main-code-cancel"
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              ยกเลิก
            </Button>
            <Button
              id="main-code-confirm"
              type="submit"
              size="sm"
              className="h-7 text-xs"
              disabled={saving}
            >
              {saving && <RefreshCw className="h-3 w-3 animate-spin mr-1" />}
              ยืนยัน
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
