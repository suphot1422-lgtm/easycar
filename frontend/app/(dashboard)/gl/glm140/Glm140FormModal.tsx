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
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatCurrency } from "@/lib/utils"
import {
  CompanyOption,
  compactGlAccountCode,
  extractApiError,
  formatGlAccountCode,
  formatGlPrefix,
} from "../_shared/glUtils"
import {
  GlAccountLookupItem,
  GlAccountLookupModal,
  GlPrefixLookupItem,
  GlPrefixLookupModal,
} from "../_shared/GlLookupModals"
import { GlBudgetItem, GlBudgetSavePayload, getBudgetRowKey } from "./types"

interface Glm140FormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companies: CompanyOption[]
  defaultCompany: string
  defaultYear: string
  editItem: GlBudgetItem | null
  onSaved: (savedKey: string, isEdit: boolean, message: string) => void
}

type InvalidField = "company" | "year" | "prefix" | "account" | "status" | null

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

const EMPTY_PERIODS = (): number[] => Array.from({ length: 12 }, () => 0)

export function Glm140FormModal({
  open,
  onOpenChange,
  companies,
  defaultCompany,
  defaultYear,
  editItem,
  onSaved,
}: Glm140FormModalProps) {
  const isEdit = Boolean(editItem)

  const [companyCode, setCompanyCode] = useState(defaultCompany)
  const [yearStr, setYearStr] = useState(defaultYear)
  const [prefixCode, setPrefixCode] = useState("")
  const [prefixName, setPrefixName] = useState("")
  const [accountCode, setAccountCode] = useState("")
  const [accountName, setAccountName] = useState("")
  const [status, setStatus] = useState("A")
  const [periods, setPeriods] = useState<number[]>(EMPTY_PERIODS)

  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidField>(null)
  const [saving, setSaving] = useState(false)

  const [accountLookupOpen, setAccountLookupOpen] = useState(false)
  const [prefixLookupOpen, setPrefixLookupOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setFormError(null)
    setInvalidField(null)
    if (editItem) {
      setCompanyCode((editItem.company_code || defaultCompany).trim())
      setYearStr(String(editItem.year ?? defaultYear).trim())
      setPrefixCode((editItem.prefix_code || "").trim())
      setPrefixName((editItem.prefix_name || "").trim())
      setAccountCode(compactGlAccountCode(editItem.account_code || ""))
      setAccountName((editItem.account_name || "").trim())
      setStatus((editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A")
      const p = Array.from({ length: 12 }, (_, idx) => Number(editItem.periods?.[idx]) || 0)
      setPeriods(p)
    } else {
      setCompanyCode(defaultCompany || companies[0]?.code || "")
      setYearStr(defaultYear || String(new Date().getFullYear()).slice(-2))
      setPrefixCode("")
      setPrefixName("")
      setAccountCode("")
      setAccountName("")
      setStatus("A")
      setPeriods(EMPTY_PERIODS())
    }
  }, [open, editItem, defaultCompany, defaultYear, companies])

  const clearErr = useCallback(
    (field?: InvalidField) => {
      setFormError(null)
      if (!field || invalidField === field) {
        setInvalidField(null)
      }
    },
    [invalidField]
  )

  const totalBudget = useMemo(
    () => periods.reduce((sum, val) => sum + (Number(val) || 0), 0),
    [periods]
  )

  const handlePeriodChange = (idx: number, val: number) => {
    setPeriods((prev) => {
      const next = [...prev]
      next[idx] = Math.round(Number(val) || 0)
      return next
    })
    clearErr()
  }

  const handleSelectPrefix = (item: GlPrefixLookupItem) => {
    setPrefixCode(item.prefix_code.trim())
    setPrefixName(item.display_name || item.thai_name || "")
    clearErr("prefix")
  }

  const handleSelectAccount = (item: GlAccountLookupItem) => {
    setAccountCode(compactGlAccountCode(item.account_code))
    setAccountName(item.display_name || item.thai_name || "")
    clearErr("account")
  }

  const handleSubmit = useCallback(async () => {
    if (saving) return
    const cmp = companyCode.trim()
    const yr = parseInt(yearStr.trim(), 10)
    const pfx = prefixCode.replace(/[^0-9A-Za-z]/g, "").trim().toUpperCase()
    const acc = compactGlAccountCode(accountCode)

    if (!cmp) {
      setInvalidField("company")
      setFormError("กรุณาเลือกบริษัท")
      return
    }
    if (!yearStr.trim() || !Number.isInteger(yr) || yr <= 0 || yr > 99) {
      setInvalidField("year")
      setFormError("กรุณากรอกปีบัญชีเป็นตัวเลข 2 หลัก (1–99)")
      return
    }
    if (!pfx || pfx.length > 6) {
      setInvalidField("prefix")
      setFormError("กรุณาระบุรหัสแผนก/หน่วยงานให้ถูกต้อง")
      return
    }
    if (!acc || acc.length !== 7) {
      setInvalidField("account")
      setFormError("กรุณาระบุรหัสบัญชีย่อยให้ครบ 7 หลัก หรือกดปุ่มค้นหา (F2)")
      return
    }

    const payload: GlBudgetSavePayload = {
      company_code: cmp,
      year: yr,
      prefix_code: pfx,
      account_code: acc,
      status,
      periods: periods.map((v) => Math.round(Number(v) || 0)),
    }

    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch("/api/v1/gl/budgets", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const errMsg = extractApiError(data, "ไม่สามารถบันทึกข้อมูลค่างบประมาณได้")
        if (errMsg.includes("แผนก") || errMsg.includes("หน่วยงาน")) setInvalidField("prefix")
        else if (errMsg.includes("บัญชี")) setInvalidField("account")
        else if (errMsg.includes("ปี")) setInvalidField("year")
        setFormError(errMsg)
        return
      }
      const savedKey = getBudgetRowKey(payload)
      onOpenChange(false)
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขค่างบประมาณบัญชี ${formatGlAccountCode(acc)} เรียบร้อยแล้ว`
          : `เพิ่มค่างบประมาณบัญชี ${formatGlAccountCode(acc)} เรียบร้อยแล้ว`
      )
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกข้อมูลได้"))
    } finally {
      setSaving(false)
    }
  }, [
    saving,
    companyCode,
    yearStr,
    prefixCode,
    accountCode,
    status,
    periods,
    isEdit,
    onOpenChange,
    onSaved,
  ])

  useEffect(() => {
    if (!open || accountLookupOpen || prefixLookupOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (!saving) onOpenChange(false)
      } else if (e.key === "F2" && !isEdit) {
        e.preventDefault()
        setAccountLookupOpen(true)
      } else if (e.key === "F4" && !isEdit) {
        e.preventDefault()
        setPrefixLookupOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, accountLookupOpen, prefixLookupOpen, saving, isEdit, onOpenChange])

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          <DialogHeader className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEdit ? "แก้ไขข้อมูลค่างบประมาณรายงวด" : "เพิ่มข้อมูลค่างบประมาณรายงวด"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              กำหนดวงเงินงบประมาณแยกตามงวดบัญชีที่ 1 ถึง งวดที่ 12 สำหรับแต่ละรหัสบัญชีและแผนก/หน่วยงาน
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
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    บริษัท <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={companyCode}
                    disabled={isEdit || saving}
                    onChange={(e) => {
                      setCompanyCode(e.target.value)
                      setPrefixCode("")
                      setPrefixName("")
                      setAccountCode("")
                      setAccountName("")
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

                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    ปีบัญชี <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={yearStr}
                    maxLength={2}
                    disabled={isEdit || saving}
                    onChange={(e) => {
                      setYearStr(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))
                      clearErr("year")
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono text-center",
                      isEdit && LOCKED_CLS,
                      invalidField === "year" && ERR_CLS
                    )}
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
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

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={cn(LBL, "w-28")}>
                    แผนก/หน่วยงาน <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={prefixCode}
                    maxLength={8}
                    disabled={isEdit || saving}
                    onChange={(e) => {
                      setPrefixCode(e.target.value.toUpperCase().slice(0, 8))
                      setPrefixName("")
                      clearErr("prefix")
                    }}
                    className={cn(
                      "h-7 w-28 shrink-0 text-xs font-mono",
                      isEdit && LOCKED_CLS,
                      invalidField === "prefix" && ERR_CLS
                    )}
                  />
                  {!isEdit && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving || !companyCode}
                      className="h-7 px-2.5 text-xs shrink-0 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => setPrefixLookupOpen(true)}
                    >
                      <Search className="w-3.5 h-3.5" />
                      ค้นหา (F4)
                    </Button>
                  )}
                  <Input
                    value={
                      prefixName
                        ? `${formatGlPrefix(prefixCode)} — ${prefixName}`
                        : prefixCode
                          ? formatGlPrefix(prefixCode)
                          : ""
                    }
                    readOnly
                    tabIndex={-1}
                    className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                  />
                </div>

                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={cn(LBL, "w-28")}>
                    รหัสบัญชี <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    value={accountCode}
                    maxLength={10}
                    disabled={isEdit || saving}
                    onChange={(e) => {
                      setAccountCode(e.target.value.toUpperCase().slice(0, 10))
                      setAccountName("")
                      clearErr("account")
                    }}
                    className={cn(
                      "h-7 w-28 shrink-0 text-xs font-mono",
                      isEdit && LOCKED_CLS,
                      invalidField === "account" && ERR_CLS
                    )}
                  />
                  {!isEdit && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving || !companyCode}
                      className="h-7 px-2.5 text-xs shrink-0 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => setAccountLookupOpen(true)}
                    >
                      <Search className="w-3.5 h-3.5" />
                      ค้นหา (F2)
                    </Button>
                  )}
                  <Input
                    value={
                      accountName
                        ? `${formatGlAccountCode(accountCode)} — ${accountName}`
                        : accountCode
                          ? formatGlAccountCode(accountCode)
                          : ""
                    }
                    readOnly
                    tabIndex={-1}
                    className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 px-3.5 py-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    ค่างบประมาณรายงวด (งวด 1 – งวด 12)
                  </span>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    รวมงบประมาณทั้งปี:{" "}
                    <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(totalBudget)}
                    </strong>{" "}
                    บาท
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 items-center">
                  {periods.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-2 min-w-0">
                      <label className={cn(LBL, "w-11")}>งวด {idx + 1}</label>
                      <AS400AmountInput
                        value={val}
                        decimals={0}
                        disabled={saving}
                        onFocus={(e) => e.target.select()}
                        onChange={(nextVal) => handlePeriodChange(idx, nextVal)}
                        className="h-7 flex-1 min-w-0 text-xs dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                      />
                    </div>
                  ))}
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

      <GlPrefixLookupModal
        open={prefixLookupOpen}
        onOpenChange={setPrefixLookupOpen}
        companyCode={companyCode}
        onSelect={handleSelectPrefix}
      />

      <GlAccountLookupModal
        open={accountLookupOpen}
        onOpenChange={setAccountLookupOpen}
        companyCode={companyCode}
        detailOnly={true}
        onSelect={handleSelectAccount}
      />
    </>
  )
}
