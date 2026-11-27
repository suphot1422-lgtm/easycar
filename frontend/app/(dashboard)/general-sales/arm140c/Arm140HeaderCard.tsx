"use client"

import React from "react"
import { AlertCircle, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn } from "@/lib/utils"
import { CurrencyOption, ERROR_INPUT_CLS, HEADER_LOCKED_CLS, LookupOption } from "./types"
import { Arm140LookupKind } from "./Arm140Modals"

interface Arm140HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  warehouses: LookupOption[]
  routes: LookupOption[]
  salesmen: LookupOption[]
  currencies: CurrencyOption[]
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  docType: "112" | "111"
  onDocTypeChange: (v: "112" | "111") => void
  glPeriod: string
  onGlPeriodChange: (v: string) => void
  docNoDisplay: string
  invoiceDate: string
  onInvoiceDateChange: (v: string) => void
  shipDate: string
  onShipDateChange: (v: string) => void
  customerType: "2" | "1"
  onCustomerTypeChange: (v: "2" | "1") => void
  customerCode: string
  onCustomerCodeChange: (v: string) => void
  onCustomerBlur: () => void
  customerName: string
  customerAddress1: string
  customerAddress2: string
  refCustomerType: "2" | "1"
  onRefCustomerTypeChange: (v: "2" | "1") => void
  refCustomerCode: string
  onRefCustomerCodeChange: (v: string) => void
  onRefCustomerBlur: () => void
  refCustomerName: string
  departmentCode: string
  onDepartmentChange: (v: string) => void
  onDepartmentBlur?: () => void
  paymentType: "S" | "C"
  onPaymentTypeChange: (v: "S" | "C") => void
  creditDays: number
  onCreditDaysChange: (v: number) => void
  salesmanCode: string
  onSalesmanChange: (v: string) => void
  onSalesmanBlur?: () => void
  warehouse: string
  onWarehouseChange: (v: string) => void
  onWarehouseBlur?: () => void
  deliveryMethod: string
  onDeliveryMethodChange: (v: string) => void
  routeCode: string
  onRouteCodeChange: (v: string) => void
  onRouteBlur?: () => void
  currencyCode: string
  onCurrencyCodeChange: (v: string) => void
  exchangeRate: number
  onExchangeRateChange: (v: number) => void
  vatStatus: "Y" | "I" | "N"
  onVatStatusChange: (v: "Y" | "I" | "N") => void
  vatType: "1" | "2"
  onVatTypeChange: (v: "1" | "2") => void
  vehicleRequestNo: number
  onVehicleRequestNoChange: (v: number) => void
  onVehicleRequestBlur?: () => void
  chassisNo: string
  onChassisNoChange: (v: string) => void
  onChassisBlur?: () => void
  quickJumpDocNo?: string
  onQuickJumpDocNoChange?: (v: string) => void
  onQuickJumpSubmit?: () => void
  remark1: string
  onRemark1Change: (v: string) => void
  remark2: string
  onRemark2Change: (v: string) => void
  remark3: string
  onRemark3Change: (v: string) => void
  onOpenLookup: (kind: Exclude<Arm140LookupKind, null>) => void
  formError: string
  errorFields: Record<string, boolean>
}

const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100"
const BTN_FIND =
  "h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
const BTN_CLR =
  "h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 transition-colors"

function computeDueDateDmy(dmy: string, creditDays: number): string {
  const clean = (dmy || "").trim().replace(/-/g, "/")
  const parts = clean.split("/")
  if (parts.length !== 3) return ""
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  let yr = parseInt(parts[2], 10)
  if (isNaN(dd) || isNaN(mm) || isNaN(yr)) return ""
  if (yr < 100) yr += 2000
  else if (yr >= 2400) yr -= 543
  const dt = new Date(yr, mm - 1, dd)
  if (isNaN(dt.getTime())) return ""
  dt.setDate(dt.getDate() + (Number(creditDays) || 0))
  const dStr = String(dt.getDate()).padStart(2, "0")
  const mStr = String(dt.getMonth() + 1).padStart(2, "0")
  const yStr = String(dt.getFullYear()).slice(-2)
  return `${dStr}/${mStr}/${yStr}`
}

