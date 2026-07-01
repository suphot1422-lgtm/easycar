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

type FormData = {
  sub_code: string      // CNOCDE — รหัสย่อย (5 chars)
  thai_name: string     // TNMCDE — คำอธิบายภาษาไทย (30 chars)
  eng_name: string      // ENMCDE — คำอธิบายภาษาอังกฤษ (25 chars)
  value1: string        // VA1CDE — ไม่มีทศนิยม (7 digits, 0 decimal)
  value2: string        // VA2CDE — ทศนิยม 3 ตำแหน่ง (7 digits, 4 decimal)
  account1: string      // รหัสบัญชี
  abbreviation: string  // ABBCDE — อักษรย่อ (3 chars)
  status: "A" | "I"    // STSCDE — สถานะ
}

const DEFAULT_FORM: FormData = {
  sub_code: "",
  thai_name: "",
  eng_name: "",
  value1: "",
  value2: "",
  account1: "",
  abbreviation: "",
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
          sub_code: editTarget.sub_code?.trim() || "",
          thai_name: editTarget.thai_name?.trim() || "",
          eng_name: editTarget.eng_name?.trim() || "",
          value1: editTarget.value1 && editTarget.value1 !== "0" ? editTarget.value1 : "",
          value2: editTarget.value2 && editTarget.value2 !== "0" ? parseFloat(editTarget.value2).toFixed(4) : "",
          account1: editTarget.account1?.trim() || "",
          abbreviation: editTarget.abbreviation?.trim() || "",
          status: (editTarget.status as "A" | "I") || "A",
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.sub_code.trim()) {
      setError("กรุณาระบุรหัสย่อย (CNOCDE)")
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

  const handleBlurValue2 = () => {
    if (form.value2 && form.value2.trim() !== "") {
      const n = parseFloat(form.value2)
      if (!isNaN(n)) {
        setForm(f => ({ ...f, value2: n.toFixed(4) }))
      }
    }
  }

  const setField = (field: keyof FormData) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm(f => ({ ...f, [field]: e.target.value }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold">
            {isEdit ? "แก้ไข รหัสย่อย" : "เพิ่ม รหัสย่อย"}
          </DialogTitle>
          <p className="text-[10px] text-muted-foreground">
            รหัสหลัก: <span className="font-mono font-bold text-primary">{mainCode}</span>
            {isEdit && <> — กำลังแก้ไข: <span className="font-mono font-bold">{editTarget?.sub_code}</span></>}
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">

          {/* Row 1: CNOCDE รหัสย่อย + STSCDE สถานะ */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                รหัสย่อย <span className="text-destructive">*</span>
                <span className="text-[10px] text-muted-foreground font-normal ml-1">(CNOCDE — 5 ตัว)</span>
              </label>
              <Input
                id="subcode-cnocde"
                value={form.sub_code}
                onChange={(e) => setForm(f => ({ ...f, sub_code: e.target.value.slice(0, 5) }))}
                disabled={isEdit}
                placeholder="เช่น 01, BN01"
                className="font-mono h-8 text-sm tracking-wider uppercase"
                maxLength={5}
                autoFocus={!isEdit}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                สถานะ <span className="text-[10px] text-muted-foreground font-normal">(STSCDE)</span>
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
                          ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                          : "bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-400"
                        : "bg-muted text-muted-foreground hover:bg-accent border-border"
                    )}
                  >
                    {s === "A" ? "Active" : "Inactive"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: TNMCDE คำอธิบายภาษาไทย */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              คำอธิบายภาษาไทย
              <span className="text-[10px] text-muted-foreground font-normal ml-1">(TNMCDE — สูงสุด 30 ตัวอักษร)</span>
            </label>
            <Input
              id="subcode-tnmcde"
              value={form.thai_name}
              onChange={(e) => setForm(f => ({ ...f, thai_name: e.target.value.slice(0, 30) }))}
              placeholder="คำอธิบายภาษาไทย"
              className="h-8 text-xs"
              maxLength={30}
              autoFocus={isEdit}
            />
          </div>

          {/* Row 3: ENMCDE คำอธิบายภาษาอังกฤษ */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">
              คำอธิบายภาษาอังกฤษ
              <span className="text-[10px] text-muted-foreground font-normal ml-1">(ENMCDE — สูงสุด 25 ตัวอักษร)</span>
            </label>
            <Input
              id="subcode-enmcde"
              value={form.eng_name}
              onChange={(e) => setForm(f => ({ ...f, eng_name: e.target.value.slice(0, 25) }))}
              placeholder="English description"
              className="h-8 text-xs"
              maxLength={25}
            />
          </div>

          {/* Row 4: VA1CDE ไม่มีทศนิยม + VA2CDE ทศนิยม 3 ตำแหน่ง */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                ไม่มีทศนิยม
                <span className="text-[10px] text-muted-foreground font-normal ml-1">(VA1CDE)</span>
              </label>
              <Input
                id="subcode-va1cde"
                value={form.value1}
                onChange={setField("value1")}
                placeholder="0"
                className="font-mono h-8 text-xs text-right"
                type="number"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                ทศนิยม 4 ตำแหน่ง
                <span className="text-[10px] text-muted-foreground font-normal ml-1">(VA2CDE)</span>
              </label>
              <Input
                id="subcode-va2cde"
                value={form.value2}
                onChange={setField("value2")}
                onBlur={handleBlurValue2}
                placeholder="0.0000"
                className="font-mono h-8 text-xs text-right"
                type="text"
              />
            </div>
          </div>

          {/* Row 5: รหัสบัญชี + ABBCDE อักษรย่อ */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                รหัสบัญชี
              </label>
              <Input
                id="subcode-account1"
                value={form.account1}
                onChange={setField("account1")}
                placeholder="รหัสบัญชี"
                className="font-mono h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                อักษรย่อ
                <span className="text-[10px] text-muted-foreground font-normal ml-1">(ABBCDE — 3 ตัว)</span>
              </label>
              <Input
                id="subcode-abbcde"
                value={form.abbreviation}
                onChange={(e) => setForm(f => ({ ...f, abbreviation: e.target.value.slice(0, 3) }))}
                placeholder="เช่น BN"
                className="font-mono h-8 text-xs uppercase"
                maxLength={3}
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {/* ยืนยัน / ยกเลิก — ตาม AS/400 */}
          <DialogFooter className="gap-2 pt-2">
            <Button
              id="subcode-cancel"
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
              id="subcode-confirm"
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
