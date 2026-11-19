"use client"

import React from "react"
import { Building2, AlertCircle, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  CodeOptionItem,
  CodeLookupType,
  VatFlag,
  formatOrderNo6,
  getMonthYearFromDate,
} from "./types"

interface Arm110HeaderCardProps {
  isEditMode: boolean
  isReadOnly: boolean
  editingOrderNo: number | null
  nextOrderNoPreview: number | null
  isPrintedOrder: boolean
  companies: CodeOptionItem[]
  branches?: CodeOptionItem[]
  departments: CodeOptionItem[]
  warehouses?: CodeOptionItem[]
  formCompanyCode: string
  setFormCompanyCode: (v: string) => void
  formBranchCode: string
  setFormBranchCode: (v: string) => void
  branchNameDisplay: string
  formTxnMonth: string
  setFormTxnMonth: (v: string) => void
  formDepartmentCode: string
  onDepartmentChange: (v: string) => void
  accountTypeDisplay: string
  formDesignSampleNo: number
  setFormDesignSampleNo: (v: number) => void
  formDate: string
  setFormDate: (v: string) => void
  onRefreshNextDocNo: (cmp: string, brn: string, dateVal: string) => void
  formCustomerCode: string
  setFormCustomerCode: (v: string) => void
  formCustomerName: string
  formCustomerAddress1: string
  formCustomerAddress2: string
  onCustomerCodeBlur: () => void
  onOpenCustomerLookup: () => void
  onClearCustomer?: () => void
  formPaymentType: "S" | "C"
  setFormPaymentType: (v: "S" | "C") => void
  formCreditDays: number
  setFormCreditDays: (v: number) => void
  formSalesmanCode: string
  setFormSalesmanCode: (v: string) => void
  salesmanNameDisplay: string
  formFrameNo: string
  setFormFrameNo: (v: string) => void
  onFrameNoBlur: () => void
  onOpenFrameLookup: () => void
  formModelCode: string
  setFormModelCode: (v: string) => void
  formJobDescription: string
  setFormJobDescription: (v: string) => void
  formDeliveryMethod: string
  setFormDeliveryMethod: (v: string) => void
  formRouteCode: string
  setFormRouteCode: (v: string) => void
  routeNameDisplay: string
  formEtdDate: string
  setFormEtdDate: (v: string) => void
  formEtaDate: string
  setFormEtaDate: (v: string) => void
  formWarehouse: string
  setFormWarehouse: (v: string) => void
  warehouseNameDisplay: string
  formVatFlag: VatFlag
  setFormVatFlag: (v: VatFlag) => void
  formCurrencyCode: string
  setFormCurrencyCode: (v: string) => void
  formExchangeRate: number
  setFormExchangeRate: (v: number) => void
  currencyNameDisplay: string
  formProductLostPct: number
  setFormProductLostPct: (v: number) => void
  formRemark1: string
  setFormRemark1: (v: string) => void
  formRemark2: string
  setFormRemark2: (v: string) => void
  formRemark3: string
  setFormRemark3: (v: string) => void
  onOpenCodeLookup: (t: Exclude<CodeLookupType, null>) => void
  onCodeFieldBlur: (
    t: "BRANCH" | "SALESMAN" | "ROUTE" | "WAREHOUSE" | "CURRENCY",
    code: string
  ) => void
  formError: string | null
  errorFields: Set<string>
  clearFieldError: (k: string) => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

const LOCKED_CLS =
  "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium border-slate-200 dark:border-slate-700 cursor-not-allowed disabled:opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

const DATE_LOCKED_CLS =
  "[&_input]:bg-slate-50 dark:[&_input]:bg-slate-800/80 [&_input]:text-slate-900 dark:[&_input]:text-slate-100 [&_input]:font-medium [&_input]:opacity-100 [&_input]:[-webkit-text-fill-color:currentColor]"

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"
const BTN_FIND =
  "h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
const BTN_CLR =
  "h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 transition-colors"

export function Arm110HeaderCard(props: Arm110HeaderCardProps) {
  const {
    isEditMode,
    isReadOnly,
    editingOrderNo,
    nextOrderNoPreview,
    isPrintedOrder,
    companies,
    branches = [],
    departments,
    warehouses = [],
    formCompanyCode,
    setFormCompanyCode,
    formBranchCode,
    setFormBranchCode,
    branchNameDisplay,
    formTxnMonth,
    setFormTxnMonth,
    formDepartmentCode,
    onDepartmentChange,
    formDate,
    setFormDate,
    onRefreshNextDocNo,
    formCustomerCode,
    setFormCustomerCode,
    formCustomerName,
    formCustomerAddress1,
    formCustomerAddress2,
    onCustomerCodeBlur,
    onOpenCustomerLookup,
    onClearCustomer,
    formPaymentType,
    setFormPaymentType,
    formCreditDays,
    setFormCreditDays,
    formSalesmanCode,
    setFormSalesmanCode,
    salesmanNameDisplay,
    formFrameNo,
    setFormFrameNo,
    onFrameNoBlur,
    onOpenFrameLookup,
    formModelCode,
    setFormModelCode,
    formJobDescription,
    setFormJobDescription,
    formDeliveryMethod,
    setFormDeliveryMethod,
    formRouteCode,
    setFormRouteCode,
    routeNameDisplay,
    formEtdDate,
    setFormEtdDate,
    formEtaDate,
    setFormEtaDate,
    formWarehouse,
    setFormWarehouse,
    warehouseNameDisplay,
    formVatFlag,
    setFormVatFlag,
    formCurrencyCode,
    setFormCurrencyCode,
    formExchangeRate,
    setFormExchangeRate,
    currencyNameDisplay,
    formProductLostPct,
    setFormProductLostPct,
    formRemark1,
    setFormRemark1,
    formRemark2,
    setFormRemark2,
    formRemark3,
    setFormRemark3,
    onOpenCodeLookup,
    onCodeFieldBlur,
    formError,
    errorFields,
    clearFieldError,
  } = props

  const branchOptions =
    branches.length > 0
      ? branches
      : [{ code: formBranchCode || "00", name: branchNameDisplay || "สำนักงานใหญ่" }]
  const warehouseOptions =
    warehouses.length > 0
      ? warehouses
      : [{ code: formWarehouse || "CEN", name: warehouseNameDisplay || "ส่วนกลาง" }]

  return (
    <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-2.5 space-y-1.5 text-xs">
        <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
          <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งขาย</span>
          </div>
          <div className="flex items-center gap-2">
            {!isEditMode && nextOrderNoPreview && (
              <Badge
                variant="outline"
                className="text-[11px] font-mono text-emerald-700 border-emerald-300 bg-emerald-50/70"
              >
                เลขถัดไป: {formatOrderNo6(nextOrderNoPreview)}
              </Badge>
            )}
            {isEditMode && isPrintedOrder && (
              <Badge
                variant="outline"
                className="text-[11px] text-amber-800 border-amber-300 bg-amber-50/70"
              >
                พิมพ์เอกสารแล้ว
              </Badge>
            )}
            <Badge
              variant="outline"
              className="text-[11px] text-blue-700 border-blue-300 bg-blue-50/50"
            >
              ใบคำสั่งซื้อลูกค้า
            </Badge>
          </div>
        </div>

        {/* Row 1 (Inline): บริษัท · สาขา (ช่องเดียว) · แผนก · งวด · เลขที่ใบสั่งขาย · วันที่ */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>บริษัท</span>
            <select
              value={formCompanyCode}
              disabled={isEditMode || isReadOnly}
              onChange={(e) => setFormCompanyCode(e.target.value)}
              className={cn(SEL, (isEditMode || isReadOnly) && LOCKED_CLS)}
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>สาขา</span>
            <select
              value={formBranchCode}
              disabled={isEditMode || isReadOnly}
              onChange={(e) => {
                clearFieldError("branch_code")
                setFormBranchCode(e.target.value)
                onCodeFieldBlur("BRANCH", e.target.value)
              }}
              className={cn(
                SEL,
                (isEditMode || isReadOnly) && LOCKED_CLS,
                errorFields.has("branch_code") && ERR_CLS
              )}
            >
              {branchOptions.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>แผนก</span>
            <select
              value={formDepartmentCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("department_code")
                onDepartmentChange(e.target.value)
              }}
              className={cn(
                SEL,
                isReadOnly && LOCKED_CLS,
                errorFields.has("department_code") && ERR_CLS
              )}
            >
              {departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex items-center gap-1 min-w-0">
            <span className={LBL}>งวด</span>
            <Input
              maxLength={5}
              disabled={isEditMode || isReadOnly}
              value={formTxnMonth}
              onChange={(e) => {
                clearFieldError("txn_month")
                setFormTxnMonth(e.target.value)
              }}
              className={cn(
                "h-7 flex-1 min-w-0 px-1 text-xs font-mono font-bold text-center bg-white dark:bg-slate-800 disabled:opacity-100",
                (isEditMode || isReadOnly) && LOCKED_CLS,
                errorFields.has("txn_month") && ERR_CLS
              )}
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>เลขที่</span>
            <Input
              disabled
              value={isEditMode && editingOrderNo ? formatOrderNo6(editingOrderNo) : "(รันอัตโนมัติ)"}
              className={cn("h-7 flex-1 min-w-0 text-xs font-mono border-slate-300 disabled:opacity-100", LOCKED_CLS)}
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>วันที่</span>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={formDate}
                disabled={isReadOnly}
                onChange={(v) => {
                  clearFieldError("order_date")
                  clearFieldError("txn_month")
                  setFormDate(v)
                  if (/^\d{2}\/\d{2}\/\d{2}$/.test(v.trim())) {
                    setFormTxnMonth(getMonthYearFromDate(v))
                    if (!isEditMode) onRefreshNextDocNo(formCompanyCode, formBranchCode, v)
                  }
                }}
                className={cn(
                  "text-xs",
                  isReadOnly && DATE_LOCKED_CLS,
                  errorFields.has("order_date") &&
                    "[&_input]:!bg-rose-50 dark:[&_input]:!bg-rose-950/50 [&_input]:!border-rose-400 [&_input]:ring-1 [&_input]:ring-rose-300 [&_input]:text-rose-700"
                )}
              />
            </div>
          </div>
        </div>

        {/* Row 2 (Inline): ลูกค้า * [ค้นหา][ล้าง] · ที่อยู่ · การชำระเงิน · เครดิต (วัน) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>
              ลูกค้า <span className="text-rose-500">*</span>
            </span>
            <Input
              maxLength={8}
              disabled={isReadOnly}
              value={formCustomerCode}
              onChange={(e) => {
                clearFieldError("customer_code")
                setFormCustomerCode(e.target.value.toUpperCase())
              }}
              onBlur={onCustomerCodeBlur}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  onCustomerCodeBlur()
                } else if (e.key === "F2" || e.key === "F4") {
                  e.preventDefault()
                  onOpenCustomerLookup()
                }
              }}
              className={cn(
                "h-7 w-24 shrink-0 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("customer_code") && ERR_CLS
              )}
            />
            <Input
              disabled
              value={formCustomerName}
              className={cn("h-7 flex-1 min-w-0 text-xs disabled:opacity-100", LOCKED_CLS)}
            />
            {!isReadOnly && (
              <>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onOpenCustomerLookup} className={BTN_FIND}>
                  <Search className="w-3 h-3" />
                  ค้นหา
                </button>
                <button
                  type="button"
                  onClick={() => (onClearCustomer ? onClearCustomer() : setFormCustomerCode(""))}
                  className={BTN_CLR}
                >
                  ล้าง
                </button>
              </>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>ที่อยู่</span>
            <Input
              disabled
              value={`${formCustomerAddress1 || ""} ${formCustomerAddress2 || ""}`.trim() || "-"}
              title={`${formCustomerAddress1 || ""} ${formCustomerAddress2 || ""}`.trim()}
              className={cn("h-7 flex-1 min-w-0 text-xs disabled:opacity-100", LOCKED_CLS)}
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>ชำระเงิน</span>
            <select
              value={formPaymentType}
              disabled={isReadOnly}
              onChange={(e) => {
                const v = e.target.value as "S" | "C"
                clearFieldError("credit_days")
                setFormPaymentType(v)
                if (v === "S") setFormCreditDays(0)
                else if (formCreditDays <= 0) setFormCreditDays(30)
              }}
              className={cn(SEL, isReadOnly && LOCKED_CLS)}
            >
              <option value="S">เงินสด</option>
              <option value="C">เงินเชื่อ</option>
            </select>
          </div>

          <div className="md:col-span-1 flex items-center gap-1 min-w-0">
            <span className={LBL}>เครดิต</span>
            <Input
              type="number"
              min="0"
              max="365"
              disabled={isReadOnly || formPaymentType === "S"}
              value={formCreditDays}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                clearFieldError("credit_days")
                setFormCreditDays(Math.max(0, parseInt(e.target.value) || 0))
              }}
              className={cn(
                "h-7 flex-1 min-w-0 px-1.5 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                (isReadOnly || formPaymentType === "S") && LOCKED_CLS,
                errorFields.has("credit_days") && ERR_CLS
              )}
            />
          </div>
        </div>

        {/* Row 3 (Inline): พนักงานขาย [ค้นหา][ล้าง] · เลขตัวถัง/รุ่นรถ [ค้นหา][ล้าง] · รายละเอียดงาน */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>พนักงานขาย</span>
            <Input
              maxLength={4}
              disabled={isReadOnly}
              value={formSalesmanCode}
              onChange={(e) => {
                clearFieldError("salesman_code")
                setFormSalesmanCode(e.target.value.toUpperCase())
              }}
              onBlur={() => {
                if (!isReadOnly) onCodeFieldBlur("SALESMAN", formSalesmanCode)
              }}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                  e.preventDefault()
                  onOpenCodeLookup("SALESMAN")
                }
              }}
              className={cn(
                "h-7 w-14 shrink-0 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("salesman_code") && ERR_CLS
              )}
            />
            <Input
              disabled
              value={salesmanNameDisplay}
              className={cn("h-7 flex-1 min-w-0 text-xs disabled:opacity-100", LOCKED_CLS)}
            />
            {!isReadOnly && (
              <>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onOpenCodeLookup("SALESMAN")} className={BTN_FIND}>
                  <Search className="w-3 h-3" />
                  ค้นหา
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormSalesmanCode("")
                    onCodeFieldBlur("SALESMAN", "")
                  }}
                  className={BTN_CLR}
                >
                  ล้าง
                </button>
              </>
            )}
          </div>

          <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>เลขตัวถัง</span>
            <Input
              maxLength={20}
              disabled={isReadOnly}
              value={formFrameNo}
              onChange={(e) => {
                clearFieldError("frame_no")
                setFormFrameNo(e.target.value.toUpperCase())
              }}
              onBlur={onFrameNoBlur}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                  e.preventDefault()
                  onOpenFrameLookup()
                }
              }}
              className={cn(
                "h-7 flex-1 min-w-0 text-xs font-mono uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("frame_no") && ERR_CLS
              )}
            />
            <Input
              maxLength={20}
              disabled={isReadOnly}
              value={formModelCode}
              onChange={(e) => setFormModelCode(e.target.value.toUpperCase())}
              className={cn(
                "h-7 w-24 shrink-0 text-xs font-mono uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS
              )}
            />
            {!isReadOnly && (
              <>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onOpenFrameLookup} className={BTN_FIND}>
                  <Search className="w-3 h-3" />
                  ค้นหา
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormFrameNo("")
                    setFormModelCode("")
                  }}
                  className={BTN_CLR}
                >
                  ล้าง
                </button>
              </>
            )}
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>รายละเอียดงาน</span>
            <Input
              maxLength={40}
              disabled={isReadOnly}
              value={formJobDescription}
              onChange={(e) => setFormJobDescription(e.target.value)}
              className={cn("h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
            />
          </div>
        </div>

        {/* Row 4 (Inline): คลังสินค้า (ช่องเดียว) · ภาษี · ขนส่ง · เส้นทาง [ค้นหา][ล้าง] · กำหนดส่ง · วันส่งถึง */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>คลัง</span>
            <select
              value={formWarehouse}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("warehouse")
                setFormWarehouse(e.target.value)
                onCodeFieldBlur("WAREHOUSE", e.target.value)
              }}
              className={cn(SEL, isReadOnly && LOCKED_CLS, errorFields.has("warehouse") && ERR_CLS)}
            >
              {warehouseOptions.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>ภาษี</span>
            <select
              value={formVatFlag}
              disabled={isReadOnly}
              onChange={(e) => setFormVatFlag(e.target.value as VatFlag)}
              className={cn(SEL, isReadOnly && LOCKED_CLS)}
            >
              <option value="Y">แยก VAT 7%</option>
              <option value="I">รวม VAT 7%</option>
              <option value="N">ไม่คิด VAT</option>
            </select>
          </div>

          <div className="md:col-span-1 flex items-center gap-1 min-w-0">
            <span className={LBL}>ขนส่ง</span>
            <select
              value={formDeliveryMethod}
              disabled={isReadOnly}
              onChange={(e) => setFormDeliveryMethod(e.target.value)}
              className={cn(SEL, "px-1", isReadOnly && LOCKED_CLS)}
            >
              <option value="L">ทางบก</option>
              <option value="S">ทางเรือ</option>
              <option value="A">อากาศ</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>เส้นทาง</span>
            <Input
              maxLength={4}
              disabled={isReadOnly}
              value={formRouteCode}
              onChange={(e) => {
                clearFieldError("route_code")
                setFormRouteCode(e.target.value.toUpperCase())
              }}
              onBlur={() => {
                if (!isReadOnly) onCodeFieldBlur("ROUTE", formRouteCode)
              }}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                  e.preventDefault()
                  onOpenCodeLookup("ROUTE")
                }
              }}
              className={cn(
                "h-7 w-12 shrink-0 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("route_code") && ERR_CLS
              )}
            />
            <Input
              disabled
              value={routeNameDisplay}
              className={cn("h-7 flex-1 min-w-0 text-xs disabled:opacity-100", LOCKED_CLS)}
            />
            {!isReadOnly && (
              <>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onOpenCodeLookup("ROUTE")} className={BTN_FIND}>
                  <Search className="w-3 h-3" />
                  ค้นหา
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormRouteCode("")
                    onCodeFieldBlur("ROUTE", "")
                  }}
                  className={BTN_CLR}
                >
                  ล้าง
                </button>
              </>
            )}
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>กำหนดส่ง</span>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={formEtdDate}
                disabled={isReadOnly}
                onChange={(v) => {
                  clearFieldError("etd_date")
                  setFormEtdDate(v)
                }}
                className={cn(
                  "text-xs",
                  isReadOnly && DATE_LOCKED_CLS,
                  errorFields.has("etd_date") &&
                    "[&_input]:!bg-rose-50 dark:[&_input]:!bg-rose-950/50 [&_input]:!border-rose-400 [&_input]:ring-1 [&_input]:ring-rose-300 [&_input]:text-rose-700"
                )}
              />
            </div>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>วันส่งถึง</span>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={formEtaDate}
                disabled={isReadOnly}
                onChange={(v) => {
                  clearFieldError("eta_date")
                  setFormEtaDate(v)
                }}
                className={cn(
                  "text-xs",
                  isReadOnly && DATE_LOCKED_CLS,
                  errorFields.has("eta_date") &&
                    "[&_input]:!bg-rose-50 dark:[&_input]:!bg-rose-950/50 [&_input]:!border-rose-400 [&_input]:ring-1 [&_input]:ring-rose-300 [&_input]:text-rose-700"
                )}
              />
            </div>
          </div>
        </div>

        {/* Row 5 (Inline): สกุลเงิน/อัตรา [ค้นหา][ล้าง] · % สูญเสีย · หมายเหตุ 1-3 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>สกุลเงิน</span>
            <Input
              maxLength={3}
              disabled={isReadOnly}
              value={formCurrencyCode}
              onChange={(e) => {
                clearFieldError("currency_code")
                setFormCurrencyCode(e.target.value.toUpperCase())
              }}
              onBlur={() => {
                if (!isReadOnly) onCodeFieldBlur("CURRENCY", formCurrencyCode)
              }}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                  e.preventDefault()
                  onOpenCodeLookup("CURRENCY")
                }
              }}
              className={cn(
                "h-7 w-12 shrink-0 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("currency_code") && ERR_CLS
              )}
            />
            <Input
              type="number"
              step="0.0001"
              disabled={isReadOnly}
              value={formExchangeRate}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                clearFieldError("exchange_rate")
                setFormExchangeRate(parseFloat(e.target.value) || 0)
              }}
              onBlur={() => {
                if (!formExchangeRate || formExchangeRate <= 0) setFormExchangeRate(1.0)
              }}
              className={cn(
                "h-7 w-16 shrink-0 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("exchange_rate") && ERR_CLS
              )}
            />
            <Input
              disabled
              value={currencyNameDisplay}
              className={cn("h-7 flex-1 min-w-0 text-xs disabled:opacity-100", LOCKED_CLS)}
            />
            {!isReadOnly && (
              <>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onOpenCodeLookup("CURRENCY")} className={BTN_FIND}>
                  <Search className="w-3 h-3" />
                  ค้นหา
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormCurrencyCode("BHT")
                    setFormExchangeRate(1.0)
                    onCodeFieldBlur("CURRENCY", "BHT")
                  }}
                  className={BTN_CLR}
                >
                  ล้าง
                </button>
              </>
            )}
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <span className={LBL}>% สูญเสีย</span>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="99.99"
              disabled={isReadOnly}
              value={formProductLostPct}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                clearFieldError("product_lost_pct")
                setFormProductLostPct(parseFloat(e.target.value) || 0)
              }}
              className={cn(
                "h-7 flex-1 min-w-0 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("product_lost_pct") && ERR_CLS
              )}
            />
          </div>

          <div className="md:col-span-6 grid grid-cols-3 gap-1.5">
            <div className="flex items-center gap-1 min-w-0">
              <span className={LBL}>หมายเหตุ 1</span>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={formRemark1}
                onChange={(e) => setFormRemark1(e.target.value)}
                className={cn("h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
              />
            </div>
            <div className="flex items-center gap-1 min-w-0">
              <span className={LBL}>2</span>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={formRemark2}
                onChange={(e) => setFormRemark2(e.target.value)}
                className={cn("h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
              />
            </div>
            <div className="flex items-center gap-1 min-w-0">
              <span className={LBL}>3</span>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={formRemark3}
                onChange={(e) => setFormRemark3(e.target.value)}
                className={cn("h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
              />
            </div>
          </div>
        </div>

        {formError && (
          <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>
    </div>
  )
}
