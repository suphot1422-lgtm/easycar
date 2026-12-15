"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, RotateCcw, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  GLQ_MODE_CONFIG,
  GLQ_MODES,
  GLQMode,
  GlqBranchOption,
  GlqCompanyOption,
} from "./types"
import { formatYearThaiLabel, normalizeYear2 } from "./glq110Utils"

interface Glq110CriteriaBarProps {
  mode: GLQMode
  onModeChange: (m: GLQMode) => void
  companies: GlqCompanyOption[]
  branches: GlqBranchOption[]
  years: string[]
  companyCode: string
  onCompanyChange: (c: string) => void
  branchCode: string
  onBranchChange: (b: string) => void
  year: string
  onYearChange: (y: string) => void
  period: number
  onPeriodChange: (p: number) => void
  accountCode: string
  onAccountCodeChange: (a: string) => void
  prefixCode: string
  onPrefixCodeChange: (p: string) => void
  docCode: string
  onDocCodeChange: (d: string) => void
  docNo: string
  onDocNoChange: (n: string) => void
  searchInput: string
  onSearchChange: (s: string) => void
  onOpenAccountLookup: () => void
  onOpenPrefixLookup: () => void
  onOpenDocCodeLookup: () => void
  onResetFilters: () => void
  formError: string | null
  onDismissError: () => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
const F4_BTN =
  "bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-2 text-xs shrink-0"

export function Glq110CriteriaBar({
  mode,
  onModeChange,
  companies,
  branches,
  years,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  year,
  onYearChange,
  period,
  onPeriodChange,
  accountCode,
  onAccountCodeChange,
  prefixCode,
  onPrefixCodeChange,
  docCode,
  onDocCodeChange,
  docNo,
  onDocNoChange,
  searchInput,
  onSearchChange,
  onOpenAccountLookup,
  onOpenPrefixLookup,
  onOpenDocCodeLookup,
  onResetFilters,
  formError,
  onDismissError,
}: Glq110CriteriaBarProps) {
  const yearOptions = years.length > 0 ? years : [normalizeYear2(year)]

  return (
    <div className="shrink-0 bg-card border-b border-border px-4 py-2 space-y-2 text-xs">
      {/* 5-Mode F-Key Bar (F1-F5) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
        {GLQ_MODES.map((fKey) => {
          const cfg = GLQ_MODE_CONFIG[fKey]
          const isActive = mode === fKey
          return (
            <button
              key={fKey}
              type="button"
              onClick={() => onModeChange(fKey)}
              className={cn(
                "h-7 px-2.5 rounded border text-left flex items-center gap-1.5 transition-colors cursor-pointer min-w-0",
                isActive
                  ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-400/50 font-semibold"
                  : "bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-border text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              )}
            >
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 leading-none",
                  isActive
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                )}
              >
                {fKey}
              </span>
              <span className="text-[11px] font-semibold truncate">
                {cfg.thaiTitle}
              </span>
            </button>
          )
        })}
      </div>

      {/* Row 1: บริษัท, สาขา, ปีบัญชี, งวดบัญชี */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className={LBL}>บริษัท</label>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className={SEL}
          >
            {companies.length > 0 ? (
              companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.thai_name || c.name || c.code}
                </option>
              ))
            ) : (
              <option value={companyCode}>{companyCode}</option>
            )}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>สาขา</label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className={SEL}
          >
            <option value="ALL">ทั้งหมด</option>
            {branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.thai_name || b.name || b.code}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>ปีบัญชี</label>
          <select
            value={normalizeYear2(year)}
            onChange={(e) => onYearChange(e.target.value)}
            className={cn(SEL, "min-w-[88px] font-semibold")}
          >
            {yearOptions.map((y) => {
              const y2 = normalizeYear2(y)
              return (
                <option key={y2} value={y2}>
                  {formatYearThaiLabel(y2)}
                </option>
              )
            })}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className={LBL}>งวดบัญชี</label>
          <select
            value={period}
            onChange={(e) => onPeriodChange(Number(e.target.value))}
            className={cn(
              SEL,
              "font-semibold border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
            )}
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                งวดที่ {String(m).padStart(2, "0")}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 2: รหัสบัญชี (F4), รหัสหน่วยงาน (F4), รหัสเอกสาร (F4), เลขที่เอกสาร, ค้นหา */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>รหัสบัญชี</label>
          <div className="flex flex-1 min-w-0 items-center gap-1">
            <Input
              value={accountCode}
              maxLength={12}
              onKeyDown={(e) => {
                if (e.key === "F4") {
                  e.preventDefault()
                  e.stopPropagation()
                  onOpenAccountLookup()
                }
              }}
              onChange={(e) => onAccountCodeChange(e.target.value.toUpperCase())}
              className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-background border-slate-300 dark:border-border"
            />
            <Button
              type="button"
              size="sm"
              onClick={onOpenAccountLookup}
              className={F4_BTN}
              title="ค้นหารหัสบัญชี (F4)"
            >
              <Search className="w-3 h-3" />
            </Button>
          </div>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>รหัสหน่วยงาน</label>
          <div className="flex flex-1 min-w-0 items-center gap-1">
            <Input
              value={prefixCode}
              maxLength={8}
              onKeyDown={(e) => {
                if (e.key === "F4") {
                  e.preventDefault()
                  e.stopPropagation()
                  onOpenPrefixLookup()
                }
              }}
              onChange={(e) => onPrefixCodeChange(e.target.value.toUpperCase())}
              className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-background border-slate-300 dark:border-border"
            />
            <Button
              type="button"
              size="sm"
              onClick={onOpenPrefixLookup}
              className={F4_BTN}
              title="ค้นหารหัสหน่วยงาน (F4)"
            >
              <Search className="w-3 h-3" />
            </Button>
          </div>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>รหัสเอกสาร</label>
          <div className="flex flex-1 min-w-0 items-center gap-1">
            <Input
              value={docCode}
              maxLength={3}
              onKeyDown={(e) => {
                if (e.key === "F4") {
                  e.preventDefault()
                  e.stopPropagation()
                  onOpenDocCodeLookup()
                }
              }}
              onChange={(e) => onDocCodeChange(e.target.value.toUpperCase())}
              className="h-7 flex-1 min-w-0 text-xs font-mono uppercase bg-white dark:bg-background border-slate-300 dark:border-border"
            />
            <Button
              type="button"
              size="sm"
              onClick={onOpenDocCodeLookup}
              className={F4_BTN}
              title="ค้นหารหัสเอกสาร (F4)"
            >
              <Search className="w-3 h-3" />
            </Button>
          </div>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>เลขที่เอกสาร</label>
          <Input
            value={docNo}
            maxLength={10}
            onChange={(e) => onDocNoChange(e.target.value)}
            className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-background border-slate-300 dark:border-border"
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>ค้นหา</label>
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหารหัส ชื่อบัญชี หรือคำอธิบาย..."
              className="h-7 w-full pl-7 text-xs bg-white dark:bg-background border-slate-300 dark:border-border"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onResetFilters}
            className="h-7 px-2 text-xs shrink-0 gap-1"
            title="ล้างเงื่อนไขการค้นหา"
          >
            <RotateCcw className="w-3 h-3" />
            ล้าง
          </Button>
        </div>
      </div>

      {/* Inline Soft-Red Alert Banner */}
      {formError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">{formError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-rose-600 hover:text-rose-800 shrink-0 cursor-pointer"
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
