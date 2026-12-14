"use client"

import React from "react"
import { RefreshCw, Search } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { RedFilterState, RedReportConfig, RedReportOptions } from "./types"

interface Props {
  config: RedReportConfig
  options: RedReportOptions
  state: RedFilterState
  loading: boolean
  onChange: (patch: Partial<RedFilterState>) => void
  onRefresh: () => void
}

const INPUT_CLS =
  "h-7 px-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
const LBL_CLS = "text-[11px] font-semibold text-slate-600 whitespace-nowrap"

export function RedReportFilterBar({
  config,
  options,
  state,
  loading,
  onChange,
  onRefresh,
}: Props) {
  const filteredBranches =
    !config.useCompany || state.companyCode === "ALL"
      ? options.branches.filter((b) => !b.company_code || b.company_code === "99")
      : options.branches.filter((b) => !b.company_code || b.company_code === state.companyCode)

  return (
    <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        {config.useCompany !== false && (
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>บริษัท:</label>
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
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>สาขา:</label>
            <select
              value={state.branchCode}
              onChange={(e) => onChange({ branchCode: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.useDateRange && (
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>{config.dateRangeLabel || "ช่วงวันที่"}:</label>
            <div className="w-28">
              <AS400DatePicker
                value={state.dateFrom}
                onChange={(val) => onChange({ dateFrom: val })}
                placeholder="DD/MM/YY"
                className="h-7 text-xs"
              />
            </div>
            <span className="text-slate-400">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={state.dateTo}
                onChange={(val) => onChange({ dateTo: val })}
                placeholder="DD/MM/YY"
                className="h-7 text-xs"
              />
            </div>
          </div>
        )}

        {config.useAsOfDate && (
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>{config.asOfDateLabel || "ณ วันที่"}:</label>
            <div className="w-28">
              <AS400DatePicker
                value={state.asOfDate}
                onChange={(val) => onChange({ asOfDate: val })}
                placeholder="DD/MM/YY"
                className="h-7 text-xs"
              />
            </div>
          </div>
        )}

        {config.usePlateRange && (
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>ช่วงเลขป้ายแดง:</label>
            <input
              type="text"
              value={state.plateFrom}
              onChange={(e) => onChange({ plateFrom: e.target.value.toUpperCase() })}
              placeholder="ก-0001"
              maxLength={8}
              className="h-7 w-20 px-2 rounded border border-slate-300 bg-white text-xs font-mono text-slate-800"
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.plateTo}
              onChange={(e) => onChange({ plateTo: e.target.value.toUpperCase() })}
              placeholder="ก-9999"
              maxLength={8}
              className="h-7 w-20 px-2 rounded border border-slate-300 bg-white text-xs font-mono text-slate-800"
            />
          </div>
        )}

        {config.useSortOption && config.sortOptions && config.sortOptions.length > 0 && (
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>{config.sortOptionLabel || "เรียงตาม"}:</label>
            <select
              value={state.option}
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
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>{config.showAddressLabel || "แสดงที่อยู่"}:</label>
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
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>ภาษา:</label>
            <select
              value={state.lang}
              onChange={(e) => onChange({ lang: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="1">ไทย</option>
              <option value="2">อังกฤษ</option>
            </select>
          </div>
        )}

        {config.modes && config.modes.length > 0 && (
          <div className="flex items-center gap-1.5">
            <label className={LBL_CLS}>{config.modeLabel || "รูปแบบรายงาน"}:</label>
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

        <div className="flex items-center gap-1.5 ml-auto">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={state.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder="ค้นหาป้ายแดง, เลขตัวถัง, ลูกค้า, เอกสาร..."
              className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs text-slate-700 inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </button>
        </div>
      </div>
    </div>
  )
}
