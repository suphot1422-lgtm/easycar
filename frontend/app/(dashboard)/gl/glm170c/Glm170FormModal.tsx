"use client"

import React, { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  CompanyOption,
  compactGlAccountCode,
  ERROR_INPUT_CLASS,
  extractApiError,
  GL_API_BASE,
} from "../_shared/glUtils"
import {
  GlAccountLookupItem,
  GlAccountLookupModal,
} from "../_shared/GlLookupModals"
import {
  GlVendorLookupModal,
  SimpleLookupItem,
} from "../_shared/GlLinkingLookups"
import { VendorLinkFormState, VendorLinkItem } from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_INPUT_CLASS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"

type LookupTarget = "from_code" | "to_code" | "acc1_code" | "acc2_code" | null

interface Glm170FormModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  editItem: VendorLinkItem | null
  companyCode: string
  companies: CompanyOption[]
  nextLevel: number
  onSaved: (savedKey: string, isEdit: boolean, msg: string) => void
}

export function Glm170FormModal({
  open,
  onOpenChange,
  editItem,
  companyCode,
  companies,
  nextLevel,
  onSaved,
}: Glm170FormModalProps) {
  const isEdit = Boolean(editItem)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})
  const [lookupTarget, setLookupTarget] = useState<LookupTarget>(null)

  const [form, setForm] = useState<VendorLinkFormState>({
    company_code: companyCode || "99",
    level: String(nextLevel || 1),
    from_code: "",
    to_code: "",
    acc1_code: "",
    acc1_name: "",
    acc2_code: "",
    acc2_name: "",
    status: "A",
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)
    setErrorFields({})
    setLookupTarget(null)

    if (editItem) {
      setForm({
        company_code: String(editItem.company_code || companyCode || "99").trim(),
        level: String(editItem.level ?? 1),
        from_code: String(editItem.from_code || "").trim(),
        to_code: String(editItem.to_code || "").trim(),
        acc1_code: compactGlAccountCode(editItem.acc1_code || ""),
        acc1_name: String(editItem.acc1_name || "").trim(),
        acc2_code: compactGlAccountCode(editItem.acc2_code || ""),
        acc2_name: String(editItem.acc2_name || "").trim(),
        status:
          String(editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
      })
    } else {
      setForm({
        company_code: companyCode || companies[0]?.code || "99",
        level: String(Math.max(1, nextLevel || 1)),
        from_code: "",
        to_code: "",
        acc1_code: "",
        acc1_name: "",
        acc2_code: "",
        acc2_name: "",
        status: "A",
      })
    }
  }, [open, editItem, companyCode, companies, nextLevel])

  useEffect(() => {
    if (!open || lookupTarget !== null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, lookupTarget, onOpenChange])

  const clearFieldError = (field: string) => {
    setErrorFields((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    if (formError) setFormError(null)
  }

  const handleSelectVendor = (item: SimpleLookupItem) => {
    const code = item.code.trim().toUpperCase().slice(0, 5)
    if (lookupTarget === "from_code") {
      clearFieldError("from_code")
      setForm((p) => ({
        ...p,
        from_code: code,
        to_code: p.to_code.trim() ? p.to_code : code,
      }))
    } else if (lookupTarget === "to_code") {
      clearFieldError("to_code")
      setForm((p) => ({ ...p, to_code: code }))
    }
  }

  const handleSelectAccount = (item: GlAccountLookupItem) => {
    const code = compactGlAccountCode(item.account_code)
    const name = item.thai_name || item.display_name || ""
    if (lookupTarget === "acc1_code") {
      clearFieldError("acc1_code")
      setForm((p) => ({ ...p, acc1_code: code, acc1_name: name }))
    } else if (lookupTarget === "acc2_code") {
      clearFieldError("acc2_code")
      setForm((p) => ({ ...p, acc2_code: code, acc2_name: name }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, boolean> = {}
    const cmp = form.company_code.trim()
    const lvlNum = parseInt(form.level.trim(), 10)
    const fromCode = form.from_code.trim().toUpperCase()
    const toCode = form.to_code.trim().toUpperCase()
    const acc1 = compactGlAccountCode(form.acc1_code)
    const acc2 = compactGlAccountCode(form.acc2_code)

    if (!cmp) errs.company_code = true
    if (Number.isNaN(lvlNum) || lvlNum < 1 || lvlNum > 999) errs.level = true
    if (!fromCode) errs.from_code = true
    if (!toCode) errs.to_code = true
    if (fromCode && toCode && toCode < fromCode) {
      errs.from_code = true
      errs.to_code = true
    }
    if (!acc1) errs.acc1_code = true
    if (!acc2) errs.acc2_code = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.company_code) setFormError("กรุณาเลือกบริษัท")
      else if (errs.level) setFormError("กรุณากรอกลำดับเป็นตัวเลขระหว่าง 1 ถึง 999")
      else if (!fromCode) setFormError("กรุณากรอกรหัสเจ้าหนี้ตั้งแต่")
      else if (!toCode) setFormError("กรุณากรอกถึงรหัสเจ้าหนี้")
      else if (toCode < fromCode) setFormError("ถึงรหัสเจ้าหนี้ต้องมากกว่าหรือเท่ากับรหัสเจ้าหนี้ตั้งแต่")
      else if (errs.acc1_code) setFormError("กรุณากรอกรหัสบัญชีเจ้าหนี้")
      else if (errs.acc2_code) setFormError("กรุณากรอกรหัสบัญชีจ่ายล่วงหน้า/ลดหนี้")
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch(`${GL_API_BASE}/linking/vendors`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: cmp,
          level: lvlNum,
          from_code: fromCode,
          to_code: toCode,
          acc1_code: acc1,
          acc2_code: acc2,
          status: form.status,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกข้อมูลเชื่อมบัญชีเจ้าหนี้ได้")
        setFormError(msg)
        if (msg.includes("ซ้ำ") || msg.includes("ลำดับ")) {
          setErrorFields({ level: true })
        } else if (msg.includes("จ่ายล่วงหน้า") || msg.includes("ลดหนี้")) {
          setErrorFields({ acc2_code: true })
        } else if (msg.includes("บัญชี")) {
          setErrorFields({ acc1_code: true })
        }
        return
      }

      const savedKey = `${cmp}::${lvlNum}`
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขข้อมูลเชื่อมบัญชีเจ้าหนี้ ลำดับที่ ${lvlNum} เรียบร้อยแล้ว`
          : `เพิ่มข้อมูลเชื่อมบัญชีเจ้าหนี้ ลำดับที่ ${lvlNum} เรียบร้อยแล้ว`
      )
      onOpenChange(false)
    } catch (err) {
      setFormError(extractApiError(err, "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showClose={false}
          className="max-w-2xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEdit
                ? "แก้ไขข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี"
                : "เพิ่มข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี"}
            </DialogTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ระบุช่วงรหัสเจ้าหนี้และผูกกับรหัสบัญชีเจ้าหนี้และบัญชีจ่ายล่วงหน้า/ลดหนี้
            </p>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 text-xs">
              {formError && (
                <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    บริษัท <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={form.company_code}
                    disabled={isEdit}
                    onChange={(e) => {
                      clearFieldError("company_code")
                      setForm((p) => ({ ...p, company_code: e.target.value }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 rounded-md border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-medium",
                      isEdit && cn("font-mono cursor-not-allowed", LOCKED_INPUT_CLASS),
                      errorFields.company_code && ERROR_INPUT_CLASS
                    )}
                  >
                    {companies.length > 0 ? (
                      companies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name}
                        </option>
                      ))
                    ) : (
                      <option value={form.company_code}>{form.company_code}</option>
                    )}
                  </select>
                </div>

                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ลำดับ <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={999}
                    value={form.level}
                    disabled={isEdit}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => {
                      if (!isEdit && form.level.trim() === "") {
                        setForm((p) => ({ ...p, level: String(Math.max(1, nextLevel || 1)) }))
                      }
                    }}
                    onChange={(e) => {
                      clearFieldError("level")
                      const v = e.target.value.slice(0, 3)
                      setForm((p) => ({ ...p, level: v }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right",
                      isEdit && LOCKED_INPUT_CLASS,
                      errorFields.level && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสเจ้าหนี้ตั้งแต่ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.from_code}
                      maxLength={5}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setLookupTarget("from_code")
                        }
                      }}
                      onChange={(e) => {
                        clearFieldError("from_code")
                        setForm((p) => ({
                          ...p,
                          from_code: e.target.value.toUpperCase(),
                        }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono font-semibold",
                        errorFields.from_code && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLookupTarget("from_code")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสเจ้าหนี้ (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ถึงรหัสเจ้าหนี้ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.to_code}
                      maxLength={5}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setLookupTarget("to_code")
                        }
                      }}
                      onChange={(e) => {
                        clearFieldError("to_code")
                        setForm((p) => ({
                          ...p,
                          to_code: e.target.value.toUpperCase(),
                        }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono font-semibold",
                        errorFields.to_code && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLookupTarget("to_code")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสเจ้าหนี้ (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    บัญชีเจ้าหนี้ <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex flex-1 min-w-0 items-center gap-1.5">
                    <div className="relative w-32 shrink-0 flex items-center">
                      <Input
                        value={form.acc1_code}
                        maxLength={7}
                        onKeyDown={(e) => {
                          if (e.key === "F4") {
                            e.preventDefault()
                            setLookupTarget("acc1_code")
                          }
                        }}
                        onChange={(e) => {
                          clearFieldError("acc1_code")
                          setForm((p) => ({
                            ...p,
                            acc1_code: compactGlAccountCode(e.target.value),
                            acc1_name: "",
                          }))
                        }}
                        className={cn(
                          "h-7 w-full pr-7 text-xs font-mono font-semibold",
                          errorFields.acc1_code && ERROR_INPUT_CLASS
                        )}
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setLookupTarget("acc1_code")}
                        className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                        title="ค้นหารหัสบัญชี (F4)"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Input
                      value={form.acc1_name}
                      readOnly
                      tabIndex={-1}
                      className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                    />
                  </div>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    บัญชีจ่ายล่วงหน้า/ลดหนี้ <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex flex-1 min-w-0 items-center gap-1.5">
                    <div className="relative w-32 shrink-0 flex items-center">
                      <Input
                        value={form.acc2_code}
                        maxLength={7}
                        onKeyDown={(e) => {
                          if (e.key === "F4") {
                            e.preventDefault()
                            setLookupTarget("acc2_code")
                          }
                        }}
                        onChange={(e) => {
                          clearFieldError("acc2_code")
                          setForm((p) => ({
                            ...p,
                            acc2_code: compactGlAccountCode(e.target.value),
                            acc2_name: "",
                          }))
                        }}
                        className={cn(
                          "h-7 w-full pr-7 text-xs font-mono font-semibold",
                          errorFields.acc2_code && ERROR_INPUT_CLASS
                        )}
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setLookupTarget("acc2_code")}
                        className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                        title="ค้นหารหัสบัญชี (F4)"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Input
                      value={form.acc2_name}
                      readOnly
                      tabIndex={-1}
                      className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                    />
                  </div>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    สถานะ <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex flex-1 min-w-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, status: "A" }))}
                      className={cn(
                        "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                        form.status === "A"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                      )}
                    >
                      ปกติ
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, status: "I" }))}
                      className={cn(
                        "h-7 flex-1 px-2 rounded text-xs font-semibold border transition-colors whitespace-nowrap",
                        form.status === "I"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                      )}
                    >
                      ยกเลิก
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="shrink-0 px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => onOpenChange(false)}
              >
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="h-7 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {submitting
                  ? "กำลังบันทึก..."
                  : isEdit
                    ? "บันทึกการแก้ไข (Enter)"
                    : "บันทึกข้อมูล (Enter)"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <GlVendorLookupModal
        open={lookupTarget === "from_code" || lookupTarget === "to_code"}
        onOpenChange={(o) => {
          if (!o) setLookupTarget(null)
        }}
        onSelect={handleSelectVendor}
      />

      <GlAccountLookupModal
        open={lookupTarget === "acc1_code" || lookupTarget === "acc2_code"}
        onOpenChange={(o) => {
          if (!o) setLookupTarget(null)
        }}
        companyCode={form.company_code}
        onSelect={handleSelectAccount}
      />
    </>
  )
}
