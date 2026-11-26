"use client"

import React from "react"
import { AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatDocNo } from "@/lib/utils"
import {
  BranchOption,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  LookupOption,
  REMARK_QUICK_CHIPS,
} from "./types"

interface Icm220HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
  workshopWarehouses: LookupOption[]
  docCodes: LookupOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  docCode: string
  onDocCodeChange: (v: string) => void
  period: string
  onPeriodChange: (v: string) => void
  docNoDisplay: string
  docDate: string
  onDocDateChange: (v: string) => void
  fromWhs: string
  onFromWhsChange: (v: string) => void
  toWhs: string
  onToWhsChange: (v: string) => void
  destWhs: string
  onDestWhsChange: (v: string) => void
  transferAmount: number
  onTransferAmountChange: (v: number) => void
  refDoc: string
  onRefDocChange: (v: string) => void
  refDate: string
  onRefDateChange: (v: string) => void
  remarks1: string
  onRemarks1Change: (v: string) => void
  remarks2: string
  onRemarks2Change: (v: string) => void
  description: string
  onDescriptionChange: (v: string) => void
  quickJumpDocNo?: string
  onQuickJumpDocNoChange?: (v: string) => void
  onQuickJumpSubmit?: () => void
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"

export function Icm220HeaderCard(p: Icm220HeaderCardProps) {
  return (
    <div className="shrink-0 rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs">
      <div className="pb-1.5 border-b flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารโอนรถออกจากอู่ต่อเติม
        </span>
        {p.mode === "VIEW" && p.onQuickJumpSubmit && (
          <div className="flex items-center gap-1.5">
            <span className={LBL}>เรียกดูเลขที่อื่น:</span>
            <Input
              value={p.quickJumpDocNo || ""}
              onChange={(e) => p.onQuickJumpDocNoChange?.(e.target.value.trim())}
              onKeyDown={(e) => e.key === "Enter" && p.onQuickJumpSubmit?.()}
              className="h-6 w-28 text-xs font-mono"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={p.onQuickJumpSubmit}
              className="h-6 px-2 text-[11px]"
            >
              เรียกดู
            </Button>
          </div>
        )}
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · ประเภท · งวด · เลขที่ · วันที่โอน * */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>บริษัท</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS)}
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
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS)}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>ประเภท</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.docCode}
            onChange={(e) => p.onDocCodeChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS)}
          >
            {p.docCodes.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-1 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>งวด</span>
          <Input
            maxLength={5}
            disabled={p.isReadOnly}
            value={p.period}
            onChange={(e) => p.onPeriodChange(e.target.value)}
            className={cn(
              "h-7 flex-1 min-w-0 px-1 text-center text-xs font-mono font-bold",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.period && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขที่</span>
          <Input
            disabled
            value={
              p.mode === "CREATE"
                ? p.docNoDisplay
                  ? formatDocNo(p.docNoDisplay)
                  : "(รันอัตโนมัติ)"
                : formatDocNo(p.docNoDisplay)
            }
            className={cn("h-7 flex-1 min-w-0 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            วันที่โอน <span className="text-rose-500">*</span>
          </span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={p.isReadOnly}
              value={p.docDate}
              onChange={p.onDocDateChange}
              className="h-7 text-xs"
              inputClassName={cn(
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.docDate && ERROR_INPUT_CLS
              )}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: คลังต้นทาง * · คลังอู่ต่อเติม * · โอนไปสาขาปลายทาง * · ค่าต่อเติม */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังต้นทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.fromWhs}
            onChange={(e) => p.onFromWhsChange(e.target.value)}
            className={cn(
              SEL,
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.fromWhs && ERROR_INPUT_CLS
            )}
          >
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังอู่ต่อเติม <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.toWhs}
            onChange={(e) => p.onToWhsChange(e.target.value)}
            className={cn(
              SEL,
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.toWhs && ERROR_INPUT_CLS
            )}
          >
            {p.workshopWarehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            โอนไปสาขาปลายทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.destWhs}
            onChange={(e) => p.onDestWhsChange(e.target.value)}
            className={cn(
              SEL,
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.destWhs && ERROR_INPUT_CLS
            )}
          >
            <option value="">เลือกสาขาปลายทาง</option>
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>ค่าต่อเติม (บาท)</span>
          <AS400AmountInput
            value={p.transferAmount}
            decimals={2}
            disabled={p.isReadOnly}
            onChange={p.onTransferAmountChange}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-mono text-right",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.transferAmount && ERROR_INPUT_CLS
            )}
          />
        </div>
      </div>

      {/* แถวที่ 3: เอกสารอ้างอิง · วันที่อ้างอิง · หมายเหตุ 1 · หมายเหตุ 2 · คำอธิบายรายการ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เอกสารอ้างอิง</span>
          <Input
            maxLength={15}
            disabled={p.isReadOnly}
            value={p.refDoc}
            onChange={(e) => p.onRefDocChange(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>วันที่อ้างอิง</span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={p.isReadOnly}
              value={p.refDate}
              onChange={p.onRefDateChange}
              className="h-7 text-xs"
              inputClassName={cn(p.isReadOnly && HEADER_LOCKED_CLS)}
            />
          </div>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 1</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks1}
            onChange={(e) => p.onRemarks1Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 2</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks2}
            onChange={(e) => p.onRemarks2Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>คำอธิบาย</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.description}
            onChange={(e) => p.onDescriptionChange(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {!p.isReadOnly && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-muted-foreground mr-1">ข้อความใช้บ่อย:</span>
          {REMARK_QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => p.onRemarks1Change(chip.slice(0, 30))}
              className="px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[11px] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              + {chip}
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
