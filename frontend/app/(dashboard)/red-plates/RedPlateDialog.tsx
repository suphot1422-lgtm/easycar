"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type SetupRedPlate, createRedPlate, updateRedPlate } from "@/lib/api"
import { cn } from "@/lib/utils"

interface RedPlateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: SetupRedPlate | null
  onSuccess: () => void
}

type FormData = {
  company: string
  branch: string
  plate_no: string
  province: string
  region: string
  book_no: string
  plate_status: string
  available: "Y" | "N"
  memo: string
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  company: "99",
  branch: "9901",
  plate_no: "",
  province: "",
  region: "",
  book_no: "",
  plate_status: "",
  available: "Y",
  memo: "",
  status: "A",
}

export function RedPlateDialog({
  open, onOpenChange, editTarget, onSuccess,
}: RedPlateDialogProps) {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({
          company: editTarget.company,
          branch: editTarget.branch,
          plate_no: editTarget.plate_no,
          province: editTarget.province,
          region: editTarget.region || "",
          book_no: editTarget.book_no || "",
          plate_status: editTarget.plate_status || "",
          available: editTarget.available,
          memo: editTarget.memo || "",
          status: editTarget.status,
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.company.trim() || !form.branch.trim() || !form.plate_no.trim() || !form.province.trim()) {
      setError("กรุณากรอกข้อมูลรหัสบริษัท, สาขา, ทะเบียนป้ายแดง และจังหวัดให้ครบถ้วน")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SetupRedPlate> = {
        ...form,
        company: form.company.toUpperCase().trim(),
        branch: form.branch.toUpperCase().trim(),
        plate_no: form.plate_no.trim(),
        province: form.province.toUpperCase().trim(),
      }

      if (isEdit) {
        // Exclude primary keys when updating
        const updatePayload = { ...payload }
        delete updatePayload.company
        delete updatePayload.branch
        delete updatePayload.plate_no
        delete updatePayload.province

        await updateRedPlate(
          editTarget.company,
          editTarget.branch,
          editTarget.plate_no,
          editTarget.province,
          updatePayload
        )
      } else {
        await createRedPlate(payload)
      }
      onSuccess()
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const setStr = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-foreground">
            {isEdit 
              ? `แก้ไขทะเบียนป้ายแดง: ${editTarget?.company}/${editTarget?.branch}/${editTarget?.plate_no}` 
              : "เพิ่มทะเบียนป้ายแดงใหม่"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Section 1: Keys */}
          <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border border-border/60">
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2.5">
              ข้อมูลหลัก (Primary Keys)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground">รหัสบริษัท *</label>
                <Input
                  value={form.company}
                  onChange={setStr("company")}
                  disabled={isEdit}
                  placeholder="เช่น 99"
                  className="font-mono text-xs h-8"
                  maxLength={20}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground">รหัสสาขา *</label>
                <Input
                  value={form.branch}
                  onChange={setStr("branch")}
                  disabled={isEdit}
                  placeholder="เช่น 9901"
                  className="font-mono text-xs h-8"
                  maxLength={20}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground">เลขทะเบียนป้ายแดง *</label>
                <Input
                  value={form.plate_no}
                  onChange={setStr("plate_no")}
                  disabled={isEdit}
                  placeholder="เช่น สท 1031"
                  className="font-mono text-xs h-8"
                  maxLength={20}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground">จังหวัด *</label>
                <Input
                  value={form.province}
                  onChange={setStr("province")}
                  disabled={isEdit}
                  placeholder="เช่น 02 (รหัสจังหวัด)"
                  className="font-mono text-xs h-8"
                  maxLength={100}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Details */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">เลขที่สมุดคุม (Book No)</label>
              <Input
                value={form.book_no}
                onChange={setStr("book_no")}
                placeholder="เช่น 2012-07-04"
                className="font-mono text-xs h-8"
                maxLength={50}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">ภูมิภาค (Region)</label>
              <Input
                value={form.region}
                onChange={setStr("region")}
                placeholder="เช่น 1031"
                className="font-mono text-xs h-8"
                maxLength={50}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">สถานะป้ายแดง (Plate Status Details)</label>
              <Input
                value={form.plate_status}
                onChange={setStr("plate_status")}
                placeholder="เช่น 1305.00"
                className="font-mono text-xs h-8"
                maxLength={20}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">ป้ายว่างพร้อมใช้?</label>
              <div className="flex items-center gap-2 h-8">
                {(["Y", "N"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, available: v }))}
                    className={cn(
                      "flex-1 rounded-md border text-xs py-1 font-medium transition-colors h-8",
                      form.available === v
                        ? v === "Y"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                        : "bg-muted text-muted-foreground hover:bg-accent border-border"
                    )}
                  >
                    {v === "Y" ? "ว่าง (Available)" : "ไม่ว่าง (In Use)"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1 col-span-2">
              <label className="text-[10px] font-semibold text-muted-foreground">หมายเหตุ (Memo)</label>
              <textarea
                value={form.memo}
                onChange={setStr("memo")}
                placeholder="รายละเอียดเพิ่มเติม..."
                className="flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                maxLength={500}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">สถานะข้อมูล</label>
              <div className="flex items-center gap-2 h-8">
                {(["A", "I"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: s }))}
                    className={cn(
                      "flex-1 rounded-md border text-xs py-1 font-medium transition-colors h-8",
                      form.status === s
                        ? s === "A"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                        : "bg-muted text-muted-foreground hover:bg-accent border-border"
                    )}
                  >
                    {s === "A" ? "Active" : "Inactive"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving} className="h-8 text-xs">
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving} className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5">
              {saving && <RefreshCw className="h-3 w-3 animate-spin" />}
              {isEdit ? "บันทึกการแก้ไข" : "บันทึกข้อมูล"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
