"use client"

import React from "react"
import { AlertCircle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatDocNo } from "@/lib/utils"
import {
  DOC_TYPE_TITLES,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  LOCKED_INPUT_CLS,
  LookupOption,
  QUICK_DESCRIPTION_CHIPS,
} from "./types"

interface Icm110HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  docCode: string
  onDocCodeChange: (v: string) => void
  docNoDisplay: string
  period: string
  onPeriodChange: (v: string) => void
  docDate: string
  onDocDateChange: (v: string) => void
  departmentCode: string
  onDepartmentChange: (v: string) => void
  description: string
  onDescriptionChange: (v: string) => void
  remarks1: string
  onRemarks1Change: (v: string) => void
  remarks2: string
  onRemarks2Change: (v: string) => void
  refDocNo: string
  onRefDocNoChange: (v: string) => void
  refDocDate: string
  onRefDocDateChange: (v: string) => void
  transportCost: number
  onTransportCostChange: (v: number) => void
  lockDateFormatted: string
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"

export function Icm110HeaderCard(p: Icm110HeaderCardProps) {
  const err = p.errorFields
  const isTransfer = p.docCode === "221" || p.docCode === "222"

  return (
    <div className="rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs shrink-0">
      <div className="pb-1 border-b flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารรับ / เบิก / โอนสินค้าเข้าคลัง
        </span>
        {p.lockDateFormatted && (
          <span className="text-[11px] text-muted-foreground">
            วันปิดงวดบัญชีปัจจุบัน: <strong className="font-mono text-foreground">{p.lockDateFormatted}</strong>
          </span>
        )}
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · ประเภทเอกสาร · เลขที่ · งวด · วันที่ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>บริษัท</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && LOCKED_INPUT_CLS, err.companyCode && ERROR_INPUT_CLS)}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>สาขา</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.branchCode}
            onChange={(e) => p.onBranchChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && LOCKED_INPUT_CLS, err.branchCode && ERROR_INPUT_CLS)}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            ประเภทเอกสาร <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.docCode}
            onChange={(e) => p.onDocCodeChange(e.target.value)}
            className={cn(SEL, "font-semibold", p.mode !== "CREATE" && LOCKED_INPUT_CLS)}
          >
            {Object.entries(DOC_TYPE_TITLES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขที่</span>
          <Input
            disabled
            value={p.docNoDisplay === "ออกเลขเมื่อบันทึก" ? p.docNoDisplay : formatDocNo(p.docNoDisplay)}
            className={cn("h-7 text-xs font-mono text-center", p.mode === "CREATE" ? HEADER_LOCKED_CLS : LOCKED_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            วันที่ <span className="text-rose-500">*</span>
          </span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={p.isReadOnly}
              value={p.docDate}
              onChange={p.onDocDateChange}
              inputClassName={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS, err.docDate && ERROR_INPUT_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: งวด · แผนก · คำอธิบาย · หมายเหตุ 1 · หมายเหตุ 2 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            งวดบัญชี <span className="text-rose-500">*</span>
          </span>
          <Input
            disabled={p.isReadOnly}
            maxLength={5}
            value={p.period}
            onChange={(e) => p.onPeriodChange(e.target.value)}
            className={cn("h-7 text-xs font-mono text-center", p.isReadOnly && HEADER_LOCKED_CLS, err.period && ERROR_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>แผนก</span>
          <select
            disabled={p.isReadOnly}
            value={p.departmentCode}
            onChange={(e) => p.onDepartmentChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="">ไม่ระบุ</option>
            {p.departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>คำอธิบาย</span>
          <Input
            disabled={p.isReadOnly}
            maxLength={30}
            value={p.description}
            onChange={(e) => p.onDescriptionChange(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 1</span>
          <Input
            disabled={p.isReadOnly}
            maxLength={30}
            value={p.remarks1}
            onChange={(e) => p.onRemarks1Change(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 2</span>
          <Input
            disabled={p.isReadOnly}
            maxLength={30}
            value={p.remarks2}
            onChange={(e) => p.onRemarks2Change(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {/* แถวที่ 3: ข้อมูลอ้างอิงเอกสารโอน (สำหรับ 221/222) + Quick Chips ข้อความที่ใช้บ่อย */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pt-1">
        {isTransfer && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <div className="flex items-center gap-2">
              <span className={LBL}>เลขที่อ้างอิง</span>
              <Input
                disabled={p.isReadOnly}
                maxLength={15}
                value={p.refDocNo}
                onChange={(e) => p.onRefDocNoChange(e.target.value)}
                className={cn("h-7 w-32 text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className={LBL}>วันที่อ้างอิง</span>
              <div className="w-28">
                <AS400DatePicker
                  disabled={p.isReadOnly}
                  value={p.refDocDate}
                  onChange={p.onRefDocDateChange}
                  inputClassName={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={LBL}>ค่าขนส่ง (บาท)</span>
              <div className="w-28">
                <AS400AmountInput
                  decimals={2}
                  disabled={p.isReadOnly}
                  value={p.transportCost}
                  onChange={p.onTransportCostChange}
                  className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
                />
              </div>
            </div>
          </div>
        )}

        {!p.isReadOnly && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] text-muted-foreground mr-1">ข้อความด่วน:</span>
            {QUICK_DESCRIPTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => p.onDescriptionChange(chip.slice(0, 30))}
                className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[11px] text-slate-700 dark:text-slate-300 transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        )}
      </div>

      {p.formError && (
        <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.formError}</span>
        </div>
      )}
    </div>
  )
}
