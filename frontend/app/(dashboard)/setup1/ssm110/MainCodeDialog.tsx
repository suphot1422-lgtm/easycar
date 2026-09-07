"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type MainCodeCategory, createMainCode, updateMainCode } from "@/lib/api"
import { cn } from "@/lib/utils"

interface MainCodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: MainCodeCategory | null
  onSuccess: (savedCode?: string) => void
}

type FormData = {
  main_code: string   // CIDCDE — รหัสหลัก (2 chars)
  thai_name: string   // TNMCDE — คำอธิบายภาษาไทย (30 chars)
  eng_name: string    // ENMCDE — คำอธิบายภาษาอังกฤษ (25 chars)
  status: "A" | "I"   // STSCDE — สถานะ
}

const DEFAULT_FORM: FormData = {
  main_code: "",
  thai_name: "",
  eng_name: "",
  status: "A",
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
          status: (editTarget.status as "A" | "I") || "A",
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
      onSuccess(form.main_code)
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาด")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold">
            {isEdit ? "แก้ไข รหัสหลัก" : "เพิ่ม รหัสหลัก"}
          </DialogTitle>
          <p className="text-[10px] text-muted-foreground">
            {isEdit ? `กำลังแก้ไข: ${editTarget?.main_code}` : "SSM110 — Maintain Bicarsa Coding Table"}
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          {/* Row 1: รหัสหลัก + สถานะ */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                รหัสหลัก
              </label>
              <Input
                id="main-code-cidcde"
                value={form.main_code}
                onChange={(e) => setForm(f => ({ ...f, main_code: e.target.value.toUpperCase().slice(0, 2) }))}
                disabled={isEdit}
                readOnly={isEdit}
                className={cn(
                  "font-mono uppercase h-8 text-sm tracking-widest",
                  isEdit && "text-red-700 dark:text-red-400 font-bold bg-muted/40 cursor-not-allowed opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                maxLength={2}
                autoFocus={!isEdit}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                สถานะ
              </label>
              <div className="flex items-center gap-1.5 h-8">
                {(["A", "I"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, status: s }))}
                    className={cn(
                      "flex-1 rounded border text-[11px] py-1.5 font-medium transition-colors",
                      form.status === s
                        ? s === "A"
                          ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-semibold"
                          : "bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-400 font-semibold"
                        : "bg-muted/40 border-border text-muted-foreground hover:bg-accent"
                    )}
                  >
                    {s === "A" ? "Active" : "Inactive"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* คำอธิบายภาษาไทย */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              คำอธิบายภาษาไทย
            </label>
            <Input
              id="main-code-tnmcde"
              value={form.thai_name}
              onChange={(e) => setForm(f => ({ ...f, thai_name: e.target.value.slice(0, 30) }))}
              className="h-8 text-xs"
              maxLength={30}
              autoFocus={isEdit}
            />
          </div>

          {/* คำอธิบายภาษาอังกฤษ */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              คำอธิบายภาษาอังกฤษ
            </label>
            <Input
              id="main-code-enmcde"
              value={form.eng_name}
              onChange={(e) => setForm(f => ({ ...f, eng_name: e.target.value.slice(0, 25) }))}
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
