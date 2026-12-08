"use client"

import React from "react"
import { AlertCircle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatDocNo } from "@/lib/utils"
import { BranchOption, ERROR_INPUT_CLS, HEADER_LOCKED_CLS, LookupOption } from "./types"

interface Icm260HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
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
  fromWhsDisplay: string
  toWhs: string
  onToWhsChange: (v: string) => void
  refDocNoDisplay: string
  refDocDate: string
  freightAmount: number
  remarks1: string
  onRemarks1Change: (v: string) => void
  remarks2: string
  onRemarks2Change: (v: string) => void
  description: string
  onDescriptionChange: (v: string) => void
  lockReason?: string
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"

const EQUIP_CHIPS: Array<{ label: string; r1: string; r2: string }> = [
  { label: "สมุดรับประกันและเครื่องมือ ครบชุด", r1: "สมุดรับประกันและเครื่องมือ", r2: "ครบชุด" },
  { label: "ยางอะไหล่ + แม่แรง", r1: "ยางอะไหล่ + แม่แรง", r2: "ครบชุด" },
  { label: "คู่มือ + กุญแจสำรอง", r1: "คู่มือ + กุญแจสำรอง", r2: "ครบชุด" },
  { label: "อุปกรณ์ครบตามมาตรฐาน ตรวจรับเรียบร้อย", r1: "อุปกรณ์ครบตามมาตรฐาน", r2: "ตรวจรับเรียบร้อย" },
]

export function Icm260HeaderCard(p: Icm260HeaderCardProps) {
  return (
    <div className="rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs shrink-0">
      <div className="pb-1 border-b flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารโอนรับสินค้าระหว่างสาขา
        </span>
        {p.lockReason && p.mode === "VIEW" ? (
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            {p.lockReason}
          </span>
        ) : (
          <span className="text-[11px] font-medium text-muted-foreground">
            คลังพักระหว่างโอน: GD2 — รับเข้าคลังสาขาปลายทาง
          </span>
        )}
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · เอกสาร · งวดบัญชี · เลขที่เอกสาร · วันที่รับเข้า * */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            บริษัท <span className="text-rose-500">*</span>
          </span>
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
          <span className={LBL}>
            สาขา <span className="text-rose-500">*</span>
          </span>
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
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-1 flex items-center gap-1 min-w-0">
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
          <span className={LBL}>เลขที่เอกสาร</span>
          <Input
            disabled
            value={p.mode === "CREATE" ? p.docNoDisplay : formatDocNo(p.docNoDisplay)}
            className={cn("h-7 flex-1 min-w-0 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            วันที่รับเข้า <span className="text-rose-500">*</span>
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

      {/* แถวที่ 2: คลังต้นทาง · คลังปลายทาง * · ใบโอนอ้างอิง · วันที่อ้างอิง · ค่าขนส่ง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>คลังต้นทาง</span>
          <Input
            disabled
            value={p.fromWhsDisplay || "GD2 — คลังพักสินค้าระหว่างโอนสาขา"}
            className={cn("h-7 flex-1 min-w-0 text-xs", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังปลายทาง <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.toWhs}
            onChange={(e) => p.onToWhsChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS, p.errorFields.toWhs && ERROR_INPUT_CLS)}
          >
            {!p.warehouses.some((w) => w.code === p.toWhs) && p.toWhs && (
              <option value={p.toWhs}>{p.toWhs}</option>
            )}
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>ใบโอนอ้างอิง</span>
          <Input
            disabled
            value={p.refDocNoDisplay}
            placeholder="-"
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono text-center", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>วันที่อ้างอิง</span>
          <Input
            disabled
            value={p.refDocDate}
            placeholder="-"
            className={cn("h-7 flex-1 min-w-0 px-1 text-xs font-mono text-center", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>ค่าขนส่ง</span>
          <div className="flex-1 min-w-0">
            <AS400AmountInput
              disabled
              decimals={2}
              value={p.freightAmount}
              className={cn("h-7 text-xs", HEADER_LOCKED_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 3: อุปกรณ์ติดรถ 1 · อุปกรณ์ติดรถ 2 · คำอธิบายรายการ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>อุปกรณ์ติดรถ 1</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks1}
            onChange={(e) => p.onRemarks1Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>อุปกรณ์ติดรถ 2</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remarks2}
            onChange={(e) => p.onRemarks2Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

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
      </div>

      {!p.isReadOnly && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-muted-foreground mr-1">ข้อความอุปกรณ์ที่ใช้บ่อย:</span>
          {EQUIP_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                p.onRemarks1Change(chip.r1)
                p.onRemarks2Change(chip.r2)
              }}
              className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-blue-50 hover:border-blue-300 text-[11px] text-slate-700 dark:text-slate-300 transition-colors"
            >
              {chip.label}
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
