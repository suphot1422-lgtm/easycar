"use client"

import React from "react"
import { AlertCircle, Info } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  BranchOption,
  COMMON_EQUIPMENT_CHIPS,
  CompanyOption,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  WarehouseOption,
} from "./types"

interface Icm270HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  companies: CompanyOption[]
  branches: BranchOption[]
  warehouses: WarehouseOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  glPeriod: string
  onGlPeriodChange: (v: string) => void
  docNoDisplay: string
  docDate: string
  onDocDateChange: (v: string) => void
  fromWarehouseLabel: string
  toWarehouse: string
  onToWarehouseChange: (v: string) => void
  refDocNo: string
  onRefDocNoChange: (v: string) => void
  refDocDate: string
  onRefDocDateChange: (v: string) => void
  equipment1: string
  onEquipment1Change: (v: string) => void
  equipment2: string
  onEquipment2Change: (v: string) => void
  description: string
  onDescriptionChange: (v: string) => void
  guardReason: string
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"

export function Icm270HeaderCard(p: Icm270HeaderCardProps) {
  const isCreate = p.mode === "CREATE"
  const isView = p.mode === "VIEW"
  const keyLocked = !isCreate
  const textLocked = isView
  const targetWarehouses = p.warehouses.filter((w) => w.code !== "GD1" && w.code !== "W99")

  return (
    <div className="shrink-0 rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs">
      <div className="pb-1 border-b flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารรับรถจากขนส่งลงโกดัง
        </span>
        {p.guardReason && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded px-2 py-0.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            {p.guardReason}
          </span>
        )}
      </div>

      {/* แถวที่ 1: บริษัท, สาขา, งวดบัญชี, เลขที่เอกสาร, วันที่รับเข้า */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className={LBL}>บริษัท *</span>
          <select
            disabled={keyLocked}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn(SEL, keyLocked && HEADER_LOCKED_CLS, p.errorFields.company && ERROR_INPUT_CLS)}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className={LBL}>สาขา *</span>
          <select
            disabled={keyLocked}
            value={p.branchCode}
            onChange={(e) => p.onBranchChange(e.target.value)}
            className={cn(SEL, keyLocked && HEADER_LOCKED_CLS, p.errorFields.branch && ERROR_INPUT_CLS)}
          >
            {p.branches.map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2">
          <span className={LBL}>งวดบัญชี *</span>
          <Input
            disabled={keyLocked}
            maxLength={5}
            value={p.glPeriod}
            onChange={(e) => p.onGlPeriodChange(e.target.value)}
            className={cn("h-7 text-xs font-mono text-center", keyLocked && HEADER_LOCKED_CLS, p.errorFields.glPeriod && ERROR_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2">
          <span className={LBL}>เลขที่เอกสาร</span>
          <Input
            disabled
            value={p.docNoDisplay}
            className={cn("h-7 text-xs font-mono text-center", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2">
          <span className={LBL}>วันที่รับเข้า *</span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={keyLocked}
              value={p.docDate}
              onChange={p.onDocDateChange}
              className="h-7 text-xs"
              inputClassName={cn(keyLocked && HEADER_LOCKED_CLS, p.errorFields.docDate && ERROR_INPUT_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: คลังต้นทาง, คลังปลายทาง, เลขที่อ้างอิง, วันที่อ้างอิง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className={LBL}>คลังต้นทาง</span>
          <Input disabled value={p.fromWarehouseLabel} className={cn("h-7 text-xs", HEADER_LOCKED_CLS)} />
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className={LBL}>คลังปลายทาง *</span>
          <select
            disabled={keyLocked}
            value={p.toWarehouse}
            onChange={(e) => p.onToWarehouseChange(e.target.value)}
            className={cn(SEL, keyLocked && HEADER_LOCKED_CLS)}
          >
            {targetWarehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className={LBL}>เลขที่อ้างอิง</span>
          <Input
            disabled={textLocked}
            maxLength={15}
            value={p.refDocNo}
            onChange={(e) => p.onRefDocNoChange(e.target.value)}
            className={cn("h-7 text-xs font-mono", textLocked && HEADER_LOCKED_CLS, p.errorFields.refDocNo && ERROR_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className={LBL}>วันที่อ้างอิง</span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={textLocked}
              value={p.refDocDate}
              onChange={p.onRefDocDateChange}
              className="h-7 text-xs"
              inputClassName={cn(textLocked && HEADER_LOCKED_CLS, p.errorFields.refDocDate && ERROR_INPUT_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 3: อุปกรณ์ติดรถ 1, อุปกรณ์ติดรถ 2, คำอธิบายรายการ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-4 flex items-center gap-2">
          <span className={LBL}>อุปกรณ์ติดรถ 1</span>
          <Input
            disabled={textLocked}
            maxLength={30}
            value={p.equipment1}
            onChange={(e) => p.onEquipment1Change(e.target.value)}
            className={cn("h-7 text-xs", textLocked && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <span className={LBL}>อุปกรณ์ติดรถ 2</span>
          <Input
            disabled={textLocked}
            maxLength={30}
            value={p.equipment2}
            onChange={(e) => p.onEquipment2Change(e.target.value)}
            className={cn("h-7 text-xs", textLocked && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <span className={LBL}>คำอธิบายรายการ *</span>
          <Input
            disabled={textLocked}
            maxLength={30}
            value={p.description}
            onChange={(e) => p.onDescriptionChange(e.target.value)}
            className={cn("h-7 text-xs", textLocked && HEADER_LOCKED_CLS, p.errorFields.description && ERROR_INPUT_CLS)}
          />
        </div>
      </div>

      {!textLocked && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-muted-foreground mr-1">ข้อความอุปกรณ์ที่ใช้บ่อย:</span>
          {COMMON_EQUIPMENT_CHIPS.map((chip) => (
            <button
              key={chip.eq1}
              type="button"
              onClick={() => {
                p.onEquipment1Change(chip.eq1)
                p.onEquipment2Change(chip.eq2)
              }}
              className="text-[11px] px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 hover:border-blue-300 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {chip.eq1} ({chip.eq2})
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
