"use client"

import React from "react"
import { RefreshCw, Search } from "lucide-react"
import { CarReportConfig, CarReportOptions } from "./types"

export interface FilterState {
  companyCode: string
  branchCode: string
  departmentCode: string
  receiveType: string
  dateFrom: string
  dateTo: string
  asOfDate: string
  custFrom: string
  custTo: string
  productFrom: string
  productTo: string
  freebieFrom: string
  freebieTo: string
  chassisFrom: string
  chassisTo: string
  salesmanFrom: string
  salesmanTo: string
  engineNo: string
  yearCode: string
  orderFrom: string
  orderTo: string
  option: string
  select: string
  showRemark: boolean
  search: string
}

interface Props {
  config: CarReportConfig
  options: CarReportOptions
  state: FilterState
  loading: boolean
  onChange: (patch: Partial<FilterState>) => void
  onRefresh: () => void
}

const INPUT_CLS =
  "h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
const LBL_CLS = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap"

export function CarSalesReportFilterBar({
  config,
  options,
  state,
  loading,
  onChange,
  onRefresh,
}: Props) {
  const filteredBranches =
    state.companyCode === "ALL"
      ? options.branches
      : options.branches.filter((b) => !b.company_code || b.company_code === state.companyCode)

  return (
    <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex items-center gap-1">
          <label className={LBL_CLS}>บริษัท:</label>
          <select
            value={state.companyCode}
            onChange={(e) => onChange({ companyCode: e.target.value, branchCode: "ALL" })}
            className={INPUT_CLS}
          >
            <option value="ALL">ทุกบริษัท</option>
            {options.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <label className={LBL_CLS}>สาขา:</label>
          <select
            value={state.branchCode}
            onChange={(e) => onChange({ branchCode: e.target.value })}
            className={INPUT_CLS}
          >
            <option value="ALL">ทุกสาขา</option>
            {filteredBranches.map((b) => (
              <option key={`${b.company_code}-${b.code}`} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        {config.useDepartment && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>แผนก:</label>
            <select
              value={state.departmentCode}
              onChange={(e) => onChange({ departmentCode: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทุกแผนก</option>
              {options.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.useDateRange && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>{config.dateRangeLabel || "วันที่"}:</label>
            <input
              type="text"
              value={state.dateFrom}
              onChange={(e) => onChange({ dateFrom: e.target.value })}
              placeholder="วว/ดด/ปป"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.dateTo}
              onChange={(e) => onChange({ dateTo: e.target.value })}
              placeholder="วว/ดด/ปป"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
          </div>
        )}

        {config.useAsOfDate && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>{config.asOfDateLabel || "ณ วันที่"}:</label>
            <input
              type="text"
              value={state.asOfDate}
              onChange={(e) => onChange({ asOfDate: e.target.value })}
              placeholder="วว/ดด/ปป"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
          </div>
        )}

        {config.useReceiveType && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>ประเภทเงินรับ:</label>
            <select
              value={state.receiveType}
              onChange={(e) => onChange({ receiveType: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL">ทุกประเภท</option>
              {options.receive_types.map((rt) => (
                <option key={rt.code} value={rt.code}>
                  {rt.code} — {rt.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.options && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>{config.optionLabel || "ตัวเลือก"}:</label>
            <select
              value={state.option}
              onChange={(e) => onChange({ option: e.target.value })}
              className={INPUT_CLS}
            >
              {config.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {config.selects && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>{config.selectLabel || "รูปแบบ"}:</label>
            <select
              value={state.select}
              onChange={(e) => onChange({ select: e.target.value })}
              className={INPUT_CLS}
            >
              {config.selects.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Row 2: Range filters + Search + Refresh */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {config.useCustomerRange && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>รหัสลูกค้า:</label>
            <input
              type="text"
              value={state.custFrom}
              onChange={(e) => onChange({ custFrom: e.target.value })}
              placeholder="ตั้งแต่"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.custTo}
              onChange={(e) => onChange({ custTo: e.target.value })}
              placeholder="ถึง"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
          </div>
        )}

        {config.useProductRange && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>รหัสสินค้า:</label>
            <input
              type="text"
              value={state.productFrom}
              onChange={(e) => onChange({ productFrom: e.target.value })}
              placeholder="ตั้งแต่"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.productTo}
              onChange={(e) => onChange({ productTo: e.target.value })}
              placeholder="ถึง"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
          </div>
        )}

        {config.useFreebieRange && (!config.freebieRangeWhenSelect || state.select === config.freebieRangeWhenSelect) && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>รหัสของแถม:</label>
            <input
              type="text"
              value={state.freebieFrom}
              onChange={(e) => onChange({ freebieFrom: e.target.value })}
              placeholder="ตั้งแต่"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.freebieTo}
              onChange={(e) => onChange({ freebieTo: e.target.value })}
              placeholder="ถึง"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
          </div>
        )}

        {config.useChassisRange && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>เลขตัวถัง:</label>
            <input
              type="text"
              value={state.chassisFrom}
              onChange={(e) => onChange({ chassisFrom: e.target.value })}
              placeholder="ตั้งแต่"
              className={`${INPUT_CLS} w-28 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.chassisTo}
              onChange={(e) => onChange({ chassisTo: e.target.value })}
              placeholder="ถึง"
              className={`${INPUT_CLS} w-28 font-mono`}
            />
          </div>
        )}

        {config.useSalesmanRange && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>พนักงานขาย:</label>
            <input
              type="text"
              value={state.salesmanFrom}
              onChange={(e) => onChange({ salesmanFrom: e.target.value })}
              placeholder="ตั้งแต่"
              className={`${INPUT_CLS} w-20 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.salesmanTo}
              onChange={(e) => onChange({ salesmanTo: e.target.value })}
              placeholder="ถึง"
              className={`${INPUT_CLS} w-20 font-mono`}
            />
          </div>
        )}

        {config.useEngineNo && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>เลขเครื่องยนต์:</label>
            <input
              type="text"
              value={state.engineNo}
              onChange={(e) => onChange({ engineNo: e.target.value })}
              placeholder="ระบุเลขเครื่อง"
              className={`${INPUT_CLS} w-32 font-mono`}
            />
          </div>
        )}

        {config.useYearOrderRange && (
          <div className="flex items-center gap-1">
            <label className={LBL_CLS}>ปีใบจอง:</label>
            <input
              type="text"
              value={state.yearCode}
              onChange={(e) => onChange({ yearCode: e.target.value })}
              placeholder="เช่น 69"
              className={`${INPUT_CLS} w-16 font-mono`}
            />
            <label className={`${LBL_CLS} ml-1`}>เลขที่ใบจอง:</label>
            <input
              type="text"
              value={state.orderFrom}
              onChange={(e) => onChange({ orderFrom: e.target.value })}
              placeholder="ตั้งแต่"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
            <span className="text-slate-400">ถึง</span>
            <input
              type="text"
              value={state.orderTo}
              onChange={(e) => onChange({ orderTo: e.target.value })}
              placeholder="ถึง"
              className={`${INPUT_CLS} w-24 font-mono`}
            />
          </div>
        )}

        {config.useShowRemark && (
          <label className="flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={state.showRemark}
              onChange={(e) => onChange({ showRemark: e.target.checked })}
              className="rounded border-slate-300"
            />
            <span>แสดงหมายเหตุ</span>
          </label>
        )}

        <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={state.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder="ค้นหาเลขที่เอกสาร, ลูกค้า, ตัวถัง..."
              className={`${INPUT_CLS} w-full pl-7`}
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>ดึงข้อมูล (F5)</span>
          </button>
        </div>
      </div>
    </div>
  )
}
