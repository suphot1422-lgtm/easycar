"use client"

import React from "react"
import { AlertCircle, FileSearch, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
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

export function Arm150HeaderCard(props: Arm150HeaderCardProps) {
  const {
    formMode,
    isReadOnly,
    docStatus,
    printed,
    lockReason,
    formError,
    errorFields,
    clearFieldError,
    companies,
    branches,
    departments,
    warehouses,
    companyCode,
    setCompanyCode,
    branchCode,
    setBranchCode,
    accfa,
    setAccfa,
    glPeriod,
    setGlPeriod,
    docDate,
    onDocDateChange,
    dueDate,
    docNo,
    docGroup,
    setDocGroup,
    docAction,
    setDocAction,
    customerType,
    setCustomerType,
    customerCode,
    onCustomerCodeChange,
    onCustomerCodeBlur,
    customerName,
    customerAddr1,
    customerTaxId,
    customerBranchLabel,
    creditDays,
    referCustomerCode,
    onReferCustomerCodeChange,
    onReferCustomerCodeBlur,
    referCustomerName,
    salesmanCode,
    onSalesmanCodeChange,
    onSalesmanCodeBlur,
    salesmanName,
    departmentCode,
    setDepartmentCode,
    warehouseCode,
    setWarehouseCode,
    chassisNo,
    onChassisNoChange,
    onChassisNoBlur,
    engineNo,
    modelName,
    vatFlag,
    setVatFlag,
    vatRate,
    setVatRate,
    vatCalcType,
    setVatCalcType,
    originalInvoiceTotal,
    setOriginalInvoiceTotal,
    reason1,
    setReason1,
    reason2,
    setReason2,
    reason3,
    setReason3,
    onOpenLookup,
  } = props

  const keyLocked = formMode !== "CREATE" || isReadOnly
  const selectCls =
    "h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-rose-500"

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-[11px] font-bold text-white">
            1
          </span>
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            ข้อมูลหัวเอกสาร งวดบัญชี ลูกหนี้ และเงื่อนไขภาษี
          </h2>
          <Badge
            variant="outline"
            className={cn(
              "text-[11px] font-bold",
              docGroup === "15"
                ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                : "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
            )}
          >
            {docGroup === "15" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"}
          </Badge>
          {formMode !== "CREATE" && (
            <Badge
              variant="outline"
              className={cn(
                "text-[11px] font-bold",
                docStatus === "I"
                  ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              )}
            >
              {docStatus === "I" ? "ยกเลิก" : "ปกติ"}
            </Badge>
          )}
          {printed && (
            <Badge variant="outline" className="text-[11px] font-bold border-amber-300 bg-amber-50 text-amber-700">
              พิมพ์ใบกำกับแล้ว
            </Badge>
          )}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          กำหนดชำระ: <span className="font-bold text-slate-700 dark:text-slate-200">{dueDate || docDate}</span>
          {creditDays > 0 ? ` (เครดิต ${creditDays} วัน)` : ""}
        </div>
      </div>

      {/* แถวที่ 1: บริษัท, สาขา, ประมวลผลเข้าบัญชี, งวดบัญชี, วันที่เอกสาร, เลขที่เอกสาร */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">บริษัท *</label>
          <select
            value={companyCode}
            disabled={keyLocked}
            onChange={(e) => {
              clearFieldError("company_code")
              setCompanyCode(e.target.value)
            }}
            className={cn(selectCls, keyLocked && HEADER_LOCKED_CLS)}
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">สาขา *</label>
          <select
            value={branchCode}
            disabled={keyLocked}
            onChange={(e) => {
              clearFieldError("branch_code")
              setBranchCode(e.target.value)
            }}
            className={cn(selectCls, keyLocked && HEADER_LOCKED_CLS)}
          >
            {branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            ประมวลผลสินค้าเข้าบัญชี
          </label>
          <select
            value={accfa}
            disabled={isReadOnly}
            onChange={(e) => setAccfa(e.target.value)}
            className={cn(selectCls, isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="N">สินค้าทั่วไป (ไม่โอนสินทรัพย์)</option>
            <option value="Y">โอนเข้าทะเบียนสินทรัพย์ถาวร</option>
            <option value="3">รายการปรับปรุงอื่นๆ</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            งวดบัญชี (ดด/ปป) *
          </label>
          <Input
            value={glPeriod}
            disabled={isReadOnly}
            onChange={(e) => {
              clearFieldError("gl_period")
              setGlPeriod(e.target.value)
            }}
            className={cn(
              "h-7 text-xs font-mono font-semibold text-center",
              isReadOnly && HEADER_LOCKED_CLS,
              errorFields.has("gl_period") && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            วันที่เอกสาร *
          </label>
          <AS400DatePicker
            value={docDate}
            disabled={isReadOnly}
            onChange={(val) => {
              clearFieldError("doc_date")
              onDocDateChange(val)
            }}
            className={cn(
              "h-7 text-xs",
              isReadOnly && HEADER_LOCKED_CLS,
              errorFields.has("doc_date") && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            เลขที่เอกสาร
          </label>
          <div className="flex items-center gap-1">
            <Input
              value={formMode === "CREATE" ? "(รันอัตโนมัติ)" : docNo}
              disabled
              className={cn("h-7 text-xs font-mono text-center", HEADER_LOCKED_CLS)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              title="ดึงเอกสารเดิม"
              onClick={() => onOpenLookup("RETRIEVE_DOC")}
              className="h-7 px-2 shrink-0 text-xs"
            >
              <FileSearch className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* แถวที่ 2: ประเภทเอกสาร, กิจกรรม, ประเภทลูกหนี้, รหัสลูกหนี้, ลูกค้าอ้างอิง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            ประเภทเอกสาร *
          </label>
          <select
            value={docGroup}
            disabled={isReadOnly}
            onChange={(e) => setDocGroup(e.target.value)}
            className={cn(selectCls, isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="15">ใบลดหนี้</option>
            <option value="13">ใบเพิ่มหนี้</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            กิจกรรมรายการ *
          </label>
          <select
            value={docAction}
            disabled={isReadOnly}
            onChange={(e) => setDocAction(e.target.value)}
            className={cn(selectCls, isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="1">ปรับปรุงราคาสินค้า (ไม่กระทบสต็อก)</option>
            <option value="3">รับคืน / ส่งคืนสินค้าเข้าคลัง</option>
            <option value="4">ยกเลิกใบกำกับภาษี / ใบส่งของ</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            ประเภทลูกหนี้ *
          </label>
          <select
            value={customerType}
            disabled={isReadOnly}
            onChange={(e) => setCustomerType(e.target.value)}
            className={cn(selectCls, isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="2">ลูกค้าทั่วไป</option>
            <option value="1">พนักงาน</option>
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            รหัสลูกหนี้ *
          </label>
          <div className="flex items-center gap-1">
            <Input
              value={customerCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("customer_code")
                onCustomerCodeChange(e.target.value)
              }}
              onBlur={() => onCustomerCodeBlur?.()}
              className={cn(
                "h-7 text-xs font-mono w-24 shrink-0",
                isReadOnly && HEADER_LOCKED_CLS,
                errorFields.has("customer_code") && ERROR_INPUT_CLS
              )}
            />
            {!isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("CUSTOMER")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
            <Input value={customerName} disabled className={cn("h-7 text-xs flex-1 min-w-0", HEADER_LOCKED_CLS)} />
          </div>
          {(customerAddr1 || customerTaxId) && (
            <div className="mt-0.5 text-[11px] text-slate-500 truncate">
              {customerBranchLabel} {customerTaxId ? `• เลขผู้เสียภาษี ${customerTaxId}` : ""} {customerAddr1 ? `• ${customerAddr1}` : ""}
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            ลูกค้าอ้างอิงออกใบกำกับ
          </label>
          <div className="flex items-center gap-1">
            <Input
              value={referCustomerCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("refer_customer_code")
                onReferCustomerCodeChange(e.target.value)
              }}
              onBlur={() => onReferCustomerCodeBlur?.()}
              className={cn(
                "h-7 text-xs font-mono",
                isReadOnly && HEADER_LOCKED_CLS,
                errorFields.has("refer_customer_code") && ERROR_INPUT_CLS
              )}
            />
            {!isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("REFER_CUSTOMER")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
          {referCustomerName && (
            <div className="mt-0.5 text-[11px] text-slate-500 truncate">{referCustomerName}</div>
          )}
        </div>
      </div>

      {/* แถวที่ 3: พนักงานขาย, แผนก, คลังสินค้า, เลขตัวถังรถ และเลขเครื่อง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            พนักงานขาย
          </label>
          <div className="flex items-center gap-1">
            <Input
              value={salesmanCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("salesman_code")
                onSalesmanCodeChange(e.target.value)
              }}
              onBlur={() => onSalesmanCodeBlur?.()}
              className={cn(
                "h-7 text-xs font-mono w-24 shrink-0",
                isReadOnly && HEADER_LOCKED_CLS,
                errorFields.has("salesman_code") && ERROR_INPUT_CLS
              )}
            />
            {!isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("SALESMAN")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
            <Input value={salesmanName} disabled className={cn("h-7 text-xs", HEADER_LOCKED_CLS)} />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">แผนก *</label>
          <div className="flex items-center gap-1">
            <select
              value={departmentCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("department_code")
                setDepartmentCode(e.target.value)
              }}
              className={cn(
                selectCls,
                isReadOnly && HEADER_LOCKED_CLS,
                errorFields.has("department_code") && ERROR_INPUT_CLS
              )}
            >
              {departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
            {!isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("DEPARTMENT")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            คลังสินค้า *
          </label>
          <div className="flex items-center gap-1">
            <select
              value={warehouseCode}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("warehouse_code")
                setWarehouseCode(e.target.value)
              }}
              className={cn(
                selectCls,
                isReadOnly && HEADER_LOCKED_CLS,
                errorFields.has("warehouse_code") && ERROR_INPUT_CLS
              )}
            >
              {warehouses.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
            {!isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("WAREHOUSE")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="md:col-span-5">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            เลขตัวถังรถ / เลขเครื่องยนต์
          </label>
          <div className="flex items-center gap-1">
            <Input
              value={chassisNo}
              disabled={isReadOnly}
              onChange={(e) => {
                clearFieldError("chassis_no")
                onChassisNoChange(e.target.value)
              }}
              onBlur={() => onChassisNoBlur?.()}
              className={cn(
                "h-7 text-xs font-mono",
                isReadOnly && HEADER_LOCKED_CLS,
                errorFields.has("chassis_no") && ERROR_INPUT_CLS
              )}
            />
            {!isReadOnly && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  title="ค้นหาตามเลขตัวถัง"
                  onClick={() => onOpenLookup("CHASSIS_CODE")}
                  className="h-7 px-2 shrink-0 text-[11px]"
                >
                  รหัส
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  title="ค้นหาตามชื่อรุ่นรถ"
                  onClick={() => onOpenLookup("CHASSIS_NAME")}
                  className="h-7 px-2 shrink-0 text-[11px]"
                >
                  รุ่นรถ
                </Button>
              </>
            )}
            <Input
              value={engineNo || modelName}
              disabled
              className={cn("h-7 text-xs w-40 shrink-0", HEADER_LOCKED_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 4: การคิดภาษี, อัตราภาษี, แยกนอก/รวมใน, มูลค่าตามใบกำกับเดิม และดึงใบกำกับอ้างอิง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            สถานะภาษีมูลค่าเพิ่ม
          </label>
          <select
            value={vatFlag}
            disabled={isReadOnly}
            onChange={(e) => setVatFlag(e.target.value)}
            className={cn(selectCls, isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="Y">คิดภาษีมูลค่าเพิ่ม</option>
            <option value="N">ไม่คิดภาษีมูลค่าเพิ่ม</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            อัตราภาษี (ร้อยละ)
          </label>
          <Input
            type="number"
            step="0.01"
            value={vatFlag === "Y" ? vatRate : 0}
            disabled={isReadOnly || vatFlag !== "Y"}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setVatRate(parseFloat(e.target.value) || 0)}
            className={cn(
              "h-7 text-xs text-right font-mono",
              (isReadOnly || vatFlag !== "Y") && HEADER_LOCKED_CLS
            )}
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            วิธีคำนวณภาษี
          </label>
          <select
            value={vatCalcType}
            disabled={isReadOnly || vatFlag !== "Y"}
            onChange={(e) => setVatCalcType(e.target.value)}
            className={cn(selectCls, (isReadOnly || vatFlag !== "Y") && HEADER_LOCKED_CLS)}
          >
            <option value="E">แยกนอก (บวกภาษีเพิ่มจากยอดสินค้า)</option>
            <option value="I">รวมใน (ถอดภาษีออกจากยอดรวม)</option>
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            มูลค่าสินค้าตามใบกำกับภาษีเดิม
          </label>
          <div className="flex items-center gap-1.5">
            <AS400AmountInput
              value={originalInvoiceTotal}
              disabled={isReadOnly}
              onChange={(val) => setOriginalInvoiceTotal(val)}
              className={cn("h-7 text-xs", isReadOnly && HEADER_LOCKED_CLS)}
            />
            {!isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenLookup("REF_INVOICE")}
                className="h-7 px-2.5 shrink-0 text-xs font-semibold border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
              >
                <Search className="w-3.5 h-3.5 mr-1" />
                อ้างอิงใบกำกับเดิม
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* แถวที่ 5: เหตุผลในการลดหนี้ / เพิ่มหนี้ 3 บรรทัด */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            เหตุผลในการลดหนี้ / เพิ่มหนี้ (บรรทัดที่ 1)
          </label>
          <Input
            value={reason1}
            maxLength={60}
            disabled={isReadOnly}
            onChange={(e) => setReason1(e.target.value)}
            className={cn("h-7 text-xs", isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            เหตุผล / หมายเหตุเพิ่มเติม (บรรทัดที่ 2)
          </label>
          <Input
            value={reason2}
            maxLength={60}
            disabled={isReadOnly}
            onChange={(e) => setReason2(e.target.value)}
            className={cn("h-7 text-xs", isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            เหตุผล / หมายเหตุเพิ่มเติม (บรรทัดที่ 3)
          </label>
          <Input
            value={reason3}
            maxLength={60}
            disabled={isReadOnly}
            onChange={(e) => setReason3(e.target.value)}
            className={cn("h-7 text-xs", isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {lockReason && (
        <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>สถานะการล็อกเอกสาร: {lockReason}</span>
        </div>
      )}

      {formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
