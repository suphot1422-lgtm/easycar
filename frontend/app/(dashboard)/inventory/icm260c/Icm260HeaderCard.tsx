"use client"

import React from "react"
import { AlertCircle, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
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
  colors: LookupOption[]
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
  frameNo: string
  onFrameNoChange: (v: string) => void
  onFrameNoBlur: () => void
  onClearFrame: () => void
  engineNo: string
  colorCode: string
  onColorCodeChange: (v: string) => void
  fromWhs: string
  onFromWhsChange: (v: string) => void
  toWhs: string
  refDocNo: string
  refDocDate: string
  freightAmount: number
  remarks1: string
  onRemarks1Change: (v: string) => void
  remarks2: string
  onRemarks2Change: (v: string) => void
  description: string
  onDescriptionChange: (v: string) => void
  onOpenPendingModal: () => void
  onOpenWhsModal: () => void
  lockReason?: string
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"
const BTN_FIND =
  "h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
const BTN_CLR =
  "h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 transition-colors"

const EQUIP_CHIPS = ["ยางอะไหล่ + แม่แรง", "คู่มือ + กุญแจสำรอง", "อุปกรณ์ครบตามมาตรฐาน"]

export function Icm260HeaderCard(p: Icm260HeaderCardProps) {
  const fromWhsName = p.warehouses.find((w) => w.code === p.fromWhs)?.name || ""
  const toWhsName = p.warehouses.find((w) => w.code === p.toWhs)?.name || ""
  const fromWhsDisplay = p.fromWhs ? (fromWhsName ? `${p.fromWhs} — ${fromWhsName}` : p.fromWhs) : ""
  const toWhsDisplay = p.toWhs ? (toWhsName ? `${p.toWhs} — ${toWhsName}` : p.toWhs) : ""

  return (
    <div className="rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs shrink-0">
      <div className="pb-1 border-b flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารโอนรับสินค้าระหว่างสาขา
        </span>
        {p.lockReason && p.mode === "VIEW" && (
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            {p.lockReason}
          </span>
        )}
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · เอกสาร · งวด · เลขที่ · วันที่ * */}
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
          <span className={LBL}>รหัสเอกสาร</span>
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
          <span className={LBL}>เลขที่</span>
          <Input
            disabled
            value={p.mode === "CREATE" ? p.docNoDisplay : formatDocNo(p.docNoDisplay)}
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
              inputClassName={cn(
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.docDate && ERROR_INPUT_CLS
              )}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: เลขคัสซี * [ค้นหา][ล้าง] · เลขเครื่อง · สีรถ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-6 flex items-center gap-2 min-w-0">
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
                p.onOpenPendingModal()
              }
            }}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-mono font-semibold bg-white dark:bg-slate-800",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.frameNo && ERROR_INPUT_CLS
            )}
          />
          {!p.isReadOnly && (
            <>
              <button type="button" onClick={p.onOpenPendingModal} className={BTN_FIND}>
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button type="button" onClick={p.onClearFrame} className={BTN_CLR}>
                ล้าง
              </button>
            </>
          )}
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขเครื่อง</span>
          <Input
            disabled
            value={p.engineNo}
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono", HEADER_LOCKED_CLS, p.errorFields.engineNo && ERROR_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            สีรถ <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.colorCode}
            onChange={(e) => p.onColorCodeChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.colorCode && ERROR_INPUT_CLS)}
          >
            <option value="">-- เลือกสี --</option>
            {p.colors.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 3: คลังต้นทางที่โอนมา * · คลังปลายทาง · เลขที่ใบอ้างอิง · วันที่อ้างอิง · ค่าขนส่ง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            คลังต้นทาง <span className="text-rose-500">*</span>
          </span>
          <Input
            disabled
            value={fromWhsDisplay}
            className={cn("h-7 flex-1 min-w-0 text-xs", HEADER_LOCKED_CLS, p.errorFields.fromWhs && ERROR_INPUT_CLS)}
          />
          {!p.isReadOnly && (
            <button type="button" onClick={p.onOpenWhsModal} className={BTN_FIND}>
              <Search className="w-3 h-3" />
              ค้นหา
            </button>
          )}
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>คลังปลายทาง</span>
          <Input
            disabled
            value={toWhsDisplay}
            className={cn("h-7 flex-1 min-w-0 text-xs", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>ใบโอนอ้างอิง</span>
          <Input
            disabled
            value={p.refDocNo ? formatDocNo(p.refDocNo) : ""}
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono text-center", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-1 flex items-center gap-1 min-w-0">
          <span className={LBL}>วันที่</span>
          <Input
            disabled
            value={p.refDocDate}
            className={cn("h-7 flex-1 min-w-0 px-1 text-xs font-mono text-center", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>ค่าขนส่ง</span>
          <AS400AmountInput
            disabled
            decimals={2}
            value={p.freightAmount}
            className={cn("h-7 flex-1 min-w-0 text-xs", HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {/* แถวที่ 4: อุปกรณ์ติดรถยนต์ 1-2 · คำอธิบายรายการ */}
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
          <span className={LBL}>หมายเหตุ</span>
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
          <span className="text-[11px] text-muted-foreground">ตัวเลือกด่วน:</span>
          {EQUIP_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => p.onRemarks1Change(chip)}
              className="px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-emerald-50 hover:border-emerald-300 text-[11px] text-slate-700 dark:text-slate-300 transition-colors"
            >
              + {chip}
            </button>
          ))}
        </div>
      )}

      {p.formError && (
        <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.formError}</span>
        </div>
      )}
    </div>
  )
}
