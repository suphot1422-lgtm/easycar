"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  AS400LiveSearchInput,
  type AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import { RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  fetchGlAccountLiveOptions,
  fetchGlCustomerLiveOptions,
  fetchGlDocCodeLiveOptions,
  fetchGlPrefixLiveOptions,
  fetchGlVendorLiveOptions,
} from "../_shared/glLiveSearchFetchers"
import {
  GlReportConfig,
  GlReportFilterState,
  GlReportMeta,
  LANG_OPTIONS,
  PERIOD_OPTIONS,
} from "./types"

export type GlReportLookupTarget =
  | "account"
  | "from_account"
  | "to_account"
  | "prefix"
  | "doc_code"
  | "from_doc_code"
  | "to_doc_code"
  | "partner_cust"
  | "partner_vend"

interface GlReportFilterBarProps {
  config: GlReportConfig
  meta: GlReportMeta
  filter: GlReportFilterState
  loading: boolean
  onChange: (patch: Partial<GlReportFilterState>) => void
  onSearch: () => void
  onOpenLookup: (target: GlReportLookupTarget) => void
}

const SELECT_CLS =
  "h-7 px-2 text-xs rounded border border-input bg-background text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
const LABEL_CLS =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

function InlineField({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <label className={LABEL_CLS}>{label}</label>
      {children}
    </div>
  )
}

function LookupInput({
  value,
  onChange,
  onLookup,
  fetchOptions,
  onSelectValue,
  widthClass = "w-24",
  ariaLabel,
  stripDashes = false,
}: {
  value: string
  onChange: (v: string) => void
  onLookup: () => void
  fetchOptions: (q: string) => Promise<AS400LiveSearchOption<unknown>[]>
  onSelectValue: (opt: AS400LiveSearchOption<unknown>) => void
  widthClass?: string
  ariaLabel: string
  stripDashes?: boolean
}) {
  return (
    <AS400LiveSearchInput
      value={value}
      onChange={onChange}
      onSelect={onSelectValue}
      fetchOptions={fetchOptions}
      onOpenLookup={onLookup}
      ariaLabel={ariaLabel}
      uppercase
      stripDashes={stripDashes}
      buttonStyle="button"
      buttonTitle="ค้นหา (F4)"
      buttonClassName="h-7 w-7 p-0 justify-center bg-white dark:bg-background hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 border border-input"
      wrapperClassName="shrink-0"
      inputClassName={cn("h-7 px-2 text-xs font-mono uppercase", widthClass)}
    />
  )
}

