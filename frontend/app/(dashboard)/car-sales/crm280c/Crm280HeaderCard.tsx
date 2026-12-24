"use client"

import { AlertCircle, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  BRANCH_CASH_BANK,
  BranchOption,
  CompanyOption,
  OtherReceiptFormState,
  PAY_CATEGORY_OPTIONS,
  PAYMENT_METHOD_OPTIONS,
  SERVICE_TYPE_DEFAULTS,
} from "./types"

interface Crm280HeaderCardProps {
  formData: OtherReceiptFormState
  isReadOnly: boolean
  isEditMode: boolean
  nextDocNo?: number
  companies: CompanyOption[]
  branches: BranchOption[]
  formError: string
  fieldErrors: Record<string, boolean>
  onUpdateField: (patch: Partial<OtherReceiptFormState>, clearKeys?: string[]) => void
  onOpenOrderLookup: () => void
  onLookupOrderByNo?: (year: number, orderNo: number) => void
  onOpenPayerLookup: () => void
  onOpenBankLookup: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Crm280HeaderCard({
  formData,
  isReadOnly,
  isEditMode,
  nextDocNo,
  companies,
  branches,
  formError,
  fieldErrors,
  onUpdateField,
  onOpenOrderLookup,
  onLookupOrderByNo,
  onOpenPayerLookup,
  onOpenBankLookup,
}: Crm280HeaderCardProps) {
  const filteredBranches = branches.filter((b) => b.company_code === formData.company_code)
  const isBankTransferOrCheque = formData.payment_type === "2" || formData.payment_type === "3"
  const displayDocNo = formData.doc_no || nextDocNo || 0

  const handlePayCategoryChange = (val: string) => {
    const defText = SERVICE_TYPE_DEFAULTS[val] || ""
    const patch: Partial<OtherReceiptFormState> = {
      pay_category: val,
      service_type_desc: defText,
      narration: defText,
    }
    if (val === "1") {
      patch.customer_type = "2"
      patch.customer_code = "2994499"
      patch.customer_name = "ค่าล้างรถ"
    } else if (val === "2") {
      patch.customer_type = "2"
      patch.customer_code = "2995599"
      patch.customer_name = "ค่าแคมเปญ"
    } else if (val === "3") {
      if (formData.customer_code === "2994499" || formData.customer_code === "2995599") {
        patch.customer_type = "2"
        patch.customer_code = ""
        patch.customer_name = ""
        patch.customer_address = ""
      }
    }
    onUpdateField(patch, ["customer_code", "customer_name"])
  }

  const handlePaymentTypeChange = (val: string) => {
    const patch: Partial<OtherReceiptFormState> = { payment_type: val }
    if (val === "1") {
      patch.bank_code = formData.bank_code || BRANCH_CASH_BANK[formData.branch_code] || "SUR"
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

  const triggerOrderLookup = () => {
    if (onLookupOrderByNo && formData.order_no > 0) {
      onLookupOrderByNo(formData.order_year || 26, formData.order_no)
    }
  }

  return (
    <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-4 py-3 space-y-2.5 shadow-xs text-xs">
      {/* Row 1: Company / Branch / Next Receipt No / Date */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">รหัสบริษัท</label>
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
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">รหัสสาขา</label>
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
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">เลขที่ใบรับเงินอื่นๆ</label>
          <Input
            readOnly
            value={displayDocNo > 0 ? String(displayDocNo).padStart(6, "0") : "รันอัตโนมัติ"}
            className="h-7 flex-1 min-w-0 font-mono font-bold text-blue-700 dark:text-blue-400 bg-slate-50 dark:bg-slate-800 text-xs"
          />
        </div>
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">วันที่รับเงิน *</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={isReadOnly}
              value={formData.receipt_date}
              onChange={(v) => onUpdateField({ receipt_date: v }, ["receipt_date"])}
              inputClassName={cn("h-7 w-full text-xs", fieldErrors.receipt_date && ERR_CLS)}
            />
          </div>
        </div>
      </div>

      {/* Row 2: ประเภทลูกค้า + เลขที่ใบคำขอ (ALWAYS typable) + เลขตัวถัง */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 w-24 whitespace-nowrap">ประเภทลูกค้า</label>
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
        <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">เลขที่ใบคำขอ</label>
          <Input
            disabled={isReadOnly}
            value={formData.order_year ? String(formData.order_year) : ""}
            onChange={(e) => {
              const n = parseInt(e.target.value.replace(/\D/g, "").slice(0, 2), 10)
              onUpdateField({ order_year: Number.isFinite(n) ? n : 0 })
            }}
            placeholder="26"
            className="h-7 w-12 text-center font-mono text-xs shrink-0"
          />
          <span className="font-bold text-slate-400">/</span>
          <div className="relative w-32 shrink-0">
            <Input
              disabled={isReadOnly}
              value={formData.order_no > 0 ? String(formData.order_no) : ""}
              onChange={(e) => {
                const raw = e.target.value.replace(/\D/g, "").slice(0, 6)
                onUpdateField({ order_no: raw ? parseInt(raw, 10) : 0 })
              }}
              onBlur={triggerOrderLookup}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  triggerOrderLookup()
                }
              }}
              placeholder="120117"
              className="h-7 pr-7 font-mono text-xs"
            />
            {!isReadOnly && (
              <button
                type="button"
                onClick={onOpenOrderLookup}
                title="ค้นหาใบคำขอซื้อรถยนต์"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-600"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap truncate">(เฉพาะ 2-แคมเปญ)</span>
        </div>
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">เลขตัวถัง</label>
          <Input
            readOnly
            value={formData.chassis_no ? `${formData.chassis_no}${formData.model_name ? ` (${formData.model_name})` : ""}` : ""}
            placeholder="-"
            className="h-7 flex-1 min-w-0 font-mono text-xs bg-slate-50 dark:bg-slate-800"
          />
        </div>
      </div>

      {/* Row 3: รหัสลูกค้า (ประเภท / รหัส / ชื่อรายการ แยกอิสระ) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 w-24 whitespace-nowrap">รหัสลูกค้า</label>
          <select
            disabled={isReadOnly}
            value={formData.customer_type}
            onChange={(e) => onUpdateField({ customer_type: e.target.value })}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800"
          >
            <option value="2">2 — ลูกค้า</option>
            <option value="1">1 — พนักงาน</option>
          </select>
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Input
              disabled={isReadOnly}
              maxLength={7}
              value={formData.customer_code}
              onChange={(e) => onUpdateField({ customer_code: e.target.value }, ["customer_code"])}
              placeholder="2994499"
              className={cn("h-7 pr-12 font-mono text-xs", fieldErrors.customer_code && ERR_CLS)}
            />
            {!isReadOnly && (
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {formData.customer_code && (
                  <button
                    type="button"
                    onClick={() => onUpdateField({ customer_code: "", customer_name: "", customer_address: "" })}
                    title="ล้าง"
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenPayerLookup}
                  title="ค้นหาลูกค้า/พนักงาน"
                  className="text-slate-400 hover:text-emerald-600"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="md:col-span-6 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">ชื่อ / รายการ *</label>
          <Input
            disabled={isReadOnly}
            maxLength={35}
            value={formData.customer_name}
            onChange={(e) => onUpdateField({ customer_name: e.target.value }, ["customer_name"])}
            placeholder="เช่น ค่าล้างรถ"
            className={cn("h-7 flex-1 min-w-0 text-xs", fieldErrors.customer_name && ERR_CLS)}
          />
        </div>
      </div>

      {/* Row 4: แบบการจ่าย + จำนวนเงิน */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 w-24 whitespace-nowrap">แบบการจ่าย *</label>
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
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">จำนวนเงิน *</label>
          <AS400AmountInput
            disabled={isReadOnly}
            value={formData.amount || 0}
            onChange={(v) => onUpdateField({ amount: v }, ["amount"])}
            className={cn("flex-1 min-w-0 font-bold", fieldErrors.amount && ERR_CLS)}
          />
        </div>
      </div>

      {/* Row 5: เช็คต่างสาขา + รหัสธนาคาร (ALWAYS visible) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 w-24 whitespace-nowrap">เช็คต่างสาขา</label>
          <select
            disabled={isReadOnly || !isBankTransferOrCheque}
            value={isBankTransferOrCheque ? formData.clearing_type || "L" : ""}
            onChange={(e) => onUpdateField({ clearing_type: e.target.value }, ["clearing_type"])}
            className={cn(
              "h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800",
              fieldErrors.clearing_type && ERR_CLS
            )}
          >
            <option value="">— ไม่ระบุ —</option>
            <option value="L">L — Local (ในเขต)</option>
            <option value="U">U — Upcountry (นอกเขต)</option>
          </select>
        </div>
        <div className="md:col-span-7 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">รหัสธนาคาร *</label>
          <div className="relative w-24 shrink-0">
            <Input
              readOnly
              disabled={isReadOnly}
              value={formData.bank_code}
              placeholder="SUR"
              className={cn("h-7 pr-7 font-mono font-bold text-xs bg-slate-50 dark:bg-slate-800", fieldErrors.bank_code && ERR_CLS)}
            />
            {!isReadOnly && (
              <button
                type="button"
                onClick={onOpenBankLookup}
                title="ค้นหารหัสธนาคาร"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-600"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="h-7 flex-1 min-w-0 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 truncate">
            {formData.bank_name || "-"}
          </div>
        </div>
      </div>

      {/* Row 6: เลขที่เช็ค + วันที่ครบกำหนด (ALWAYS visible) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 w-24 whitespace-nowrap">เลขที่เช็ค</label>
          <Input
            disabled={isReadOnly || !isBankTransferOrCheque}
            maxLength={8}
            value={formData.cheque_no}
            onChange={(e) => onUpdateField({ cheque_no: e.target.value }, ["cheque_no"])}
            placeholder={isBankTransferOrCheque ? "เลขที่เช็ค / เลขที่อ้างอิง" : "-"}
            className={cn("h-7 flex-1 min-w-0 font-mono text-xs disabled:bg-slate-100 dark:disabled:bg-slate-800", fieldErrors.cheque_no && ERR_CLS)}
          />
        </div>
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">วันที่ครบกำหนด</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              disabled={isReadOnly || !isBankTransferOrCheque}
              value={formData.cheque_date}
              onChange={(v) => onUpdateField({ cheque_date: v }, ["cheque_date"])}
              inputClassName={cn("h-7 w-full text-xs", fieldErrors.cheque_date && ERR_CLS)}
            />
          </div>
        </div>
      </div>

      {/* Row 7: ประเภทบริการ + รายละเอียด GL */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 w-24 whitespace-nowrap">ประเภทบริการ</label>
          <Input
            disabled={isReadOnly}
            maxLength={50}
            value={formData.service_type_desc || ""}
            onChange={(e) => onUpdateField({ service_type_desc: e.target.value })}
            placeholder="เช่น ค่าล้างรถ"
            className="h-7 flex-1 min-w-0 text-xs"
          />
        </div>
        <div className="md:col-span-7 flex items-center gap-2 min-w-0">
          <label className="font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">รายละเอียด GL</label>
          <Input
            disabled={isReadOnly}
            maxLength={50}
            value={formData.narration}
            onChange={(e) => onUpdateField({ narration: e.target.value })}
            placeholder="รายละเอียดการลงบัญชี"
            className="h-7 flex-1 min-w-0 text-xs"
          />
        </div>
      </div>

      {/* Total strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
        <div className="text-slate-600 dark:text-slate-300">
          <span className="font-semibold">จำนวนเงินตัวอักษร:</span>{" "}
          <span className="font-medium text-blue-700 dark:text-blue-400">{thaiBahtText(formData.amount || 0)}</span>
        </div>
        <div className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
          <span className="font-sans text-xs font-semibold text-slate-600 dark:text-slate-300 mr-2">รวมเงินรับสุทธิ:</span>
          {formatCurrency(formData.amount || 0)} บาท
        </div>
      </div>

      {formError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
