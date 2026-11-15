"use client"

import React from "react"
import { Search, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn } from "@/lib/utils"
import { Apm210Lookups, formatDocNo6 } from "./types"

export interface Apm210HeaderFormState {
  pv_type: string
  company_code: string
  branch_code: string
  payment_no: number
  period: string
  cash_receipt_no: string
  payment_date: string
  department: string
  vendor_code: string
  payee_name: string
  address1: string
  address2: string
  credit_days: number
  wht_flag: string
  wht_income_type: string
  wht_rate: number
  payment_type: string
  amount: number
  bank_code: string
  payin_type: string
  cheque_no: string
  cheque_date: string
  narrative: string
}

interface Props {
  form: Apm210HeaderFormState
  lookups: Apm210Lookups
  isEditMode: boolean
  nextVoucherNo: number
  formError: string
  errorField: string
  onChange: (patch: Partial<Apm210HeaderFormState>) => void
  onDateChange: (newDate: string) => void
  onVendorCommit: (codeOverride?: string) => void
  onWhtToggle: (flag: string) => void
  onOpenLookup: (target: "vendor") => void
}

const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/80 font-bold opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function formatPeriodDisplay(prd: string): string {
  const s = (prd || "").trim()
  if (s.length === 4 && /^\d{4}$/.test(s)) {
    return `${s.slice(0, 2)}/${s.slice(2, 4)}`
  }
  return s
}

