"use client"

import React from "react"
import { AlertCircle, Calendar, Search, X } from "lucide-react"
import {
  Arq110Filters,
  Arq110Metadata,
  Arq110Tab,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  toDmyFromIso,
  toIsoFromDmy,
} from "./types"

interface Props {
  activeTab: Arq110Tab | null
  metadata: Arq110Metadata
  filters: Arq110Filters
  onChange: (patch: Partial<Arq110Filters>) => void
  onSearch: () => void
  onOpenCustomerModal: () => void
  onOpenFrameModal: () => void
  onOpenDocModal: () => void
  onShowAllDates: () => void
  onResetCurrentMonth: () => void
  formError: string | null
  errorField: string | null
}

export function Arq110CriteriaBar({
  activeTab,
  metadata,
  filters,
  onChange,
  onSearch,
  onOpenCustomerModal,
  onOpenFrameModal,
  onOpenDocModal,
  onShowAllDates,
  onResetCurrentMonth,
  formError,
  errorField,
}: Props) {
  const branchesForCompany = metadata.branches.filter(
    (b) => !b.company_code || b.company_code === filters.companyCode || filters.companyCode === "ALL"
  )

  const handleEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault()
      onSearch()
    }
  }

  const labelCls = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
  const inputBaseCls =
    "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
  const selectCls = `${inputBaseCls} flex-1 min-w-0`
  const btnSearchCls =
    "h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
  const btnClearCls =
    "h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 transition-colors"

  const isDateCleared = !filters.dateFrom && !filters.dateTo

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 shrink-0 shadow-xs space-y-1.5">
      {/* Row 1 (Inline): บริษัท · สาขา · แผนก · ประเภท */}
      <div className="grid grid-cols-12 gap-2 items-center">
        <div className="col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>บริษัท</span>
          <select
            value={filters.companyCode}
            onChange={(e) => onChange({ companyCode: e.target.value, branchCode: "ALL" })}
            className={selectCls}
          >
            {metadata.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
            <option value="ALL">ทุกบริษัท</option>
          </select>
        </div>

        <div className="col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>สาขา</span>
          <select
            value={filters.branchCode}
            onChange={(e) => onChange({ branchCode: e.target.value })}
            className={selectCls}
          >
            <option value="ALL">ทุกสาขา</option>
            {branchesForCompany.map((b) => (
              <option key={`${b.company_code || ""}-${b.code}`} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>แผนก</span>
          <select
            value={filters.deptCode}
            onChange={(e) => onChange({ deptCode: e.target.value })}
            className={selectCls}
          >
            <option value="ALL">ทุกแผนก</option>
            {metadata.departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>ประเภท</span>
          <select
            value={filters.docCode}
            onChange={(e) => onChange({ docCode: e.target.value })}
            className={selectCls}
          >
            <option value="ALL">ทุกประเภทเอกสาร</option>
            {metadata.doc_codes
              .filter((dc) => {
                if (activeTab !== "F6") return true
                const abb = (dc.abb || "").trim().toUpperCase()
                return abb !== "PDC" && abb !== "CHQ" && !["175", "135", "155"].includes(dc.code.trim())
              })
              .map((dc) => (
                <option key={dc.code} value={dc.code}>
                  {dc.code} — {dc.name}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Row 2 (Inline): ลูกหนี้ · เลขตัวถัง · เลขที่เอกสาร */}
      <div className="grid grid-cols-12 gap-2 items-center">
        <div className="col-span-5 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>ลูกหนี้</span>
          <input
            type="text"
            value={filters.customerCode}
            onChange={(e) => onChange({ customerCode: e.target.value, customerName: "" })}
            onKeyDown={handleEnter}
            className={`${inputBaseCls} w-24 font-mono shrink-0 ${errorField === "customerCode" ? ERROR_INPUT_CLS : ""}`}
          />
          <input
            type="text"
            value={filters.customerName}
            readOnly
            tabIndex={-1}
            className={`h-7 flex-1 min-w-0 rounded border px-2 text-xs truncate ${HEADER_LOCKED_CLS}`}
          />
          <button type="button" onClick={onOpenCustomerModal} className={btnSearchCls}>
            <Search className="w-3 h-3" />
            ค้นหา
          </button>
          <button
            type="button"
            onClick={() => onChange({ customerCode: "", customerName: "" })}
            className={btnClearCls}
          >
            ล้าง
          </button>
        </div>

        <div className="col-span-4 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>เลขตัวถัง</span>
          <input
            type="text"
            value={filters.frameNo}
            onChange={(e) => onChange({ frameNo: e.target.value })}
            onKeyDown={handleEnter}
            className={`${inputBaseCls} flex-1 min-w-0 font-mono`}
          />
          <button type="button" onClick={onOpenFrameModal} className={btnSearchCls}>
            <Search className="w-3 h-3" />
            ค้นหา
          </button>
          <button type="button" onClick={() => onChange({ frameNo: "" })} className={btnClearCls}>
            ล้าง
          </button>
        </div>

        <div className="col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>เลขที่เอกสาร</span>
          <input
            type="text"
            value={filters.docNo}
            onChange={(e) => onChange({ docNo: e.target.value })}
            onKeyDown={handleEnter}
            className={`${inputBaseCls} flex-1 min-w-0 font-mono`}
          />
          <button type="button" onClick={onOpenDocModal} className={btnSearchCls}>
            <Search className="w-3 h-3" />
            ค้นหา
          </button>
          <button type="button" onClick={() => onChange({ docNo: "" })} className={btnClearCls}>
            ล้าง
          </button>
        </div>
      </div>

      {/* Row 3 (Inline): ช่วงวันที่ · อายุหนี้ · งวด (วัน) · สถานะ */}
      <div className="grid grid-cols-12 gap-2 items-center">
        <div className="col-span-5 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>ช่วงวันที่</span>
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={filters.dateFrom}
              onChange={(e) => onChange({ dateFrom: e.target.value })}
              onKeyDown={handleEnter}
              className={`${inputBaseCls} w-full pr-6 font-mono`}
            />
            <input
              type="date"
              value={toIsoFromDmy(filters.dateFrom)}
              onChange={(e) => onChange({ dateFrom: toDmyFromIso(e.target.value) })}
              className="absolute right-0 top-0 h-7 w-6 opacity-0 cursor-pointer"
              tabIndex={-1}
            />
            <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1.5 top-1.5" />
          </div>
          <span className="text-[11px] text-slate-500 shrink-0">ถึง</span>
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={filters.dateTo}
              onChange={(e) => onChange({ dateTo: e.target.value })}
              onKeyDown={handleEnter}
              className={`${inputBaseCls} w-full pr-6 font-mono`}
            />
            <input
              type="date"
              value={toIsoFromDmy(filters.dateTo)}
              onChange={(e) => onChange({ dateTo: toDmyFromIso(e.target.value) })}
              className="absolute right-0 top-0 h-7 w-6 opacity-0 cursor-pointer"
              tabIndex={-1}
            />
            <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1.5 top-1.5" />
          </div>
          <button
            type="button"
            onClick={isDateCleared ? onResetCurrentMonth : onShowAllDates}
            className={`h-7 px-2 rounded text-[11px] font-semibold shrink-0 border transition-colors ${
              isDateCleared
                ? "bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100"
                : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {isDateCleared ? "เดือนปัจจุบัน" : "ทุกช่วงวันที่"}
          </button>
        </div>

        <div className="col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>วันถึงกำหนด</span>
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={filters.asOfDate}
              onChange={(e) => onChange({ asOfDate: e.target.value })}
              onKeyDown={handleEnter}
              className={`${inputBaseCls} w-full pr-6 font-mono`}
            />
            <input
              type="date"
              value={toIsoFromDmy(filters.asOfDate)}
              onChange={(e) => onChange({ asOfDate: toDmyFromIso(e.target.value) })}
              className="absolute right-0 top-0 h-7 w-6 opacity-0 cursor-pointer"
              tabIndex={-1}
            />
            <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1.5 top-1.5" />
          </div>
        </div>

        <div className="col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>งวด (วัน)</span>
          <input
            type="number"
            min={1}
            max={365}
            value={filters.periodDays}
            onChange={(e) => onChange({ periodDays: Math.max(1, parseInt(e.target.value || "30", 10) || 30) })}
            onKeyDown={handleEnter}
            className={`${inputBaseCls} w-16 text-right font-mono`}
          />
        </div>

        <div className="col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={labelCls}>สถานะ</span>
          {activeTab === "F2" ? (
            <select
              value={filters.coStatus}
              onChange={(e) => onChange({ coStatus: e.target.value })}
              className={selectCls}
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="OUTSTANDING">ค้างส่งเท่านั้น</option>
              <option value="COMPLETED">ส่งครบแล้ว</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          ) : activeTab === "F11" ? (
            <select
              value={filters.chequeStatus}
              onChange={(e) => onChange({ chequeStatus: e.target.value })}
              className={selectCls}
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="O">เช็คในมือ</option>
              <option value="E">เช็คเข้าบัญชี</option>
              <option value="P">เช็คล่วงหน้า</option>
              <option value="U">รอเรียกเก็บ</option>
              <option value="R">เช็คคืน</option>
            </select>
          ) : (
            <select
              value={filters.arStatus}
              onChange={(e) => onChange({ arStatus: e.target.value })}
              className={selectCls}
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="OUTSTANDING">มียอดค้างชำระ</option>
              <option value="PAID">ชำระครบแล้ว</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          )}
        </div>
      </div>

      {formError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
          <button type="button" onClick={() => onChange({})} className="text-rose-500 hover:text-rose-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
