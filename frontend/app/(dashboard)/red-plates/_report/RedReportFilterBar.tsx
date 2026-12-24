"use client"

import React, { useCallback } from "react"
import { RotateCcw, Search } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import { RedFilterState, RedReportConfig, RedReportOptions } from "./types"

interface Props {
  config: RedReportConfig
  options: RedReportOptions
  state: RedFilterState
  hasActiveFilters: boolean
  invalidFields?: Set<string>
  onOpenPlateLookup?: (target: "from" | "to") => void
  onChange: (patch: Partial<RedFilterState>) => void
  onReset: () => void
}

const INPUT_CLS =
  "h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-400"
const LBL_CLS = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const INVALID_CLS = "border-rose-500 dark:border-rose-500 ring-1 ring-rose-300 dark:ring-rose-700 bg-rose-50/70 dark:bg-rose-950/40"

export function RedReportFilterBar({
  config,
  options,
  state,
  hasActiveFilters,
  invalidFields,
  onOpenPlateLookup,
  onChange,
  onReset,
}: Props) {
  // M-11: When companyCode === 'ALL', show all branches (never hardcode company === '99')
  const filteredBranches =
    !config.useCompany || state.companyCode === "ALL"
      ? options.branches
      : options.branches.filter((b) => !b.company_code || b.company_code === state.companyCode)

  const multiCompanyBranches =
    (!config.useCompany || state.companyCode === "ALL") &&
    new Set(filteredBranches.map((b) => b.company_code).filter(Boolean)).size > 1

  // M-9 (Rule #67): Live search for all BIKRM1 red plates (RPR320C)
  const fetchPlateOptions = useCallback(
    async (query: string): Promise<AS400LiveSearchOption<Record<string, string>>[]> => {
      const qs = new URLSearchParams()
      if (state.companyCode && state.companyCode !== "ALL") qs.set("company_code", state.companyCode)
      if (state.branchCode && state.branchCode !== "ALL") qs.set("branch_code", state.branchCode)
      if (query.trim()) qs.set("search", query.trim())
      qs.set("limit", "30")
      const res = await fetch(`/api/v1/red-plates/reports/lookup-plates?${qs.toString()}`)
      if (!res.ok) return []
      const data = await res.json()
      return (Array.isArray(data.items) ? data.items : []).map((it: Record<string, string>) => ({
        key: `${it.company_code}-${it.branch_code}-${it.plate_no_full}-${it.province_code}`,
        code: it.plate_no_full,
        label: `${it.province_name} (${it.status_label})`,
        sublabel: `สาขา ${it.branch_code}`,
        raw: it,
      }))
    },
    [state.companyCode, state.branchCode]
  )

  // M-9 (Rule #67): Live search for Bank filter (RPR370C)
  const fetchBankOptions = useCallback(
    async (query: string): Promise<AS400LiveSearchOption<Record<string, string>>[]> => {
      const q = query.trim().toLowerCase()
      const localHits = (options.banks || []).filter(
        (b) =>
          !q ||
          b.code.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q) ||
          (b.abb || "").toLowerCase().includes(q)
      )
      if (localHits.length > 0 || (options.banks && options.banks.length > 0)) {
        return localHits.slice(0, 30).map((b) => ({
          key: b.code,
          code: b.code,
          label: b.name || b.code,
          sublabel: b.abb || undefined,
          raw: { code: b.code, name: b.name },
        }))
      }
      const res = await fetch(`/api/v1/red-plates/lookup/banks?search=${encodeURIComponent(query)}`)
      if (!res.ok) return []
      const data = await res.json()
      return (Array.isArray(data.items) ? data.items : []).map((b: Record<string, string>) => ({
        key: b.code,
        code: b.code,
        label: b.name || b.code,
        sublabel: b.abb || undefined,
        raw: b,
      }))
    },
    [options.banks]
  )

  const selectedBankName =
    state.bankCode && state.bankCode !== "ALL"
      ? options.banks.find((b) => b.code === state.bankCode)?.name || ""
      : ""

  const hasSecondaryRow = Boolean(
    config.usePlateRange ||
      config.useSortOption ||
      config.useShowAddress ||
      config.useLang ||
      (config.modes && config.modes.length > 0) ||
      config.useStatusFilter ||
      config.useBankFilter
  )

  return (
    <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 space-y-2">
      {/* Row 1: Main Query Layer — Inline Horizontal h-7 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {config.useCompany !== false && (
          <div className="flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>บริษัท</label>
            <select
              value={state.companyCode}
              onChange={(e) => onChange({ companyCode: e.target.value, branchCode: "ALL" })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.useBranch !== false && (
          <div className="flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>สาขา</label>
            <select
              value={state.branchCode}
              onChange={(e) => onChange({ branchCode: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {multiCompanyBranches && b.company_code
                    ? `${b.company_code}/${b.code} — ${b.name}`
                    : `${b.code} — ${b.name}`}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.useDateRange && (
          <div className="flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>{config.dateRangeLabel || "ช่วงวันที่"}</label>
            <div className="w-28">
              <AS400DatePicker
                value={state.dateFrom}
                onChange={(val) => onChange({ dateFrom: val })}
                placeholder="วว/ดด/ปป"
                className="h-7 text-xs"
                inputClassName={invalidFields?.has("dateFrom") ? INVALID_CLS : undefined}
              />
            </div>
            <span className="text-slate-400 text-[11px]">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={state.dateTo}
                onChange={(val) => onChange({ dateTo: val })}
                placeholder="วว/ดด/ปป"
                className="h-7 text-xs"
                inputClassName={invalidFields?.has("dateTo") ? INVALID_CLS : undefined}
              />
            </div>
          </div>
        )}

        {config.useAsOfDate && (
          <div className="flex items-center gap-2 min-w-0">
            <label className={LBL_CLS}>{config.asOfDateLabel || "ณ วันที่"}</label>
            <div className="w-28">
              <AS400DatePicker
                value={state.asOfDate}
                onChange={(val) => onChange({ asOfDate: val })}
                placeholder="วว/ดด/ปป"
                className="h-7 text-xs"
                inputClassName={invalidFields?.has("asOfDate") ? INVALID_CLS : undefined}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 ml-auto min-w-[220px] flex-1 max-w-xs">
          <div className="relative w-full">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={state.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder="ค้นหาป้ายแดง, เลขตัวถัง, ลูกค้า, เอกสาร..."
              className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
          {!hasSecondaryRow && hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Classification / Option Layer */}
      {hasSecondaryRow && (
        <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          {config.usePlateRange && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>ช่วงป้ายแดง</label>
              <AS400LiveSearchInput
                value={state.plateFrom}
                onChange={(val) => onChange({ plateFrom: val.toUpperCase() })}
                onSelect={(opt) => onChange({ plateFrom: opt.code })}
                onOpenLookup={onOpenPlateLookup ? () => onOpenPlateLookup("from") : undefined}
                fetchOptions={fetchPlateOptions}
                placeholder="ก-0001"
                maxLength={8}
                uppercase
                minChars={1}
                minDropdownWidth={260}
                wrapperClassName="w-28"
                inputClassName="h-7 text-xs font-mono"
              />
              <span className="text-slate-400 text-[11px]">ถึง</span>
              <AS400LiveSearchInput
                value={state.plateTo}
                onChange={(val) => onChange({ plateTo: val.toUpperCase() })}
                onSelect={(opt) => onChange({ plateTo: opt.code })}
                onOpenLookup={onOpenPlateLookup ? () => onOpenPlateLookup("to") : undefined}
                fetchOptions={fetchPlateOptions}
                placeholder="ก-9999"
                maxLength={8}
                uppercase
                minChars={1}
                minDropdownWidth={260}
                wrapperClassName="w-28"
                inputClassName="h-7 text-xs font-mono"
              />
            </div>
          )}

          {config.useSortOption && config.sortOptions && config.sortOptions.length > 0 && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>{config.sortOptionLabel || "เรียงตาม"}</label>
              <select
                value={state.option}
                disabled={Boolean(config.useShowAddress && state.showAddress === "Y")}
                title={
                  config.useShowAddress && state.showAddress === "Y"
                    ? "โหมดแสดงที่อยู่จะเรียงตามเลขที่ป้ายแดงอัตโนมัติ"
                    : undefined
                }
                onChange={(e) => onChange({ option: e.target.value })}
                className={INPUT_CLS}
              >
                {config.sortOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {config.useShowAddress && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>{config.showAddressLabel || "แสดงที่อยู่"}</label>
              <select
                value={state.showAddress}
                onChange={(e) => onChange({ showAddress: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="N">ไม่แสดง</option>
                <option value="Y">แสดงที่อยู่</option>
              </select>
            </div>
          )}

          {config.useLang && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>ภาษา</label>
              <select
                value={state.lang}
                onChange={(e) => onChange({ lang: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="1">1 — ไทย</option>
                <option value="2">2 — อังกฤษ</option>
                <option value="3">3 — ไทย + อังกฤษ</option>
              </select>
            </div>
          )}

          {config.modes && config.modes.length > 0 && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>{config.modeLabel || "รูปแบบรายงาน"}</label>
              <select
                value={state.selectMode}
                onChange={(e) => onChange({ selectMode: e.target.value })}
                className={INPUT_CLS}
              >
                {config.modes.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {config.useStatusFilter && config.statusFilterOptions && config.statusFilterOptions.length > 0 && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>{config.statusFilterLabel || "สถานะ"}</label>
              <select
                value={state.statusFilter}
                onChange={(e) => onChange({ statusFilter: e.target.value })}
                className={INPUT_CLS}
              >
                {config.statusFilterOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {config.useBankFilter && (
            <div className="flex items-center gap-2 min-w-0">
              <label className={LBL_CLS}>ธนาคาร</label>
              <AS400LiveSearchInput
                value={state.bankCode === "ALL" ? "" : state.bankCode}
                displayValue={
                  state.bankCode && state.bankCode !== "ALL"
                    ? selectedBankName
                      ? `${state.bankCode} — ${selectedBankName}`
                      : state.bankCode
                    : ""
                }
                onChange={(val) => onChange({ bankCode: val.trim() ? val.trim().toUpperCase() : "ALL" })}
                onSelect={(opt) => onChange({ bankCode: opt.code })}
                fetchOptions={fetchBankOptions}
                placeholder="ทุกธนาคาร (พิมพ์รหัส/ชื่อ)"
                maxLength={10}
                uppercase
                minChars={1}
                minDropdownWidth={260}
                wrapperClassName="w-48"
                inputClassName="h-7 text-xs"
              />
              {state.bankCode && state.bankCode !== "ALL" && (
                <button
                  type="button"
                  onClick={() => onChange({ bankCode: "ALL" })}
                  className="h-7 px-1.5 rounded border border-slate-200 text-[11px] text-slate-500 hover:bg-slate-50"
                >
                  ล้าง
                </button>
              )}
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="ml-auto h-7 px-2.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              ล้างตัวกรองทั้งหมด
            </button>
          )}
        </div>
      )}
    </div>
  )
}
