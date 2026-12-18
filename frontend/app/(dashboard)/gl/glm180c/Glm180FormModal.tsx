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
  GlItemLookupModal,
  GlVendorLookupModal,
  SimpleLookupItem,
} from "../_shared/GlLinkingLookups"
import { PurchaseLinkFormState, PurchaseLinkItem } from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_INPUT_CLASS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"

type LookupTarget =
  | "from_partner"
  | "to_partner"
  | "from_item"
  | "to_item"
  | "acc1_code"
  | null

interface Glm180FormModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  editItem: PurchaseLinkItem | null
  companyCode: string
  companies: CompanyOption[]
  nextLevel: number
  onSaved: (savedKey: string, isEdit: boolean, msg: string) => void
}

export function Glm180FormModal({
  open,
  onOpenChange,
  editItem,
  companyCode,
  companies,
  nextLevel,
  onSaved,
}: Glm180FormModalProps) {
  const isEdit = Boolean(editItem)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})
  const [lookupTarget, setLookupTarget] = useState<LookupTarget>(null)

  const [form, setForm] = useState<PurchaseLinkFormState>({
    company_code: companyCode || "99",
    level: String(nextLevel || 1),
    from_partner: "",
    to_partner: "",
    from_item: "",
    to_item: "",
    acc1_code: "",
    acc1_name: "",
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
        from_partner: String(editItem.from_partner || "").trim(),
        to_partner: String(editItem.to_partner || "").trim(),
        from_item: String(editItem.from_item || "").trim(),
        to_item: String(editItem.to_item || "").trim(),
        acc1_code: compactGlAccountCode(editItem.acc1_code || ""),
        acc1_name: String(editItem.acc1_name || "").trim(),
        status:
          String(editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
      })
    } else {
      setForm({
        company_code: companyCode || companies[0]?.code || "99",
        level: String(Math.max(1, nextLevel || 1)),
        from_partner: "",
        to_partner: "",
        from_item: "",
        to_item: "",
        acc1_code: "",
        acc1_name: "",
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
    if (lookupTarget === "from_partner") {
      clearFieldError("from_partner")
      setForm((p) => ({
        ...p,
        from_partner: code,
        to_partner: p.to_partner.trim() ? p.to_partner : code,
      }))
    } else if (lookupTarget === "to_partner") {
      clearFieldError("to_partner")
      setForm((p) => ({ ...p, to_partner: code }))
    }
  }

  const handleSelectItem = (item: SimpleLookupItem) => {
    const code = item.code.trim().toUpperCase().slice(0, 20)
    if (lookupTarget === "from_item") {
      clearFieldError("from_item")
      setForm((p) => ({
        ...p,
        from_item: code,
        to_item: p.to_item.trim() ? p.to_item : code,
      }))
    } else if (lookupTarget === "to_item") {
      clearFieldError("to_item")
      setForm((p) => ({ ...p, to_item: code }))
    }
  }

  const handleSelectAccount = (item: GlAccountLookupItem) => {
    const code = compactGlAccountCode(item.account_code)
    const name = item.thai_name || item.display_name || ""
    clearFieldError("acc1_code")
    setForm((p) => ({ ...p, acc1_code: code, acc1_name: name }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, boolean> = {}
    const cmp = form.company_code.trim()
    const lvlNum = parseInt(form.level.trim(), 10)
    const fromPartner = form.from_partner.trim().toUpperCase()
    const toPartner = form.to_partner.trim().toUpperCase()
    const fromItem = form.from_item.trim().toUpperCase()
    const toItem = form.to_item.trim().toUpperCase()
    const acc1 = compactGlAccountCode(form.acc1_code)

    if (!cmp) errs.company_code = true
    if (Number.isNaN(lvlNum) || lvlNum < 1 || lvlNum > 999) errs.level = true
    if (!fromPartner) errs.from_partner = true
    if (!toPartner) errs.to_partner = true
    if (fromPartner && toPartner && toPartner < fromPartner) {
      errs.from_partner = true
      errs.to_partner = true
    }
    if (!fromItem) errs.from_item = true
    if (!toItem) errs.to_item = true
    if (fromItem && toItem && toItem < fromItem) {
      errs.from_item = true
      errs.to_item = true
    }
    if (!acc1) errs.acc1_code = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.company_code) setFormError("กรุณาเลือกบริษัท")
      else if (errs.level) setFormError("กรุณากรอกลำดับเป็นตัวเลขระหว่าง 1 ถึง 999")
      else if (!fromPartner) setFormError("กรุณากรอกรหัสเจ้าหนี้ตั้งแต่")
      else if (!toPartner) setFormError("กรุณากรอกถึงเจ้าหนี้")
      else if (toPartner < fromPartner) setFormError("ถึงเจ้าหนี้ต้องมากกว่าหรือเท่ากับรหัสเจ้าหนี้ตั้งแต่")
      else if (!fromItem) setFormError("กรุณากรอกรหัสสินค้าตั้งแต่")
      else if (!toItem) setFormError("กรุณากรอกถึงสินค้า")
      else if (toItem < fromItem) setFormError("ถึงสินค้าต้องมากกว่าหรือเท่ากับรหัสสินค้าตั้งแต่")
      else if (errs.acc1_code) setFormError("กรุณากรอกรหัสบัญชีจัดซื้อ")
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch(`${GL_API_BASE}/linking/purchases`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: cmp,
          level: lvlNum,
          from_partner: fromPartner,
          to_partner: toPartner,
          from_item: fromItem,
          to_item: toItem,
          acc1_code: acc1,
          status: form.status,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกข้อมูลเชื่อมรหัสสินค้าจัดซื้อได้")
        setFormError(msg)
        if (msg.includes("ซ้ำ") || msg.includes("ลำดับ")) {
          setErrorFields({ level: true })
        } else if (msg.includes("บัญชี")) {
          setErrorFields({ acc1_code: true })
        } else if (msg.includes("เจ้าหนี้")) {
          setErrorFields({ from_partner: true, to_partner: true })
        } else if (msg.includes("สินค้า")) {
          setErrorFields({ from_item: true, to_item: true })
        }
        return
      }

      const savedKey = `${cmp}::${lvlNum}`
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขข้อมูลเชื่อมรหัสสินค้า(จัดซื้อ) ลำดับที่ ${lvlNum} เรียบร้อยแล้ว`
          : `เพิ่มข้อมูลเชื่อมรหัสสินค้า(จัดซื้อ) ลำดับที่ ${lvlNum} เรียบร้อยแล้ว`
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
          <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEdit
                ? "แก้ไขข้อมูลเชื่อมระหว่างรหัสสินค้า(จัดซื้อ)กับระบบบัญชี"
                : "เพิ่มข้อมูลเชื่อมระหว่างรหัสสินค้า(จัดซื้อ)กับระบบบัญชี"}
            </DialogTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ระบุช่วงรหัสเจ้าหนี้และช่วงรหัสสินค้าเพื่อผูกกับรหัสบัญชีจัดซื้อ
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
                      value={form.from_partner}
                      maxLength={5}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setLookupTarget("from_partner")
                        }
                      }}
                      onChange={(e) => {
                        clearFieldError("from_partner")
                        setForm((p) => ({
                          ...p,
                          from_partner: e.target.value.toUpperCase(),
                        }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono font-semibold",
                        errorFields.from_partner && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLookupTarget("from_partner")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสเจ้าหนี้ (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ถึงเจ้าหนี้ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative flex flex-1 min-w-0 items-center">
                    <Input
                      value={form.to_partner}
                      maxLength={5}
                      onKeyDown={(e) => {
                        if (e.key === "F4") {
                          e.preventDefault()
                          setLookupTarget("to_partner")
                        }
                      }}
                      onChange={(e) => {
                        clearFieldError("to_partner")
                        setForm((p) => ({
                          ...p,
                          to_partner: e.target.value.toUpperCase(),
                        }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono font-semibold",
                        errorFields.to_partner && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLookupTarget("to_partner")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสเจ้าหนี้ (F4)"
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
                          setLookupTarget("from_item")
                        }
                      }}
                      onChange={(e) => {
                        clearFieldError("from_item")
                        setForm((p) => ({
                          ...p,
                          from_item: e.target.value.toUpperCase(),
                        }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono font-semibold",
                        errorFields.from_item && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLookupTarget("from_item")}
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
                          setLookupTarget("to_item")
                        }
                      }}
                      onChange={(e) => {
                        clearFieldError("to_item")
                        setForm((p) => ({
                          ...p,
                          to_item: e.target.value.toUpperCase(),
                        }))
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 pr-7 text-xs font-mono font-semibold",
                        errorFields.to_item && ERROR_INPUT_CLASS
                      )}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLookupTarget("to_item")}
                      className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                      title="ค้นหารหัสสินค้า (F4)"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสบัญชีจัดซื้อ <span className="text-rose-600">*</span>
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
        open={lookupTarget === "from_partner" || lookupTarget === "to_partner"}
        onOpenChange={(o) => {
          if (!o) setLookupTarget(null)
        }}
        onSelect={handleSelectVendor}
      />

      <GlItemLookupModal
        open={lookupTarget === "from_item" || lookupTarget === "to_item"}
        onOpenChange={(o) => {
          if (!o) setLookupTarget(null)
        }}
        onSelect={handleSelectItem}
      />

      <GlAccountLookupModal
        open={lookupTarget === "acc1_code"}
        onOpenChange={(o) => {
          if (!o) setLookupTarget(null)
        }}
        companyCode={form.company_code}
        onSelect={handleSelectAccount}
      />
    </>
  )
}
