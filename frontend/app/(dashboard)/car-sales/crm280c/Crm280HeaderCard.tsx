"use client"

import { AlertCircle, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  BRANCH_CASH_BANK,
  BranchOption,
  CompanyOption,
  OtherReceiptFormState,
  PAY_CATEGORY_OPTIONS,
  PAYMENT_METHOD_OPTIONS,
} from "./types"

interface Crm280HeaderCardProps {
  formData: OtherReceiptFormState
  isReadOnly: boolean
  isEditMode: boolean
  companies: CompanyOption[]
  branches: BranchOption[]
  formError: string
  fieldErrors: Record<string, boolean>
  onUpdateField: (patch: Partial<OtherReceiptFormState>, clearKeys?: string[]) => void
  onOpenOrderLookup: () => void
  onOpenPayerLookup: () => void
  onOpenBankLookup: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Crm280HeaderCard({
  formData,
  isReadOnly,
  isEditMode,
  companies,
  branches,
  formError,
  fieldErrors,
  onUpdateField,
  onOpenOrderLookup,
  onOpenPayerLookup,
  onOpenBankLookup,
}: Crm280HeaderCardProps) {
  const filteredBranches = branches.filter((b) => b.company_code === formData.company_code)
  const isChequeOrTransfer = formData.payment_type === "2" || formData.payment_type === "3"

  const handlePayCategoryChange = (val: string) => {
    const patch: Partial<OtherReceiptFormState> = { pay_category: val }
    if (val === "1") {
      patch.customer_type = "2"
      patch.customer_code = "2994499"
      patch.customer_name = "เงินรับอื่นๆ ทั่วไป"
      patch.order_no = 0
      patch.chassis_no = ""
      patch.model_name = ""
    } else if (val === "2") {
      patch.customer_type = "2"
      patch.customer_code = "2995599"
      patch.customer_name = "เงินรับค่าจองรถยนต์"
    } else if (val === "3" && (formData.customer_code === "2994499" || formData.customer_code === "2995599")) {
      patch.customer_code = ""
      patch.customer_name = ""
      patch.customer_address = ""
    }
    onUpdateField(patch, ["customer_code", "customer_name"])
  }

  const handlePaymentTypeChange = (val: string) => {
    const patch: Partial<OtherReceiptFormState> = { payment_type: val }
    if (val === "1") {
      const defBank = BRANCH_CASH_BANK[formData.branch_code] || "SUR"
      patch.bank_code = formData.bank_code || defBank
      patch.cheque_no = ""
      patch.cheque_date = ""
      patch.clearing_type = ""
    } else if (val === "2" || val === "3") {
      patch.clearing_type = formData.clearing_type || "L"
      patch.cheque_date = formData.cheque_date || formData.receipt_date
    } else {
      patch.cheque_no = ""
      patch.cheque_date = ""
      patch.clearing_type = ""
    }
    onUpdateField(patch, ["bank_code", "cheque_no", "cheque_date", "clearing_type"])
  }

  return (
    <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-2.5 space-y-2">
      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1">
        1. ข้อมูลหัวเอกสารและรายละเอียดการรับเงิน
      </div>

      {/* แถวที่ 1 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท</span>
          <select
            disabled={isReadOnly || isEditMode}
            value={formData.company_code}
            onChange={(e) => onUpdateField({ company_code: e.target.value })}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800"
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา</span>
          <select
            disabled={isReadOnly || isEditMode}
            value={formData.branch_code}
            onChange={(e) => onUpdateField({ branch_code: e.target.value })}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800"
          >
            {filteredBranches.map((b) => (
              <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขที่ใบรับเงิน</span>
          <Input
            readOnly
            value={formData.doc_no ? String(formData.doc_no).padStart(6, "0") : "รันอัตโนมัติ"}
            className="h-7 flex-1 font-mono font-bold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วันที่รับเงิน *</span>
          <AS400DatePicker
            disabled={isReadOnly}
            value={formData.receipt_date}
            onChange={(v) => onUpdateField({ receipt_date: v }, ["receipt_date"])}
            inputClassName={cn("h-7 w-full text-xs", fieldErrors.receipt_date && ERR_CLS)}
          />
        </div>
      </div>

      {/* แถวที่ 2: ประเภทการรับ + อ้างอิงใบสั่งจอง (ถ้าเลือกประเภท 2) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs items-center">
        <div className="md:col-span-4 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทการรับ</span>
          <select
            disabled={isReadOnly}
            value={formData.pay_category}
            onChange={(e) => handlePayCategoryChange(e.target.value)}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800"
          >
            {PAY_CATEGORY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ใบสั่งจอง</span>
          <Input
            disabled={isReadOnly || formData.pay_category !== "2"}
            value={formData.order_no ? `${formData.order_year}/${String(formData.order_no).padStart(6, "0")}` : ""}
            readOnly
            placeholder={formData.pay_category === "2" ? "กดค้นหาใบสั่งจอง..." : "ไม่ใช้อ้างอิง"}
            className="h-7 flex-1 min-w-0 font-mono text-xs bg-slate-50 dark:bg-slate-800"
          />
          {!isReadOnly && formData.pay_category === "2" && (
            <Button
              type="button"
              size="sm"
              onClick={onOpenOrderLookup}
              className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs shrink-0"
            >
              <Search className="w-3.5 h-3.5 mr-1" />
              ค้นหา
            </Button>
          )}
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขตัวถัง</span>
          <Input
            readOnly
            value={formData.chassis_no ? `${formData.chassis_no}${formData.model_name ? ` (${formData.model_name})` : ""}` : ""}
            placeholder="-"
            className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800"
          />
        </div>
      </div>

      {/* แถวที่ 3: ประเภทผู้จ่าย + ผู้จ่าย / คู่ค้า */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs items-center">
        <div className="md:col-span-4 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทผู้จ่าย</span>
          <select
            disabled={isReadOnly}
            value={formData.customer_type}
            onChange={(e) => onUpdateField({ customer_type: e.target.value })}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800"
          >
            <option value="2">2 — ลูกค้า / ลูกหนี้</option>
            <option value="1">1 — พนักงาน</option>
          </select>
        </div>

        <div className="md:col-span-8 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ผู้จ่าย / คู่ค้า *</span>
          <Input
            disabled={isReadOnly}
            value={
              formData.customer_code
                ? `${formData.customer_code}${formData.customer_name ? ` - ${formData.customer_name}` : ""}`
                : formData.customer_name
            }
            onChange={(e) => {
              const v = e.target.value
              onUpdateField({ customer_name: v, customer_code: formData.customer_code || "" }, ["customer_code", "customer_name"])
            }}
            placeholder="ระบุรหัสหรือกดค้นหาผู้จ่าย..."
            className={cn("h-7 flex-1 min-w-0 text-xs", (fieldErrors.customer_code || fieldErrors.customer_name) && ERR_CLS)}
          />
          {!isReadOnly && (
            <>
              <Button
                type="button"
                size="sm"
                onClick={onOpenPayerLookup}
                className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs shrink-0"
              >
                <Search className="w-3.5 h-3.5 mr-1" />
                ค้นหา
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onUpdateField({ customer_code: "", customer_name: "", customer_address: "" })}
                className="h-7 px-2 text-xs shrink-0"
              >
                <X className="w-3.5 h-3.5 mr-0.5" />
                ล้าง
              </Button>
            </>
          )}
        </div>
      </div>

      {/* แถวที่ 4: วิธีรับเงิน + จำนวนเงิน + ธนาคาร */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs items-center">
        <div className="md:col-span-3 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วิธีรับเงิน *</span>
          <select
            disabled={isReadOnly}
            value={formData.payment_type}
            onChange={(e) => handlePaymentTypeChange(e.target.value)}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800"
          >
            {PAYMENT_METHOD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">จำนวนเงิน *</span>
          <Input
            type="number"
            step="0.01"
            min="0"
            disabled={isReadOnly}
            value={formData.amount || ""}
            onChange={(e) => onUpdateField({ amount: parseFloat(e.target.value) || 0 }, ["amount"])}
            placeholder="0.00"
            className={cn("h-7 flex-1 min-w-0 text-right font-mono font-bold text-xs", fieldErrors.amount && ERR_CLS)}
          />
        </div>

        <div className="md:col-span-6 flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ธนาคาร *</span>
          <Input
            readOnly
            disabled={isReadOnly}
            value={formData.bank_code ? `${formData.bank_code}${formData.bank_name ? ` - ${formData.bank_name}` : ""}` : ""}
            placeholder="กดค้นหารหัสธนาคาร..."
            className={cn("h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800", fieldErrors.bank_code && ERR_CLS)}
          />
          {!isReadOnly && (
            <Button
              type="button"
              size="sm"
              onClick={onOpenBankLookup}
              className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs shrink-0"
            >
              <Search className="w-3.5 h-3.5 mr-1" />
              ค้นหา
            </Button>
          )}
        </div>
      </div>

      {/* แถวที่ 5: รายละเอียดเช็ค/โอน (เมื่อเลือกเช็คหรือโอน) + หมายเหตุ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 text-xs items-center">
        {isChequeOrTransfer && (
          <>
            <div className="md:col-span-2 flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เคลียริ่ง *</span>
              <select
                disabled={isReadOnly}
                value={formData.clearing_type || "L"}
                onChange={(e) => onUpdateField({ clearing_type: e.target.value }, ["clearing_type"])}
                className={cn("h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs", fieldErrors.clearing_type && ERR_CLS)}
              >
                <option value="L">L — ในเขต</option>
                <option value="U">U — นอกเขต</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขที่เช็ค *</span>
              <Input
                disabled={isReadOnly}
                maxLength={8}
                value={formData.cheque_no}
                onChange={(e) => onUpdateField({ cheque_no: e.target.value }, ["cheque_no"])}
                placeholder="เลขที่เช็ค/อ้างอิง"
                className={cn("h-7 flex-1 min-w-0 font-mono text-xs", fieldErrors.cheque_no && ERR_CLS)}
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วันที่เช็ค *</span>
              <AS400DatePicker
                disabled={isReadOnly}
                value={formData.cheque_date}
                onChange={(v) => onUpdateField({ cheque_date: v }, ["cheque_date"])}
                inputClassName={cn("h-7 w-full text-xs", fieldErrors.cheque_date && ERR_CLS)}
              />
            </div>
          </>
        )}

        <div className={cn("flex items-center gap-2", isChequeOrTransfer ? "md:col-span-4" : formData.pay_category === "3" ? "md:col-span-4" : "md:col-span-6")}>
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทบริการ</span>
          <Input
            disabled={isReadOnly}
            maxLength={50}
            value={formData.service_type_desc || ""}
            onChange={(e) => {
              const val = e.target.value
              onUpdateField({
                service_type_desc: val,
                narration: formData.narration ? formData.narration : val,
              })
            }}
            placeholder="ระบุประเภทบริการ..."
            className="h-7 flex-1 min-w-0 text-xs"
          />
        </div>

        {formData.pay_category === "3" && (
          <div className="md:col-span-3 flex items-center gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บัญชีเครดิต</span>
            <Input
              disabled={isReadOnly}
              maxLength={10}
              value={formData.credit_account_code || ""}
              onChange={(e) => onUpdateField({ credit_account_code: e.target.value })}
              placeholder="รหัสบัญชี 6 หลัก (ถ้ามี)"
              className="h-7 flex-1 min-w-0 font-mono text-xs"
            />
          </div>
        )}

        <div className={cn("flex items-center gap-2", isChequeOrTransfer ? "md:col-span-12" : formData.pay_category === "3" ? "md:col-span-5" : "md:col-span-6")}>
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">หมายเหตุ</span>
          <Input
            disabled={isReadOnly}
            maxLength={60}
            value={formData.narration}
            onChange={(e) => onUpdateField({ narration: e.target.value })}
            placeholder="ระบุรายละเอียดการรับเงิน..."
            className="h-7 flex-1 min-w-0 text-xs"
          />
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
