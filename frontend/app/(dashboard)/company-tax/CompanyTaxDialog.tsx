"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type SetupCompanyTax, createCompanyTax, updateCompanyTax } from "@/lib/api"
import { cn } from "@/lib/utils"

interface CompanyTaxDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: SetupCompanyTax | null
  onSuccess: () => void
}

type FormData = {
  company: string
  branch: string
  company_name_th: string
  company_name_en: string
  tax_addr1: string
  tax_addr2: string
  tax_id: string
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  company: "99",
  branch: "9900",
  company_name_th: "",
  company_name_en: "",
  tax_addr1: "",
  tax_addr2: "",
  tax_id: "",
  status: "A",
}

export function CompanyTaxDialog({
  open, onOpenChange, editTarget, onSuccess,
}: CompanyTaxDialogProps) {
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
          company_name_th: editTarget.company_name_th || "",
          company_name_en: editTarget.company_name_en || "",
          tax_addr1: editTarget.tax_addr1 || "",
          tax_addr2: editTarget.tax_addr2 || "",
          tax_id: editTarget.tax_id || "",
          status: editTarget.status,
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.company.trim() || !form.branch.trim()) {
      setError("กรุณากรอกข้อมูลรหัสบริษัทและรหัสสาขาให้ครบถ้วน")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SetupCompanyTax> = {
        ...form,
        company: form.company.toUpperCase().trim(),
        branch: form.branch.toUpperCase().trim(),
        company_name_th: form.company_name_th.trim() || null,
        company_name_en: form.company_name_en.trim() || null,
        tax_addr1: form.tax_addr1.trim() || null,
        tax_addr2: form.tax_addr2.trim() || null,
        tax_id: form.tax_id.trim() || null,
      }

      if (isEdit) {
        // Exclude primary keys when updating
        const updatePayload = { ...payload }
        delete updatePayload.company
        delete updatePayload.branch

        await updateCompanyTax(
          editTarget.company,
          editTarget.branch,
          updatePayload
        )
      } else {
        await createCompanyTax(payload)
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
              ? `แก้ไขทะเบียนภาษีบริษัท: ${editTarget?.company}/${editTarget?.branch}` 
              : "เพิ่มทะเบียนภาษีบริษัทใหม่"}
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
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-muted-foreground">รหัสสาขา *</label>
                <Input
                  value={form.branch}
                  onChange={setStr("branch")}
                  disabled={isEdit}
                  placeholder="เช่น 9900 (หรือ 00000)"
                  className="font-mono text-xs h-8"
                  maxLength={20}
                  required
                />
              </div>
            </div>
          </div>

          {/* Section 2: Details */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">ชื่อบริษัท (ภาษาไทย)</label>
              <Input
                value={form.company_name_th}
                onChange={setStr("company_name_th")}
                placeholder="ชื่อบริษัท ภาษาไทย"
                className="text-xs h-8"
                maxLength={255}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">ชื่อบริษัท (ภาษาอังกฤษ)</label>
              <Input
                value={form.company_name_en}
                onChange={setStr("company_name_en")}
                placeholder="ชื่อบริษัท ภาษาอังกฤษ"
                className="text-xs h-8"
                maxLength={255}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1 col-span-2 sm:col-span-1">
                <label className="text-[10px] font-semibold text-muted-foreground">เลขประจำตัวผู้เสียภาษี (Tax ID)</label>
                <Input
                  value={form.tax_id}
                  onChange={setStr("tax_id")}
                  placeholder="เลขประจำตัวผู้เสียภาษี 13 หลัก"
                  className="font-mono text-xs h-8"
                  maxLength={20}
                />
              </div>
              <div className="space-y-1 col-span-2 sm:col-span-1">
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
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">ที่อยู่ออกใบกำกับภาษี บรรทัดที่ 1</label>
              <Input
                value={form.tax_addr1}
                onChange={setStr("tax_addr1")}
                placeholder="ที่อยู่ บรรทัดที่ 1"
                className="text-xs h-8"
                maxLength={255}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-muted-foreground">ที่อยู่ออกใบกำกับภาษี บรรทัดที่ 2</label>
              <Input
                value={form.tax_addr2}
                onChange={setStr("tax_addr2")}
                placeholder="ที่อยู่ บรรทัดที่ 2"
                className="text-xs h-8"
                maxLength={255}
              />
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
