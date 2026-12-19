"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AlertCircle } from "lucide-react"
import { as400SortCompare, cn } from "@/lib/utils"
import {
  AS400LiveSearchInput,
  type AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import {
  CompanyOption,
  ERROR_INPUT_CLASS,
  extractApiError,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlLookupModalShell } from "../_shared/GlLookupModals"
import { getGlm120RowKey } from "./Glm120Table"
import { Glm120OrgForm, Glm120OrgItem, ORG_LEVEL_LABEL_MAP } from "./types"

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_INPUT_CLASS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"

type OrgLookupTarget = "company" | "div" | "dep" | "sec" | null

interface Glm120FormModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  editItem: Glm120OrgItem | null
  defaultCompanyCode: string
  companies: CompanyOption[]
  allOrgItems: Glm120OrgItem[]
  onSaved: (savedKey: string, isEdit: boolean, level: number, msg: string) => void
}

function detectOrgLevel(divCode: string, depCode: string, secCode: string): number {
  if (!divCode.trim()) return 1
  if (!depCode.trim()) return 2
  if (!secCode.trim()) return 3
  return 4
}

export function Glm120FormModal({
  open,
  onOpenChange,
  editItem,
  defaultCompanyCode,
  companies,
  allOrgItems,
  onSaved,
}: Glm120FormModalProps) {
  const isEdit = Boolean(editItem)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})
  const [lookupTarget, setLookupTarget] = useState<OrgLookupTarget>(null)

  const [form, setForm] = useState<Glm120OrgForm>({
    company_code: "",
    div_code: "",
    dep_code: "",
    sec_code: "",
    thai_name: "",
    eng_name: "",
    status: "A",
  })

  useEffect(() => {
    if (!open) {
      setLookupTarget(null)
      return
    }
    setLookupTarget(null)
    setFormError(null)
    setErrorFields({})

    if (editItem) {
      setForm({
        company_code: (editItem.company_code || "").trim(),
        div_code: (editItem.div_code || "").trim(),
        dep_code: (editItem.dep_code || "").trim(),
        sec_code: (editItem.sec_code || "").trim(),
        thai_name: editItem.thai_name || "",
        eng_name: editItem.eng_name || "",
        status: (editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A",
      })
    } else {
      const initCompany =
        defaultCompanyCode && defaultCompanyCode !== "ALL"
          ? defaultCompanyCode
          : companies[0]?.code || ""
      setForm({
        company_code: initCompany,
        div_code: "",
        dep_code: "",
        sec_code: "",
        thai_name: "",
        eng_name: "",
        status: "A",
      })
    }
  }, [open, editItem, defaultCompanyCode, companies])

  useEffect(() => {
    if (!open || lookupTarget) return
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

  const currentLevel = detectOrgLevel(form.div_code, form.dep_code, form.sec_code)

  // Parent context lookup (mirrors AS/400 SCRN02..SCRN05 parent display)
  const parentInfo = useMemo(() => {
    const cmp = form.company_code.trim().toUpperCase()
    const div = form.div_code.trim().toUpperCase()
    const dep = form.dep_code.trim().toUpperCase()

    const findByKey = (c: string, d: string, p: string, s: string) =>
      allOrgItems.find(
        (item) =>
          (item.company_code || "").trim().toUpperCase() === c &&
          (item.div_code || "").trim().toUpperCase() === d &&
          (item.dep_code || "").trim().toUpperCase() === p &&
          (item.sec_code || "").trim().toUpperCase() === s
      )

    const companyRow = cmp ? findByKey(cmp, "", "", "") : undefined
    const companyOption = companies.find((c) => c.code === cmp)
    const branchRow = cmp && div ? findByKey(cmp, div, "", "") : undefined
    const deptRow = cmp && div && dep ? findByKey(cmp, div, dep, "") : undefined

    return {
      companyName: companyRow?.thai_name || companyOption?.name || "",
      branchName: branchRow?.thai_name || "",
      deptName: deptRow?.thai_name || "",
    }
  }, [form.company_code, form.div_code, form.dep_code, allOrgItems, companies])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cmp = form.company_code.trim().toUpperCase()
    const div = form.div_code.trim().toUpperCase()
    const dep = form.dep_code.trim().toUpperCase()
    const sec = form.sec_code.trim().toUpperCase()
    const tnm = form.thai_name.trim()
    const enm = form.eng_name.trim()

    const errs: Record<string, boolean> = {}
    if (!cmp || cmp.length > 2) errs.company_code = true
    if (sec && (!dep || !div)) {
      if (!div) errs.div_code = true
      if (!dep) errs.dep_code = true
    } else if (dep && !div) {
      errs.div_code = true
    }
    if (!tnm) errs.thai_name = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.company_code) {
        setFormError("กรุณาระบุรหัสบริษัท (1–2 ตัวอักษร)")
      } else if (errs.div_code || errs.dep_code) {
        setFormError("ไม่สามารถข้ามระดับโครงสร้างได้ กรุณาระบุรหัสระดับก่อนหน้าให้ครบถ้วน")
      } else {
        setFormError("กรุณาระบุชื่อหน่วยงานภาษาไทย")
      }
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch(`${GL_API_BASE}/org-chart`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: cmp,
          div_code: div,
          dep_code: dep,
          sec_code: sec,
          thai_name: tnm,
          eng_name: enm,
          status: form.status,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = extractApiError(json, "ไม่สามารถบันทึกข้อมูลแผนผังองค์กรได้")
        setFormError(msg)
        const nextErrs: Record<string, boolean> = {}
        if (msg.includes("บริษัท")) nextErrs.company_code = true
        if (msg.includes("สาขา")) nextErrs.div_code = true
        if (msg.includes("ฝ่าย") || msg.includes("แผนก")) nextErrs.dep_code = true
        if (msg.includes("ซ้ำ") || msg.includes("มีอยู่ในระบบ")) {
          if (sec) nextErrs.sec_code = true
          else if (dep) nextErrs.dep_code = true
          else if (div) nextErrs.div_code = true
          else nextErrs.company_code = true
        }
        if (Object.keys(nextErrs).length > 0) setErrorFields(nextErrs)
        return
      }

      const savedKey = getGlm120RowKey({
        company_code: cmp,
        div_code: div,
        dep_code: dep,
        sec_code: sec,
      })
      const lvl = detectOrgLevel(div, dep, sec)
      const codeLabel = [cmp, div, dep, sec].filter(Boolean).join("-")
      onSaved(
        savedKey,
        isEdit,
        lvl,
        isEdit
          ? `แก้ไขข้อมูลแผนผังองค์กร ${codeLabel} เรียบร้อยแล้ว`
          : `เพิ่มข้อมูลแผนผังองค์กร ${codeLabel} เรียบร้อยแล้ว`
      )
      onOpenChange(false)
    } catch (err) {
      setFormError(extractApiError(err, "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ"))
    } finally {
      setSubmitting(false)
    }
  }

  const filterOrgRows = useCallback(
    (target: Exclude<OrgLookupTarget, null>, q: string): Glm120OrgItem[] => {
      const cmpFilter = form.company_code.trim().toUpperCase()
      const divFilter = form.div_code.trim().toUpperCase()
      const depFilter = form.dep_code.trim().toUpperCase()
      const qLower = q.trim().toLowerCase()

      let rows: Glm120OrgItem[] = []
      if (target === "company") {
        const level1 = allOrgItems.filter(
          (i) => !i.div_code?.trim() && !i.dep_code?.trim() && !i.sec_code?.trim()
        )
        const map = new Map<string, Glm120OrgItem>()
        for (const r of level1) map.set(r.company_code.trim().toUpperCase(), r)
        for (const c of companies) {
          const code = c.code.trim().toUpperCase()
          if (!map.has(code)) {
            map.set(code, {
              company_code: code,
              div_code: "",
              dep_code: "",
              sec_code: "",
              prefix_code: "",
              level: 1,
              level_label: ORG_LEVEL_LABEL_MAP[1],
              thai_name: c.name || "",
              eng_name: "",
              display_name: c.name || "",
              status: "A",
              status_text: "ปกติ",
            })
          }
        }
        rows = Array.from(map.values())
      } else if (target === "div") {
        rows = allOrgItems.filter(
          (i) =>
            Boolean(i.div_code?.trim()) &&
            !i.dep_code?.trim() &&
            !i.sec_code?.trim() &&
            (!cmpFilter || i.company_code.trim().toUpperCase() === cmpFilter)
        )
      } else if (target === "dep") {
        rows = allOrgItems.filter(
          (i) =>
            Boolean(i.dep_code?.trim()) &&
            !i.sec_code?.trim() &&
            (!cmpFilter || i.company_code.trim().toUpperCase() === cmpFilter) &&
            (!divFilter || (i.div_code || "").trim().toUpperCase() === divFilter)
        )
      } else {
        rows = allOrgItems.filter(
          (i) =>
            Boolean(i.sec_code?.trim()) &&
            (!cmpFilter || i.company_code.trim().toUpperCase() === cmpFilter) &&
            (!divFilter || (i.div_code || "").trim().toUpperCase() === divFilter) &&
            (!depFilter || (i.dep_code || "").trim().toUpperCase() === depFilter)
        )
      }

      if (qLower) {
        rows = rows.filter((r) => {
          const fullCode = [r.company_code, r.div_code, r.dep_code, r.sec_code]
            .map((v) => (v || "").trim())
            .filter(Boolean)
            .join("-")
            .toLowerCase()
          return (
            fullCode.includes(qLower) ||
            (r.thai_name || "").toLowerCase().includes(qLower) ||
            (r.eng_name || "").toLowerCase().includes(qLower)
          )
        })
      }

      return [...rows].sort((a, b) => {
        const c1 = as400SortCompare(a.company_code, b.company_code)
        if (c1 !== 0) return c1
        const c2 = as400SortCompare(a.div_code, b.div_code)
        if (c2 !== 0) return c2
        const c3 = as400SortCompare(a.dep_code, b.dep_code)
        if (c3 !== 0) return c3
        return as400SortCompare(a.sec_code, b.sec_code)
      })
    },
    [form.company_code, form.div_code, form.dep_code, allOrgItems, companies]
  )

  const fetchOrgLookupItems = useCallback(
    async (q: string): Promise<Glm120OrgItem[]> =>
      lookupTarget ? filterOrgRows(lookupTarget, q) : [],
    [lookupTarget, filterOrgRows]
  )

  const fetchOrgLiveOptions = useCallback(
    async (
      target: Exclude<OrgLookupTarget, null>,
      q: string
    ): Promise<AS400LiveSearchOption<Glm120OrgItem>[]> =>
      filterOrgRows(target, q)
        .slice(0, 20)
        .map((r, i) => {
          const code =
            target === "company"
              ? r.company_code
              : target === "div"
                ? r.div_code
                : target === "dep"
                  ? r.dep_code
                  : r.sec_code
          const full = [r.company_code, r.div_code, r.dep_code, r.sec_code]
            .filter(Boolean)
            .join("-")
          return {
            key: `${full}-${i}`,
            code: (code || "").trim(),
            label: r.thai_name || r.display_name || "-",
            sublabel: full,
            raw: r,
          }
        }),
    [filterOrgRows]
  )

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && lookupTarget) return
        onOpenChange(next)
      }}
    >
      <DialogContent
        showClose={false}
        className="max-w-2xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isEdit ? "แก้ไขข้อมูลแผนผังองค์กร" : "เพิ่มข้อมูลแผนผังองค์กรใหม่"}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                เว้นว่างรหัสระดับที่ไม่ได้ใช้งาน (ห้ามข้ามระดับโครงสร้าง)
              </p>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-300 shrink-0"
            >
              ระดับ {currentLevel} : {ORG_LEVEL_LABEL_MAP[currentLevel]}
            </Badge>
          </div>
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
                  รหัสบริษัท <span className="text-rose-600">*</span>
                </label>
                <AS400LiveSearchInput
                  value={form.company_code}
                  maxLength={2}
                  disabled={isEdit}
                  uppercase
                  wrapperClassName="flex-1 min-w-0"
                  buttonStyle={isEdit ? "none" : "inline-icon"}
                  buttonTitle="ค้นหารหัสบริษัท (F4)"
                  fetchOptions={(q) => fetchOrgLiveOptions("company", q)}
                  onOpenLookup={isEdit ? undefined : () => setLookupTarget("company")}
                  onChange={(next) => {
                    clearFieldError("company_code")
                    setForm((p) => ({ ...p, company_code: next }))
                  }}
                  onSelect={(opt) => {
                    const nextCmp = (opt.raw.company_code || "").trim().toUpperCase()
                    clearFieldError("company_code")
                    setForm((p) => ({
                      ...p,
                      company_code: nextCmp,
                      div_code: nextCmp === p.company_code.trim().toUpperCase() ? p.div_code : "",
                      dep_code: nextCmp === p.company_code.trim().toUpperCase() ? p.dep_code : "",
                      sec_code: nextCmp === p.company_code.trim().toUpperCase() ? p.sec_code : "",
                    }))
                  }}
                  inputClassName={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center",
                    isEdit && LOCKED_INPUT_CLASS,
                    errorFields.company_code && ERROR_INPUT_CLASS
                  )}
                />
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>รหัสสาขา</label>
                <AS400LiveSearchInput
                  value={form.div_code}
                  maxLength={2}
                  disabled={isEdit}
                  uppercase
                  wrapperClassName="flex-1 min-w-0"
                  buttonStyle={isEdit ? "none" : "inline-icon"}
                  buttonTitle="ค้นหารหัสสาขา (F4)"
                  fetchOptions={(q) => fetchOrgLiveOptions("div", q)}
                  onOpenLookup={isEdit ? undefined : () => setLookupTarget("div")}
                  onChange={(next) => {
                    clearFieldError("div_code")
                    setForm((p) => ({ ...p, div_code: next }))
                  }}
                  onSelect={(opt) => {
                    const nextCmp = (opt.raw.company_code || "").trim().toUpperCase()
                    const nextDiv = (opt.raw.div_code || "").trim().toUpperCase()
                    clearFieldError("div_code")
                    setForm((p) => {
                      const same =
                        nextCmp === p.company_code.trim().toUpperCase() &&
                        nextDiv === p.div_code.trim().toUpperCase()
                      return {
                        ...p,
                        company_code: nextCmp,
                        div_code: nextDiv,
                        dep_code: same ? p.dep_code : "",
                        sec_code: same ? p.sec_code : "",
                      }
                    })
                  }}
                  inputClassName={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center",
                    isEdit && LOCKED_INPUT_CLASS,
                    errorFields.div_code && ERROR_INPUT_CLASS
                  )}
                />
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>รหัสฝ่าย/แผนก</label>
                <AS400LiveSearchInput
                  value={form.dep_code}
                  maxLength={2}
                  disabled={isEdit}
                  uppercase
                  wrapperClassName="flex-1 min-w-0"
                  buttonStyle={isEdit ? "none" : "inline-icon"}
                  buttonTitle="ค้นหารหัสฝ่าย/แผนก (F4)"
                  fetchOptions={(q) => fetchOrgLiveOptions("dep", q)}
                  onOpenLookup={isEdit ? undefined : () => setLookupTarget("dep")}
                  onChange={(next) => {
                    clearFieldError("dep_code")
                    setForm((p) => ({ ...p, dep_code: next }))
                  }}
                  onSelect={(opt) => {
                    const nextCmp = (opt.raw.company_code || "").trim().toUpperCase()
                    const nextDiv = (opt.raw.div_code || "").trim().toUpperCase()
                    const nextDep = (opt.raw.dep_code || "").trim().toUpperCase()
                    clearFieldError("dep_code")
                    setForm((p) => {
                      const same =
                        nextCmp === p.company_code.trim().toUpperCase() &&
                        nextDiv === p.div_code.trim().toUpperCase() &&
                        nextDep === p.dep_code.trim().toUpperCase()
                      return {
                        ...p,
                        company_code: nextCmp,
                        div_code: nextDiv,
                        dep_code: nextDep,
                        sec_code: same ? p.sec_code : "",
                      }
                    })
                  }}
                  inputClassName={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center",
                    isEdit && LOCKED_INPUT_CLASS,
                    errorFields.dep_code && ERROR_INPUT_CLASS
                  )}
                />
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>รหัสหน่วยงานย่อย</label>
                <AS400LiveSearchInput
                  value={form.sec_code}
                  maxLength={2}
                  disabled={isEdit}
                  uppercase
                  wrapperClassName="flex-1 min-w-0"
                  buttonStyle={isEdit ? "none" : "inline-icon"}
                  buttonTitle="ค้นหารหัสหน่วยงานย่อย (F4)"
                  fetchOptions={(q) => fetchOrgLiveOptions("sec", q)}
                  onOpenLookup={isEdit ? undefined : () => setLookupTarget("sec")}
                  onChange={(next) => {
                    clearFieldError("sec_code")
                    setForm((p) => ({ ...p, sec_code: next }))
                  }}
                  onSelect={(opt) => {
                    clearFieldError("sec_code")
                    setForm((p) => ({
                      ...p,
                      company_code: (opt.raw.company_code || "").trim().toUpperCase(),
                      div_code: (opt.raw.div_code || "").trim().toUpperCase(),
                      dep_code: (opt.raw.dep_code || "").trim().toUpperCase(),
                      sec_code: (opt.raw.sec_code || "").trim().toUpperCase(),
                    }))
                  }}
                  inputClassName={cn(
                    "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center",
                    isEdit && LOCKED_INPUT_CLASS,
                    errorFields.sec_code && ERROR_INPUT_CLASS
                  )}
                />
              </div>
            </div>

            {currentLevel >= 2 && (
              <div className="rounded-md border border-slate-200 dark:border-border bg-slate-50 dark:bg-slate-900/50 px-3 py-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  โครงสร้างต้นสังกัด:
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                  <span>
                    บริษัท <strong className="font-mono">{form.company_code || "-"}</strong>:{" "}
                    {parentInfo.companyName || (
                      <span className="text-rose-600">ยังไม่พบข้อมูลบริษัทนี้</span>
                    )}
                  </span>
                  {currentLevel >= 3 && (
                    <span>
                      สาขา <strong className="font-mono">{form.div_code || "-"}</strong>:{" "}
                      {parentInfo.branchName || (
                        <span className="text-rose-600">ยังไม่พบข้อมูลสาขานี้</span>
                      )}
                    </span>
                  )}
                  {currentLevel >= 4 && (
                    <span>
                      ฝ่าย/แผนก <strong className="font-mono">{form.dep_code || "-"}</strong>:{" "}
                      {parentInfo.deptName || (
                        <span className="text-rose-600">ยังไม่พบข้อมูลฝ่าย/แผนกนี้</span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className={LBL}>
                  ชื่อภาษาไทย <span className="text-rose-600">*</span>
                </label>
                <Input
                  value={form.thai_name}
                  maxLength={40}
                  onChange={(e) => {
                    clearFieldError("thai_name")
                    setForm((p) => ({ ...p, thai_name: e.target.value }))
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 text-xs",
                    errorFields.thai_name && ERROR_INPUT_CLASS
                  )}
                />
              </div>

              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className={LBL}>ชื่อภาษาอังกฤษ</label>
                <Input
                  value={form.eng_name}
                  maxLength={35}
                  onChange={(e) => {
                    clearFieldError("eng_name")
                    setForm((p) => ({ ...p, eng_name: e.target.value }))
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

    <GlLookupModalShell<Glm120OrgItem>
      open={lookupTarget !== null}
      onOpenChange={(o) => !o && setLookupTarget(null)}
      title={
        lookupTarget === "company"
          ? "ค้นหารหัสบริษัท"
          : lookupTarget === "div"
            ? "ค้นหารหัสสาขา"
            : lookupTarget === "dep"
              ? "ค้นหารหัสฝ่าย/แผนก"
              : "ค้นหารหัสหน่วยงานย่อย"
      }
      subtitle="พิมพ์รหัสหรือชื่อหน่วยงานเพื่อค้นหา และดับเบิลคลิกหรือกดเลือกเพื่อนำค่ามาใส่ในแบบฟอร์ม"
      searchPlaceholder="ค้นหารหัส ชื่อภาษาไทย หรือชื่อภาษาอังกฤษ..."
      fetchItems={fetchOrgLookupItems}
      getRowKey={(r, i) => getGlm120RowKey(r) || `org-${i}`}
      onSelect={(row) => {
        const nextCmp = (row.company_code || "").trim().toUpperCase()
        const nextDiv = (row.div_code || "").trim().toUpperCase()
        const nextDep = (row.dep_code || "").trim().toUpperCase()
        const nextSec = (row.sec_code || "").trim().toUpperCase()
        setErrorFields({})
        setFormError(null)
        if (lookupTarget === "company") {
          setForm((p) => ({
            ...p,
            company_code: nextCmp,
            div_code: nextCmp === p.company_code.trim().toUpperCase() ? p.div_code : "",
            dep_code: nextCmp === p.company_code.trim().toUpperCase() ? p.dep_code : "",
            sec_code: nextCmp === p.company_code.trim().toUpperCase() ? p.sec_code : "",
          }))
        } else if (lookupTarget === "div") {
          setForm((p) => {
            const same =
              nextCmp === p.company_code.trim().toUpperCase() &&
              nextDiv === p.div_code.trim().toUpperCase()
            return {
              ...p,
              company_code: nextCmp,
              div_code: nextDiv,
              dep_code: same ? p.dep_code : "",
              sec_code: same ? p.sec_code : "",
            }
          })
        } else if (lookupTarget === "dep") {
          setForm((p) => {
            const same =
              nextCmp === p.company_code.trim().toUpperCase() &&
              nextDiv === p.div_code.trim().toUpperCase() &&
              nextDep === p.dep_code.trim().toUpperCase()
            return {
              ...p,
              company_code: nextCmp,
              div_code: nextDiv,
              dep_code: nextDep,
              sec_code: same ? p.sec_code : "",
            }
          })
        } else if (lookupTarget === "sec") {
          setForm((p) => ({
            ...p,
            company_code: nextCmp,
            div_code: nextDiv,
            dep_code: nextDep,
            sec_code: nextSec,
          }))
        }
        setLookupTarget(null)
      }}
      columns={[
        {
          header: "รหัส",
          className: "w-32 font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) =>
            [r.company_code, r.div_code, r.dep_code, r.sec_code]
              .map((v) => (v || "").trim())
              .filter(Boolean)
              .join("-") || "-",
        },
        {
          header: "ชื่อภาษาไทย",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อภาษาอังกฤษ",
          className: "text-slate-500",
          render: (r) => r.eng_name || "-",
        },
      ]}
    />
    </>
  )
}
