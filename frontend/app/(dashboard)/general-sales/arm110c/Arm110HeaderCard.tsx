"use client"

import React from "react"
import { Building2, AlertCircle } from "lucide-react"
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
  departments: CodeOptionItem[]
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

export function Arm110HeaderCard(props: Arm110HeaderCardProps) {
  const {
    isEditMode,
    isReadOnly,
    editingOrderNo,
    nextOrderNoPreview,
    isPrintedOrder,
    companies,
    departments,
    formCompanyCode,
    setFormCompanyCode,
    formBranchCode,
    setFormBranchCode,
    branchNameDisplay,
    formTxnMonth,
    setFormTxnMonth,
    formDepartmentCode,
    onDepartmentChange,
    accountTypeDisplay,
    formDesignSampleNo,
    setFormDesignSampleNo,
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

  return (
    <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-2.5 space-y-2 text-xs">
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

        {/* Row 1: บริษัท, สาขา, ประจำเดือน, แผนก, ประเภทการขาย, เลขที่ตัวอย่างแบบ, เลขที่ใบสั่งขาย, วันที่ใบสั่งขาย */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">บริษัท</label>
            <select
              value={formCompanyCode}
              disabled={isEditMode || isReadOnly}
              onChange={(e) => setFormCompanyCode(e.target.value)}
              className={cn(
                "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                (isEditMode || isReadOnly) && LOCKED_CLS
              )}
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">สาขา</label>
              {!isEditMode && !isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("BRANCH")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหา (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1">
              <Input
                maxLength={2}
                disabled={isEditMode || isReadOnly}
                value={formBranchCode}
                onChange={(e) => {
                  clearFieldError("branch_code")
                  setFormBranchCode(e.target.value.toUpperCase())
                }}
                onBlur={() => {
                  if (!isEditMode && !isReadOnly) onCodeFieldBlur("BRANCH", formBranchCode)
                }}
                onKeyDown={(e) => {
                  if ((e.key === "F2" || e.key === "F4") && !isEditMode && !isReadOnly) {
                    e.preventDefault()
                    onOpenCodeLookup("BRANCH")
                  }
                }}
                className={cn(
                  "h-7 w-12 text-xs font-mono font-bold text-center uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                  (isEditMode || isReadOnly) && LOCKED_CLS,
                  errorFields.has("branch_code") && ERR_CLS
                )}
              />
              <Input
                disabled
                value={branchNameDisplay}
                className={cn("h-7 flex-1 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">ประจำเดือน</label>
            <Input
              maxLength={5}
              disabled={isEditMode || isReadOnly}
              value={formTxnMonth}
              onChange={(e) => {
                clearFieldError("txn_month")
                setFormTxnMonth(e.target.value)
              }}
              className={cn(
                "h-7 text-xs font-mono font-bold text-center bg-white dark:bg-slate-800 disabled:opacity-100",
                (isEditMode || isReadOnly) && LOCKED_CLS,
                errorFields.has("txn_month") && ERR_CLS
              )}
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">แผนก</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("DEPARTMENT")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหา (F2)
                </button>
              )}
            </div>
            <select
              value={formDepartmentCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("department_code")
                onDepartmentChange(e.target.value)
              }}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                  e.preventDefault()
                  onOpenCodeLookup("DEPARTMENT")
                }
              }}
              className={cn(
                "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100",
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

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1">
              <label className="font-medium text-slate-600 dark:text-slate-400 truncate">ประเภทการขาย</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("ACCOUNT_TYPE")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0"
                >
                  ค้นหา
                </button>
              )}
            </div>
            <Input
              readOnly
              disabled={isReadOnly}
              value={accountTypeDisplay}
              title={accountTypeDisplay}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                  e.preventDefault()
                  onOpenCodeLookup("ACCOUNT_TYPE")
                }
              }}
              className={cn(
                "h-7 text-xs disabled:opacity-100",
                !isReadOnly && "cursor-pointer",
                LOCKED_CLS
              )}
              onClick={() => {
                if (!isReadOnly) onOpenCodeLookup("ACCOUNT_TYPE")
              }}
            />
          </div>

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">เลขตัวอย่างแบบ</label>
            <Input
              type="number"
              min="0"
              max="999999"
              step="1"
              disabled={isReadOnly}
              value={formDesignSampleNo}
              onFocus={(e) => e.target.select()}
              onChange={(e) =>
                setFormDesignSampleNo(Math.max(0, Math.min(999999, parseInt(e.target.value) || 0)))
              }
              className={cn(
                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS
              )}
            />
          </div>

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">เลขที่ใบสั่งขาย</label>
            <Input
              disabled
              value={
                isEditMode && editingOrderNo
                  ? formatOrderNo6(editingOrderNo)
                  : "(รันเลขอัตโนมัติ)"
              }
              className={cn("h-7 text-xs font-mono border-slate-300 disabled:opacity-100", LOCKED_CLS)}
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">วันที่ใบสั่งขาย</label>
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

        {/* Row 2: รหัสลูกค้า / ชื่อลูกค้า, ที่อยู่ลูกค้า, การชำระเงิน, เครดิต (วัน), พนักงานขาย */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-4 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">
                รหัสลูกค้า / ชื่อลูกค้า <span className="text-rose-500">*</span>
              </label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onOpenCustomerLookup}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหาลูกค้า (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1.5">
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
                  "h-7 w-24 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                  isReadOnly && LOCKED_CLS,
                  errorFields.has("customer_code") && ERR_CLS
                )}
              />
              <Input
                disabled
                value={formCustomerName}
                className={cn("h-7 flex-1 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">ที่อยู่ลูกค้า</label>
            <div className="grid grid-cols-2 gap-1">
              <Input
                disabled
                value={formCustomerAddress1 || "-"}
                title={formCustomerAddress1}
                className={cn("h-7 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
              <Input
                disabled
                value={formCustomerAddress2 || "-"}
                title={formCustomerAddress2}
                className={cn("h-7 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">การชำระเงิน</label>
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
              className={cn(
                "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                isReadOnly && LOCKED_CLS
              )}
            >
              <option value="S">เงินสด</option>
              <option value="C">เงินเชื่อ</option>
            </select>
          </div>

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">เครดิต (วัน)</label>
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
                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                (isReadOnly || formPaymentType === "S") && LOCKED_CLS,
                errorFields.has("credit_days") && ERR_CLS
              )}
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">พนักงานขาย</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("SALESMAN")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหา (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1">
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
                  "h-7 w-14 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                  isReadOnly && LOCKED_CLS,
                  errorFields.has("salesman_code") && ERR_CLS
                )}
              />
              <Input
                disabled
                value={salesmanNameDisplay}
                className={cn("h-7 flex-1 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>
        </div>

        {/* Row 3: เลขตัวถัง / รุ่นรถ, รายละเอียดงาน, วิธีขนส่ง, เส้นทางขนส่ง, กำหนดส่งสินค้า, วันที่ส่งถึง */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-3 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">เลขตัวถัง / รุ่นรถ</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onOpenFrameLookup}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหาคัสซี (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1">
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
                  "h-7 flex-1 text-xs font-mono uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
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
                  "h-7 w-24 text-xs font-mono uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                  isReadOnly && LOCKED_CLS
                )}
              />
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">รายละเอียดงาน</label>
            <Input
              maxLength={40}
              disabled={isReadOnly}
              value={formJobDescription}
              onChange={(e) => setFormJobDescription(e.target.value)}
              className={cn(
                "h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS
              )}
            />
          </div>

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">วิธีขนส่ง</label>
            <select
              value={formDeliveryMethod}
              disabled={isReadOnly}
              onChange={(e) => setFormDeliveryMethod(e.target.value)}
              className={cn(
                "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 text-xs disabled:opacity-100",
                isReadOnly && LOCKED_CLS
              )}
            >
              <option value="L">ทางบก</option>
              <option value="S">ทางเรือ</option>
              <option value="A">ทางอากาศ</option>
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">เส้นทางขนส่ง</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("ROUTE")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหา (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1">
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
                  "h-7 w-14 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                  isReadOnly && LOCKED_CLS,
                  errorFields.has("route_code") && ERR_CLS
                )}
              />
              <Input
                disabled
                value={routeNameDisplay}
                className={cn("h-7 flex-1 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">กำหนดส่งสินค้า</label>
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

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">วันที่ส่งถึง</label>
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

        {/* Row 4: คลังสินค้า, การคิดภาษี, สกุลเงิน/อัตราแลกเปลี่ยน, % เผื่อสูญเสีย, หมายเหตุ 1-3 */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">คลังสินค้า</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("WAREHOUSE")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหา (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1">
              <Input
                maxLength={3}
                disabled={isReadOnly}
                value={formWarehouse}
                onChange={(e) => {
                  clearFieldError("warehouse")
                  setFormWarehouse(e.target.value.toUpperCase())
                }}
                onBlur={() => {
                  if (!isReadOnly) onCodeFieldBlur("WAREHOUSE", formWarehouse)
                }}
                onKeyDown={(e) => {
                  if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                    e.preventDefault()
                    onOpenCodeLookup("WAREHOUSE")
                  }
                }}
                className={cn(
                  "h-7 w-14 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                  isReadOnly && LOCKED_CLS,
                  errorFields.has("warehouse") && ERR_CLS
                )}
              />
              <Input
                disabled
                value={warehouseNameDisplay}
                className={cn("h-7 flex-1 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">การคิดภาษี</label>
            <select
              value={formVatFlag}
              disabled={isReadOnly}
              onChange={(e) => setFormVatFlag(e.target.value as VatFlag)}
              className={cn(
                "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-medium disabled:opacity-100",
                isReadOnly && LOCKED_CLS
              )}
            >
              <option value="Y">แยกภาษีมูลค่าเพิ่ม 7%</option>
              <option value="I">รวมภาษีมูลค่าเพิ่ม 7%</option>
              <option value="N">ไม่คิดภาษีมูลค่าเพิ่ม</option>
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-600 dark:text-slate-400">สกุลเงิน / อัตรา</label>
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onOpenCodeLookup("CURRENCY")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  ค้นหา (F2)
                </button>
              )}
            </div>
            <div className="flex gap-1">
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
                  "h-7 w-12 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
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
                  "h-7 w-16 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                  isReadOnly && LOCKED_CLS,
                  errorFields.has("exchange_rate") && ERR_CLS
                )}
              />
              <Input
                disabled
                value={currencyNameDisplay}
                className={cn("h-7 flex-1 text-xs disabled:opacity-100", LOCKED_CLS)}
              />
            </div>
          </div>

          <div className="md:col-span-1 flex flex-col gap-0.5">
            <label className="font-medium text-slate-600 dark:text-slate-400">% เผื่อสูญเสีย</label>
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
                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                isReadOnly && LOCKED_CLS,
                errorFields.has("product_lost_pct") && ERR_CLS
              )}
            />
          </div>

          <div className="md:col-span-5 grid grid-cols-3 gap-1.5">
            <div className="flex flex-col gap-0.5">
              <label className="font-medium text-slate-600 dark:text-slate-400">หมายเหตุ 1</label>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={formRemark1}
                onChange={(e) => setFormRemark1(e.target.value)}
                className={cn("h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className="font-medium text-slate-600 dark:text-slate-400">หมายเหตุ 2</label>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={formRemark2}
                onChange={(e) => setFormRemark2(e.target.value)}
                className={cn("h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className="font-medium text-slate-600 dark:text-slate-400">หมายเหตุ 3</label>
              <Input
                maxLength={30}
                disabled={isReadOnly}
                value={formRemark3}
                onChange={(e) => setFormRemark3(e.target.value)}
                className={cn("h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100", isReadOnly && LOCKED_CLS)}
              />
            </div>
          </div>
        </div>

        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>
    </div>
  )
}
