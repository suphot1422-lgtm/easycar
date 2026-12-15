"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react"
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
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { CompanyOption, extractApiError } from "../_shared/glUtils"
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

  useEffect(() => {
    if (!open) return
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

  const clearErr = useCallback((field?: InvalidField) => {
    setFormError(null)
    if (!field || invalidField === field) {
      setInvalidField(null)
    }
  }, [invalidField])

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
      setFormError("กรุณากรอกรหัสหมวดบัญชี (1 หลัก)")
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
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (!saving) onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, saving, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        showClose={false}
        className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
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
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
            {formError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  บริษัท <span className="text-rose-600">*</span>
                </Label>
                <select
                  value={companyCode}
                  disabled={isEdit || saving}
                  onChange={(e) => {
                    setCompanyCode(e.target.value)
                    clearErr("company")
                  }}
                  className={cn(
                    "w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-500",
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

              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  รหัสที่แสดงผล / ระดับบัญชี
                </Label>
                <div className="h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                    {previewCode}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {derivedLevel > 0 ? getAccountLevelLabel(derivedLevel) : "รอระบุรหัสหมวด"}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                โครงสร้างรหัสบัญชี 4 ระดับ {isEdit ? "(ล็อกรหัสหลักเมื่อแก้ไข)" : "(เว้นว่างระดับย่อยหากสร้างระดับหัวข้อ)"}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600 dark:text-slate-400">
                    หมวด (1 หลัก) <span className="text-rose-600">*</span>
                  </Label>
                  <Input
                    value={accGrp}
                    maxLength={1}
                    disabled={isEdit || saving}
                    placeholder="เช่น 1"
                    onChange={(e) => {
                      setAccGrp(e.target.value.toUpperCase().slice(0, 1))
                      clearErr("acc_grp")
                    }}
                    className={cn("h-8 text-xs font-mono text-center", invalidField === "acc_grp" && ERR_CLS)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600 dark:text-slate-400">
                    หมวดย่อย (1 หลัก)
                  </Label>
                  <Input
                    value={accSubgrp}
                    maxLength={1}
                    disabled={isEdit || saving}
                    placeholder="เช่น 1"
                    onChange={(e) => {
                      setAccSubgrp(e.target.value.toUpperCase().slice(0, 1))
                      clearErr("acc_subgrp")
                    }}
                    className={cn("h-8 text-xs font-mono text-center", invalidField === "acc_subgrp" && ERR_CLS)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600 dark:text-slate-400">
                    ประเภท (2 หลัก)
                  </Label>
                  <Input
                    value={accTypeCode}
                    maxLength={2}
                    disabled={isEdit || saving}
                    placeholder="เช่น 11"
                    onChange={(e) => {
                      setAccTypeCode(e.target.value.toUpperCase().slice(0, 2))
                      clearErr("acc_type_code")
                    }}
                    className={cn("h-8 text-xs font-mono text-center", invalidField === "acc_type_code" && ERR_CLS)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600 dark:text-slate-400">
                    ลำดับย่อย (3 หลัก)
                  </Label>
                  <Input
                    value={accRunning}
                    maxLength={3}
                    disabled={isEdit || saving}
                    placeholder="เช่น 010"
                    onChange={(e) => {
                      setAccRunning(e.target.value.toUpperCase().slice(0, 3))
                      clearErr("acc_running")
                    }}
                    className={cn("h-8 text-xs font-mono text-center", invalidField === "acc_running" && ERR_CLS)}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ชื่อบัญชี (ภาษาไทย) <span className="text-rose-600">*</span>
                  <span className="ml-1.5 font-normal text-[11px] text-slate-400">
                    ({thaiName.length}/40 ตัวอักษร)
                  </span>
                </Label>
                <Input
                  value={thaiName}
                  maxLength={40}
                  disabled={saving}
                  placeholder="ระบุชื่อบัญชีภาษาไทย"
                  onChange={(e) => {
                    setThaiName(e.target.value.slice(0, 40))
                    clearErr("thai_name")
                  }}
                  className={cn("h-8 text-xs", invalidField === "thai_name" && ERR_CLS)}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ชื่อบัญชี (ภาษาอังกฤษ)
                  <span className="ml-1.5 font-normal text-[11px] text-slate-400">
                    ({engName.length}/40 ตัวอักษร)
                  </span>
                </Label>
                <Input
                  value={engName}
                  maxLength={40}
                  disabled={saving}
                  placeholder="ระบุชื่อบัญชีภาษาอังกฤษ (ถ้ามี)"
                  onChange={(e) => {
                    setEngName(e.target.value.slice(0, 40))
                    clearErr("eng_name")
                  }}
                  className={cn("h-8 text-xs", invalidField === "eng_name" && ERR_CLS)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    ลักษณะบัญชี <span className="text-rose-600">*</span>
                  </Label>
                  <select
                    value={actCode}
                    disabled={saving}
                    onChange={(e) => {
                      setActCode(e.target.value)
                      clearErr("act_code")
                    }}
                    className={cn(
                      "w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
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

                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    ประเภทงบ <span className="text-rose-600">*</span>
                  </Label>
                  <select
                    value={sttCode}
                    disabled={saving}
                    onChange={(e) => {
                      setSttCode(e.target.value)
                      clearErr("stt_code")
                    }}
                    className={cn(
                      "w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
                      invalidField === "stt_code" && ERR_CLS
                    )}
                  >
                    <option value="B">งบดุล</option>
                    <option value="P">งบกำไรขาดทุน</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    สถานะ <span className="text-rose-600">*</span>
                  </Label>
                  <select
                    value={status}
                    disabled={saving}
                    onChange={(e) => {
                      setStatus(e.target.value)
                      clearErr("status")
                    }}
                    className={cn(
                      "w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100",
                      invalidField === "status" && ERR_CLS
                    )}
                  >
                    <option value="A">ปกติ</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-row items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              กด Enter เพื่อบันทึก · กด F12 หรือ Esc เพื่อยกเลิก
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                <X className="w-3.5 h-3.5" />
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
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
  )
}
