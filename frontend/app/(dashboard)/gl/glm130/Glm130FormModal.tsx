"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, CheckCircle2, Loader2, Search, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { as400SortCompare, cn } from "@/lib/utils"
import {
  AS400LiveSearchInput,
  type AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import { CompanyOption, extractApiError } from "../_shared/glUtils"
import { GlLookupModalShell } from "../_shared/GlLookupModals"
import {
  ACCOUNT_NATURE_OPTIONS,
  GlAccountItem,
  GlAccountSavePayload,
  getAccountLevelLabel,
  getAccountRowKey,
} from "./types"

interface Glm130FormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companies: CompanyOption[]
  defaultCompany: string
  editItem: GlAccountItem | null
  onSaved: (savedKey: string, isEdit: boolean, message: string) => void
}

type InvalidField =
  | "company"
  | "acc_grp"
  | "acc_subgrp"
  | "acc_type_code"
  | "acc_running"
  | "thai_name"
  | "eng_name"
  | "act_code"
  | "stt_code"
  | "status"
  | null

type AccountLookupTarget = "all" | "grp" | "subgrp" | "type" | "running" | null

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Glm130FormModal({
  open,
  onOpenChange,
  companies,
  defaultCompany,
  editItem,
  onSaved,
}: Glm130FormModalProps) {
  const isEdit = Boolean(editItem)

  const [companyCode, setCompanyCode] = useState(defaultCompany)
  const [accGrp, setAccGrp] = useState("")
  const [accSubgrp, setAccSubgrp] = useState("")
  const [accTypeCode, setAccTypeCode] = useState("")
  const [accRunning, setAccRunning] = useState("")
  const [thaiName, setThaiName] = useState("")
  const [engName, setEngName] = useState("")
  const [actCode, setActCode] = useState("R")
  const [sttCode, setSttCode] = useState("B")
  const [status, setStatus] = useState("A")

  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidField>(null)
  const [saving, setSaving] = useState(false)
  const [lookupTarget, setLookupTarget] = useState<AccountLookupTarget>(null)

  useEffect(() => {
    if (!open) {
      setLookupTarget(null)
      return
    }
    setLookupTarget(null)
    setFormError(null)
    setInvalidField(null)
    if (editItem) {
      setCompanyCode((editItem.company_code || defaultCompany).trim())
      setAccGrp((editItem.acc_grp || "").trim())
      setAccSubgrp((editItem.acc_subgrp || "").trim())
      setAccTypeCode((editItem.acc_type_code || "").trim())
      setAccRunning((editItem.acc_running || "").trim())
      setThaiName((editItem.thai_name || "").trim())
      setEngName((editItem.eng_name || "").trim())
      setActCode((editItem.act_code || "R").trim().toUpperCase() || "R")
      setSttCode((editItem.stt_code || "B").trim().toUpperCase() || "B")
      setStatus((editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A")
    } else {
      setCompanyCode(defaultCompany || companies[0]?.code || "")
      setAccGrp("")
      setAccSubgrp("")
      setAccTypeCode("")
      setAccRunning("")
      setThaiName("")
      setEngName("")
      setActCode("R")
      setSttCode("B")
      setStatus("A")
    }
  }, [open, editItem, defaultCompany, companies])

  const clearErr = useCallback(
    (field?: InvalidField) => {
      setFormError(null)
      if (!field || invalidField === field) {
        setInvalidField(null)
      }
    },
    [invalidField]
  )

  const derivedLevel = useMemo(() => {
    if (accRunning.trim()) return 4
    if (accTypeCode.trim()) return 3
    if (accSubgrp.trim()) return 2
    if (accGrp.trim()) return 1
    return 0
  }, [accGrp, accSubgrp, accTypeCode, accRunning])

  const previewCode = useMemo(() => {
    const parts = [accGrp.trim(), accSubgrp.trim(), accTypeCode.trim(), accRunning.trim()].filter(Boolean)
    return parts.join("-") || "-"
  }, [accGrp, accSubgrp, accTypeCode, accRunning])

  const handleSubmit = useCallback(async () => {
    if (saving) return
    const cmp = companyCode.trim()
    const grp = accGrp.trim().toUpperCase()
    const sub = accSubgrp.trim().toUpperCase()
    const typ = accTypeCode.trim().toUpperCase()
    const run = accRunning.trim().toUpperCase()
    const tnm = thaiName.trim()
    const enm = engName.trim()

    if (!cmp) {
      setInvalidField("company")
      setFormError("กรุณาเลือกบริษัท")
      return
    }
    if (!grp) {
      setInvalidField("acc_grp")
      setFormError("กรุณากรอกรหัสหมวดบัญชี")
      return
    }
    if (typ && !sub) {
      setInvalidField("acc_subgrp")
      setFormError("ไม่สามารถข้ามระดับรหัสบัญชีได้ กรุณากรอกรหัสหมวดย่อยก่อนรหัสประเภท")
      return
    }
    if (run && !sub) {
      setInvalidField("acc_subgrp")
      setFormError("ไม่สามารถข้ามระดับรหัสบัญชีได้ กรุณากรอกรหัสหมวดย่อยและรหัสประเภทก่อนลำดับย่อย")
      return
    }
    if (run && !typ) {
      setInvalidField("acc_type_code")
      setFormError("ไม่สามารถข้ามระดับรหัสบัญชีได้ กรุณากรอกรหัสประเภทก่อนรหัสลำดับย่อย")
      return
    }
    if (!tnm) {
      setInvalidField("thai_name")
      setFormError("กรุณากรอกชื่อบัญชี (ภาษาไทย)")
      return
    }
    if (tnm.length > 40) {
      setInvalidField("thai_name")
      setFormError("ชื่อบัญชี (ภาษาไทย) ต้องไม่เกิน 40 ตัวอักษร")
      return
    }
    if (enm.length > 40) {
      setInvalidField("eng_name")
      setFormError("ชื่อบัญชี (ภาษาอังกฤษ) ต้องไม่เกิน 40 ตัวอักษร")
      return
    }

    const payload: GlAccountSavePayload = {
      company_code: cmp,
      acc_grp: grp,
      acc_subgrp: sub,
      acc_type_code: typ,
      acc_running: run,
      thai_name: tnm,
      eng_name: enm,
      act_code: actCode,
      stt_code: sttCode,
      status,
    }

    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch("/api/v1/gl/accounts", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const errMsg = extractApiError(data, "ไม่สามารถบันทึกข้อมูลรหัสบัญชีได้")
        if (errMsg.includes("หมวดย่อย")) setInvalidField("acc_subgrp")
        else if (errMsg.includes("ประเภท")) setInvalidField("acc_type_code")
        else if (errMsg.includes("ลำดับย่อย") || errMsg.includes("ซ้ำ")) setInvalidField("acc_running")
        else if (errMsg.includes("หมวด")) setInvalidField("acc_grp")
        else if (errMsg.includes("ชื่อ")) setInvalidField("thai_name")
        setFormError(errMsg)
        return
      }
      const savedKey = getAccountRowKey(payload)
      onOpenChange(false)
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขรหัสบัญชี ${previewCode} เรียบร้อยแล้ว`
          : `เพิ่มรหัสบัญชี ${previewCode} เรียบร้อยแล้ว`
      )
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกข้อมูลได้"))
    } finally {
      setSaving(false)
    }
  }, [
    saving,
    companyCode,
    accGrp,
    accSubgrp,
    accTypeCode,
    accRunning,
    thaiName,
    engName,
    actCode,
    sttCode,
    status,
    isEdit,
    previewCode,
    onOpenChange,
    onSaved,
  ])

  useEffect(() => {
    if (!open || lookupTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (!saving) onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, lookupTarget, saving, onOpenChange])

  const fetchAccountByTarget = useCallback(
    async (target: Exclude<typeof lookupTarget, null>, q: string): Promise<GlAccountItem[]> => {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        limit: "5000",
        offset: "0",
      })
      if (target === "grp") qs.set("level", "1")
      else if (target === "subgrp") qs.set("level", "2")
      else if (target === "type") qs.set("level", "3")
      else if (target === "running") qs.set("level", "4")
      if (q) qs.set("search", q)

      const res = await fetch(`/api/v1/gl/accounts?${qs.toString()}`)
      if (!res.ok) return []
      const data = await res.json().catch(() => ({ items: [] }))
      let rows: GlAccountItem[] = Array.isArray(data?.items) ? data.items : []

      const grpFilter = accGrp.trim().toUpperCase()
      const subFilter = accSubgrp.trim().toUpperCase()
      const typeFilter = accTypeCode.trim().toUpperCase()

      if (target === "subgrp" && grpFilter) {
        rows = rows.filter((r) => (r.acc_grp || "").trim().toUpperCase() === grpFilter)
      } else if (target === "type") {
        if (grpFilter) rows = rows.filter((r) => (r.acc_grp || "").trim().toUpperCase() === grpFilter)
        if (subFilter) rows = rows.filter((r) => (r.acc_subgrp || "").trim().toUpperCase() === subFilter)
      } else if (target === "running") {
        if (grpFilter) rows = rows.filter((r) => (r.acc_grp || "").trim().toUpperCase() === grpFilter)
        if (subFilter) rows = rows.filter((r) => (r.acc_subgrp || "").trim().toUpperCase() === subFilter)
        if (typeFilter) rows = rows.filter((r) => (r.acc_type_code || "").trim().toUpperCase() === typeFilter)
      }

      return [...rows].sort((a, b) => {
        const c1 = as400SortCompare(a.acc_grp, b.acc_grp)
        if (c1 !== 0) return c1
        const c2 = as400SortCompare(a.acc_subgrp, b.acc_subgrp)
        if (c2 !== 0) return c2
        const c3 = as400SortCompare(a.acc_type_code, b.acc_type_code)
        if (c3 !== 0) return c3
        return as400SortCompare(a.acc_running, b.acc_running)
      })
    },
    [companyCode, accGrp, accSubgrp, accTypeCode]
  )

  const fetchAccountLookupItems = useCallback(
    async (q: string): Promise<GlAccountItem[]> =>
      lookupTarget ? fetchAccountByTarget(lookupTarget, q) : [],
    [lookupTarget, fetchAccountByTarget]
  )

  const fetchAccountLiveOptions = useCallback(
    async (
      target: "grp" | "subgrp" | "type" | "running",
      q: string
    ): Promise<AS400LiveSearchOption<GlAccountItem>[]> => {
      const rows = await fetchAccountByTarget(target, q)
      return rows.slice(0, 20).map((r, i) => ({
        key: `${r.full_account_code || r.account_code}-${i}`,
        code: r.full_account_code || r.account_code || "-",
        label: r.thai_name || r.display_name || "-",
        sublabel: r.stt_code === "P" ? "กำไรขาดทุน" : r.stt_code === "B" ? "งบดุล" : undefined,
        raw: r,
      }))
    },
    [fetchAccountByTarget]
  )

  return (
    <>
    <Dialog open={open} onOpenChange={(next) => !saving && !lookupTarget && onOpenChange(next)}>
      <DialogContent
        showClose={false}
        className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
          <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEdit ? "แก้ไขข้อมูลรหัสบัญชี" : "เพิ่มรหัสบัญชีใหม่"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
            {isEdit
              ? "แก้ไขรายละเอียดชื่อบัญชี ลักษณะบัญชี ประเภทงบ และสถานะการใช้งาน"
              : "กำหนดโครงสร้างรหัสบัญชีตามระดับชั้น และรายละเอียดประกอบผังบัญชี"}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSubmit()
          }}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-3">
            {formError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                <label className={LBL}>
                  บริษัท <span className="text-rose-600">*</span>
                </label>
                <select
                  value={companyCode}
                  disabled={isEdit || saving}
                  onChange={(e) => {
                    setCompanyCode(e.target.value)
                    clearErr("company")
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
                    isEdit && LOCKED_CLS,
                    invalidField === "company" && ERR_CLS
                  )}
                >
                  {companies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                <label className={LBL}>รหัส / ระดับ</label>
                <div className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-1.5 text-xs">
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400 truncate">
                    {previewCode}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {derivedLevel > 0 ? getAccountLevelLabel(derivedLevel) : "รอระบุรหัสหมวด"}
                    </span>
                    {!isEdit && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setLookupTarget("all")}
                        className="text-slate-400 hover:text-blue-600 transition-colors shrink-0"
                        title="ค้นหารหัสบัญชีทั้งหมด (F4)"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 px-3.5 py-2.5 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                โครงสร้างรหัสบัญชี 4 ระดับ {isEdit ? "(ล็อกรหัสหลักเมื่อแก้ไข)" : "(เว้นว่างระดับย่อยหากสร้างระดับหัวข้อ)"}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    หมวด <span className="text-rose-600">*</span>
                  </label>
                  <AS400LiveSearchInput
                    value={accGrp}
                    maxLength={1}
                    disabled={isEdit || saving}
                    uppercase
                    wrapperClassName="flex-1 min-w-0"
                    buttonStyle={isEdit ? "none" : "inline-icon"}
                    buttonTitle="ค้นหาหมวดบัญชี (F4)"
                    fetchOptions={(q) => fetchAccountLiveOptions("grp", q)}
                    onOpenLookup={isEdit ? undefined : () => setLookupTarget("grp")}
                    onChange={(next) => {
                      setAccGrp(next.slice(0, 1))
                      clearErr("acc_grp")
                    }}
                    onSelect={(opt) => {
                      const r = opt.raw
                      const g = (r.acc_grp || "").trim().toUpperCase()
                      const same = g === accGrp.trim().toUpperCase()
                      setAccGrp(g)
                      if (!same) { setAccSubgrp(""); setAccTypeCode(""); setAccRunning("") }
                      if (r.stt_code === "B" || r.stt_code === "P") setSttCode(r.stt_code)
                      clearErr("acc_grp")
                    }}
                    inputClassName={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-center",
                      isEdit && LOCKED_CLS,
                      invalidField === "acc_grp" && ERR_CLS
                    )}
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>หมวดย่อย</label>
                  <AS400LiveSearchInput
                    value={accSubgrp}
                    maxLength={1}
                    disabled={isEdit || saving}
                    uppercase
                    wrapperClassName="flex-1 min-w-0"
                    buttonStyle={isEdit ? "none" : "inline-icon"}
                    buttonTitle="ค้นหาหมวดย่อย (F4)"
                    fetchOptions={(q) => fetchAccountLiveOptions("subgrp", q)}
                    onOpenLookup={isEdit ? undefined : () => setLookupTarget("subgrp")}
                    onChange={(next) => {
                      setAccSubgrp(next.slice(0, 1))
                      clearErr("acc_subgrp")
                    }}
                    onSelect={(opt) => {
                      const r = opt.raw
                      const g = (r.acc_grp || "").trim().toUpperCase()
                      const s = (r.acc_subgrp || "").trim().toUpperCase()
                      const same = g === accGrp.trim().toUpperCase() && s === accSubgrp.trim().toUpperCase()
                      setAccGrp(g); setAccSubgrp(s)
                      if (!same) { setAccTypeCode(""); setAccRunning("") }
                      if (r.stt_code === "B" || r.stt_code === "P") setSttCode(r.stt_code)
                      clearErr("acc_subgrp")
                    }}
                    inputClassName={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-center",
                      isEdit && LOCKED_CLS,
                      invalidField === "acc_subgrp" && ERR_CLS
                    )}
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ประเภท</label>
                  <AS400LiveSearchInput
                    value={accTypeCode}
                    maxLength={2}
                    disabled={isEdit || saving}
                    uppercase
                    wrapperClassName="flex-1 min-w-0"
                    buttonStyle={isEdit ? "none" : "inline-icon"}
                    buttonTitle="ค้นหาประเภทบัญชี (F4)"
                    fetchOptions={(q) => fetchAccountLiveOptions("type", q)}
                    onOpenLookup={isEdit ? undefined : () => setLookupTarget("type")}
                    onChange={(next) => {
                      setAccTypeCode(next.slice(0, 2))
                      clearErr("acc_type_code")
                    }}
                    onSelect={(opt) => {
                      const r = opt.raw
                      const g = (r.acc_grp || "").trim().toUpperCase()
                      const s = (r.acc_subgrp || "").trim().toUpperCase()
                      const t = (r.acc_type_code || "").trim().toUpperCase()
                      const same = g === accGrp.trim().toUpperCase() && s === accSubgrp.trim().toUpperCase() && t === accTypeCode.trim().toUpperCase()
                      setAccGrp(g); setAccSubgrp(s); setAccTypeCode(t)
                      if (!same) setAccRunning("")
                      if (r.stt_code === "B" || r.stt_code === "P") setSttCode(r.stt_code)
                      clearErr("acc_type_code")
                    }}
                    inputClassName={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-center",
                      isEdit && LOCKED_CLS,
                      invalidField === "acc_type_code" && ERR_CLS
                    )}
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ลำดับย่อย</label>
                  <AS400LiveSearchInput
                    value={accRunning}
                    maxLength={3}
                    disabled={isEdit || saving}
                    uppercase
                    wrapperClassName="flex-1 min-w-0"
                    buttonStyle={isEdit ? "none" : "inline-icon"}
                    buttonTitle="ค้นหาลำดับย่อย (F4)"
                    fetchOptions={(q) => fetchAccountLiveOptions("running", q)}
                    onOpenLookup={isEdit ? undefined : () => setLookupTarget("running")}
                    onChange={(next) => {
                      setAccRunning(next.slice(0, 3))
                      clearErr("acc_running")
                    }}
                    onSelect={(opt) => {
                      const r = opt.raw
                      setAccGrp((r.acc_grp || "").trim().toUpperCase())
                      setAccSubgrp((r.acc_subgrp || "").trim().toUpperCase())
                      setAccTypeCode((r.acc_type_code || "").trim().toUpperCase())
                      setAccRunning((r.acc_running || "").trim().toUpperCase())
                      if (r.stt_code === "B" || r.stt_code === "P") setSttCode(r.stt_code)
                      if (r.act_code) setActCode(r.act_code)
                      clearErr("acc_running")
                    }}
                    inputClassName={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-center",
                      isEdit && LOCKED_CLS,
                      invalidField === "acc_running" && ERR_CLS
                    )}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className={cn(LBL, "w-32")}>
                  ชื่อบัญชี (ภาษาไทย) <span className="text-rose-600">*</span>
                </label>
                <Input
                  value={thaiName}
                  maxLength={40}
                  disabled={saving}
                  onChange={(e) => {
                    setThaiName(e.target.value.slice(0, 40))
                    clearErr("thai_name")
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 text-xs",
                    invalidField === "thai_name" && ERR_CLS
                  )}
                />
              </div>

              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className={cn(LBL, "w-32")}>ชื่อบัญชี (ภาษาอังกฤษ)</label>
                <Input
                  value={engName}
                  maxLength={40}
                  disabled={saving}
                  onChange={(e) => {
                    setEngName(e.target.value.slice(0, 40))
                    clearErr("eng_name")
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 text-xs",
                    invalidField === "eng_name" && ERR_CLS
                  )}
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className={LBL}>
                  ลักษณะบัญชี <span className="text-rose-600">*</span>
                </label>
                <select
                  value={actCode}
                  disabled={saving}
                  onChange={(e) => {
                    setActCode(e.target.value)
                    clearErr("act_code")
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
                    invalidField === "act_code" && ERR_CLS
                  )}
                >
                  {ACCOUNT_NATURE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className={LBL}>
                  ประเภทงบ <span className="text-rose-600">*</span>
                </label>
                <select
                  value={sttCode}
                  disabled={saving}
                  onChange={(e) => {
                    setSttCode(e.target.value)
                    clearErr("stt_code")
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
                    invalidField === "stt_code" && ERR_CLS
                  )}
                >
                  <option value="B">งบดุล</option>
                  <option value="P">งบกำไรขาดทุน</option>
                </select>
              </div>

              <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                <label className={LBL}>
                  สถานะ <span className="text-rose-600">*</span>
                </label>
                <select
                  value={status}
                  disabled={saving}
                  onChange={(e) => {
                    setStatus(e.target.value)
                    clearErr("status")
                  }}
                  className={cn(
                    "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
                    invalidField === "status" && ERR_CLS
                  )}
                >
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-row items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              กด Enter เพื่อบันทึก · กด F12 หรือ Esc เพื่อยกเลิก
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                <X className="w-3.5 h-3.5" />
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {isEdit ? "บันทึกการแก้ไข" : "บันทึกข้อมูล"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <GlLookupModalShell<GlAccountItem>
      open={lookupTarget !== null}
      onOpenChange={(o) => !o && setLookupTarget(null)}
      title={
        lookupTarget === "all"
          ? "ค้นหารหัสบัญชีทั้งหมด"
          : lookupTarget === "grp"
            ? "ค้นหาหมวดบัญชี (ระดับ 1)"
            : lookupTarget === "subgrp"
              ? "ค้นหาหมวดย่อย (ระดับ 2)"
              : lookupTarget === "type"
                ? "ค้นหาประเภทบัญชี (ระดับ 3)"
                : "ค้นหาลำดับย่อย (ระดับ 4)"
      }
      subtitle={`บริษัท ${companyCode || "99"} · ดับเบิลคลิกหรือกดเลือกเพื่อนำโครงสร้างรหัสมาใช้อ้างอิง`}
      searchPlaceholder="ค้นหารหัสบัญชี หรือชื่อบัญชี (ภาษาไทย/อังกฤษ)..."
      fetchItems={fetchAccountLookupItems}
      getRowKey={(r, i) => getAccountRowKey(r) || `acc-${i}`}
      onSelect={(row) => {
        const g = (row.acc_grp || "").trim().toUpperCase()
        const s = (row.acc_subgrp || "").trim().toUpperCase()
        const t = (row.acc_type_code || "").trim().toUpperCase()
        const run = (row.acc_running || "").trim().toUpperCase()
        const nextStt = (row.stt_code || "").trim().toUpperCase()
        const nextAct = (row.act_code || "").trim().toUpperCase()

        if (lookupTarget === "all") {
          setAccGrp(g)
          setAccSubgrp(s)
          setAccTypeCode(t)
          setAccRunning(run)
          if (nextStt === "B" || nextStt === "P") setSttCode(nextStt)
          if (nextAct) setActCode(nextAct)
        } else if (lookupTarget === "grp") {
          const same = g === accGrp.trim().toUpperCase()
          setAccGrp(g)
          if (!same) {
            setAccSubgrp("")
            setAccTypeCode("")
            setAccRunning("")
          }
          if (nextStt === "B" || nextStt === "P") setSttCode(nextStt)
        } else if (lookupTarget === "subgrp") {
          const same =
            g === accGrp.trim().toUpperCase() &&
            s === accSubgrp.trim().toUpperCase()
          setAccGrp(g)
          setAccSubgrp(s)
          if (!same) {
            setAccTypeCode("")
            setAccRunning("")
          }
          if (nextStt === "B" || nextStt === "P") setSttCode(nextStt)
        } else if (lookupTarget === "type") {
          const same =
            g === accGrp.trim().toUpperCase() &&
            s === accSubgrp.trim().toUpperCase() &&
            t === accTypeCode.trim().toUpperCase()
          setAccGrp(g)
          setAccSubgrp(s)
          setAccTypeCode(t)
          if (!same) setAccRunning("")
          if (nextStt === "B" || nextStt === "P") setSttCode(nextStt)
        } else if (lookupTarget === "running") {
          setAccGrp(g)
          setAccSubgrp(s)
          setAccTypeCode(t)
          setAccRunning(run)
          if (nextStt === "B" || nextStt === "P") setSttCode(nextStt)
          if (nextAct) setActCode(nextAct)
        }

        setInvalidField(null)
        setFormError(null)
        setLookupTarget(null)
      }}
      columns={[
        {
          header: "รหัสบัญชี",
          className: "w-32 font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => r.full_account_code || r.account_code || "-",
        },
        {
          header: "ระดับ",
          className: "w-28 text-slate-600",
          render: (r) => r.level_label || getAccountLevelLabel(r.level),
        },
        {
          header: "ชื่อบัญชี (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "งบ",
          className: "w-24 text-center",
          render: (r) => (r.stt_code === "P" ? "งบกำไรขาดทุน" : r.stt_code === "B" ? "งบดุล" : "-"),
        },
      ]}
    />
    </>
  )
}
