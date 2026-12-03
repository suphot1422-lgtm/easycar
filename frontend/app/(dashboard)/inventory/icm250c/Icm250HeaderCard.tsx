"use client"

import React from "react"
import { AlertCircle, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn } from "@/lib/utils"
import {
  COMMON_REMARKS_CHIPS,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  LookupOption,
} from "./types"

interface Icm250HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: LookupOption[]
  warehouses: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  period: string
  onPeriodChange: (v: string) => void
  docNoDisplay: string
  docDate: string
  onDocDateChange: (v: string) => void
  fromWhs: string
  fromWhsName: string
  onFromWhsChange: (v: string) => void
  destBranch: string
  onDestBranchChange: (v: string) => void
  onOpenDestLookup: () => void
  freightAmount: number
  onFreightAmountChange: (v: number) => void
  description: string
  onDescriptionChange: (v: string) => void
  remarks1: string
  onRemarks1Change: (v: string) => void
  remarks2: string
  onRemarks2Change: (v: string) => void
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"
const BTN_FIND =
  "h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"

export function Icm250HeaderCard(p: Icm250HeaderCardProps) {
  const destOptions = p.warehouses.filter((w) => w.code !== p.fromWhs)

  return (
    <div className="rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs shrink-0">
      <div className="pb-1.5 border-b flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารโอนออกสินค้าระหว่างสาขา
        </span>
        <span className="text-[11px] font-medium text-muted-foreground">
          ประเภทเอกสาร: 221 — โอนสินค้าระหว่างคลัง
        </span>
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · งวด · เลขที่ · วันที่ * */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>บริษัท</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS, p.errorFields.companyCode && ERROR_INPUT_CLS)}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>สาขาต้นทาง</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.branchCode}
            onChange={(e) => p.onBranchChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS, p.errorFields.branchCode && ERROR_INPUT_CLS)}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>งวดบัญชี</span>
          <Input
            maxLength={5}
            disabled={p.isReadOnly}
            value={p.period}
            onChange={(e) => p.onPeriodChange(e.target.value)}
            className={cn(
              "h-7 flex-1 min-w-0 px-1.5 text-center text-xs font-mono font-bold",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.period && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขที่</span>
          <Input
            disabled
            value={p.docNoDisplay || "(รันอัตโนมัติ)"}
            className={cn("h-7 flex-1 min-w-0 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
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
              className="h-7 text-xs"
              inputClassName={cn(p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.docDate && ERROR_INPUT_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: คลังต้นทาง · คลังพักระหว่างโอน · คลัง/สาขาปลายทาง * · ค่าขนย้าย */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังต้นทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.fromWhs}
            onChange={(e) => p.onFromWhsChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS, p.errorFields.fromWhs && ERROR_INPUT_CLS)}
          >
            {!p.warehouses.some((w) => w.code === p.fromWhs) && p.fromWhs && (
              <option value={p.fromWhs}>
                {p.fromWhsName && p.fromWhsName !== p.fromWhs ? `${p.fromWhs} — ${p.fromWhsName}` : p.fromWhs}
              </option>
            )}
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>คลังพักโอนออก</span>
          <Input
            disabled
            value="GD2 — คลังพักสินค้าระหว่างโอนสาขา"
            className={cn("h-7 flex-1 min-w-0 text-xs", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังปลายทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.destBranch}
            onChange={(e) => p.onDestBranchChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.destBranch && ERROR_INPUT_CLS)}
          >
            <option value="">-- เลือกคลัง/สาขาปลายทาง --</option>
            {destOptions.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
          {!p.isReadOnly && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={p.onOpenDestLookup}
              className={BTN_FIND}
            >
              <Search className="w-3 h-3" />
              ค้นหา
            </button>
          )}
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>ค่าขนย้าย</span>
          <div className="flex-1 min-w-0">
            <AS400AmountInput
              decimals={2}
              disabled={p.isReadOnly}
              value={p.freightAmount}
              onChange={p.onFreightAmountChange}
              className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 3: คำอธิบายรายการ · หมายเหตุ 1 · หมายเหตุ 2 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>คำอธิบายรายการ</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.description}
            onChange={(e) => p.onDescriptionChange(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 1</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks1}
            onChange={(e) => p.onRemarks1Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 2</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks2}
            onChange={(e) => p.onRemarks2Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {!p.isReadOnly && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-muted-foreground shrink-0">ข้อความด่วน:</span>
          {COMMON_REMARKS_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                if (!p.remarks1.trim()) p.onRemarks1Change(chip.slice(0, 30))
                else if (!p.remarks2.trim()) p.onRemarks2Change(chip.slice(0, 30))
                else p.onRemarks1Change(chip.slice(0, 30))
              }}
              className="px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-emerald-50 hover:border-emerald-300 text-[11px] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {p.formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.formError}</span>
        </div>
      )}
    </div>
  )
}
