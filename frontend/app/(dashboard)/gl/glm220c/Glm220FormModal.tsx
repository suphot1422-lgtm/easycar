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
  formatGlPrefix,
  GL_API_BASE,
} from "../_shared/glUtils"
import {
  GlAccountLookupModal,
  GlPrefixLookupModal,
} from "../_shared/GlLookupModals"
import { GlDocCodeLookupModal } from "../_shared/GlLinkingLookups"
import {
  BranchOption,
  DeptOption,
  Glm220FormState,
  Glm220Item,
} from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_PK_CLASS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor] cursor-not-allowed"
const F4_BTN_CLASS =
  "bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-2 text-xs shrink-0"

function compactPrefixCode(val: string): string {
  return String(val ?? "")
    .replace(/[-\s]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, 6)
}

interface Glm220FormModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  editItem: Glm220Item | null
  defaultCompanyCode: string
  defaultBranchCode: string
  defaultDeptCode: string
  defaultDocCode: string
  nextSeq: number
  companies: CompanyOption[]
  onSaved: (savedKey: string, isEdit: boolean, msg: string) => void
}

export function Glm220FormModal({
  open,
  onOpenChange,
  editItem,
  defaultCompanyCode,
  defaultBranchCode,
  defaultDeptCode,
  defaultDocCode,
  nextSeq,
  companies,
  onSaved,
}: Glm220FormModalProps) {
  const isEdit = Boolean(editItem)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const [branches, setBranches] = useState<BranchOption[]>([])
  const [departments, setDepartments] = useState<DeptOption[]>([])

  const [docModalOpen, setDocModalOpen] = useState(false)
  const [prefixModalOpen, setPrefixModalOpen] = useState(false)
  const [accModalOpen, setAccModalOpen] = useState(false)

  const [form, setForm] = useState<Glm220FormState>({
    company_code: defaultCompanyCode || "99",
    branch_code: defaultBranchCode || "",
    dept_code: defaultDeptCode || "",
    doc_code: defaultDocCode || "",
    doc_name: "",
    seq_no: String(nextSeq || 1),
    prefix_code: "",
    prefix_name: "",
    account_code: "",
    account_name: "",
    narration: "",
    status: "A",
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)
    setErrorFields({})
    setDocModalOpen(false)
    setPrefixModalOpen(false)
    setAccModalOpen(false)

    if (editItem) {
      setForm({
        company_code: (editItem.company_code || defaultCompanyCode || "99").trim(),
        branch_code: (editItem.branch_code || "").trim(),
        dept_code: (editItem.dept_code || "").trim(),
        doc_code: (editItem.doc_code || "").trim().toUpperCase(),
        doc_name: editItem.doc_name || "",
        seq_no: String(editItem.seq_no ?? 1),
        prefix_code: compactPrefixCode(editItem.prefix_code || ""),
        prefix_name: editItem.prefix_name || "",
        account_code: compactGlAccountCode(editItem.account_code || ""),
        account_name: editItem.account_name || "",
        narration: editItem.narration || "",
        status: (editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
      })
    } else {
      setForm({
        company_code: defaultCompanyCode || companies[0]?.code || "99",
        branch_code: defaultBranchCode || "",
        dept_code: defaultDeptCode || "",
        doc_code: (defaultDocCode || "").trim().toUpperCase(),
        doc_name: "",
        seq_no: String(Math.max(1, nextSeq || 1)),
        prefix_code: "",
        prefix_name: "",
        account_code: "",
        account_name: "",
        narration: "",
        status: "A",
      })
    }
  }, [
    open,
    editItem,
    defaultCompanyCode,
    defaultBranchCode,
    defaultDeptCode,
    defaultDocCode,
    nextSeq,
    companies,
  ])

  useEffect(() => {
    if (!open || !form.company_code) return
    let active = true
    const qs = new URLSearchParams({ company_code: form.company_code })
    fetch(`${GL_API_BASE}/lookups/branches?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((json) => {
        if (!active) return
        setBranches(Array.isArray(json?.items) ? json.items : [])
      })
      .catch(() => {
        if (active) setBranches([])
      })
    return () => {
      active = false
    }
  }, [open, form.company_code])

  useEffect(() => {
    if (!open || !form.company_code) return
    let active = true
    const qs = new URLSearchParams({ company_code: form.company_code })
    if (form.branch_code) qs.set("branch_code", form.branch_code)
    fetch(`${GL_API_BASE}/lookups/departments?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((json) => {
        if (!active) return
        setDepartments(Array.isArray(json?.items) ? json.items : [])
      })
      .catch(() => {
        if (active) setDepartments([])
      })
    return () => {
      active = false
    }
  }, [open, form.company_code, form.branch_code])

  useEffect(() => {
    if (!open) return
    const anyLookupOpen = Boolean(docModalOpen || prefixModalOpen || accModalOpen)
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "F12" || e.key === "Escape") && !anyLookupOpen) {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, docModalOpen, prefixModalOpen, accModalOpen, onOpenChange])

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
    const brn = form.branch_code.trim()
    const dep = form.dept_code.trim()
    const doc = form.doc_code.trim().toUpperCase()
    const seqNum = Number(form.seq_no.trim())
    const pfx = compactPrefixCode(form.prefix_code)
    const acc = compactGlAccountCode(form.account_code)

    if (!cmp) errs.company_code = true
    if (!doc) errs.doc_code = true
    if (!form.seq_no.trim() || !Number.isInteger(seqNum) || seqNum <= 0 || seqNum > 99) {
      errs.seq_no = true
    }
    if (!pfx) errs.prefix_code = true
    if (!acc) errs.account_code = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.company_code) setFormError("กรุณาเลือกบริษัท")
      else if (errs.doc_code) setFormError("กรุณาระบุรหัสเอกสาร")
      else if (errs.seq_no) setFormError("กรุณากรอกลำดับบรรทัดเป็นตัวเลขระหว่าง 1 ถึง 99")
      else if (errs.prefix_code) setFormError("กรุณาระบุรหัสหน่วยงาน/แผนก")
      else if (errs.account_code) setFormError("กรุณาระบุรหัสบัญชี")
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const payload = {
        company_code: cmp,
        branch_code: brn,
        dept_code: dep,
        doc_code: doc,
        seq_no: seqNum,
        prefix_code: pfx,
        account_code: acc,
        narration: form.narration.trim(),
        status: form.status,
      }
      const res = await fetch(`${GL_API_BASE}/linking/posting-forms`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกข้อมูลแบบฟอร์มลงบัญชีได้")
        setFormError(msg)
        if (msg.includes("ซ้ำ") || msg.includes("ลำดับ")) setErrorFields({ seq_no: true })
        else if (msg.includes("เอกสาร")) setErrorFields({ doc_code: true })
        else if (msg.includes("หน่วยงาน") || msg.includes("แผนก")) {
          setErrorFields({ prefix_code: true })
        } else if (msg.includes("บัญชี")) setErrorFields({ account_code: true })
        else if (msg.includes("สาขา")) setErrorFields({ branch_code: true })
        return
      }
      const savedKey = [cmp, brn, dep, doc, String(seqNum)].join("::")
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขแบบฟอร์มเอกสาร ${doc} ลำดับที่ ${seqNum} เรียบร้อยแล้ว`
          : `เพิ่มแบบฟอร์มเอกสาร ${doc} ลำดับที่ ${seqNum} เรียบร้อยแล้ว`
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
                ? "แก้ไขข้อมูลเชื่อมแบบฟอร์มที่ลงบัญชี"
                : "เพิ่มข้อมูลเชื่อมแบบฟอร์มที่ลงบัญชี"}
            </DialogTitle>
            <p className="text-xs text-slate-500">
              กำหนดรหัสเอกสาร ลำดับบรรทัด รหัสหน่วยงาน รหัสบัญชี และคำอธิบายรายการ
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
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    บริษัท <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={form.company_code}
                    disabled={isEdit}
                    onChange={(e) => {
                      clearErr("company_code")
                      setForm((p) => ({
                        ...p,
                        company_code: e.target.value,
                        branch_code: "",
                        dept_code: "",
                      }))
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

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>สาขา</label>
                  <select
                    value={form.branch_code}
                    disabled={isEdit}
                    onChange={(e) => {
                      clearErr("branch_code")
                      setForm((p) => ({
                        ...p,
                        branch_code: e.target.value,
                        dept_code: "",
                      }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 rounded-md border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-medium",
                      isEdit && LOCKED_PK_CLASS,
                      errorFields.branch_code && ERROR_INPUT_CLASS
                    )}
                  >
                    <option value="">-- ไม่ระบุ --</option>
                    {form.branch_code &&
                      !branches.some((b) => b.code === form.branch_code) && (
                        <option value={form.branch_code}>{form.branch_code}</option>
                      )}
                    {branches.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name || b.thai_name || b.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>แผนก</label>
                  <select
                    value={form.dept_code}
                    disabled={isEdit}
                    onChange={(e) => {
                      clearErr("dept_code")
                      setForm((p) => ({ ...p, dept_code: e.target.value }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 rounded-md border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-medium",
                      isEdit && LOCKED_PK_CLASS,
                      errorFields.dept_code && ERROR_INPUT_CLASS
                    )}
                  >
                    <option value="">-- ไม่ระบุ --</option>
                    {form.dept_code &&
                      !departments.some((d) => d.code === form.dept_code) && (
                        <option value={form.dept_code}>{form.dept_code}</option>
                      )}
                    {departments.map((d) => (
                      <option key={`${d.div_code || ""}-${d.code}`} value={d.code}>
                        {d.code} — {d.name || d.thai_name || d.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ลำดับบรรทัด <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={form.seq_no}
                    inputMode="numeric"
                    maxLength={2}
                    disabled={isEdit}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      clearErr("seq_no")
                      const digits = e.target.value.replace(/\D/g, "")
                      setForm((p) => ({ ...p, seq_no: digits }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-right",
                      isEdit && LOCKED_PK_CLASS,
                      errorFields.seq_no && ERROR_INPUT_CLASS
                    )}
                  />
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสเอกสาร <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={form.doc_code}
                    maxLength={3}
                    disabled={isEdit}
                    onKeyDown={(e) => {
                      if (!isEdit && e.key === "F4") {
                        e.preventDefault()
                        setDocModalOpen(true)
                      }
                    }}
                    onChange={(e) => {
                      clearErr("doc_code")
                      setForm((p) => ({
                        ...p,
                        doc_code: e.target.value.toUpperCase(),
                        doc_name: "",
                      }))
                    }}
                    className={cn(
                      "h-7 w-24 shrink-0 text-xs font-mono font-bold uppercase",
                      isEdit && LOCKED_PK_CLASS,
                      errorFields.doc_code && ERROR_INPUT_CLASS
                    )}
                  />
                  {!isEdit && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setDocModalOpen(true)}
                      className={F4_BTN_CLASS}
                    >
                      <Search className="w-3 h-3 mr-1" />
                      ค้นหา (F4)
                    </Button>
                  )}
                  <span className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-border rounded px-2 h-7 flex items-center">
                    {form.doc_name || "-"}
                  </span>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสหน่วยงาน/แผนก <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={form.prefix_code}
                    maxLength={8}
                    onKeyDown={(e) => {
                      if (e.key === "F4") {
                        e.preventDefault()
                        setPrefixModalOpen(true)
                      }
                    }}
                    onChange={(e) => {
                      clearErr("prefix_code")
                      setForm((p) => ({
                        ...p,
                        prefix_code: compactPrefixCode(e.target.value),
                        prefix_name: "",
                      }))
                    }}
                    className={cn(
                      "h-7 w-28 shrink-0 text-xs font-mono font-bold",
                      errorFields.prefix_code && ERROR_INPUT_CLASS
                    )}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setPrefixModalOpen(true)}
                    className={F4_BTN_CLASS}
                  >
                    <Search className="w-3 h-3 mr-1" />
                    ค้นหา (F4)
                  </Button>
                  <span className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-border rounded px-2 h-7 flex items-center">
                    {form.prefix_name ||
                      (form.prefix_code ? formatGlPrefix(form.prefix_code) : "-")}
                  </span>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    รหัสบัญชี <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={form.account_code}
                    maxLength={10}
                    onKeyDown={(e) => {
                      if (e.key === "F4") {
                        e.preventDefault()
                        setAccModalOpen(true)
                      }
                    }}
                    onChange={(e) => {
                      clearErr("account_code")
                      setForm((p) => ({
                        ...p,
                        account_code: compactGlAccountCode(e.target.value).slice(0, 7),
                        account_name: "",
                      }))
                    }}
                    className={cn(
                      "h-7 w-28 shrink-0 text-xs font-mono font-bold",
                      errorFields.account_code && ERROR_INPUT_CLASS
                    )}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setAccModalOpen(true)}
                    className={F4_BTN_CLASS}
                  >
                    <Search className="w-3 h-3 mr-1" />
                    ค้นหา (F4)
                  </Button>
                  <span className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-border rounded px-2 h-7 flex items-center">
                    {form.account_name ||
                      (form.account_code ? formatGlAccountCode(form.account_code) : "-")}
                  </span>
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>คำอธิบายรายการ</label>
                  <Input
                    value={form.narration}
                    maxLength={60}
                    onChange={(e) => {
                      clearErr("narration")
                      setForm((p) => ({ ...p, narration: e.target.value }))
                    }}
                    className="h-7 flex-1 min-w-0 text-xs"
                  />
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

      <GlDocCodeLookupModal
        open={docModalOpen}
        onOpenChange={setDocModalOpen}
        onSelect={(item) => {
          clearErr("doc_code")
          setForm((p) => ({
            ...p,
            doc_code: item.code.slice(0, 3).toUpperCase(),
            doc_name: item.thai_name || item.display_name || "",
          }))
          setDocModalOpen(false)
        }}
      />

      <GlPrefixLookupModal
        open={prefixModalOpen}
        onOpenChange={setPrefixModalOpen}
        companyCode={form.company_code}
        onSelect={(item) => {
          clearErr("prefix_code")
          setForm((p) => ({
            ...p,
            prefix_code: compactPrefixCode(item.prefix_code),
            prefix_name: item.thai_name || item.display_name || "",
          }))
          setPrefixModalOpen(false)
        }}
      />

      <GlAccountLookupModal
        open={accModalOpen}
        onOpenChange={setAccModalOpen}
        companyCode={form.company_code}
        onSelect={(item) => {
          clearErr("account_code")
          setForm((p) => ({
            ...p,
            account_code: compactGlAccountCode(item.account_code).slice(0, 7),
            account_name: item.thai_name || item.display_name || "",
          }))
          setAccModalOpen(false)
        }}
      />
    </>
  )
}
