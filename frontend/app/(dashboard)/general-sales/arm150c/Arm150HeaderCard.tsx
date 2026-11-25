"use client"

import React from "react"
import { AlertCircle, Check, FileSearch, FileText, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  Arm150LookupKind,
  ERROR_INPUT_CLS,
  HEADER_LOCKED_CLS,
  LookupOption,
} from "./types"

interface Arm150HeaderCardProps {
  formMode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  docStatus: "A" | "I" | string
  printed: boolean
  lockReason: string
  formError: string
  errorFields: Set<string>
  clearFieldError: (field: string) => void

  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  warehouses: LookupOption[]

  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  accfa: string
  setAccfa: (v: string) => void
  glPeriod: string
  setGlPeriod: (v: string) => void
  docDate: string
  onDocDateChange: (v: string) => void
  dueDate: string
  docNo: string
  docGroup: string
  setDocGroup: (v: string) => void
  docAction: string
  setDocAction: (v: string) => void

  customerType: string
  setCustomerType: (v: string) => void
  customerCode: string
  onCustomerCodeChange: (v: string) => void
  customerName: string
  customerAddr1: string
  customerTaxId: string
  customerBranchLabel: string
  creditDays: number

  referCustomerCode: string
  onReferCustomerCodeChange: (v: string) => void
  referCustomerName: string

  salesmanCode: string
  onSalesmanCodeChange: (v: string) => void
  salesmanName: string

  departmentCode: string
  setDepartmentCode: (v: string) => void
  warehouseCode: string
  setWarehouseCode: (v: string) => void

  chassisNo: string
  onChassisNoChange: (v: string) => void
  engineNo: string
  modelName: string

  vatFlag: string
  setVatFlag: (v: string) => void
  vatRate: number
  setVatRate: (v: number) => void
  vatCalcType: string
  setVatCalcType: (v: string) => void
  originalInvoiceTotal: number
  setOriginalInvoiceTotal: (v: number) => void

  reason1: string
  setReason1: (v: string) => void
  reason2: string
  setReason2: (v: string) => void
  reason3: string
  setReason3: (v: string) => void

