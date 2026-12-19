"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  AlertCircle,
  BookOpen,
  FileDown,
  Lock,
} from "lucide-react"
import { cn, formatDocNo } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import {
  fetchGlCustomerLiveOptions,
  fetchGlDocCodeLiveOptions,
  fetchGlVendorLiveOptions,
} from "../_shared/glLiveSearchFetchers"
import { CompanyOption, ERROR_INPUT_CLASS } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import {
  getCounterpartyMode,
  Glm210BranchOption,
  Glm210HeaderForm,
} from "./types"

interface Glm210HeaderCardProps {
  header: Glm210HeaderForm
  onChange: (patch: Partial<Glm210HeaderForm>) => void
  companies: CompanyOption[]
  branches: Glm210BranchOption[]
  years: string[]
  lockDateDmy: string
  isReadOnly: boolean
  loadingTemplate: boolean
  formError: string | null
  errorField: string | null
  onClearError: (field?: string) => void
  onOpenDocLookup: () => void
  onOpenCounterpartyLookup: (mode: "customer" | "vendor") => void
  onLoadTemplate: () => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
const LOCKED_PK =
  "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
const F4_BTN =
  "bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-2 text-xs shrink-0"

export function Glm210HeaderCard({
  header,
  onChange,
  companies,
  branches,
  years,
  lockDateDmy,
  isReadOnly,
  loadingTemplate,
  formError,
  errorField,
  onClearError,
  onOpenDocLookup,
  onOpenCounterpartyLookup,
  onLoadTemplate,
}: Glm210HeaderCardProps) {
  const isLockedKey = header.is_edit || isReadOnly
  const cpMode = getCounterpartyMode(header.doc_code)

  const readOnlyReason =
    header.status === "I"
      ? "เอกสารถูกยกเลิกแล้ว"
      : header.is_locked_by_date
        ? `วันที่เอกสารน้อยกว่าหรือเท่ากับวันที่ล็อก (${lockDateDmy})`
        : !header.in_daily_file
          ? "เอกสารถูกปิดรายการรายวันแล้ว"
          : ""

  return (
    <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 space-y-2 text-xs">
      {/* Header Title Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-border/50">
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold text-slate-900 dark:text-slate-100">
            1. ข้อมูลหัวเอกสารใบสำคัญ
          </span>
          <span
            className={cn(
              "px-2 py-0.5 rounded text-[10px] font-bold border",
              isReadOnly
                ? "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                : header.is_edit
                  ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
            )}
          >
            {isReadOnly
              ? "ดูข้อมูลอย่างเดียว"
              : header.is_edit
                ? "แก้ไขเอกสาร"
                : "เพิ่มเอกสารใหม่"}
          </span>
          {header.is_edit && <GlStatusBadge status={header.status} />}
          {isReadOnly && readOnlyReason && (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
              <Lock className="w-3 h-3 shrink-0" />
              {readOnlyReason}
            </span>
          )}
        </div>

        {!isReadOnly && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loadingTemplate || !header.doc_code.trim()}
            onClick={onLoadTemplate}
            className="h-7 px-2.5 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 gap-1"
          >
            <FileDown className="w-3.5 h-3.5" />
            {loadingTemplate ? "กำลังโหลด..." : "โหลดแบบฟอร์ม (F9)"}
          </Button>
        )}
      </div>

      {/* Inline Horizontal Grid (h-7 everywhere) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        {/* Row 1: บริษัท, สาขา, ปี, งวด, ชุด, ยอดคุมชุด */}
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>บริษัท *</label>
          {isLockedKey ? (
            <Input
              disabled
              value={`${header.company_code} — ${header.company_name || header.company_code}`}
              className={LOCKED_PK}
            />
          ) : (
            <select
              value={header.company_code}
              onChange={(e) => {
                const cmp = companies.find((c) => c.code === e.target.value)
                onChange({
                  company_code: e.target.value,
                  company_name: cmp?.name || e.target.value,
                })
                onClearError("company_code")
              }}
              className={cn(SEL, errorField === "company_code" && ERROR_INPUT_CLASS)}
            >
              {companies.length > 0 ? (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              ) : (
                <option value={header.company_code}>{header.company_code}</option>
              )}
            </select>
          )}
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>สาขา *</label>
          {isLockedKey ? (
            <Input
              disabled
              value={`${header.branch_code} — ${header.branch_name || header.branch_code}`}
              className={LOCKED_PK}
            />
          ) : (
            <select
              value={header.branch_code}
              onChange={(e) => {
                const brn = branches.find((b) => b.code === e.target.value)
                onChange({
                  branch_code: e.target.value,
                  branch_name: brn?.name || brn?.thai_name || e.target.value,
                })
                onClearError("branch_code")
              }}
              className={cn(SEL, errorField === "branch_code" && ERROR_INPUT_CLASS)}
            >
              {(branches.length > 0
                ? branches
                : [{ code: header.branch_code || "00", name: "สำนักงานใหญ่" }]
              ).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name || b.thai_name || b.code}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="md:col-span-1 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>ปี *</label>
          {isLockedKey ? (
            <Input
              disabled
              value={String(header.year).padStart(2, "0")}
              className={cn(LOCKED_PK, "text-center")}
            />
          ) : (
            <select
              value={String(header.year).padStart(2, "0")}
              onChange={(e) => {
                onChange({ year: parseInt(e.target.value, 10) || header.year })
                onClearError("year")
              }}
              className={SEL}
            >
              {(years.length > 0
                ? years
                : [String(header.year).padStart(2, "0")]
              ).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>งวด *</label>
          {isLockedKey ? (
            <Input
              disabled
              value={`งวด ${String(header.period).padStart(2, "0")}`}
              className={cn(LOCKED_PK, "text-center")}
            />
          ) : (
            <select
              value={String(header.period)}
              onChange={(e) => {
                onChange({ period: parseInt(e.target.value, 10) || 1 })
                onClearError("period")
              }}
              className={SEL}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={String(m)}>
                  งวด {String(m).padStart(2, "0")}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="md:col-span-1 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>ชุด</label>
          <Input
            type="text"
            inputMode="numeric"
            disabled={isReadOnly}
            value={String(header.batch_no)}
            maxLength={6}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const n = parseInt(e.target.value.replace(/\D/g, ""), 10) || 0
              onChange({ batch_no: n })
            }}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right bg-white dark:bg-background border-slate-300 dark:border-border"
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>ยอดคุมชุด</label>
          <AS400AmountInput
            value={header.batch_amount}
            decimals={2}
            disabled={isReadOnly}
            onChange={(val) => onChange({ batch_amount: val })}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
          />
        </div>

        {/* Row 2: รหัสเอกสาร, เลขที่เอกสาร, วันที่เอกสาร, คู่ค้า */}
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>รหัสเอกสาร *</label>
          {isLockedKey ? (
            <Input
              disabled
              value={
                header.doc_name && header.doc_name !== header.doc_code
                  ? `${header.doc_code} — ${header.doc_name}`
                  : header.doc_code
              }
              className={LOCKED_PK}
            />
          ) : (
            <div className="flex flex-1 min-w-0 items-center gap-1">
              <AS400LiveSearchInput
                value={header.doc_code}
                maxLength={3}
                uppercase
                wrapperClassName="w-28 shrink-0"
                buttonStyle="button"
                buttonLabel="F4"
                buttonClassName={F4_BTN}
                buttonTitle="ค้นหารหัสเอกสาร (F4)"
                fetchOptions={fetchGlDocCodeLiveOptions}
                onOpenLookup={onOpenDocLookup}
                onChange={(next) => {
                  onChange({ doc_code: next, doc_name: "" })
                  onClearError("doc_code")
                }}
                onSelect={(opt) => {
                  const r = opt.raw
                  onChange({
                    doc_code: r.code.slice(0, 3).toUpperCase(),
                    doc_name: r.display_name || r.thai_name,
                  })
                  onClearError("doc_code")
                }}
                inputClassName={cn(
                  "h-7 w-full text-xs font-mono font-bold uppercase text-center bg-white dark:bg-background border-slate-300 dark:border-border",
                  errorField === "doc_code" && ERROR_INPUT_CLASS
                )}
              />
              <Input
                disabled
                value={header.doc_name || ""}
                className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
              />
            </div>
          )}
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>เลขที่เอกสาร</label>
          <Input
            disabled
            value={
              header.doc_no > 0
                ? formatDocNo(header.doc_no)
                : "สร้างอัตโนมัติ"
            }
            className={cn(
              isLockedKey
                ? LOCKED_PK
                : "h-7 flex-1 min-w-0 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-slate-50 dark:bg-slate-800/50",
              "text-center"
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <label className={LBL}>วันที่เอกสาร *</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              value={header.doc_date}
              disabled={isReadOnly}
              onChange={(d) => {
                onChange({ doc_date: d })
                onClearError("doc_date")
              }}
              inputClassName={cn(
                "h-7 text-xs",
                errorField === "doc_date" && ERROR_INPUT_CLASS
              )}
            />
          </div>
        </div>

        {cpMode !== "none" ? (
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>
              {cpMode === "customer" ? "คู่ค้า (ลูกหนี้)" : "คู่ค้า (เจ้าหนี้)"}
            </label>
            <div className="flex flex-1 min-w-0 items-center gap-1">
              <AS400LiveSearchInput
                value={header.ref_code}
                maxLength={cpMode === "customer" ? 7 : 5}
                disabled={isReadOnly}
                uppercase
                wrapperClassName={isReadOnly ? "w-24 shrink-0" : "w-36 shrink-0"}
                buttonStyle={isReadOnly ? "none" : "button"}
                buttonLabel="F4"
                buttonClassName={F4_BTN}
                buttonTitle="ค้นหาคู่ค้า (F4)"
                fetchOptions={
                  cpMode === "customer" ? fetchGlCustomerLiveOptions : fetchGlVendorLiveOptions
                }
                onOpenLookup={
                  isReadOnly ? undefined : () => onOpenCounterpartyLookup(cpMode)
                }
                onChange={(next) => {
                  onChange({ ref_code: next, ref_name: "" })
                  onClearError("ref_code")
                }}
                onSelect={(opt) => {
                  const r = opt.raw
                  onChange({
                    ref_code: r.code,
                    ref_name: r.display_name || r.thai_name,
                  })
                  onClearError("ref_code")
                }}
                inputClassName={cn(
                  "h-7 w-full text-xs font-mono uppercase bg-white dark:bg-background border-slate-300 dark:border-border",
                  errorField === "ref_code" && ERROR_INPUT_CLASS
                )}
              />
              <Input
                disabled
                value={header.ref_name || ""}
                className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
              />
            </div>
          </div>
        ) : (
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>หมายเหตุอ้างอิง</label>
            <Input
              value={header.ref_code}
              maxLength={7}
              disabled={isReadOnly}
              onChange={(e) =>
                onChange({ ref_code: e.target.value.toUpperCase() })
              }
              className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-background border-slate-300 dark:border-border"
            />
          </div>
        )}

        {/* Row 3: คำอธิบายรายการ */}
        <div className="md:col-span-12 flex items-center gap-2 min-w-0">
          <label className={LBL}>คำอธิบายรายการ</label>
          <Input
            value={header.narration}
            maxLength={60}
            disabled={isReadOnly}
            onChange={(e) => onChange({ narration: e.target.value })}
            className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-background border-slate-300 dark:border-border"
          />
        </div>
      </div>

      {/* Inline Soft-Red Alert Banner */}
      {formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
