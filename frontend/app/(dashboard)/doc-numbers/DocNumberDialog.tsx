"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type SetupDocumentNumber, createDocNumber, updateDocNumber } from "@/lib/api"
import { cn } from "@/lib/utils"

interface DocNumberDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: SetupDocumentNumber | null
  onSuccess: () => void
}

type FormData = {
  company: string
  branch: string
  doc_code: string
  year: number
  prefix1: string
  prefix2: string
  status: "A" | "I"
  n01: number
  n02: number
  n03: number
  n04: number
  n05: number
  n06: number
  n07: number
  n08: number
  n09: number
  n10: number
  n11: number
  n12: number
}

const DEFAULT_FORM: FormData = {
  company: "",
  branch: "",
  doc_code: "",
  year: new Date().getFullYear(),
  prefix1: "",
  prefix2: "",
  status: "A",
  n01: 0,
  n02: 0,
  n03: 0,
  n04: 0,
  n05: 0,
  n06: 0,
  n07: 0,
  n08: 0,
  n09: 0,
  n10: 0,
  n11: 0,
  n12: 0,
}

const MONTHS_CONFIG = [
  { key: "n01", name: "มกราคม" },
  { key: "n02", name: "กุมภาพันธ์" },
  { key: "n03", name: "มีนาคม" },
  { key: "n04", name: "เมษายน" },
  { key: "n05", name: "พฤษภาคม" },
  { key: "n06", name: "มิถุนายน" },
  { key: "n07", name: "กรกฎาคม" },
  { key: "n08", name: "สิงหาคม" },
  { key: "n09", name: "กันยายน" },
  { key: "n10", name: "ตุลาคม" },
  { key: "n11", name: "พฤศจิกายน" },
  { key: "n12", name: "ธันวาคม" },
] as const

export function DocNumberDialog({
  open, onOpenChange, editTarget, onSuccess,
}: DocNumberDialogProps) {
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
          doc_code: editTarget.doc_code,
          year: editTarget.year,
          prefix1: editTarget.prefix1 || "",
          prefix2: editTarget.prefix2 || "",
          status: editTarget.status as "A" | "I",
          n01: editTarget.n01,
          n02: editTarget.n02,
          n03: editTarget.n03,
          n04: editTarget.n04,
          n05: editTarget.n05,
          n06: editTarget.n06,
          n07: editTarget.n07,
          n08: editTarget.n08,
          n09: editTarget.n09,
          n10: editTarget.n10,
          n11: editTarget.n11,
          n12: editTarget.n12,
        })
      } else {
        setForm({
          ...DEFAULT_FORM,
          year: new Date().getFullYear(),
        })
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.company.trim() || !form.branch.trim() || !form.doc_code.trim()) {
      setError("กรุณากรอกรหัสบริษัท รหัสสาขา และรหัสประเภทเอกสาร ให้ครบถ้วน")
      return
    }
    if (!form.year || form.year <= 0) {
      setError("กรุณากรอกปีที่ถูกต้อง")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SetupDocumentNumber> = {
        ...form,
        company: form.company.toUpperCase().trim(),
        branch: form.branch.toUpperCase().trim(),
        doc_code: form.doc_code.toUpperCase().trim(),
      }

      if (isEdit) {
        // Exclude primary keys when updating
        const updatePayload = { ...payload }
        delete updatePayload.company
        delete updatePayload.branch
        delete updatePayload.doc_code
        delete updatePayload.year

        await updateDocNumber(editTarget.company, editTarget.branch, editTarget.doc_code, editTarget.year, updatePayload)
      } else {
        await createDocNumber(payload)
      }
      onSuccess()
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const setStr = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  const setNum = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10)
    setForm((f) => ({ ...f, [field]: isNaN(val) ? 0 : val }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-foreground">
            {isEdit 
              ? `แก้ไข running เลขที่เอกสาร: ${editTarget?.company}/${editTarget?.branch}/${editTarget?.doc_code}/${editTarget?.year}` 
              : "เพิ่มการกำหนดเลขที่เอกสารใหม่"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Section 1: Primary Keys */}
          <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border border-border/60">
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2.5">
              ข้อมูลระบุโครงสร้าง (Primary Keys)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                <label className="text-[10px] font-semibold text-muted-foreground">รหัสเอกสาร *</label>
                <Input
                  value={form.doc_code}
                  onChange={setStr("doc_code")}
                  disabled={isEdit}
                  placeholder="เช่น 101"
                  className="font-mono text-xs h-8"
                  maxLength={20}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground">ปีภาษี/ปีปฏิทิน *</label>
                <Input
                  type="number"
                  value={form.year}
                  onChange={setNum("year")}
                  disabled={isEdit}
                  placeholder="เช่น 2026"
                  className="font-mono text-xs h-8"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Prefixes & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">คำนำหน้า 1 (Prefix 1)</label>
              <Input
                value={form.prefix1}
                onChange={setStr("prefix1")}
                placeholder="เช่น ORG-"
                className="font-mono text-xs h-8"
                maxLength={50}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">คำนำหน้า 2 (Prefix 2)</label>
              <Input
                value={form.prefix2}
                onChange={setStr("prefix2")}
                placeholder="เช่น A-"
                className="font-mono text-xs h-8"
                maxLength={50}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">สถานะ</label>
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

          {/* Section 3: Monthly Running Numbers Grid */}
          <div className="p-3 rounded-lg border border-border/80">
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-3">
              ตัวเลขรันนิ่งเอกสารประจำแต่ละเดือน (Monthly Counters)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3.5 gap-y-3">
              {MONTHS_CONFIG.map(({ key, name }) => (
                <div key={key} className="space-y-1">
                  <label className="text-[10px] font-medium text-foreground">{name}</label>
                  <Input
                    type="number"
                    min={0}
                    value={form[key]}
                    onChange={setNum(key)}
                    className="font-mono text-right text-xs h-8"
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2">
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