export function Apm210HeaderCard({
  form,
  lookups,
  isEditMode,
  nextVoucherNo,
  formError,
  errorField,
  onChange,
  onDateChange,
  onVendorCommit,
  onWhtToggle,
  onOpenLookup,
}: Props) {
  const displayedNo = form.payment_no
    ? formatDocNo6(form.payment_no)
    : nextVoucherNo
      ? formatDocNo6(nextVoucherNo)
      : ""

  const addressText = [form.address1, form.address2].filter(Boolean).join(" ")
  const bkCode = (form.bank_code || "000").trim() || "000"
  const bkObj = lookups.banks.find((b) => b.code === bkCode)
  const lockedBankLabel =
    bkCode === "000"
      ? "000 — เงินสดในมือ"
      : `${bkCode} — ${bkObj?.name || "เงินสดในมือ"}`

  return (
    <div className="px-3 sm:px-4 pt-2.5 pb-1 shrink-0">
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2">
        {/* แถวที่ 1: ประเภทใบจ่าย(2), บริษัท(2), สาขา(2), เลขที่ใบจ่าย(1), วันที่(2), งวดบัญชี(1), แผนก(2) = 12 คอลัมน์ */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-12 gap-2">
          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ประเภทใบจ่าย *
            </label>
            <select
              value={form.pv_type}
              disabled={isEditMode}
              onChange={(e) => onChange({ pv_type: e.target.value })}
              className={cn(
                "h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md px-2 py-0.5 font-medium",
                isEditMode ? LOCKED_INPUT_CLS : "bg-white dark:bg-slate-900"
              )}
            >
              <option value="S">ค่าสินค้า</option>
              <option value="C">ค่าใช้จ่าย</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              บริษัท *
            </label>
            <select
              value={form.company_code}
              disabled={isEditMode}
              onChange={(e) => onChange({ company_code: e.target.value })}
              className={cn(
                "h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md px-2 py-0.5 font-medium",
                isEditMode ? LOCKED_INPUT_CLS : "bg-white dark:bg-slate-900"
              )}
            >
              {lookups.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              สาขา *
            </label>
            <select
              value={form.branch_code}
              disabled={isEditMode}
              onChange={(e) => onChange({ branch_code: e.target.value })}
              className={cn(
                "h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md px-2 py-0.5 font-medium",
                isEditMode ? LOCKED_INPUT_CLS : "bg-white dark:bg-slate-900"
              )}
            >
              {lookups.branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block truncate">
              เลขที่ใบจ่าย
            </label>
            <Input
              value={displayedNo}
              disabled
              className={cn("h-7 text-xs font-mono text-center px-1", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              วันที่ใบจ่ายเงินสด *
            </label>
            <AS400DatePicker
              value={form.payment_date}
              disabled={isEditMode}
              onChange={(val) => onDateChange(val)}
              className={isEditMode ? LOCKED_INPUT_CLS : ""}
            />
          </div>

          <div className="md:col-span-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              งวดบัญชี
            </label>
            <Input
              value={formatPeriodDisplay(form.period)}
              disabled
              className={cn("h-7 text-xs font-mono text-center px-1", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              แผนก
            </label>
            <select
              value={form.department}
              onChange={(e) => onChange({ department: e.target.value })}
              className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-0.5 font-medium"
            >
              {lookups.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* แถวที่ 2: ผู้จำหน่าย/ผู้รับเงิน(4), ที่อยู่(4), ภาษีหัก ณ ที่จ่าย(2), เลขที่ใบเสร็จอ้างอิง(2) = 12 คอลัมน์ */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="md:col-span-4">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ผู้จำหน่าย / ผู้รับเงิน *
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                value={form.vendor_code}
                disabled={isEditMode}
                maxLength={5}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase()
                  const v = lookups.vendors.find((x) => x.code.toUpperCase() === val.trim())
                  onChange({
                    vendor_code: val,
                    payee_name: v?.name || "",
                    address1: v?.addr1 || "",
                    address2: [v?.addr2, v?.addr3].filter(Boolean).join(" "),
                    credit_days: v?.credit_days || 0,
                  })
                }}
                onBlur={() => onVendorCommit()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    onVendorCommit(e.currentTarget.value.toUpperCase())
                  } else if (e.key === "F2" || e.key === "F4") {
                    e.preventDefault()
                    if (!isEditMode) onOpenLookup("vendor")
                  }
                }}
                className={cn(
                  "h-7 w-20 text-xs font-mono font-bold",
                  isEditMode && LOCKED_INPUT_CLS,
                  errorField === "vendor_code" && ERR_CLS
                )}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isEditMode}
                onClick={() => onOpenLookup("vendor")}
                className="h-7 px-2 text-xs text-blue-600 border-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950/40 gap-1 font-medium shrink-0"
              >
                <Search className="h-3 w-3" />
                <span>ค้นหา</span>
              </Button>
              <Input
                value={form.payee_name}
                disabled
                className={cn("h-7 flex-1 text-xs", LOCKED_INPUT_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ที่อยู่ผู้รับเงิน
            </label>
            <Input
              value={addressText}
              disabled
              className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ภาษีหัก ณ ที่จ่าย
            </label>
            <select
              value={form.wht_flag || "N"}
              onChange={(e) => onWhtToggle(e.target.value)}
              className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-0.5 font-medium"
            >
              <option value="N">ไม่หักภาษี ณ ที่จ่าย</option>
              <option value="Y">หักภาษี ณ ที่จ่าย</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              เลขที่ใบเสร็จรับเงิน / อ้างอิง
            </label>
            <Input
              value={form.cash_receipt_no}
              maxLength={15}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onChange({ cash_receipt_no: e.target.value })}
              className="h-7 text-xs font-mono"
            />
          </div>
        </div>

        {/* แถวที่ 3: ล็อกถาวรตามต้นฉบับใบจ่ายเงินสด (ประเภทการจ่าย 1-เงินสดในมือ, ธนาคารตัดจ่าย 000-เงินสดในมือ) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-12 gap-2">
          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ประเภทการจ่าย
            </label>
            <Input
              value="1 — เงินสดในมือ"
              disabled
              className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              จำนวนเงินจ่าย *
            </label>
            <AS400AmountInput
              value={form.amount}
              onChange={(num) => onChange({ amount: Math.round(num * 100) / 100 })}
              className={cn(
                "h-7 text-xs font-bold text-blue-700 dark:text-blue-300 dark:bg-slate-900 dark:border-slate-700",
                errorField === "amount" && ERR_CLS
              )}
            />
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ธนาคารตัดจ่าย *
            </label>
            <Input
              value={lockedBankLabel}
              disabled
              className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              ชนิดการนำฝาก
            </label>
            <Input
              value="ไม่ระบุ"
              disabled
              className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              เลขที่เช็ค
            </label>
            <Input
              value={form.cheque_no || "-"}
              disabled
              className={cn("h-7 text-xs font-mono text-center px-1", LOCKED_INPUT_CLS)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              วันที่เช็ค
            </label>
            <Input
              value={form.cheque_date || "-"}
              disabled
              className={cn("h-7 text-xs font-mono text-center px-1", LOCKED_INPUT_CLS)}
            />
          </div>
        </div>

        {/* แถวที่ 4: คำอธิบายรายการบัญชี */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="md:col-span-12">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
              คำอธิบายรายการบัญชี
            </label>
            <Input
              value={form.narrative}
              maxLength={60}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onChange({ narrative: e.target.value })}
              className="h-7 text-xs"
            />
          </div>
        </div>

        {/* แถบแจ้งเตือนข้อผิดพลาดภายในหน้าจอ */}
        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>
    </div>
  )
}