export function Arm140HeaderCard(p: Arm140HeaderCardProps) {
  const [isEditingCustomer, setIsEditingCustomer] = React.useState(false)
  const [isEditingSalesman, setIsEditingSalesman] = React.useState(false)
  const smnName = p.salesmen.find((s) => s.code === p.salesmanCode)?.name || ""

  const customerSingleDisplay = p.customerCode
    ? p.customerName && p.customerName !== "-"
      ? `${p.customerCode} - ${p.customerName}`
      : p.customerCode
    : ""
  const salesmanSingleDisplay = p.salesmanCode
    ? smnName && smnName !== "-"
      ? `${p.salesmanCode} - ${smnName}`
      : p.salesmanCode
    : ""

  const currencyOptions =
    p.currencies.length > 0 ? p.currencies : [{ code: "BHT", name: "บาท", rate: 1 }]

  return (
    <div className="rounded-md border bg-card px-3.5 py-2.5 shadow-xs space-y-2 text-xs">
      <div className="pb-1.5 border-b flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารใบส่งสินค้า / ใบกำกับภาษีไม่ผ่านใบคำสั่งซื้อลูกค้า
        </span>
        {p.mode === "VIEW" && p.onQuickJumpSubmit && (
          <div className="flex items-center gap-1.5">
            <span className={LBL}>เรียกดูเลขที่อื่น:</span>
            <Input
              value={p.quickJumpDocNo || ""}
              onChange={(e) => p.onQuickJumpDocNoChange?.(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && p.onQuickJumpSubmit?.()}
              className="h-6 w-32 text-xs font-mono"
            />
            <Button type="button" size="sm" variant="outline" onClick={p.onQuickJumpSubmit} className="h-6 px-2 text-[11px]">
              เรียกดู
            </Button>
          </div>
        )}
      </div>

      {/* แถวที่ 1 (Inline): ประเภทเอกสาร · บริษัท · สาขา · เลขที่ · วันที่ * */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>ประเภทเอกสาร</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.docType}
            onChange={(e) => p.onDocTypeChange(e.target.value as "112" | "111")}
            className={cn(SEL, "font-semibold", p.mode !== "CREATE" && HEADER_LOCKED_CLS)}
          >
            <option value="112">ใบส่งสินค้า / ใบกำกับภาษี</option>
            <option value="111">ใบส่งสินค้าขายเงินสด</option>
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>บริษัท</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS)}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>สาขา</span>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.branchCode}
            onChange={(e) => p.onBranchChange(e.target.value)}
            className={cn(SEL, p.mode !== "CREATE" && HEADER_LOCKED_CLS)}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เลขที่</span>
          <Input
            disabled
            value={p.mode === "CREATE" ? "(รันอัตโนมัติ)" : p.docNoDisplay}
            className={cn("h-7 flex-1 min-w-0 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            วันที่ <span className="text-rose-500">*</span>
          </span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={p.isReadOnly}
              value={p.invoiceDate}
              onChange={p.onInvoiceDateChange}
              className="h-7 text-xs"
              inputClassName={cn(
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.invoiceDate && ERROR_INPUT_CLS
              )}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2 (Inline): ลูกค้า * [ค้นหา][ล้าง] · แผนก * · งวด · วันที่จัดส่ง · เงื่อนไขขาย */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            ลูกค้า <span className="text-rose-500">*</span>
          </span>
          <Input
            maxLength={isEditingCustomer ? 8 : 100}
            disabled={p.isReadOnly}
            value={isEditingCustomer ? p.customerCode : customerSingleDisplay}
            title={customerSingleDisplay}
            onFocus={(e) => {
              setIsEditingCustomer(true)
              requestAnimationFrame(() => e.target.select())
            }}
            onChange={(e) => p.onCustomerCodeChange(e.target.value.toUpperCase())}
            onBlur={() => {
              setIsEditingCustomer(false)
              p.onCustomerBlur()
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                ;(e.target as HTMLInputElement).blur()
              } else if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                e.preventDefault()
                p.onOpenLookup("CUSTOMER")
              }
            }}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-medium bg-white dark:bg-slate-800 disabled:opacity-100",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.customerCode && ERROR_INPUT_CLS
            )}
          />
          {!p.isReadOnly && (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => p.onOpenLookup("CUSTOMER")}
                className={BTN_FIND}
              >
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  p.onCustomerCodeChange("")
                  p.onCustomerBlur()
                }}
                className={BTN_CLR}
              >
                ล้าง
              </button>
            </>
          )}
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>
            แผนก <span className="text-rose-500">*</span>
          </span>
          <select
            disabled={p.isReadOnly}
            value={p.departmentCode}
            onChange={(e) => {
              p.onDepartmentChange(e.target.value)
              p.onDepartmentBlur?.()
            }}
            className={cn(
              SEL,
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.departmentCode && ERROR_INPUT_CLS
            )}
          >
            {p.departments.map((d) => (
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
            disabled={p.isReadOnly}
            value={p.glPeriod}
            onChange={(e) => p.onGlPeriodChange(e.target.value)}
            className={cn(
              "h-7 flex-1 min-w-0 px-1 text-center text-xs font-mono font-bold",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.glPeriod && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>วันที่จัดส่ง</span>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={p.isReadOnly}
              value={p.shipDate}
              onChange={p.onShipDateChange}
              className="h-7 text-xs"
              inputClassName={cn(p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.shipDate && ERROR_INPUT_CLS)}
            />
          </div>
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>เงื่อนไขขาย</span>
          <select
            disabled={p.isReadOnly}
            value={p.paymentType}
            onChange={(e) => p.onPaymentTypeChange(e.target.value as "S" | "C")}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="S">ขายเงินสด</option>
            <option value="C">ขายเงินเชื่อ</option>
          </select>
        </div>
      </div>

      {/* แถวที่ 3 (Inline): พนักงานขาย [ค้นหา][ล้าง] · คลังสินค้า · เครดิต (วัน) · การคิดภาษี · ประเภทภาษี */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>พนักงานขาย</span>
          <Input
            maxLength={isEditingSalesman ? 10 : 80}
            disabled={p.isReadOnly}
            value={isEditingSalesman ? p.salesmanCode : salesmanSingleDisplay}
            title={salesmanSingleDisplay}
            onFocus={(e) => {
              setIsEditingSalesman(true)
              requestAnimationFrame(() => e.target.select())
            }}
            onChange={(e) => p.onSalesmanChange(e.target.value.toUpperCase())}
            onBlur={() => {
              setIsEditingSalesman(false)
              p.onSalesmanBlur?.()
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                ;(e.target as HTMLInputElement).blur()
              } else if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                e.preventDefault()
                p.onOpenLookup("SALESMAN")
              }
            }}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-medium bg-white dark:bg-slate-800 disabled:opacity-100",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.salesmanCode && ERROR_INPUT_CLS
            )}
          />
          {!p.isReadOnly && (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => p.onOpenLookup("SALESMAN")}
                className={BTN_FIND}
              >
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => p.onSalesmanChange("")}
                className={BTN_CLR}
              >
                ล้าง
              </button>
            </>
          )}
        </div>

        <div className="md:col-span-2 flex items-center gap-2 min-w-0">
          <span className={LBL}>คลังสินค้า</span>
          <select
            disabled={p.isReadOnly}
            value={p.warehouse}
            onChange={(e) => {
              p.onWarehouseChange(e.target.value)
              p.onWarehouseBlur?.()
            }}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS, p.errorFields.warehouse && ERROR_INPUT_CLS)}
          >
            {p.warehouses.map((w) => (
              <option key={w.code} value={w.code}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>เครดิต (วัน)</span>
          <Input
            type="number"
            min={0}
            max={999}
            disabled={p.isReadOnly || p.paymentType === "S"}
            value={p.paymentType === "S" ? 0 : p.creditDays}
            onFocus={(e) => e.target.select()}
            onChange={(e) => p.onCreditDaysChange(Math.max(0, Number(e.target.value) || 0))}
            className={cn(
              "h-7 w-14 shrink-0 text-right text-xs font-mono",
              (p.isReadOnly || p.paymentType === "S") && HEADER_LOCKED_CLS
            )}
          />
          <span className={cn(LBL, "ml-1.5")}>วันถึงกำหนด</span>
          <Input
            disabled
            value={computeDueDateDmy(p.invoiceDate, p.paymentType === "S" ? 0 : p.creditDays)}
            title="คำนวณอัตโนมัติจากวันที่เอกสาร + จำนวนวันเครดิต"
            className={cn("h-7 flex-1 min-w-[72px] px-1 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className={cn("flex items-center gap-2 min-w-0", p.vatStatus !== "N" ? "md:col-span-2" : "md:col-span-4")}>
          <span className={LBL}>ภาษี</span>
          <select
            disabled={p.isReadOnly}
            value={p.vatStatus}
            onChange={(e) => p.onVatStatusChange(e.target.value as "Y" | "I" | "N")}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS)}
          >
            <option value="Y">แยก VAT 7%</option>
            <option value="I">รวม VAT 7%</option>
            <option value="N">ไม่คิด VAT</option>
          </select>
        </div>

        {p.vatStatus !== "N" && (
          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <span className={LBL}>ประเภทภาษี</span>
            <select
              disabled={p.isReadOnly}
              value={p.vatType}
              onChange={(e) => p.onVatTypeChange(e.target.value as "1" | "2")}
              className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS)}
            >
              <option value="1">ยื่นภาษีตามใบกำกับ</option>
              <option value="2">ภาษียังไม่ถึงกำหนด</option>
            </select>
          </div>
        )}
      </div>

      {/* แถวที่ 4 (Inline): สกุลเงิน + อัตราแลกเปลี่ยน · หมายเหตุ 1–3 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>สกุลเงิน</span>
          <select
            disabled={p.isReadOnly}
            value={p.currencyCode}
            onChange={(e) => p.onCurrencyCodeChange(e.target.value)}
            className={cn(SEL, p.isReadOnly && HEADER_LOCKED_CLS)}
          >
            {currencyOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>
          <span className={cn(LBL, "ml-2")}>อัตรา</span>
          <AS400AmountInput
            value={p.exchangeRate}
            decimals={4}
            disabled={p.isReadOnly || p.currencyCode === "BHT"}
            onChange={p.onExchangeRateChange}
            className={cn(
              "h-7 w-20 text-xs font-mono text-right shrink-0",
              (p.isReadOnly || p.currencyCode === "BHT") && HEADER_LOCKED_CLS
            )}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 1</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remark1}
            onChange={(e) => p.onRemark1Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 2</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remark2}
            onChange={(e) => p.onRemark2Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <span className={LBL}>หมายเหตุ 3</span>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remark3}
            onChange={(e) => p.onRemark3Change(e.target.value)}
            className={cn("h-7 flex-1 min-w-0 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {/* แถบคำเตือนสีแดงอ่อนภายในหน้าจอ */}
      {p.formError && (
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{p.formError}</span>
        </div>
      )}
    </div>
  )
}