export function GlReportFilterBar({
  config,
  meta,
  filter,
  loading,
  onChange,
  onSearch,
  onOpenLookup,
}: GlReportFilterBarProps) {
  const companies = meta.companies || []
  const branches = (meta.branches || []).filter(
    (b) => !b.company_code || !filter.company_code || b.company_code === filter.company_code
  )
  const departments = (meta.departments || []).filter(
    (d) =>
      (!d.company_code || !filter.company_code || d.company_code === filter.company_code) &&
      (!d.branch_code || !filter.branch_code || d.branch_code === filter.branch_code)
  )
  const years = meta.years.length > 0 ? meta.years : [filter.year || String(new Date().getFullYear()).slice(-2)]

  return (
    <div className="space-y-1.5">
      {/* Row 1: Primary Structural & Period Criteria */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {config.useCompany && (
          <InlineField label="บริษัท:">
            <select
              value={filter.company_code}
              onChange={(e) => onChange({ company_code: e.target.value, branch_code: "", prefix_code: "" })}
              className={cn(SELECT_CLS, "min-w-[170px] max-w-[240px]")}
            >
              {config.allowAllCompany && <option value="">ทั้งหมด</option>}
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.useBranch && (
          <InlineField label="สาขา:">
            <select
              value={filter.branch_code}
              onChange={(e) => onChange({ branch_code: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[130px] max-w-[200px]")}
            >
              <option value="">ทุกสาขา</option>
              {branches.map((b) => (
                <option key={`${b.company_code || ""}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.useCodeId && (
          <InlineField label="หมวดรหัส:">
            <Input
              value={filter.code_id}
              onChange={(e) => onChange({ code_id: e.target.value.toUpperCase() })}
              aria-label="หมวดรหัส"
              className="h-7 w-20 px-2 text-xs font-mono uppercase"
            />
          </InlineField>
        )}

        {config.useYear && (
          <InlineField label="ปีบัญชี:">
            <select
              value={filter.year}
              onChange={(e) => onChange({ year: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[84px] font-mono")}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  20{y.slice(-2)}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.usePeriod && (
          <InlineField label="งวดบัญชี:">
            <select
              value={filter.period}
              onChange={(e) => onChange({ period: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[145px]")}
            >
              {!config.defaultPeriod && <option value="">ทุกงวด</option>}
              {PERIOD_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.usePeriodRange && (
          <InlineField label="ช่วงงวด:">
            <div className="flex items-center gap-1">
              <select
                value={filter.from_period}
                onChange={(e) => onChange({ from_period: e.target.value })}
                className={cn(SELECT_CLS, "w-[115px]")}
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    งวด {p.value.padStart(2, "0")}
                  </option>
                ))}
              </select>
              <span className="text-slate-400">ถึง</span>
              <select
                value={filter.to_period}
                onChange={(e) => onChange({ to_period: e.target.value })}
                className={cn(SELECT_CLS, "w-[115px]")}
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    งวด {p.value.padStart(2, "0")}
                  </option>
                ))}
              </select>
            </div>
          </InlineField>
        )}

        {config.useDateRange && (
          <InlineField label="ช่วงวันที่:">
            <div className="flex items-center gap-1">
              <AS400DatePicker
                value={filter.date_from}
                onChange={(v) => onChange({ date_from: v })}
                inputClassName="h-7 text-xs w-[104px]"
              />
              <span className="text-slate-400">ถึง</span>
              <AS400DatePicker
                value={filter.date_to}
                onChange={(v) => onChange({ date_to: v })}
                inputClassName="h-7 text-xs w-[104px]"
              />
            </div>
          </InlineField>
        )}
      </div>

      {/* Row 2: Specific Ranges, Sub-Mode Selectors, Language & Search */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {config.usePrefix && (
          <InlineField label="หน่วยงาน:">
            <LookupInput
              value={filter.prefix_code}
              onChange={(v) => onChange({ prefix_code: v })}
              onLookup={() => onOpenLookup("prefix")}
              fetchOptions={(q) => fetchGlPrefixLiveOptions(filter.company_code, q)}
              onSelectValue={(opt) => onChange({ prefix_code: (opt.raw as { prefix_code: string }).prefix_code })}
              stripDashes
              widthClass="w-20"
              ariaLabel="รหัสหน่วยงาน"
            />
          </InlineField>
        )}

        {config.useDept && (
          <InlineField label="แผนก:">
            <select
              value={filter.dept_code}
              onChange={(e) => onChange({ dept_code: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[130px] max-w-[190px]")}
            >
              <option value="">ทุกแผนก</option>
              {departments.map((d, idx) => (
                <option key={`${d.code}-${idx}`} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.useMultiDept && (
          <InlineField label="รหัสแผนก (คั่นจุลภาค):">
            <Input
              value={filter.depts}
              onChange={(e) => onChange({ depts: e.target.value.toUpperCase() })}
              aria-label="รหัสแผนก"
              className="h-7 w-32 px-2 text-xs font-mono uppercase"
            />
          </InlineField>
        )}

        {config.useDeptRange && (
          <InlineField label="ช่วงแผนก:">
            <div className="flex items-center gap-1">
              <Input
                value={filter.from_dept}
                onChange={(e) => onChange({ from_dept: e.target.value.toUpperCase() })}
                aria-label="จากแผนก"
                className="h-7 w-16 px-2 text-xs font-mono uppercase"
              />
              <span className="text-slate-400">ถึง</span>
              <Input
                value={filter.to_dept}
                onChange={(e) => onChange({ to_dept: e.target.value.toUpperCase() })}
                aria-label="ถึงแผนก"
                className="h-7 w-16 px-2 text-xs font-mono uppercase"
              />
            </div>
          </InlineField>
        )}

        {config.useDocCode && (
          <InlineField label="รหัสเอกสาร:">
            <LookupInput
              value={filter.doc_code}
              onChange={(v) => onChange({ doc_code: v })}
              onLookup={() => onOpenLookup("doc_code")}
              fetchOptions={fetchGlDocCodeLiveOptions}
              onSelectValue={(opt) => onChange({ doc_code: opt.code })}
              widthClass="w-16"
              ariaLabel="รหัสเอกสาร"
            />
          </InlineField>
        )}

        {config.useDocCodeRange && (
          <InlineField label="ช่วงรหัสเอกสาร:">
            <div className="flex items-center gap-1">
              <LookupInput
                value={filter.from_doc_code}
                onChange={(v) => onChange({ from_doc_code: v })}
                onLookup={() => onOpenLookup("from_doc_code")}
                fetchOptions={fetchGlDocCodeLiveOptions}
                onSelectValue={(opt) => onChange({ from_doc_code: opt.code })}
                widthClass="w-16"
                ariaLabel="จากรหัสเอกสาร"
              />
              <span className="text-slate-400">ถึง</span>
              <LookupInput
                value={filter.to_doc_code}
                onChange={(v) => onChange({ to_doc_code: v })}
                onLookup={() => onOpenLookup("to_doc_code")}
                fetchOptions={fetchGlDocCodeLiveOptions}
                onSelectValue={(opt) => onChange({ to_doc_code: opt.code })}
                widthClass="w-16"
                ariaLabel="ถึงรหัสเอกสาร"
              />
            </div>
          </InlineField>
        )}

        {config.useAccount && (
          <InlineField label="รหัสบัญชี:">
            <LookupInput
              value={filter.account_code}
              onChange={(v) => onChange({ account_code: v })}
              onLookup={() => onOpenLookup("account")}
              fetchOptions={(q) => fetchGlAccountLiveOptions(filter.company_code, q, false)}
              onSelectValue={(opt) => onChange({ account_code: (opt.raw as { account_code: string }).account_code })}
              stripDashes
              widthClass="w-28"
              ariaLabel="รหัสบัญชี"
            />
          </InlineField>
        )}

        {config.useAccountRange && (
          <InlineField label="ช่วงรหัสบัญชี:">
            <div className="flex items-center gap-1">
              <LookupInput
                value={filter.from_account}
                onChange={(v) => onChange({ from_account: v })}
                onLookup={() => onOpenLookup("from_account")}
                fetchOptions={(q) => fetchGlAccountLiveOptions(filter.company_code, q, false)}
                onSelectValue={(opt) => onChange({ from_account: (opt.raw as { account_code: string }).account_code })}
                stripDashes
                widthClass="w-24"
                ariaLabel="จากรหัสบัญชี"
              />
              <span className="text-slate-400">ถึง</span>
              <LookupInput
                value={filter.to_account}
                onChange={(v) => onChange({ to_account: v })}
                onLookup={() => onOpenLookup("to_account")}
                fetchOptions={(q) => fetchGlAccountLiveOptions(filter.company_code, q, false)}
                onSelectValue={(opt) => onChange({ to_account: (opt.raw as { account_code: string }).account_code })}
                stripDashes
                widthClass="w-24"
                ariaLabel="ถึงรหัสบัญชี"
              />
            </div>
          </InlineField>
        )}

        {config.usePartner && (
          <InlineField label="รหัสลูกหนี้/เจ้าหนี้:">
            <div className="flex items-center gap-1">
              <AS400LiveSearchInput
                value={filter.partner_code}
                onChange={(v) => onChange({ partner_code: v })}
                onSelect={(opt) => onChange({ partner_code: opt.code })}
                fetchOptions={async (q) => {
                  const [custs, vends] = await Promise.all([
                    fetchGlCustomerLiveOptions(q, 10),
                    fetchGlVendorLiveOptions(q, 10),
                  ])
                  return [
                    ...custs.map((c) => ({ ...c, key: `C-${c.key}`, sublabel: "ลูกหนี้" })),
                    ...vends.map((v) => ({ ...v, key: `V-${v.key}`, sublabel: "เจ้าหนี้" })),
                  ]
                }}
                ariaLabel="รหัสลูกหนี้หรือเจ้าหนี้"
                uppercase
                buttonStyle="none"
                wrapperClassName="w-24 shrink-0"
                inputClassName="h-7 px-2 text-xs font-mono uppercase"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("partner_cust")}
                className="h-7 px-1.5 text-[11px]"
              >
                ลูกหนี้
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("partner_vend")}
                className="h-7 px-1.5 text-[11px]"
              >
                เจ้าหนี้
              </Button>
            </div>
          </InlineField>
        )}

        {config.options && config.options.length > 0 && (
          <InlineField label={`${config.optionLabel || "รูปแบบ"}:`}>
            <select
              value={filter.option}
              onChange={(e) => onChange({ option: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[140px]")}
            >
              {config.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.statModes && config.statModes.length > 0 && (
          <InlineField label={`${config.statModeLabel || "สถานะรายการ"}:`}>
            <select
              value={filter.stat_mode}
              onChange={(e) => onChange({ stat_mode: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[115px]")}
            >
              {config.statModes.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.sortModes && config.sortModes.length > 0 && (
          <InlineField label={`${config.sortModeLabel || "เรียงลำดับ"}:`}>
            <select
              value={filter.sort_mode}
              onChange={(e) => onChange({ sort_mode: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[130px]")}
            >
              {config.sortModes.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.selectModes && config.selectModes.length > 0 && (
          <InlineField label={`${config.selectModeLabel || "เงื่อนไข"}:`}>
            <select
              value={filter.select_mode}
              onChange={(e) => onChange({ select_mode: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[135px]")}
            >
              {config.selectModes.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.groupByOptions && config.groupByOptions.length > 0 && (
          <InlineField label={`${config.groupByLabel || "จัดกลุ่มตาม"}:`}>
            <select
              value={filter.group_by}
              onChange={(e) => onChange({ group_by: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[140px]")}
            >
              {config.groupByOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.sourceOptions && config.sourceOptions.length > 0 && (
          <InlineField label={`${config.sourceLabel || "ชุดข้อมูล"}:`}>
            <select
              value={filter.source}
              onChange={(e) => onChange({ source: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[165px]")}
            >
              {config.sourceOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.useLang && (
          <InlineField label="ภาษา:">
            <select
              value={filter.lang}
              onChange={(e) => onChange({ lang: e.target.value })}
              className={cn(SELECT_CLS, "min-w-[105px]")}
            >
              {LANG_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </InlineField>
        )}

        {config.useSearch !== false && (
          <div className="relative flex-1 min-w-[160px] max-w-[260px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={filter.search}
              onChange={(e) => onChange({ search: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  onSearch()
                }
              }}
              placeholder="ค้นหารายการ..."
              className="h-7 pl-8 text-xs bg-background"
            />
          </div>
        )}

        <Button
          type="button"
          size="sm"
          onClick={onSearch}
          disabled={loading}
          className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          แสดงรายงาน
        </Button>
      </div>
    </div>
  )
}
