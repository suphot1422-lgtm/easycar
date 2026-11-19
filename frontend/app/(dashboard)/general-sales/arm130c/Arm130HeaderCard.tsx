"use client"

import React from "react"
import { AlertCircle, PackageCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import { CurrencyOption, ERROR_INPUT_CLS, HEADER_LOCKED_CLS, LookupOption } from "./types"
import { CodeLookupKind } from "./Arm130Modals"

interface Arm130HeaderCardProps {
  mode: "CREATE" | "EDIT" | "VIEW"
  isReadOnly: boolean
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  routes: LookupOption[]
  currencies: CurrencyOption[]
  accountTypeName?: string
  quickJumpDocNo?: string
  onQuickJumpDocNoChange?: (v: string) => void
  onQuickJumpSubmit?: () => void
  companyCode: string
  onCompanyChange: (v: string) => void
  branchCode: string
  onBranchChange: (v: string) => void
  glPeriod: string
  onGlPeriodChange: (v: string) => void
  onGlPeriodBlur?: () => void
  docNoDisplay: string
  invoiceDate: string
  onInvoiceDateChange: (v: string) => void
  shipDate: string
  onShipDateChange: (v: string) => void
  customerCode: string
  onCustomerCodeChange: (v: string) => void
  onCustomerBlur: () => void
  customerName: string
  customerEngName: string
  customerAddress1: string
  customerAddress2: string
  departmentCode: string
  onDepartmentChange: (v: string) => void
  onDepartmentBlur?: () => void
  deliveryMethod: string
  onDeliveryMethodChange: (v: string) => void
  shipFrom: string
  onShipFromChange: (v: string) => void
  onShipFromBlur?: () => void
  shipTo: string
  onShipToChange: (v: string) => void
  onShipToBlur?: () => void
  shipToCustomer: string
  onShipToCustomerChange: (v: string) => void
  onShipToCustomerBlur?: () => void
  shipToCustomerName: string
  creditDays: number
  onCreditDaysChange: (v: number) => void
  currencyCode: string
  onCurrencyCodeChange: (v: string) => void
  exchangeRate: number
  onExchangeRateChange: (v: number) => void
  refInvNo: string
  onRefInvNoChange: (v: string) => void
  refInvDate: string
  onRefInvDateChange: (v: string) => void
  refInvAmount: number
  onRefInvAmountChange: (v: number) => void
  installmentNo: number
  onInstallmentNoChange: (v: number) => void
  installmentTotal: string
  onInstallmentTotalChange: (v: string) => void
  conditionText: string
  onConditionTextChange: (v: string) => void
  vatStatus: "Y" | "N"
  onVatStatusChange: (v: "Y" | "N") => void
  vatType: "1" | "2"
  onVatTypeChange: (v: "1" | "2") => void
  remark1: string
  onRemark1Change: (v: string) => void
  remark2: string
  onRemark2Change: (v: string) => void
  remark3: string
  onRemark3Change: (v: string) => void
  onOpenLookup: (kind: Exclude<CodeLookupKind, null>) => void
  onOpenPendingSoModal: () => void
  formError: string
  errorFields: Record<string, boolean>
}

export function Arm130HeaderCard(p: Arm130HeaderCardProps) {
  const deptName = p.departments.find((d) => d.code === p.departmentCode)?.name || ""
  const shipFromName = p.routes.find((r) => r.code === p.shipFrom)?.name || ""
  const shipToName = p.routes.find((r) => r.code === p.shipTo)?.name || ""

  return (
    <div className="rounded-md border bg-card p-3 shadow-xs space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b">
        <div className="font-bold text-slate-800 dark:text-slate-100">
          ข้อมูลหัวเอกสารใบส่งสินค้า / ใบกำกับภาษีอ้างใบคำสั่งซื้อ
        </div>
        {!p.isReadOnly ? (
          <Button
            type="button"
            size="sm"
            onClick={p.onOpenPendingSoModal}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <PackageCheck className="w-3.5 h-3.5" />
            ดึงใบคำสั่งซื้อค้างส่ง (F4)
          </Button>
        ) : (
          p.onQuickJumpSubmit && (
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground">เรียกดูใบส่งสินค้าเลขที่</span>
              <Input
                maxLength={6}
                value={p.quickJumpDocNo ?? ""}
                onChange={(e) => p.onQuickJumpDocNoChange?.(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && p.onQuickJumpSubmit?.()}
                className={cn(
                  "h-7 w-24 text-center font-mono font-bold text-xs",
                  p.errorFields.jumpDocNo && ERROR_INPUT_CLS
                )}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={p.onQuickJumpSubmit}
                className="h-7 px-2.5 text-xs font-semibold"
              >
                เรียกดู
              </Button>
            </div>
          )
        )}
      </div>

      {/* แถวที่ 1: บริษัท, สาขา, งวดบัญชี, เลขที่ใบส่งสินค้า, วันที่ใบส่งสินค้า, วันที่จัดส่ง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-3 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">บริษัท</label>
            {p.mode === "CREATE" && (
              <button type="button" onClick={() => p.onOpenLookup("COMPANY")} className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold">
                ค้นหา (F2)
              </button>
            )}
          </div>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-input bg-background px-2 text-xs",
              p.mode !== "CREATE" && HEADER_LOCKED_CLS,
              p.errorFields.companyCode && ERROR_INPUT_CLS
            )}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">สาขา</label>
            {p.mode === "CREATE" && (
              <button type="button" onClick={() => p.onOpenLookup("BRANCH")} className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold">
                ค้นหา (F2)
              </button>
            )}
          </div>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.branchCode}
            onChange={(e) => p.onBranchChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-input bg-background px-2 text-xs",
              p.mode !== "CREATE" && HEADER_LOCKED_CLS,
              p.errorFields.branchCode && ERROR_INPUT_CLS
            )}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">งวดบัญชี</label>
          <Input
            maxLength={5}
            disabled={p.isReadOnly}
            value={p.glPeriod}
            onChange={(e) => p.onGlPeriodChange(e.target.value)}
            onBlur={p.onGlPeriodBlur}
            className={cn(
              "h-7 text-center text-xs font-mono font-bold",
              p.isReadOnly && HEADER_LOCKED_CLS,
              p.errorFields.glPeriod && ERROR_INPUT_CLS
            )}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เลขที่ใบส่งสินค้า</label>
          <Input
            disabled
            value={p.docNoDisplay}
            className={cn("h-7 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วันที่ใบส่งสินค้า *</label>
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

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วันที่จัดส่งสินค้า</label>
          <AS400DatePicker
            disabled={p.isReadOnly}
            value={p.shipDate}
            onChange={p.onShipDateChange}
            className="h-7 text-xs"
            inputClassName={cn(p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {/* แถวที่ 2: รหัสลูกค้า, ชื่อลูกค้า, ชื่อภาษาอังกฤษ, แผนก, ประเภทบัญชี */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-5 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">รหัสลูกค้า / ชื่อลูกค้า *</label>
            {!p.isReadOnly && (
              <button
                type="button"
                onClick={() => p.onOpenLookup("CUSTOMER")}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                ค้นหา (F2)
              </button>
            )}
          </div>
          <div className="flex gap-1">
            <Input
              maxLength={7}
              disabled={p.isReadOnly}
              value={p.customerCode}
              onChange={(e) => p.onCustomerCodeChange(e.target.value)}
              onBlur={p.onCustomerBlur}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                  e.preventDefault()
                  p.onOpenLookup("CUSTOMER")
                }
              }}
              className={cn(
                "h-7 w-24 text-xs font-mono font-bold",
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.customerCode && ERROR_INPUT_CLS
              )}
            />
            <Input
              disabled
              value={p.customerName}
              className={cn("h-7 flex-1 text-xs", HEADER_LOCKED_CLS)}
            />
          </div>
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ชื่อลูกค้าภาษาอังกฤษ</label>
          <Input disabled value={p.customerEngName} className={cn("h-7 text-xs", HEADER_LOCKED_CLS)} />
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">แผนก *</label>
            {!p.isReadOnly && (
              <button
                type="button"
                onClick={() => p.onOpenLookup("DEPARTMENT")}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                ค้นหา (F2)
              </button>
            )}
          </div>
          <div className="flex gap-1">
            <Input
              maxLength={2}
              disabled={p.isReadOnly}
              value={p.departmentCode}
              onChange={(e) => p.onDepartmentChange(e.target.value)}
              onBlur={p.onDepartmentBlur}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                  e.preventDefault()
                  p.onOpenLookup("DEPARTMENT")
                }
              }}
              className={cn(
                "h-7 w-12 text-center text-xs font-mono font-bold",
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.departmentCode && ERROR_INPUT_CLS
              )}
            />
            <Input disabled value={deptName} className={cn("h-7 flex-1 text-xs", HEADER_LOCKED_CLS)} />
          </div>
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">รหัสบัญชี</label>
          <Input
            disabled
            title={p.accountTypeName || ""}
            value={p.accountTypeName ? `${p.companyCode}-${p.departmentCode}` : `${p.companyCode}-${p.departmentCode}`}
            className={cn("h-7 text-center text-xs font-mono", HEADER_LOCKED_CLS)}
          />
        </div>
      </div>

      {/* แถวที่ 3: ที่อยู่ลูกค้า + ส่งมอบให้ลูกค้ารหัส */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-7 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ที่อยู่ลูกค้า</label>
          <div className="grid grid-cols-2 gap-1">
            <Input disabled value={p.customerAddress1} className={cn("h-7 text-xs", HEADER_LOCKED_CLS)} />
            <Input disabled value={p.customerAddress2} className={cn("h-7 text-xs", HEADER_LOCKED_CLS)} />
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">สถานที่ส่งมอบ (รหัสลูกค้าปลายทาง)</label>
            {!p.isReadOnly && (
              <button
                type="button"
                onClick={() => p.onOpenLookup("SHIP_TO_CUSTOMER")}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                ค้นหา (F2)
              </button>
            )}
          </div>
          <div className="flex gap-1">
            <Input
              maxLength={7}
              disabled={p.isReadOnly}
              value={p.shipToCustomer}
              onChange={(e) => p.onShipToCustomerChange(e.target.value)}
              onBlur={p.onShipToCustomerBlur}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                  e.preventDefault()
                  p.onOpenLookup("SHIP_TO_CUSTOMER")
                }
              }}
              className={cn(
                "h-7 w-24 text-xs font-mono font-bold",
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.shipToCustomer && ERROR_INPUT_CLS
              )}
            />
            <Input
              disabled
              value={p.shipToCustomerName}
              className={cn("h-7 flex-1 text-xs", HEADER_LOCKED_CLS)}
            />
          </div>
        </div>
      </div>
      {/* แถวที่ 4: วิธีจัดส่ง, ต้นทางจัดส่ง, ปลายทางจัดส่ง, เครดิต, สกุลเงิน, อัตราแลกเปลี่ยน */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วิธีจัดส่ง</label>
          <select
            disabled={p.isReadOnly}
            value={p.deliveryMethod}
            onChange={(e) => p.onDeliveryMethodChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-input bg-background px-2 text-xs",
              p.isReadOnly && HEADER_LOCKED_CLS
            )}
          >
            <option value="L">ทางบก</option>
            <option value="S">ทางเรือ</option>
            <option value="A">ทางอากาศ</option>
            <option value="P">ทางโทรศัพท์</option>
            <option value="T">ทางโทรสาร</option>
          </select>
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">ต้นทางจัดส่ง</label>
            {!p.isReadOnly && (
              <button
                type="button"
                onClick={() => p.onOpenLookup("SHIP_FROM")}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                ค้นหา (F2)
              </button>
            )}
          </div>
          <div className="flex gap-1">
            <Input
              maxLength={4}
              disabled={p.isReadOnly}
              value={p.shipFrom}
              onChange={(e) => p.onShipFromChange(e.target.value.toUpperCase())}
              onBlur={p.onShipFromBlur}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                  e.preventDefault()
                  p.onOpenLookup("SHIP_FROM")
                }
              }}
              className={cn(
                "h-7 w-14 text-center text-xs font-mono font-bold",
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.shipFrom && ERROR_INPUT_CLS
              )}
            />
            <Input disabled value={shipFromName} className={cn("h-7 flex-1 text-xs", HEADER_LOCKED_CLS)} />
          </div>
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <label className="font-medium text-muted-foreground">ปลายทางจัดส่ง</label>
            {!p.isReadOnly && (
              <button
                type="button"
                onClick={() => p.onOpenLookup("SHIP_TO_ROUTE")}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                ค้นหา (F2)
              </button>
            )}
          </div>
          <div className="flex gap-1">
            <Input
              maxLength={4}
              disabled={p.isReadOnly}
              value={p.shipTo}
              onChange={(e) => p.onShipToChange(e.target.value.toUpperCase())}
              onBlur={p.onShipToBlur}
              onKeyDown={(e) => {
                if ((e.key === "F2" || e.key === "F4") && !p.isReadOnly) {
                  e.preventDefault()
                  p.onOpenLookup("SHIP_TO_ROUTE")
                }
              }}
              className={cn(
                "h-7 w-14 text-center text-xs font-mono font-bold",
                p.isReadOnly && HEADER_LOCKED_CLS,
                p.errorFields.shipTo && ERROR_INPUT_CLS
              )}
            />
            <Input disabled value={shipToName} className={cn("h-7 flex-1 text-xs", HEADER_LOCKED_CLS)} />
          </div>
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เครดิต (วัน)</label>
          <Input
            type="number"
            min={0}
            max={999}
            disabled={p.isReadOnly}
            value={p.creditDays}
            onFocus={(e) => e.target.select()}
            onChange={(e) => p.onCreditDaysChange(parseInt(e.target.value, 10) || 0)}
            className={cn("h-7 text-right text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">สกุลเงิน</label>
          <select
            disabled={p.isReadOnly}
            value={p.currencyCode}
            onChange={(e) => p.onCurrencyCodeChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-input bg-background px-1.5 text-xs",
              p.isReadOnly && HEADER_LOCKED_CLS
            )}
          >
            {(p.currencies.length > 0 ? p.currencies : [{ code: "BHT", name: "บาท", rate: 1 }]).map((cu) => (
              <option key={cu.code} value={cu.code}>
                {cu.code} — {cu.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">อัตราแลกเปลี่ยน</label>
          <Input
            type="number"
            min={0.0001}
            step="0.0001"
            disabled={p.isReadOnly || p.currencyCode === "BHT"}
            value={p.exchangeRate}
            onFocus={(e) => e.target.select()}
            onChange={(e) => p.onExchangeRateChange(Number(e.target.value) || 1)}
            className={cn(
              "h-7 text-right text-xs font-mono",
              (p.isReadOnly || p.currencyCode === "BHT") && HEADER_LOCKED_CLS
            )}
          />
        </div>
      </div>

      {/* แถวที่ 5: เอกสารอ้างอิง, งวดส่ง, เงื่อนไขการค้า, การคิดภาษีมูลค่าเพิ่ม และประเภทเอกสารภาษี */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เลขที่เอกสารอ้างอิง</label>
          <Input
            maxLength={15}
            disabled={p.isReadOnly}
            value={p.refInvNo}
            onChange={(e) => p.onRefInvNoChange(e.target.value)}
            className={cn("h-7 text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วันที่เอกสารอ้างอิง</label>
          <AS400DatePicker
            disabled={p.isReadOnly}
            value={p.refInvDate}
            onChange={p.onRefInvDateChange}
            className="h-7 text-xs"
            inputClassName={cn(p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ยอดเงินตามเอกสารอ้างอิง</label>
          <Input
            type="number"
            min={0}
            step="0.01"
            disabled={p.isReadOnly}
            value={p.refInvAmount}
            onFocus={(e) => e.target.select()}
            onChange={(e) => p.onRefInvAmountChange(Number(e.target.value) || 0)}
            className={cn("h-7 text-right text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">งวดส่งที่ / จากทั้งหมด</label>
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={0}
              max={999}
              disabled={p.isReadOnly}
              value={p.installmentNo}
              onFocus={(e) => e.target.select()}
              onChange={(e) => p.onInstallmentNoChange(parseInt(e.target.value, 10) || 0)}
              className={cn("h-7 w-14 text-right text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
            />
            <span className="text-muted-foreground">/</span>
            <Input
              maxLength={7}
              disabled={p.isReadOnly}
              value={p.installmentTotal}
              onChange={(e) => p.onInstallmentTotalChange(e.target.value)}
              className={cn("h-7 flex-1 text-xs font-mono", p.isReadOnly && HEADER_LOCKED_CLS)}
            />
          </div>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">การคิดภาษีมูลค่าเพิ่ม</label>
          <select
            disabled={p.isReadOnly}
            value={p.vatStatus}
            onChange={(e) => p.onVatStatusChange(e.target.value as "Y" | "N")}
            className={cn(
              "h-7 rounded border border-input bg-background px-2 text-xs",
              p.isReadOnly && HEADER_LOCKED_CLS
            )}
          >
            <option value="Y">คิดภาษีมูลค่าเพิ่ม</option>
            <option value="N">ไม่คิดภาษีมูลค่าเพิ่ม</option>
          </select>
        </div>

        {p.vatStatus === "Y" && (
          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-muted-foreground">ประเภทเอกสารภาษี</label>
            <select
              disabled={p.isReadOnly}
              value={p.vatType}
              onChange={(e) => p.onVatTypeChange(e.target.value as "1" | "2")}
              className={cn(
                "h-7 rounded border border-input bg-background px-2 text-xs",
                p.isReadOnly && HEADER_LOCKED_CLS
              )}
            >
              <option value="1">1 — ใบกำกับภาษี</option>
              <option value="2">2 — ใบส่งสินค้า (ภาษียังไม่ถึงกำหนด)</option>
            </select>
          </div>
        )}
      </div>

      {/* แถวที่ 6: เงื่อนไขการค้า และหมายเหตุหัวเอกสาร 1–3 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เงื่อนไขการส่งมอบ / การค้า</label>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.conditionText}
            onChange={(e) => p.onConditionTextChange(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">หมายเหตุหัวเอกสาร 1</label>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remark1}
            onChange={(e) => p.onRemark1Change(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">หมายเหตุหัวเอกสาร 2</label>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remark2}
            onChange={(e) => p.onRemark2Change(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
          />
        </div>
        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">หมายเหตุหัวเอกสาร 3</label>
          <Input
            maxLength={30}
            disabled={p.isReadOnly}
            value={p.remark3}
            onChange={(e) => p.onRemark3Change(e.target.value)}
            className={cn("h-7 text-xs", p.isReadOnly && HEADER_LOCKED_CLS)}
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
