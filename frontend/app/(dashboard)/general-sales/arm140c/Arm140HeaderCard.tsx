"use client"

import React from "react"
import { AlertCircle, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn } from "@/lib/utils"
import { CurrencyOption, ERROR_INPUT_CLS, LOCKED_INPUT_CLS, LookupOption } from "./types"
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
  vatStatus: "Y" | "N"
  onVatStatusChange: (v: "Y" | "N") => void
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

export function Arm140HeaderCard(p: Arm140HeaderCardProps) {
  const deptName = p.departments.find((d) => d.code === p.departmentCode)?.name || ""
  const whsName = p.warehouses.find((w) => w.code === p.warehouse)?.name || ""
  const smnName = p.salesmen.find((s) => s.code === p.salesmanCode)?.name || ""
  const routeName = p.routes.find((r) => r.code === p.routeCode)?.name || ""

  return (
    <div className="rounded-md border bg-card p-3 shadow-xs space-y-2 text-xs">
      <div className="pb-1.5 border-b flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารใบส่งสินค้า / ใบกำกับภาษีไม่อ้างอิงใบคำสั่งซื้อลูกค้า
        </span>
        {p.mode === "VIEW" && p.onQuickJumpSubmit && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">เรียกดูเลขที่อื่น:</span>
            <Input
              value={p.quickJumpDocNo || ""}
              onChange={(e) => p.onQuickJumpDocNoChange?.(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && p.onQuickJumpSubmit?.()}
              placeholder="กรอกเลขที่เอกสาร..."
              className="h-6 w-32 text-xs font-mono"
            />
            <Button type="button" size="sm" variant="outline" onClick={p.onQuickJumpSubmit} className="h-6 px-2 text-[11px]">
              เรียกดู
            </Button>
          </div>
        )}
      </div>

      {/* แถวที่ 1: บริษัท, สาขา, ประเภทเอกสาร, งวดบัญชี, เลขที่เอกสาร, วันที่เอกสาร, วันที่จัดส่ง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">บริษัท</label>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.companyCode}
            onChange={(e) => p.onCompanyChange(e.target.value)}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.mode !== "CREATE" && LOCKED_INPUT_CLS)}
          >
            {p.companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">สาขา</label>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.branchCode}
            onChange={(e) => p.onBranchChange(e.target.value)}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.mode !== "CREATE" && LOCKED_INPUT_CLS)}
          >
            {p.branches.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ประเภทเอกสาร</label>
          <select
            disabled={p.mode !== "CREATE"}
            value={p.docType}
            onChange={(e) => p.onDocTypeChange(e.target.value as "112" | "111")}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.mode !== "CREATE" && LOCKED_INPUT_CLS)}
          >
            <option value="112">ใบส่งสินค้า / ใบกำกับภาษี</option>
            <option value="111">ใบส่งสินค้าขายเงินสด</option>
          </select>
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">งวดบัญชี</label>
          <Input
            disabled={p.isReadOnly}
            value={p.glPeriod}
            onChange={(e) => p.onGlPeriodChange(e.target.value)}
            placeholder="ดด/ปป"
            className={cn("h-7 text-xs font-mono text-center px-1.5", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.glPeriod && ERROR_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เลขที่ใบกำกับ</label>
          <Input disabled value={p.docNoDisplay} className={cn("h-7 text-xs font-mono text-center px-1.5", LOCKED_INPUT_CLS)} />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วันที่ใบกำกับ *</label>
          <AS400DatePicker
            disabled={p.isReadOnly}
            value={p.invoiceDate}
            onChange={p.onInvoiceDateChange}
            className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.invoiceDate && ERROR_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วันที่จัดส่ง</label>
          <AS400DatePicker
            disabled={p.isReadOnly}
            value={p.shipDate}
            onChange={p.onShipDateChange}
            className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.shipDate && ERROR_INPUT_CLS)}
          />
        </div>
      </div>

      {/* แถวที่ 2: ประเภทผู้ซื้อ, รหัสผู้ซื้อ, ชื่อผู้ซื้อ, แผนก */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ประเภทผู้ซื้อ</label>
          <select
            disabled={p.isReadOnly}
            value={p.customerType}
            onChange={(e) => p.onCustomerTypeChange(e.target.value as "2" | "1")}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          >
            <option value="2">ลูกค้าทั่วไป</option>
            <option value="1">พนักงาน</option>
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">รหัสผู้ซื้อ *</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.customerCode}
              onChange={(e) => p.onCustomerCodeChange(e.target.value.toUpperCase())}
              onBlur={p.onCustomerBlur}
              placeholder="ระบุรหัส..."
              className={cn("h-7 text-xs font-mono", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.customerCode && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => p.onOpenLookup(p.customerType === "1" ? "EMPLOYEE" : "CUSTOMER")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ชื่อผู้ซื้อ / ลูกหนี้</label>
          <Input disabled value={p.customerName || "-"} className={cn("h-7 text-xs", LOCKED_INPUT_CLS)} />
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">แผนก *</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.departmentCode}
              onChange={(e) => p.onDepartmentChange(e.target.value.toUpperCase())}
              onBlur={p.onDepartmentBlur}
              className={cn("h-7 w-14 text-xs font-mono text-center shrink-0", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.departmentCode && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenLookup("DEPARTMENT")} className="h-7 px-2 shrink-0">
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
            <Input disabled value={deptName || "-"} className={cn("h-7 text-xs flex-1", LOCKED_INPUT_CLS)} />
          </div>
        </div>
      </div>

      {/* แถวที่ 3: ที่อยู่ผู้ซื้อ และ ออกใบกำกับภาษีในนาม */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-5 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ที่อยู่ผู้ซื้อ</label>
          <Input
            disabled
            value={[p.customerAddress1, p.customerAddress2].filter(Boolean).join(" ") || "-"}
            className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ประเภทผู้รับใบกำกับ</label>
          <select
            disabled={p.isReadOnly}
            value={p.refCustomerType}
            onChange={(e) => p.onRefCustomerTypeChange(e.target.value as "2" | "1")}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          >
            <option value="2">ลูกค้าทั่วไป</option>
            <option value="1">พนักงาน</option>
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ออกใบกำกับในนาม</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.refCustomerCode}
              onChange={(e) => p.onRefCustomerCodeChange(e.target.value.toUpperCase())}
              onBlur={p.onRefCustomerBlur}
              placeholder={p.customerCode || "เหมือนผู้ซื้อ"}
              className={cn("h-7 text-xs font-mono", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.refCustomerCode && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => p.onOpenLookup(p.refCustomerType === "1" ? "BILL_TO_EMPLOYEE" : "BILL_TO_CUSTOMER")}
                className="h-7 px-2 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ชื่อผู้รับในใบกำกับภาษี</label>
          <Input disabled value={p.refCustomerName || p.customerName || "-"} className={cn("h-7 text-xs", LOCKED_INPUT_CLS)} />
        </div>
      </div>

      {/* แถวที่ 4: เงื่อนไขชำระเงิน, เครดิตวัน, พนักงานขาย, คลังสินค้า, วิธีจัดส่ง, เส้นทางจัดส่ง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เงื่อนไขการขาย</label>
          <select
            disabled={p.isReadOnly}
            value={p.paymentType}
            onChange={(e) => p.onPaymentTypeChange(e.target.value as "S" | "C")}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          >
            <option value="S">ขายเงินสด</option>
            <option value="C">ขายเชื่อ</option>
          </select>
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เครดิต (วัน)</label>
          <Input
            type="number"
            min={0}
            max={999}
            disabled={p.isReadOnly || p.paymentType === "S"}
            value={p.paymentType === "S" ? 0 : p.creditDays}
            onFocus={(e) => e.target.select()}
            onChange={(e) => p.onCreditDaysChange(Math.max(0, Number(e.target.value) || 0))}
            className={cn("h-7 text-xs font-mono text-right px-1.5", (p.isReadOnly || p.paymentType === "S") && LOCKED_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">พนักงานขาย</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.salesmanCode}
              onChange={(e) => p.onSalesmanChange(e.target.value.toUpperCase())}
              onBlur={p.onSalesmanBlur}
              placeholder="รหัส"
              className={cn("h-7 w-16 text-xs font-mono shrink-0", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.salesmanCode && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenLookup("SALESMAN")} className="h-7 px-2 shrink-0">
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
            <Input disabled value={smnName || "-"} className={cn("h-7 text-xs flex-1", LOCKED_INPUT_CLS)} />
          </div>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">คลังสินค้าหลัก</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.warehouse}
              onChange={(e) => p.onWarehouseChange(e.target.value.toUpperCase())}
              onBlur={p.onWarehouseBlur}
              className={cn("h-7 w-14 text-xs font-mono text-center shrink-0", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.warehouse && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenLookup("WAREHOUSE")} className="h-7 px-2 shrink-0">
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
            <Input disabled value={whsName || "-"} className={cn("h-7 text-xs flex-1", LOCKED_INPUT_CLS)} />
          </div>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">วิธีการจัดส่ง</label>
          <select
            disabled={p.isReadOnly}
            value={p.deliveryMethod}
            onChange={(e) => p.onDeliveryMethodChange(e.target.value)}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          >
            <option value="L">ขนส่งทางบก</option>
            <option value="S">ขนส่งทางเรือ</option>
            <option value="A">ขนส่งทางอากาศ</option>
          </select>
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">เส้นทาง</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.routeCode}
              onChange={(e) => p.onRouteCodeChange(e.target.value.toUpperCase())}
              onBlur={p.onRouteBlur}
              placeholder="รหัส"
              className={cn("h-7 w-14 text-xs font-mono px-1.5 shrink-0", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.routeCode && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenLookup("ROUTE")} className="h-7 px-2 shrink-0">
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
            <Input disabled value={routeName || "-"} className={cn("h-7 text-xs flex-1", LOCKED_INPUT_CLS)} />
          </div>
        </div>
      </div>

      {/* แถวที่ 5: สกุลเงิน, อัตราแลกเปลี่ยน, ภาษีมูลค่าเพิ่ม, ประเภทยื่นภาษี, เลขที่ใบคำขอซื้อรถ, เลขตัวถัง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">สกุลเงิน</label>
          <select
            disabled={p.isReadOnly}
            value={p.currencyCode}
            onChange={(e) => p.onCurrencyCodeChange(e.target.value)}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs font-mono", p.isReadOnly && LOCKED_INPUT_CLS)}
          >
            {p.currencies.length > 0 ? (
              p.currencies.map((cu) => (
                <option key={cu.code} value={cu.code}>
                  {cu.code} — {cu.name}
                </option>
              ))
            ) : (
              <option value="BHT">BHT — เงินบาท</option>
            )}
          </select>
        </div>

        <div className="md:col-span-1 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">อัตราแลกเปลี่ยน</label>
          <AS400AmountInput
            decimals={4}
            disabled={p.isReadOnly || p.currencyCode === "BHT"}
            value={p.exchangeRate}
            onChange={p.onExchangeRateChange}
            className={cn("h-7 text-xs", (p.isReadOnly || p.currencyCode === "BHT") && LOCKED_INPUT_CLS)}
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">ภาษีมูลค่าเพิ่ม</label>
          <select
            disabled={p.isReadOnly}
            value={p.vatStatus}
            onChange={(e) => p.onVatStatusChange(e.target.value as "Y" | "N")}
            className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          >
            <option value="Y">คิดภาษีมูลค่าเพิ่ม 7%</option>
            <option value="N">ไม่คิดภาษีมูลค่าเพิ่ม</option>
          </select>
        </div>

        {p.vatStatus === "Y" && (
          <div className="md:col-span-2 flex flex-col gap-0.5">
            <label className="font-medium text-muted-foreground">ประเภทยื่นภาษี</label>
            <select
              disabled={p.isReadOnly}
              value={p.vatType}
              onChange={(e) => p.onVatTypeChange(e.target.value as "1" | "2")}
              className={cn("h-7 rounded border border-input bg-background px-2 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
            >
              <option value="1">ยื่นภาษีตามใบกำกับ</option>
              <option value="2">ภาษีขายยังไม่ถึงกำหนด</option>
            </select>
          </div>
        )}

        <div className={cn("flex flex-col gap-0.5", p.vatStatus === "Y" ? "md:col-span-2" : "md:col-span-3")}>
          <label className="font-medium text-muted-foreground">เลขที่ใบคำขอซื้อรถ</label>
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={0}
              disabled={p.isReadOnly}
              value={p.vehicleRequestNo || ""}
              placeholder="ไม่อ้างอิง"
              onChange={(e) => p.onVehicleRequestNoChange(Math.max(0, Number(e.target.value) || 0))}
              onBlur={p.onVehicleRequestBlur}
              className={cn("h-7 text-xs font-mono", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.vehicleRequestNo && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenLookup("VEHICLE_REQUEST")} className="h-7 px-2 shrink-0">
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className={cn("flex flex-col gap-0.5", p.vatStatus === "Y" ? "md:col-span-3" : "md:col-span-4")}>
          <label className="font-medium text-muted-foreground">เลขตัวถังรถยนต์</label>
          <div className="flex items-center gap-1">
            <Input
              disabled={p.isReadOnly}
              value={p.chassisNo}
              onChange={(e) => p.onChassisNoChange(e.target.value.toUpperCase())}
              onBlur={p.onChassisBlur}
              placeholder="ระบุเลขตัวถัง (ถ้ามี)"
              className={cn("h-7 text-xs font-mono", p.isReadOnly && LOCKED_INPUT_CLS, p.errorFields.chassisNo && ERROR_INPUT_CLS)}
            />
            {!p.isReadOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenLookup("CHASSIS")} className="h-7 px-2 shrink-0">
                <Search className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* แถวที่ 6: คำอธิบายรายการพิมพ์บนใบกำกับภาษี บรรทัดที่ 1 - 3 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-4 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">คำอธิบายพิมพ์บรรทัดที่ 1</label>
          <Input
            disabled={p.isReadOnly}
            maxLength={30}
            value={p.remark1}
            onChange={(e) => p.onRemark1Change(e.target.value)}
            placeholder="รายละเอียดเพิ่มเติมบรรทัดที่ 1"
            className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          />
        </div>
        <div className="md:col-span-4 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">คำอธิบายพิมพ์บรรทัดที่ 2</label>
          <Input
            disabled={p.isReadOnly}
            maxLength={30}
            value={p.remark2}
            onChange={(e) => p.onRemark2Change(e.target.value)}
            placeholder="รายละเอียดเพิ่มเติมบรรทัดที่ 2"
            className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
          />
        </div>
        <div className="md:col-span-4 flex flex-col gap-0.5">
          <label className="font-medium text-muted-foreground">คำอธิบายพิมพ์บรรทัดที่ 3 (งวดสัญญา)</label>
          <Input
            disabled={p.isReadOnly}
            maxLength={30}
            value={p.remark3}
            onChange={(e) => p.onRemark3Change(e.target.value)}
            placeholder="รายละเอียดเพิ่มเติมบรรทัดที่ 3"
            className={cn("h-7 text-xs", p.isReadOnly && LOCKED_INPUT_CLS)}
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
