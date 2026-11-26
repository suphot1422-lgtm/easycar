"use client"

import React from "react"
import { AlertCircle, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatDocNo } from "@/lib/utils"
import {
  BranchOption,
  COMMON_REMARKS_CHIPS,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  LookupOption,
} from "./types"

interface Icm230HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
  colors: LookupOption[]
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
  onFromWhsChange: (v: string) => void
  toWhs: string
  onToWhsChange: (v: string) => void
  frameNo: string
  onFrameNoChange: (v: string) => void
  onFrameNoBlur: () => void
  engineNo: string
  onEngineNoChange: (v: string) => void
  colorCode: string
  onColorCodeChange: (v: string) => void
  refDoc: string
  onRefDocChange: (v: string) => void
  refDate: string
  onRefDateChange: (v: string) => void
  transferAmount: number
  onTransferAmountChange: (v: number) => void
  description: string
  onDescriptionChange: (v: string) => void
  remarks1: string
  onRemarks1Change: (v: string) => void
  remarks2: string
  onRemarks2Change: (v: string) => void
  onOpenVehicleLookup: () => void
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"
const BTN_FIND =
  "h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
const BTN_CLR =
  "h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 transition-colors cursor-pointer"

export function Icm230HeaderCard(p: Icm230HeaderCardProps) {
  return (
    <div className="shrink-0 rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs">
      <div className="pb-1 border-b flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารและตัวรถที่รับจากอู่ต่อเติม
        </span>
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · งวดบัญชี · เลขที่เอกสาร · วันที่เอกสาร */}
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
          <span className={LBL}>สาขา</span>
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
          <span className={LBL}>
            งวดบัญชี <span className="text-rose-500">*</span>
          </span>
          <Input
            maxLength={5}
            disabled={p.isReadOnly}
            value={p.period}
            onChange={(e) => p.onPeriodChange(e.target.value)}
            className={cn(
              "h-7 flex-1 min-w-0 text-center text-xs font-mono font-bold",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.period && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขที่</span>
          <Input
            disabled
            value={p.docNoDisplay ? formatDocNo(p.docNoDisplay) : ""}
            className={cn(
              "h-7 flex-1 min-w-0 text-center text-xs font-mono",
              HEADER_LOCKED_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            วันที่เอกสาร <span className="text-rose-500">*</span>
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

      {/* แถวที่ 2: คลังต้นทาง (อู่) · คลังปลายทาง · เลขคัสซี * [ค้นหา][ล้าง] · เลขเครื่อง · สี */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังต้นทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.fromWhs}
            onChange={(e) => p.onFromWhsChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.fromWhs && ERROR_INPUT_CLS)}
          >
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังปลายทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.toWhs}
            onChange={(e) => p.onToWhsChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.toWhs && ERROR_INPUT_CLS)}
          >
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            เลขคัสซี <span className="text-rose-500">*</span>
          </span>
          <Input
            maxLength={20}
            disabled={p.isReadOnly}
            value={p.frameNo}
            onChange={(e) => p.onFrameNoChange(e.target.value.toUpperCase())}
            onBlur={p.onFrameNoBlur}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                p.onFrameNoBlur()
              } else if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                e.preventDefault()
                p.onOpenVehicleLookup()
              }
            }}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-mono font-semibold",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.frameNo && ERROR_INPUT_CLS
            )}
          />
          {!p.isReadOnly && (
            <>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={p.onOpenVehicleLookup} className={BTN_FIND}>
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => p.onFrameNoChange("")}
                className={BTN_CLR}
              >
                ล้าง
              </button>
            </>
          )}
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขเครื่อง</span>
          <Input
            maxLength={20}
            disabled={p.isReadOnly}
            value={p.engineNo}
            onChange={(e) => p.onEngineNoChange(e.target.value.toUpperCase())}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-mono",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.engineNo && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            สี <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.colorCode}
            onChange={(e) => p.onColorCodeChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.colorCode && ERROR_INPUT_CLS)}
          >
            <option value="">เลือกสี</option>
            {p.colors.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 3: เอกสารอ้างอิง · วันที่อ้างอิง · ค่าขนส่ง · คำอธิบาย */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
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
          <span className={LBL}>ค่าขนส่ง (บาท)</span>
          <div className="flex-1 min-w-0">
            <AS400AmountInput
              decimals={2}
              disabled={p.isReadOnly}
              value={p.transferAmount}
              onChange={p.onTransferAmountChange}
              className={cn("h-7 text-xs font-mono text-right", p.isReadOnly && HEADER_LOCKED_CLS)}
            />
          </div>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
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

      {/* แถวที่ 4: อุปกรณ์ติดรถยนต์ 1 · อุปกรณ์ติดรถยนต์ 2 + Quick Chips */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-6 flex items-center gap-2 min-w-0">
          <span className={LBL}>อุปกรณ์ติดรถยนต์ 1</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks1}
            onChange={(e) => p.onRemarks1Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-6 flex items-center gap-2 min-w-0">
          <span className={LBL}>อุปกรณ์ติดรถยนต์ 2</span>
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
          <span className="text-[11px] text-muted-foreground mr-1">ข้อความด่วน:</span>
          {COMMON_REMARKS_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                if (!p.remarks1.trim()) p.onRemarks1Change(chip.slice(0, 30))
                else p.onRemarks2Change(chip.slice(0, 30))
              }}
              className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-emerald-50 hover:border-emerald-300 text-[11px] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* แถบคำเตือนสีแดงอ่อนภายในหน้าจอ */}
      {p.formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.formError}</span>
        </div>
      )}
    </div>
  )
}
