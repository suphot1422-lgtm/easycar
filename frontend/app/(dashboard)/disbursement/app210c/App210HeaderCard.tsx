"use client"

import React from "react"
import { AlertCircle, CheckCircle2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  App210FormState,
  App210Lookups,
  ERR_INPUT_CLS,
  LOCKED_INPUT_CLS,
  formatDocNo6,
  formatMoney,
} from "./types"

interface HeaderCardProps {
  form: App210FormState
  lookups: App210Lookups
  formError: string
  errorField: string
  successMsg: string
  onChange: (patch: Partial<App210FormState>) => void
  onClearDateChange: (val: string) => void
  onChequeLookupSubmit: (chequeNo: string) => void
  onOpenChequePicker: () => void
  onOpenBankLookup: () => void
  onOpenBranchLookup: () => void
}

export function App210HeaderCard({
  form,
  lookups,
  formError,
  errorField,
  successMsg,
  onChange,
  onClearDateChange,
  onChequeLookupSubmit,
  onOpenChequePicker,
  onOpenBankLookup,
  onOpenBranchLookup,
}: HeaderCardProps) {
  const isCleared = form.clear_status === "Y"
  const isChequeLoaded = Boolean(form.payment_voucher_no || form.vendor_code || isCleared)
  const compObj = lookups.companies.find((c) => c.code === form.company_code)
  const compLabel = compObj ? `${compObj.code} — ${compObj.name}` : `${form.company_code} — บ.ระยองอีซูซุเซลส์ จก.`
  const brnObj = lookups.branches.find((b) => b.code === form.branch_code)
  const brnLabel = brnObj ? `${brnObj.code} — ${brnObj.name}` : `${form.branch_code} — สำนักงานใหญ่`
  const noteLabel =
    form.note_type === "4" ? "4 — อื่นๆ" : form.note_type === "2" ? "2 — ดร๊าฟ" : "3 — เช็ค/ดร๊าฟ"
  const voucherDisplay = isCleared
    ? form.gl_voucher_no
      ? formatDocNo6(form.gl_voucher_no)
      : "บันทึกแล้ว"
    : `${formatDocNo6(form.next_gl_voucher_no)} (ออกอัตโนมัติ)`

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
          1. ข้อมูลหัวเอกสารและรายละเอียดเช็ค
        </span>
        <span className="text-[11px] text-slate-500">
          สถานะเช็คปัจจุบัน:{" "}
          <strong className={isCleared ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>
            {isCleared ? "ขึ้นเงินแล้ว" : "ยังไม่ขึ้นเงิน"}
          </strong>
        </span>
      </div>

      {/* แถวที่ 1: บริษัท, สาขา, เลขที่ใบสำคัญบัญชี, วันที่ตัดเช็คขึ้นเงิน, งวดบัญชี */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-3">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">รหัสบริษัท</label>
          <Input value={compLabel} disabled className={cn("h-7 text-xs", LOCKED_INPUT_CLS)} />
        </div>

        <div className="md:col-span-3">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">รหัสสาขา</label>
          <div className="flex items-center gap-1">
            <Input value={brnLabel} disabled className={cn("h-7 text-xs flex-1", LOCKED_INPUT_CLS)} />
            {!isChequeLoaded && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenBranchLookup}
                className="h-7 px-2 text-[11px] shrink-0"
              >
                <Search className="w-3 h-3" />
              </Button>
            )}
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            เลขที่ใบสำคัญบัญชี
          </label>
          <Input value={voucherDisplay} disabled className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)} />
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            วันที่ตัดเช็คขึ้นเงิน <span className="text-rose-600 font-bold">*</span>
          </label>
          {isCleared ? (
            <Input value={form.clear_date} disabled className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)} />
          ) : (
            <div className={cn("rounded-md", errorField === "clear_date" && ERR_INPUT_CLS)}>
              <AS400DatePicker value={form.clear_date} onChange={onClearDateChange} />
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">งวดบัญชี</label>
          <Input value={form.period} disabled className={cn("h-7 text-xs font-mono text-center", LOCKED_INPUT_CLS)} />
        </div>
      </div>

      {/* แถวที่ 2: เลขที่เช็ค, วันที่หน้าเช็ค, ชนิดการนำฝาก, ธนาคารตัดจ่าย, ประเภทตราสาร */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-3">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            เลขที่เช็ค <span className="text-rose-600 font-bold">*</span>
          </label>
          <div className="flex items-center gap-1">
            {isCleared ? (
              <Input
                value={form.cheque_no}
                disabled
                className={cn("h-7 text-xs font-mono flex-1", LOCKED_INPUT_CLS)}
              />
            ) : (
              <Input
                value={form.cheque_no}
                maxLength={9}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => onChange({ cheque_no: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    if (form.cheque_no.trim()) onChequeLookupSubmit(form.cheque_no.trim())
                  } else if (e.key === "F4") {
                    e.preventDefault()
                    onOpenChequePicker()
                  }
                }}
                className={cn(
                  "h-7 text-xs font-mono font-bold flex-1",
                  errorField === "cheque_no" && ERR_INPUT_CLS
                )}
              />
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenChequePicker}
              className="h-7 px-2 text-[11px] text-blue-700 border-blue-200 hover:bg-blue-50 dark:text-blue-300 gap-1 shrink-0"
            >
              <Search className="w-3 h-3" /> ค้นหา (F4)
            </Button>
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">วันที่หน้าเช็ค</label>
          <Input value={form.cheque_date} disabled className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)} />
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            ชนิดการนำฝาก <span className="text-rose-600 font-bold">*</span>
          </label>
          {isCleared ? (
            <Input
              value={form.payin_type === "U" ? "ข้ามเขต" : "ในเขต"}
              disabled
              className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
            />
          ) : (
            <select
              value={form.payin_type}
              onChange={(e) => onChange({ payin_type: e.target.value })}
              className={cn(
                "h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium",
                errorField === "payin_type" && ERR_INPUT_CLS
              )}
            >
              <option value="L">ในเขต</option>
              <option value="U">ข้ามเขต</option>
            </select>
          )}
        </div>

        <div className="md:col-span-3">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            ธนาคารตัดจ่าย <span className="text-rose-600 font-bold">*</span>
          </label>
          {isCleared ? (
            <Input
              value={form.bank_code ? `${form.bank_code} — ${form.bank_name}` : ""}
              disabled
              className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
            />
          ) : (
            <div className="flex items-center gap-1">
              <select
                value={form.bank_code}
                onChange={(e) => {
                  const bk = lookups.banks.find((b) => b.code === e.target.value)
                  onChange({ bank_code: e.target.value, bank_name: bk ? bk.name : e.target.value })
                }}
                className={cn(
                  "h-7 flex-1 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium",
                  errorField === "bank_code" && ERR_INPUT_CLS
                )}
              >
                <option value="">-- เลือกธนาคาร --</option>
                {lookups.banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenBankLookup}
                className="h-7 px-2 text-[11px] shrink-0"
              >
                <Search className="w-3 h-3" />
              </Button>
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">ประเภทตราสาร</label>
          <Input value={noteLabel} disabled className={cn("h-7 text-xs", LOCKED_INPUT_CLS)} />
        </div>
      </div>

      {/* แถวที่ 3: ผู้รับเงิน, เลขที่ใบสำคัญจ่าย, วันที่ใบจ่าย, ยอดเงินตามเช็ค, คำอธิบาย */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-4">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            ผู้จำหน่าย / ผู้รับเงินตามเช็ค
          </label>
          <div className="flex items-center gap-1.5">
            <Input value={form.vendor_code} disabled className={cn("h-7 w-20 text-xs font-mono", LOCKED_INPUT_CLS)} />
            <Input value={form.vendor_name} disabled className={cn("h-7 flex-1 text-xs", LOCKED_INPUT_CLS)} />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            เลขที่ใบสำคัญจ่าย
          </label>
          <Input
            value={form.payment_voucher_no ? formatDocNo6(form.payment_voucher_no) : "-"}
            disabled
            className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            วันที่ใบสำคัญจ่าย
          </label>
          <Input value={form.payment_date || "-"} disabled className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)} />
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            ยอดเงินตามเช็ค (บาท)
          </label>
          <Input
            value={formatMoney(form.amount)}
            disabled
            className={cn("h-7 text-xs font-mono text-right", LOCKED_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
            คำอธิบายรายการลงบัญชี
          </label>
          <Input
            value={form.narrative}
            disabled={isCleared}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => onChange({ narrative: e.target.value })}
            className={cn("h-7 text-xs", isCleared && LOCKED_INPUT_CLS)}
          />
        </div>
      </div>

      {formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {successMsg && !formError && (
        <div className="mt-1.5 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  )
}
