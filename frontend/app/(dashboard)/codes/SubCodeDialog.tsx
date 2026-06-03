"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type SubCode, createSubCode, updateSubCode } from "@/lib/api"
import { cn } from "@/lib/utils"

interface SubCodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mainCode: string
  editTarget: SubCode | null
  onSuccess: () => void
}

const FIELD_LABELS: Record<string, string> = {
  sub_code: "รหัสย่อย *",
  thai_name: "ชื่อภาษาไทย",
  eng_name: "ชื่อภาษาอังกฤษ",
  abbreviation: "ตัวย่อ",
  value1: "Value 1",
  value2: "Value 2",
  account1: "รหัสบัญชี 1",
  account2: "รหัสบัญชี 2",
}

type FormData = {
  sub_code: string
  thai_name: string
  eng_name: string
  abbreviation: string
  value1: string
  value2: string
  account1: string
  account2: string
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  sub_code: "",
  thai_name: "",
  eng_name: "",
  abbreviation: "",
  value1: "",
  value2: "",
  account1: "",
  account2: "",
  status: "A",
}

export function SubCodeDialog({
  open, onOpenChange, mainCode, editTarget, onSuccess,
}: SubCodeDialogProps) {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({
          sub_code: editTarget.sub_code,
          thai_name: editTarget.thai_name || "",
          eng_name: editTarget.eng_name || "",
          abbreviation: editTarget.abbreviation || "",
          value1: editTarget.value1 || "",
          value2: editTarget.value2 || "",
          account1: editTarget.account1 || "",
          account2: editTarget.account2 || "",
          status: editTarget.status as "A" | "I",
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.sub_code.trim()) {
      setError("กรุณาระบุรหัสย่อย")
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (isEdit) {
        await updateSubCode(mainCode, editTarget!.sub_code, form)
      } else {
        await createSubCode(mainCode, form)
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
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `แก้ไขรหัสย่อย: ${editTarget?.sub_code}` : `เพิ่มรหัสย่อยใหม่ (${mainCode})`}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Sub Code + Status */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                รหัสย่อย *
              </label>
              <Input
                value={form.sub_code}
                onChange={set("sub_code")}
                disabled={isEdit}
                placeholder="เช่น BN01"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                สถานะ
              </label>
              <div className="flex items-center gap-2 h-8">
                {(["A", "I"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: s }))}
                    className={cn(
                      "flex-1 rounded-md border text-xs py-1.5 font-medium transition-colors",
                      form.status === s
                        ? s === "A"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-600"
                        : "bg-muted text-muted-foreground hover:bg-accent"
                    )}
                  >
                    {s === "A" ? "Active" : "Inactive"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Thai + Eng Name */}
          <div className="grid grid-cols-2 gap-3">
            {(["thai_name", "eng_name"] as const).map((f) => (
              <div key={f} className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {FIELD_LABELS[f]}
                </label>
                <Input value={form[f]} onChange={set(f)} placeholder={FIELD_LABELS[f]} />
              </div>
            ))}
          </div>

          {/* Abbreviation */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              ตัวย่อ (Abbreviation)
            </label>
            <Input value={form.abbreviation} onChange={set("abbreviation")} className="font-mono" placeholder="เช่น BN" />
          </div>

          {/* Values */}
          <div className="grid grid-cols-2 gap-3">
            {(["value1", "value2"] as const).map((f) => (
              <div key={f} className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {FIELD_LABELS[f]}
                </label>
                <Input value={form[f]} onChange={set(f)} className="font-mono text-right" placeholder="0" />
              </div>
            ))}
          </div>

          {/* Accounts */}
          <div className="grid grid-cols-2 gap-3">
            {(["account1", "account2"] as const).map((f) => (
              <div key={f} className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {FIELD_LABELS[f]}
                </label>
                <Input value={form[f]} onChange={set(f)} className="font-mono" placeholder="รหัสบัญชี" />
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <RefreshCw className="h-3 w-3 animate-spin" />}
              {isEdit ? "บันทึกการแก้ไข" : "เพิ่มรหัสย่อย"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
