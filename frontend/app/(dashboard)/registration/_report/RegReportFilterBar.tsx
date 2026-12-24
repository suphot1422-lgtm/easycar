"use client"

import React from "react"
import { Search } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import { RegFilterState, RegReportConfig, RegReportOptions } from "./types"

interface Props {
  config: RegReportConfig
  options: RegReportOptions
  state: RegFilterState
  invalidFields?: Set<string>
  onChange: (patch: Partial<RegFilterState>) => void
}

const INPUT_CLS =
  "h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
const ERR_CLS = "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
const LBL_CLS = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0"

export function RegReportFilterBar({
  config,
  options,
  state,
  invalidFields,
  onChange,
}: Props) {
  const filteredBranches =
    !config.useCompany || state.companyCode === "ALL"
      ? options.branches.filter((b) => !b.company_code || b.company_code === "99")
      : options.branches.filter((b) => !b.company_code || b.company_code === state.companyCode)

  const hasErr = (k: string) => Boolean(invalidFields?.has(k))

  return (
    <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {config.useCompany !== false ? (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>บริษัท:</label>
            <select
              value={state.companyCode}
              onChange={(e) => onChange({ companyCode: e.target.value, branchCode: "ALL" })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name || c.code}
                </option>
              ))}
            </select>
          </div>
        ) : config.companyLockedNote ? (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>บริษัท:</label>
            <span className="h-7 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center whitespace-nowrap">
              {config.companyLockedNote}
            </span>
          </div>
        ) : null}

        {config.useBranch !== false && (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>สาขา:</label>
            <select
              value={state.branchCode}
              onChange={(e) => onChange({ branchCode: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name || b.code}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.useDateRange && (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>{config.dateRangeLabel || "ช่วงวันที่"}:</label>
            <div className="w-28">
              <AS400DatePicker
                value={state.dateFrom}
                onChange={(val) => onChange({ dateFrom: val })}
                placeholder="วว/ดด/ปป"
                className={cn("h-7 text-xs", hasErr("dateFrom") && ERR_CLS)}
              />
            </div>
            <span className="text-slate-400">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={state.dateTo}
                onChange={(val) => onChange({ dateTo: val })}
                placeholder="วว/ดด/ปป"
                className={cn("h-7 text-xs", hasErr("dateTo") && ERR_CLS)}
              />
            </div>
          </div>
        )}

        {config.useAsOfDate && (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>{config.asOfDateLabel || "ณ วันที่"}:</label>
            <div className="w-28">
              <AS400DatePicker
                value={state.asOfDate}
                onChange={(val) => onChange({ asOfDate: val })}
                placeholder="วว/ดด/ปป"
                className={cn("h-7 text-xs", hasErr("asOfDate") && ERR_CLS)}
              />
            </div>
          </div>
        )}

        {config.useRegType && (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>ประเภทค่าทะเบียน:</label>
            <select
              value={state.regType}
              onChange={(e) => onChange({ regType: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="1">1 — บริษัทจ่าย</option>
              <option value="2">2 — ลูกค้าจ่าย</option>
            </select>
          </div>
        )}

        {config.modes && config.modes.length > 0 && (
          <div className="flex items-center gap-2">
            <label className={LBL_CLS}>{config.modeLabel || "รูปแบบ"}:</label>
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

        <div className="flex items-center gap-2 ml-auto">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={state.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder="ค้นหาเลขตัวถัง ลูกค้า เอกสาร..."
              className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
