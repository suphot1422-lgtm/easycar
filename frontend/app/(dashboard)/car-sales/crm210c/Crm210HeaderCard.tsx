"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AlertCircle, Search, X } from "lucide-react"
import { Crm210FormState, LookupOption } from "./types"

interface Crm210HeaderCardProps {
  form: Crm210FormState
  isEdit: boolean
  isReadOnly: boolean
  nextOrderNo: number
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  formError: string
  invalidField: string
  onChange: (patch: Partial<Crm210FormState>, clearField?: string) => void
  onOpenCustomerModal: () => void
  onOpenSalesmanModal: () => void
  onOpenBrokerModal: () => void
  onOpenCoBuyer1Modal: () => void
  onOpenCoBuyer2Modal: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Crm210HeaderCard({
  form,
  isEdit,
  isReadOnly,
  nextOrderNo,
  companies,
  branches,
  departments,
  formError,
  invalidField,
  onChange,
  onOpenCustomerModal,
  onOpenSalesmanModal,
  onOpenBrokerModal,
  onOpenCoBuyer1Modal,
  onOpenCoBuyer2Modal,
}: Crm210HeaderCardProps) {
  const displayOrderNo = isEdit
    ? String(form.order_no).padStart(6, "0")
    : nextOrderNo > 0
      ? String(nextOrderNo).padStart(6, "0")
      : "รันอัตโนมัติ"

  return (
    <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 space-y-2 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารและลูกค้า
        </h2>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          เลขที่ใบขอซื้อ: <strong className="text-emerald-700 dark:text-emerald-400">{displayOrderNo}</strong>
        </span>
      </div>

      {/* Row 1: บริษัท · สาขา · แผนก · วันที่เอกสาร */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs">
        <div className="md:col-span-3 flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            บริษัท
          </label>
          <select
            disabled={isEdit || isReadOnly}
            value={form.company_code}
            onChange={(e) => onChange({ company_code: e.target.value })}
            className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:opacity-60"
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            สาขา
          </label>
          <select
            disabled={isEdit || isReadOnly}
            value={form.branch_code}
            onChange={(e) =>
              onChange({
                branch_code: e.target.value,
                warehouse: e.target.value === "00" ? "W00" : `W${e.target.value}`,
              })
            }
            className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:opacity-60"
          >
            {branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            แผนก *
          </label>
          <select
            disabled={isReadOnly}
            value={form.department_code}
            onChange={(e) => onChange({ department_code: e.target.value }, "department_code")}
            className={`h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:opacity-60 ${
              invalidField === "department_code" ? ERR_CLS : ""
            }`}
          >
            {departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            วันที่ *
          </label>
          <div className={`flex-1 ${invalidField === "order_date" ? ERR_CLS : ""}`}>
            <AS400DatePicker
              value={form.order_date}
              onChange={(v) => onChange({ order_date: v }, "order_date")}
              disabled={isReadOnly}
              className="h-7 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Row 2: ประเภทลูกค้า · ลูกค้า · พนักงานขาย */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs">
        <div className="md:col-span-3 flex items-center gap-2">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            ประเภทลูกค้า
          </label>
          <select
            disabled={isReadOnly}
            value={form.customer_type}
            onChange={(e) =>
              onChange({
                customer_type: e.target.value as "1" | "2",
                customer_code: "",
                customer_name: "",
                customer_address1: "",
                customer_address2: "",
                customer_phone: "",
                customer_tax_id: "",
              })
            }
            className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:opacity-60"
          >
            <option value="1">1 — บุคคลธรรมดา</option>
            <option value="2">2 — บริษัท / นิติบุคคล</option>
          </select>
        </div>

        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            ลูกค้า *
          </label>
          <div className="relative flex-1 min-w-0">
            <Input
              readOnly
              value={
                form.customer_code
                  ? `${form.customer_code}${form.customer_name ? ` - ${form.customer_name}` : ""}`
                  : ""
              }
              placeholder="กดค้นหาลูกค้า..."
              className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                !isReadOnly ? (form.customer_code ? "pr-12" : "pr-7") : ""
              } ${invalidField === "customer_code" ? ERR_CLS : ""}`}
            />
            {!isReadOnly && (
              <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {form.customer_code && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        {
                          customer_code: "",
                          customer_name: "",
                          customer_address1: "",
                          customer_address2: "",
                          customer_phone: "",
                          customer_tax_id: "",
                        },
                        "customer_code"
                      )
                    }
                    title="ล้างค่า"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCustomerModal}
                  title="ค้นหาลูกค้า"
                  className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            พนักงานขาย
          </label>
          <div className="relative flex-1 min-w-0">
            <Input
              readOnly
              value={
                form.salesman_code
                  ? `${form.salesman_code}${form.salesman_name ? ` - ${form.salesman_name}` : ""}`
                  : ""
              }
              placeholder="กดค้นหาพนักงานขาย..."
              className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                !isReadOnly ? (form.salesman_code ? "pr-12" : "pr-7") : ""
              }`}
            />
            {!isReadOnly && (
              <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {!!form.salesman_code && (
                  <button
                    type="button"
                    onClick={() => onChange({ salesman_code: 0, salesman_name: "" })}
                    title="ล้างค่า"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenSalesmanModal}
                  title="ค้นหาพนักงานขาย"
                  className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: ผู้แนะนำ · ผู้กู้ร่วม 1 · ผู้กู้ร่วม 2 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            ผู้แนะนำ
          </label>
          <div className="relative flex-1 min-w-0">
            <Input
              readOnly
              value={
                form.broker_code
                  ? `${form.broker_code}${form.broker_name ? ` - ${form.broker_name}` : ""}`
                  : ""
              }
              placeholder="เลือกผู้แนะนำ / นายหน้า (ถ้ามี)"
              className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                !isReadOnly ? (form.broker_code ? "pr-12" : "pr-7") : ""
              }`}
            />
            {!isReadOnly && (
              <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {form.broker_code && (
                  <button
                    type="button"
                    onClick={() => onChange({ broker_code: "", broker_name: "" })}
                    title="ล้างค่า"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenBrokerModal}
                  title="ค้นหาผู้แนะนำ / นายหน้า"
                  className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            ผู้กู้ร่วม 1
          </label>
          <div className="relative flex-1 min-w-0">
            <Input
              readOnly
              value={form.co_buyer_1}
              placeholder="เลือกผู้กู้ร่วม 1 (ถ้ามี)"
              className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                !isReadOnly ? (form.co_buyer_1 ? "pr-12" : "pr-7") : ""
              }`}
            />
            {!isReadOnly && (
              <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {form.co_buyer_1 && (
                  <button
                    type="button"
                    onClick={() => onChange({ co_buyer_1: "" })}
                    title="ล้างค่า"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCoBuyer1Modal}
                  title="ค้นหาผู้กู้ร่วม 1"
                  className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            ผู้กู้ร่วม 2
          </label>
          <div className="relative flex-1 min-w-0">
            <Input
              readOnly
              value={form.co_buyer_2}
              placeholder="เลือกผู้กู้ร่วม 2 (ถ้ามี)"
              className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                !isReadOnly ? (form.co_buyer_2 ? "pr-12" : "pr-7") : ""
              }`}
            />
            {!isReadOnly && (
              <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {form.co_buyer_2 && (
                  <button
                    type="button"
                    onClick={() => onChange({ co_buyer_2: "" })}
                    title="ล้างค่า"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCoBuyer2Modal}
                  title="ค้นหาผู้กู้ร่วม 2"
                  className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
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
