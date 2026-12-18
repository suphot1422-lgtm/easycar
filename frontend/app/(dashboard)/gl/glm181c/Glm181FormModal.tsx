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
  formatGlAccountCode,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlAccountLookupModal } from "../_shared/GlLookupModals"
import {
  GlCustomerLookupModal,
  GlItemLookupModal,
} from "../_shared/GlLinkingLookups"
import { Glm181FormState, Glm181Item } from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_PK_CLASS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor] cursor-not-allowed"

interface Glm181FormModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  editItem: Glm181Item | null
  defaultCompanyCode: string
  nextLevel: number
  companies: CompanyOption[]
  onSaved: (savedKey: string, isEdit: boolean, msg: string) => void
}

export function Glm181FormModal({
  open,
  onOpenChange,
  editItem,
  defaultCompanyCode,
  nextLevel,
  companies,
  onSaved,
}: Glm181FormModalProps) {
  const isEdit = Boolean(editItem)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const [custTarget, setCustTarget] = useState<"from" | "to" | null>(null)
  const [itemTarget, setItemTarget] = useState<"from" | "to" | null>(null)
  const [accTarget, setAccTarget] = useState<"acc1" | "acc2" | null>(null)

  const [form, setForm] = useState<Glm181FormState>({
    company_code: defaultCompanyCode || "99",
    level: String(nextLevel || 1),
    from_partner: "",
    to_partner: "",
    from_item: "",
    to_item: "",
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
    setCustTarget(null)
    setItemTarget(null)
    setAccTarget(null)

    if (editItem) {
      setForm({
        company_code: (editItem.company_code || defaultCompanyCode || "99").trim(),
        level: String(editItem.level ?? 1),
        from_partner: (editItem.from_partner || "").trim(),
        to_partner: (editItem.to_partner || "").trim(),
        from_item: (editItem.from_item || "").trim(),
        to_item: (editItem.to_item || "").trim(),
        acc1_code: compactGlAccountCode(editItem.acc1_code || ""),
        acc1_name: editItem.acc1_name || "",
        acc2_code: compactGlAccountCode(editItem.acc2_code || ""),
        acc2_name: editItem.acc2_name || "",
        status: (editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
      })
    } else {
      setForm({
        company_code: defaultCompanyCode || companies[0]?.code || "99",
        level: String(Math.max(1, nextLevel || 1)),
        from_partner: "",
        to_partner: "",
        from_item: "",
        to_item: "",
        acc1_code: "",
        acc1_name: "",
        acc2_code: "",
        acc2_name: "",
        status: "A",
      })
    }
  }, [open, editItem, defaultCompanyCode, nextLevel, companies])

  useEffect(() => {
    if (!open) return
    const anyLookupOpen = Boolean(custTarget || itemTarget || accTarget)
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "F12" || e.key === "Escape") && !anyLookupOpen) {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, custTarget, itemTarget, accTarget, onOpenChange])

  const clearErr = (field: string) => {
    setErrorFields((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    if (formError) setFormError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, boolean> = {}
    const cmp = form.company_code.trim()
    const lvlNum = Number(form.level.trim())
    const fromP = form.from_partner.trim().toUpperCase()
    const toP = form.to_partner.trim().toUpperCase()
    const fromI = form.from_item.trim().toUpperCase()
    const toI = form.to_item.trim().toUpperCase()
    const acc1 = compactGlAccountCode(form.acc1_code)
    const acc2 = compactGlAccountCode(form.acc2_code)

    if (!cmp) errs.company_code = true
    if (!form.level.trim() || !Number.isInteger(lvlNum) || lvlNum <= 0 || lvlNum > 999) {
      errs.level = true
    }
    if (!fromP) errs.from_partner = true
    if (!toP) errs.to_partner = true
    if (fromP && toP && toP < fromP) {
      errs.from_partner = true
      errs.to_partner = true
    }
    if (!fromI) errs.from_item = true
    if (!toI) errs.to_item = true
    if (fromI && toI && toI < fromI) {
      errs.from_item = true
      errs.to_item = true
    }
    if (!acc1) errs.acc1_code = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.company_code) setFormError("กรุณาเลือกบริษัท")
      else if (errs.level) setFormError("กรุณากรอกลำดับเป็นตัวเลขที่มากกว่า 0")
      else if (fromP && toP && toP < fromP) {
        setFormError("รหัสลูกหนี้ถึงต้องมากกว่าหรือเท่ากับรหัสลูกหนี้ตั้งแต่")
      } else if (errs.from_partner) setFormError("กรุณากรอกรหัสลูกหนี้ตั้งแต่")
      else if (errs.to_partner) setFormError("กรุณากรอกรหัสลูกหนี้ถึง")
      else if (fromI && toI && toI < fromI) {
        setFormError("รหัสสินค้าถึงต้องมากกว่าหรือเท่ากับรหัสสินค้าตั้งแต่")
      } else if (errs.from_item) setFormError("กรุณากรอกรหัสสินค้าตั้งแต่")
      else if (errs.to_item) setFormError("กรุณากรอกรหัสสินค้าถึง")
      else if (errs.acc1_code) setFormError("กรุณาระบุรหัสบัญชีขาย/รายได้")
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const payload = {
        company_code: cmp,
        level: lvlNum,
        from_partner: fromP,
        to_partner: toP,
        from_item: fromI,
        to_item: toI,
        acc1_code: acc1,
        acc2_code: acc2 || "",
        status: form.status,
      }
      const res = await fetch(`${GL_API_BASE}/linking/sales`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกข้อมูลเชื่อมบัญชีขายได้")
        setFormError(msg)
        if (msg.includes("ซ้ำ") || msg.includes("ลำดับ")) setErrorFields({ level: true })
        else if (msg.includes("บัญชีรอง")) setErrorFields({ acc2_code: true })
        else if (msg.includes("บัญชี")) setErrorFields({ acc1_code: true })
        else if (msg.includes("ลูกหนี้")) setErrorFields({ from_partner: true, to_partner: true })
        else if (msg.includes("สินค้า")) setErrorFields({ from_item: true, to_item: true })
        return
      }
      const savedKey = `${cmp}::${lvlNum}`
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขข้อมูลเชื่อมบัญชีขายลำดับที่ ${lvlNum} เรียบร้อยแล้ว`
          : `เพิ่มข้อมูลเชื่อมบัญชีขายลำดับที่ ${lvlNum} เรียบร้อยแล้ว`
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
          className="max-w-3xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          <DialogHeader className="shrink-0 px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEdit
                ? "แก้ไขข้อมูลเชื่อมรหัสสินค้า(ขาย)กับระบบบัญชี"
                : "เพิ่มข้อมูลเชื่อมรหัสสินค้า(ขาย)กับระบบบัญชี"}
            </DialogTitle>
            <p className="text-xs text-slate-500">
              ระบุช่วงรหัสลูกหนี้ ช่วงรหัสสินค้า และรหัสบัญชีขายสำหรับบันทึกรายได้อัตโนมัติ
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
                      clearErr("company_code")
                      setForm((p) => ({ ...p, company_code: e.target.value }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 rounded-md border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-medium",
                      isEdit && LOCKED_PK_CLASS,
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
                    value={form.level}
                    inputMode="numeric"
                    maxLength={3}
                    disabled={isEdit}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      clearErr("level")
                      const digits = e.target.value.replace(/\D/g, "")
                      setForm((p) => ({ ...p, level: digits }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right",
                      isEdit && LOCKED_PK_CLASS,
                      errorFields.level && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสลูกหนี้ตั้งแต่ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.from_partner}
                      maxLength={7}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setCustTarget("from")
                        }
                      }}
                      onChange={(e) => {
                        clearErr("from_partner")
                        setForm((p) => ({ ...p, from_partner: e.target.value.toUpperCase() }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono",
                        errorFields.from_partner && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setCustTarget("from")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสลูกหนี้ (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ถึงลูกหนี้ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.to_partner}
                      maxLength={7}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setCustTarget("to")
                        }
                      }}
                      onChange={(e) => {
                        clearErr("to_partner")
                        setForm((p) => ({ ...p, to_partner: e.target.value.toUpperCase() }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono",
                        errorFields.to_partner && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setCustTarget("to")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสลูกหนี้ (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสสินค้าตั้งแต่ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.from_item}
                      maxLength={20}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setItemTarget("from")
                        }
                      }}
                      onChange={(e) => {
                        clearErr("from_item")
                        setForm((p) => ({ ...p, from_item: e.target.value.toUpperCase() }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono",
                        errorFields.from_item && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setItemTarget("from")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสสินค้า (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ถึงสินค้า <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.to_item}
                      maxLength={20}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setItemTarget("to")
                        }
                      }}
                      onChange={(e) => {
                        clearErr("to_item")
                        setForm((p) => ({ ...p, to_item: e.target.value.toUpperCase() }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono",
                        errorFields.to_item && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setItemTarget("to")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสสินค้า (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    บัญชีขาย/รายได้ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative w-32 shrink-0 flex items-center">
                    <Input
                      value={form.acc1_code}
                      maxLength={10}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setAccTarget("acc1")
                        }
                      }}
                      onChange={(e) => {
                        clearErr("acc1_code")
                        setForm((p) => ({
                          ...p,
                          acc1_code: compactGlAccountCode(e.target.value).slice(0, 7),
                          acc1_name: "",
                        }))
                      }}
                      className={cn(
                        "h-7 w-full pr-7 text-xs font-mono font-bold",
                        errorFields.acc1_code && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setAccTarget("acc1")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสบัญชี (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-border rounded px-2 h-7 flex items-center">
                    {form.acc1_name ||
                      (form.acc1_code ? formatGlAccountCode(form.acc1_code) : "-")}
                  </span>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>บัญชีรอง</label>
                  <div className="relative w-32 shrink-0 flex items-center">
                    <Input
                      value={form.acc2_code}
                      maxLength={10}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setAccTarget("acc2")
                        }
                      }}
                      onChange={(e) => {
                        clearErr("acc2_code")
                        setForm((p) => ({
                          ...p,
                          acc2_code: compactGlAccountCode(e.target.value).slice(0, 7),
                          acc2_name: "",
                        }))
                      }}
                      className={cn(
                        "h-7 w-full pr-7 text-xs font-mono font-bold",
                        errorFields.acc2_code && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setAccTarget("acc2")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสบัญชี (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-border rounded px-2 h-7 flex items-center">
                    {form.acc2_name ||
                      (form.acc2_code ? formatGlAccountCode(form.acc2_code) : "-")}
                  </span>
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

            <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row justify-end gap-2">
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

      <GlCustomerLookupModal
        open={custTarget !== null}
        onOpenChange={(o) => !o && setCustTarget(null)}
        onSelect={(item) => {
          if (custTarget === "from") {
            clearErr("from_partner")
            setForm((p) => ({ ...p, from_partner: item.code.slice(0, 7) }))
          } else if (custTarget === "to") {
            clearErr("to_partner")
            setForm((p) => ({ ...p, to_partner: item.code.slice(0, 7) }))
          }
          setCustTarget(null)
        }}
      />

      <GlItemLookupModal
        open={itemTarget !== null}
        onOpenChange={(o) => !o && setItemTarget(null)}
        onSelect={(item) => {
          if (itemTarget === "from") {
            clearErr("from_item")
            setForm((p) => ({ ...p, from_item: item.code.slice(0, 20) }))
          } else if (itemTarget === "to") {
            clearErr("to_item")
            setForm((p) => ({ ...p, to_item: item.code.slice(0, 20) }))
          }
          setItemTarget(null)
        }}
      />

      <GlAccountLookupModal
        open={accTarget !== null}
        onOpenChange={(o) => !o && setAccTarget(null)}
        companyCode={form.company_code}
        onSelect={(item) => {
          const code = compactGlAccountCode(item.account_code).slice(0, 7)
          const name = item.thai_name || item.display_name || ""
          if (accTarget === "acc1") {
            clearErr("acc1_code")
            setForm((p) => ({ ...p, acc1_code: code, acc1_name: name }))
          } else if (accTarget === "acc2") {
            clearErr("acc2_code")
            setForm((p) => ({ ...p, acc2_code: code, acc2_name: name }))
          }
          setAccTarget(null)
        }}
      />
    </>
  )
}
