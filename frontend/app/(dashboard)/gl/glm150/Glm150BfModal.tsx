"use client"

import React, { useCallback, useEffect, useState } from "react"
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
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import {
  fetchGlAccountLiveOptions,
  fetchGlPrefixLiveOptions,
} from "../_shared/glLiveSearchFetchers"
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
import {
  GlBalanceForwardItem,
  GlBalanceForwardSavePayload,
  getBfRowKey,
} from "./types"

interface Glm150BfModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companies: CompanyOption[]
  defaultCompany: string
  defaultYear: string
  editItem: GlBalanceForwardItem | null
  onSaved: (savedKey: string, isEdit: boolean, message: string) => void
}

type InvalidField = "company" | "year" | "prefix" | "account" | "bf_amount" | "status" | null

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Glm150BfModal({
  open,
  onOpenChange,
  companies,
  defaultCompany,
  defaultYear,
  editItem,
  onSaved,
}: Glm150BfModalProps) {
  const isEdit = Boolean(editItem)

  const [companyCode, setCompanyCode] = useState(defaultCompany)
  const [yearStr, setYearStr] = useState(defaultYear)
  const [prefixCode, setPrefixCode] = useState("")
  const [prefixName, setPrefixName] = useState("")
  const [accountCode, setAccountCode] = useState("")
  const [accountName, setAccountName] = useState("")
  const [bfAmount, setBfAmount] = useState<number>(0)
  const [status, setStatus] = useState("A")

  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidField>(null)
  const [saving, setSaving] = useState(false)

  const [prefixLookupOpen, setPrefixLookupOpen] = useState(false)
  const [accountLookupOpen, setAccountLookupOpen] = useState(false)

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
      setBfAmount(Number(editItem.bf_amount) || 0)
      setStatus((editItem.status || "A").trim().toUpperCase() === "I" ? "I" : "A")
    } else {
      setCompanyCode(defaultCompany || companies[0]?.code || "")
      setYearStr(defaultYear || String(new Date().getFullYear()).slice(-2))
      setPrefixCode("")
      setPrefixName("")
      setAccountCode("")
      setAccountName("")
      setBfAmount(0)
      setStatus("A")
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
    if (!acc || acc.length < 6) {
      setInvalidField("account")
      setFormError("กรุณาระบุรหัสบัญชีไม่ต่ำกว่า 6 หลัก หรือกดปุ่มค้นหา (F2)")
      return
    }
    if (!Number.isFinite(bfAmount)) {
      setInvalidField("bf_amount")
      setFormError("กรุณากรอกจำนวนเงินยอดยกมาต้นงวดให้ถูกต้อง")
      return
    }

    const payload: GlBalanceForwardSavePayload = {
      company_code: cmp,
      year: yr,
      prefix_code: pfx,
      account_code: acc,
      bf_amount: Math.round(bfAmount * 100) / 100,
      status,
    }

    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch("/api/v1/gl/balance-forward", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const errMsg = extractApiError(data, "ไม่สามารถบันทึกยอดยกมาต้นงวดได้")
        if (errMsg.includes("แผนก") || errMsg.includes("หน่วยงาน")) setInvalidField("prefix")
        else if (errMsg.includes("บัญชี")) setInvalidField("account")
        else if (errMsg.includes("ปี")) setInvalidField("year")
        setFormError(errMsg)
        return
      }
      const savedKey = getBfRowKey(payload)
      onOpenChange(false)
      onSaved(
        savedKey,
        isEdit,
        isEdit
          ? `แก้ไขยอดยกมาต้นงวดบัญชี ${formatGlAccountCode(acc)} เรียบร้อยแล้ว`
          : `เพิ่มยอดยกมาต้นงวดบัญชี ${formatGlAccountCode(acc)} เรียบร้อยแล้ว`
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
    bfAmount,
    status,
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
              {isEdit ? "แก้ไขยอดยกมาต้นงวด" : "เพิ่มยอดยกมาต้นงวด"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              บันทึกยอดยกมาต้นงวดรายบัญชีและแผนก/หน่วยงาน (ระบุค่าบวกเป็นฝั่งเดบิต และค่าลบเป็นฝั่งเครดิต)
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
                  <AS400LiveSearchInput
                    value={prefixCode}
                    maxLength={8}
                    disabled={isEdit || saving}
                    uppercase
                    stripDashes
                    wrapperClassName={isEdit ? "w-28 shrink-0" : "w-52 shrink-0"}
                    buttonStyle={isEdit ? "none" : "button"}
                    buttonLabel="ค้นหา (F4)"
                    buttonTitle="ค้นหาแผนก/หน่วยงาน (F4)"
                    buttonClassName="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    fetchOptions={(q) => fetchGlPrefixLiveOptions(companyCode, q)}
                    onOpenLookup={
                      isEdit || saving || !companyCode ? undefined : () => setPrefixLookupOpen(true)
                    }
                    onChange={(next) => {
                      setPrefixCode(next.slice(0, 8))
                      setPrefixName("")
                      clearErr("prefix")
                    }}
                    onSelect={(opt) => {
                      setPrefixCode(opt.raw.prefix_code)
                      setPrefixName(opt.raw.thai_name || opt.raw.display_name || "")
                      clearErr("prefix")
                    }}
                    inputClassName={cn(
                      "h-7 w-full text-xs font-mono",
                      isEdit && LOCKED_CLS,
                      invalidField === "prefix" && ERR_CLS
                    )}
                  />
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
                  <AS400LiveSearchInput
                    value={accountCode}
                    maxLength={10}
                    disabled={isEdit || saving}
                    uppercase
                    stripDashes
                    wrapperClassName={isEdit ? "w-28 shrink-0" : "w-52 shrink-0"}
                    buttonStyle={isEdit ? "none" : "button"}
                    buttonLabel="ค้นหา (F2)"
                    buttonTitle="ค้นหารหัสบัญชี (F2/F4)"
                    buttonClassName="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    fetchOptions={(q) => fetchGlAccountLiveOptions(companyCode, q, true)}
                    onOpenLookup={
                      isEdit || saving || !companyCode ? undefined : () => setAccountLookupOpen(true)
                    }
                    onChange={(next) => {
                      setAccountCode(next.slice(0, 10))
                      setAccountName("")
                      clearErr("account")
                    }}
                    onSelect={(opt) => {
                      setAccountCode(opt.raw.account_code)
                      setAccountName(opt.raw.thai_name || opt.raw.display_name || "")
                      clearErr("account")
                    }}
                    inputClassName={cn(
                      "h-7 w-full text-xs font-mono",
                      isEdit && LOCKED_CLS,
                      invalidField === "account" && ERR_CLS
                    )}
                  />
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

              <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 px-3.5 py-2.5 space-y-1.5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                    <label className={LBL}>
                      ยอดยกมาต้นงวด (บาท) <span className="text-rose-600">*</span>
                    </label>
                    <AS400AmountInput
                      value={bfAmount}
                      decimals={2}
                      disabled={saving}
                      onFocus={(e) => e.target.select()}
                      onChange={(nextVal) => {
                        setBfAmount(nextVal)
                        clearErr("bf_amount")
                      }}
                      className={cn(
                        "h-7 flex-1 min-w-0 text-xs font-semibold dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100",
                        invalidField === "bf_amount" && ERR_CLS
                      )}
                    />
                  </div>

                  <div className="md:col-span-5 flex items-center justify-end gap-1.5 text-xs min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">งบทดลอง:</span>
                    {bfAmount > 0 ? (
                      <span className="font-semibold text-blue-700 dark:text-blue-400 truncate">
                        เดบิต {formatCurrency(bfAmount)} บาท
                      </span>
                    ) : bfAmount < 0 ? (
                      <span className="font-semibold text-amber-700 dark:text-amber-400 truncate">
                        เครดิต {formatCurrency(Math.abs(bfAmount))} บาท
                      </span>
                    ) : (
                      <span className="text-slate-500 truncate">0.00 บาท</span>
                    )}
                  </div>
                </div>
                <div className="text-[11px] text-blue-700 dark:text-blue-400">
                  คำแนะนำ: ค่าบวก (+) = ฝั่งเดบิต · ค่าลบ (-) = ฝั่งเครดิต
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