  onOpenLookup: (kind: Arm150LookupKind) => void
  onCustomerCodeBlur?: () => void
  onReferCustomerCodeBlur?: () => void
  onSalesmanCodeBlur?: () => void
  onChassisNoBlur?: () => void
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"
const BTN_FIND =
  "h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
const BTN_CLR =
  "h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 transition-colors"

export function Arm150HeaderCard(props: Arm150HeaderCardProps) {
  const {
    formMode, isReadOnly, docStatus, printed, lockReason, formError, errorFields, clearFieldError,
    companies, branches, departments, warehouses,
    companyCode, setCompanyCode, branchCode, setBranchCode, glPeriod, setGlPeriod,
    docDate, onDocDateChange, dueDate, docNo, docGroup, setDocGroup, docAction, setDocAction,
    customerCode, onCustomerCodeChange, onCustomerCodeBlur, customerName, creditDays,
    referCustomerCode, onReferCustomerCodeChange, onReferCustomerCodeBlur,
    salesmanCode, onSalesmanCodeChange, onSalesmanCodeBlur, salesmanName,
    departmentCode, setDepartmentCode, warehouseCode, setWarehouseCode,
    vatFlag, setVatFlag, setVatRate, vatCalcType, setVatCalcType,
    reason1, setReason1, reason2, setReason2, reason3, setReason3,
    onOpenLookup,
  } = props

  const [isEditingCustomer, setIsEditingCustomer] = React.useState(false)
  const [isEditingSalesman, setIsEditingSalesman] = React.useState(false)
  const keyLocked = formMode !== "CREATE" || isReadOnly

  const customerSingleDisplay = customerCode
    ? customerName && customerName !== "-"
      ? `${customerCode} - ${customerName}`
      : customerCode
    : ""
  const salesmanSingleDisplay = salesmanCode
    ? salesmanName && salesmanName !== "-"
      ? `${salesmanCode} - ${salesmanName}`
      : salesmanCode
    : ""

  const vatModeValue = vatFlag === "N" ? "N" : vatCalcType === "I" ? "I" : "Y"
  const handleVatModeChange = (mode: string) => {
    if (mode === "N") {
      setVatFlag("N")
      setVatRate(0)
      setVatCalcType("E")
    } else if (mode === "I") {
      setVatFlag("Y")
      setVatRate(7)
      setVatCalcType("I")
    } else {
      setVatFlag("Y")
      setVatRate(7)
      setVatCalcType("E")
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 shadow-xs space-y-1.5 text-xs shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-rose-600" />
          <div className="font-bold text-slate-800 dark:text-slate-100">
            1. ข้อมูลหัวเอกสารใบลดหนี้ / ใบเพิ่มหนี้
          </div>
          {formMode !== "CREATE" && (
            <Badge
              variant="outline"
              className={cn(
                "text-[10px] font-bold py-0",
                docStatus === "I"
                  ? "border-red-300 bg-red-50 text-red-700"
                  : "border-emerald-300 bg-emerald-50 text-emerald-700"
              )}
            >
              {docStatus === "I" ? "ยกเลิก" : "ปกติ"}
            </Badge>
          )}
          {printed && (
            <Badge variant="outline" className="text-[10px] font-bold py-0 border-amber-300 bg-amber-50 text-amber-700">
              พิมพ์แล้ว
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            กำหนดชำระ: <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{dueDate || docDate}</span>
            {creditDays > 0 ? ` (เครดิต ${creditDays} วัน)` : ""}
          </span>
        </div>
      </div>

      {/* แถวที่ 1 (Inline): บริษัท · สาขา · แผนก · งวด · เลขที่ · วันที่ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>บริษัท <span className="text-rose-500">*</span></span>
          <select
            value={companyCode}
            disabled={keyLocked}
            onChange={(e) => { clearFieldError("company_code"); setCompanyCode(e.target.value) }}
            className={cn(SEL, keyLocked && HEADER_LOCKED_CLS)}
          >
            {companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
          </select>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>สาขา <span className="text-rose-500">*</span></span>
          <select
            value={branchCode}
            disabled={keyLocked}
            onChange={(e) => { clearFieldError("branch_code"); setBranchCode(e.target.value) }}
            className={cn(SEL, keyLocked && HEADER_LOCKED_CLS)}
          >
            {branches.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>แผนก <span className="text-rose-500">*</span></span>
          <select
            value={departmentCode}
            disabled={isReadOnly}
            onChange={(e) => { clearFieldError("department_code"); setDepartmentCode(e.target.value) }}
            className={cn(SEL, isReadOnly && HEADER_LOCKED_CLS, errorFields.has("department_code") && ERROR_INPUT_CLS)}
          >
            {departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
          </select>
        </div>
        <div className="md:col-span-1 flex items-center gap-1 min-w-0">
          <span className={LBL}>งวด</span>
          <Input
            maxLength={5}
            value={glPeriod}
            disabled={isReadOnly}
            onChange={(e) => { clearFieldError("gl_period"); setGlPeriod(e.target.value) }}
            className={cn("h-7 flex-1 min-w-0 px-1 text-center text-xs font-mono font-bold", isReadOnly && HEADER_LOCKED_CLS, errorFields.has("gl_period") && ERROR_INPUT_CLS)}
          />
        </div>
        <div className="md:col-span-2 flex items-center gap-1 min-w-0">
          <span className={LBL}>เลขที่</span>
          <Input value={formMode === "CREATE" ? "(รันอัตโนมัติ)" : docNo} disabled className={cn("h-7 flex-1 min-w-0 text-center text-xs font-mono", HEADER_LOCKED_CLS)} />
          <Button type="button" variant="outline" size="sm" title="ดึงเอกสารเดิม" onClick={() => onOpenLookup("RETRIEVE_DOC")} className="h-7 px-1.5 shrink-0">
            <FileSearch className="w-3.5 h-3.5" />
          </Button>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>วันที่ <span className="text-rose-500">*</span></span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              value={docDate}
              disabled={isReadOnly}
              onChange={(val) => { clearFieldError("doc_date"); onDocDateChange(val) }}
              className="h-7 text-xs"
              inputClassName={cn(isReadOnly && HEADER_LOCKED_CLS, errorFields.has("doc_date") && ERROR_INPUT_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2 (Toggle Pills เหมือน apm150): ประเภทเอกสาร · ลักษณะการทำรายการ · อ้างอิงใบกำกับเดิม */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-1.5">
          <span className={LBL}>ประเภทเอกสาร <span className="text-rose-500">*</span></span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setDocGroup("15")}
              className={cn(
                "h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1 border transition-all",
                docGroup === "15"
                  ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50",
                isReadOnly && "opacity-75 cursor-not-allowed"
              )}
            >
              <span>15 — ใบลดหนี้</span>
              {docGroup === "15" && <Check className="w-3 h-3" />}
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setDocGroup("13")}
              className={cn(
                "h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1 border transition-all",
                docGroup === "13"
                  ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50",
                isReadOnly && "opacity-75 cursor-not-allowed"
              )}
            >
              <span>13 — ใบเพิ่มหนี้</span>
              {docGroup === "13" && <Check className="w-3 h-3" />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={LBL}>ลักษณะการทำรายการ <span className="text-rose-500">*</span></span>
          <div className="flex items-center gap-1">
            {[
              { code: "1", label: "1 — ปรับราคา" },
              { code: "3", label: "3 — รับคืนสินค้า/รถ" },
              { code: "4", label: "4 — ยกเลิกใบกำกับ" },
            ].map((act) => (
              <button
                key={act.code}
                type="button"
                disabled={isReadOnly}
                onClick={() => setDocAction(act.code)}
                className={cn(
                  "h-7 px-2.5 rounded text-xs font-semibold border transition-all",
                  docAction === act.code
                    ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50",
                  isReadOnly && "opacity-75 cursor-not-allowed"
                )}
              >
                {act.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {!isReadOnly && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenLookup("REF_INVOICE")}
              className="h-7 px-2.5 text-xs font-bold border-rose-300 text-rose-700 hover:bg-rose-50"
            >
              <Search className="w-3.5 h-3.5 mr-1" />
              อ้างอิงใบกำกับเดิม
            </Button>
          )}
        </div>
      </div>

      {/* แถวที่ 3 (Inline): ลูกค้า * [ค้นหา][ล้าง] · ลูกค้าอ้างอิง · พนักงานขาย [ค้นหา][ล้าง] */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>ลูกค้า <span className="text-rose-500">*</span></span>
          <Input
            maxLength={isEditingCustomer ? 10 : 100}
            disabled={isReadOnly}
            value={isEditingCustomer ? customerCode : customerSingleDisplay}
            title={customerSingleDisplay}
            onFocus={(e) => { setIsEditingCustomer(true); requestAnimationFrame(() => e.target.select()) }}
            onChange={(e) => { clearFieldError("customer_code"); onCustomerCodeChange(e.target.value) }}
            onBlur={() => { setIsEditingCustomer(false); onCustomerCodeBlur?.() }}
            className={cn("h-7 flex-1 min-w-0 text-xs font-medium bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && HEADER_LOCKED_CLS, errorFields.has("customer_code") && ERROR_INPUT_CLS)}
          />
          {!isReadOnly && (
            <>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onOpenLookup("CUSTOMER")} className={BTN_FIND}>
                <Search className="w-3 h-3" />ค้นหา
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onCustomerCodeChange("")} className={BTN_CLR}>ล้าง</button>
            </>
          )}
        </div>
        <div className="md:col-span-2 flex items-center gap-1 min-w-0">
          <span className={LBL}>ลูกค้าอ้างอิง</span>
          <Input
            value={referCustomerCode}
            disabled={isReadOnly}
            onChange={(e) => { clearFieldError("refer_customer_code"); onReferCustomerCodeChange(e.target.value) }}
            onBlur={() => onReferCustomerCodeBlur?.()}
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono", isReadOnly && HEADER_LOCKED_CLS, errorFields.has("refer_customer_code") && ERROR_INPUT_CLS)}
          />
          {!isReadOnly && (
            <button type="button" onClick={() => onOpenLookup("REFER_CUSTOMER")} className={BTN_CLR} title="ค้นหาลูกค้าอ้างอิง">
              <Search className="w-3 h-3" />
            </button>
          )}
        </div>
        <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>พนักงานขาย</span>
          <Input
            maxLength={isEditingSalesman ? 10 : 80}
            disabled={isReadOnly}
            value={isEditingSalesman ? salesmanCode : salesmanSingleDisplay}
            title={salesmanSingleDisplay}
            onFocus={(e) => { setIsEditingSalesman(true); requestAnimationFrame(() => e.target.select()) }}
            onChange={(e) => { clearFieldError("salesman_code"); onSalesmanCodeChange(e.target.value) }}
            onBlur={() => { setIsEditingSalesman(false); onSalesmanCodeBlur?.() }}
            className={cn("h-7 flex-1 min-w-0 text-xs font-medium bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && HEADER_LOCKED_CLS, errorFields.has("salesman_code") && ERROR_INPUT_CLS)}
          />
          {!isReadOnly && (
            <>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onOpenLookup("SALESMAN")} className={BTN_FIND}>
                <Search className="w-3 h-3" />ค้นหา
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onSalesmanCodeChange("")} className={BTN_CLR}>ล้าง</button>
            </>
          )}
        </div>
      </div>

      {/* แถวที่ 4 (Inline): คลังสินค้า · ภาษี · เหตุผล 1–3 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>คลังสินค้า <span className="text-rose-500">*</span></span>
          <select
            value={warehouseCode}
            disabled={isReadOnly}
            onChange={(e) => { clearFieldError("warehouse_code"); setWarehouseCode(e.target.value) }}
            className={cn(SEL, isReadOnly && HEADER_LOCKED_CLS, errorFields.has("warehouse_code") && ERROR_INPUT_CLS)}
          >
            {warehouses.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}</option>)}
          </select>
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>ภาษี</span>
          <select value={vatModeValue} disabled={isReadOnly} onChange={(e) => handleVatModeChange(e.target.value)} className={cn(SEL, isReadOnly && HEADER_LOCKED_CLS)}>
            <option value="Y">แยก VAT 7%</option>
            <option value="I">รวม VAT 7%</option>
            <option value="N">ไม่คิด VAT</option>
          </select>
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>เหตุผล 1</span>
          <Input value={reason1} maxLength={60} disabled={isReadOnly} onChange={(e) => setReason1(e.target.value)} className={cn("h-7 flex-1 min-w-0 text-xs", isReadOnly && HEADER_LOCKED_CLS)} />
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>เหตุผล 2</span>
          <Input value={reason2} maxLength={60} disabled={isReadOnly} onChange={(e) => setReason2(e.target.value)} className={cn("h-7 flex-1 min-w-0 text-xs", isReadOnly && HEADER_LOCKED_CLS)} />
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <span className={LBL}>เหตุผล 3</span>
          <Input value={reason3} maxLength={60} disabled={isReadOnly} onChange={(e) => setReason3(e.target.value)} className={cn("h-7 flex-1 min-w-0 text-xs", isReadOnly && HEADER_LOCKED_CLS)} />
        </div>
      </div>

      {lockReason && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-1 text-xs text-amber-800 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>สถานะการล็อกเอกสาร: {lockReason}</span>
        </div>
      )}
      {formError && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1 text-xs text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
