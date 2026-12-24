"use client"

import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AlertCircle, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { InitLookups } from "./types"

export interface HeaderFormState {
  doc_no: number
  doc_year: number
  status: string
  company_code: string
  branch_code: string
  department_code: string
  period: string
  doc_date: string
  customer_type: "1" | "2"
  customer_code: string
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  voucher_type: string
  payment_type: string
  cheque_in_type: string
  bank_code: string
  cheque_no: string
  due_date: string
  book_ref_no: string
  ref_no: string
  amount: string
  narration: string
}

interface Crm220HeaderCardProps {
  lookups: InitLookups | null
  form: HeaderFormState
  nextDocNoPreview?: string
  duplicateTransferLabel?: string
  onChange: (patch: Partial<HeaderFormState>) => void
  isEditing: boolean
  isReadOnly: boolean
  onOpenCustomerModal: () => void
  formError: string
  errorField: string
  clearError: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

const SEL_CLS =
  "h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium truncate disabled:bg-slate-100 disabled:text-slate-400"

export function Crm220HeaderCard({
  lookups,
  form,
  nextDocNoPreview = "",
  duplicateTransferLabel = "",
  onChange,
  isEditing,
  isReadOnly,
  onOpenCustomerModal,
  formError,
  errorField,
  clearError,
}: Crm220HeaderCardProps) {
  const branches = (lookups?.branches || []).filter((b) => b.company_code === form.company_code)
  const banks = (lookups?.banks || []).filter((b) => b.code !== "SCS")
  const addrText = [form.customer_address1, form.customer_address2].filter(Boolean).join(" ").trim()
  const docNoDisplay = isEditing && form.doc_no > 0
    ? String(form.doc_no).padStart(6, "0")
    : nextDocNoPreview || "(อัตโนมัติ)"

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs shrink-0">
      {/* แถวที่ 1: บริษัท | สาขา | งวดบัญชี | เลขที่ใบรับเงินแทน | วันที่รับเงิน */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
          <select
            disabled={isEditing || isReadOnly}
            value={form.company_code}
            onChange={(e) => { clearError(); onChange({ company_code: e.target.value, branch_code: "00" }) }}
            className={cn(SEL_CLS, "font-bold text-red-700 dark:text-red-400")}
          >
            {(lookups?.companies || []).map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            สาขา <span className="text-rose-500">*</span>
          </label>
          <select
            disabled={isEditing || isReadOnly}
            value={form.branch_code}
            onChange={(e) => { clearError(); onChange({ branch_code: e.target.value }) }}
            className={SEL_CLS}
          >
            {branches.map((b) => (
              <option key={b.full_code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวดบัญชี</label>
          <Input
            readOnly={isReadOnly}
            value={form.period}
            onChange={(e) => onChange({ period: e.target.value })}
            placeholder="ดด/ปป"
            maxLength={5}
            className="h-7 flex-1 min-w-0 px-1.5 text-center font-mono text-xs bg-white dark:bg-slate-800"
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่</label>
          <Input
            disabled
            value={docNoDisplay}
            title="เลขที่ใบรับเงินแทน"
            className={cn(
              "h-7 flex-1 min-w-0 px-1.5 text-center text-xs font-mono font-bold",
              isEditing ? "text-red-700 bg-red-50/40 border-red-300" : "bg-slate-50 dark:bg-slate-800/60 text-blue-700 dark:text-blue-400"
            )}
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            วันที่รับ <span className="text-rose-500">*</span>
          </label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              value={form.doc_date}
              disabled={isReadOnly}
              onChange={(v) => { clearError(); onChange({ doc_date: v }) }}
              className={cn("h-7 text-xs w-full", errorField === "doc_date" && ERR_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: ประเภทรับเงิน | เลขเล่มจอง | กลุ่มลูกค้า | รหัสลูกค้า + ชื่อลูกค้า (Inline Search Icon) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            ประเภทรับเงิน <span className="text-rose-500">*</span>
          </label>
          <select
            disabled={isReadOnly}
            value={form.voucher_type}
            onChange={(e) => { clearError(); onChange({ voucher_type: e.target.value }) }}
            className={cn(SEL_CLS, "font-semibold")}
          >
            {(lookups?.voucher_types || []).map((v) => (
              <option key={v.code} value={v.code}>{v.name}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขเล่มจอง</label>
          <Input
            readOnly={isReadOnly}
            value={form.book_ref_no}
            maxLength={15}
            onChange={(e) => onChange({ book_ref_no: e.target.value })}
            placeholder="REF#"
            className="h-7 flex-1 min-w-0 px-1.5 font-mono text-xs"
          />
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">กลุ่ม</label>
          <select
            value={form.customer_type}
            disabled={isReadOnly}
            onChange={(e) =>
              onChange({
                customer_type: e.target.value as "1" | "2",
                customer_code: "",
                customer_name: "",
                customer_address1: "",
                customer_address2: "",
              })
            }
            className={SEL_CLS}
          >
            <option value="1">1 — บุคคลธรรมดา</option>
            <option value="2">2 — นิติบุคคล</option>
          </select>
        </div>

        <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            ลูกค้า <span className="text-rose-500">*</span>
          </label>
          <div className="relative w-[108px] shrink-0">
            <Input
              readOnly
              value={form.customer_code}
              onClick={() => { if (!isReadOnly) { clearError(); onOpenCustomerModal() } }}
              placeholder="รหัส"
              className={cn(
                "h-7 w-full pr-6 text-xs font-mono font-bold bg-white dark:bg-slate-800 cursor-pointer",
                errorField === "customer_code" && ERR_CLS
              )}
            />
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => { clearError(); onOpenCustomerModal() }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-600"
                title="ค้นหาลูกค้า (F2)"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="relative flex-1 min-w-0">
            <Input
              readOnly
              value={form.customer_name}
              onClick={() => { if (!isReadOnly) { clearError(); onOpenCustomerModal() } }}
              placeholder="คลิกไอคอนแว่นขยายเพื่อเลือกลูกค้า..."
              className="h-7 w-full pr-6 text-xs bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 cursor-pointer"
            />
            {!isReadOnly && form.customer_code && (
              <button
                type="button"
                onClick={() => onChange({ customer_code: "", customer_name: "", customer_address1: "", customer_address2: "" })}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600"
                title="ล้างลูกค้า"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* แถวที่ 3: แบบการรับ | จำนวนเงิน | เงินโอน/เลขอ้างอิง | รหัสธนาคาร (เปิดให้แก้ไขได้ทุกวิธีรับ!) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            แบบการรับ <span className="text-rose-500">*</span>
          </label>
          <select
            value={form.payment_type}
            disabled={isReadOnly}
            onChange={(e) => { clearError(); onChange({ payment_type: e.target.value }) }}
            className={cn(SEL_CLS, "font-semibold")}
          >
            {(lookups?.payment_types || []).map((p) => (
              <option key={p.code} value={p.code}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            จำนวนเงิน <span className="text-rose-500">*</span>
          </label>
          <AS400AmountInput
            value={parseFloat(form.amount || "0") || 0}
            disabled={isReadOnly}
            onChange={(val) => { clearError(); onChange({ amount: String(val) }) }}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs text-right font-mono font-bold text-blue-700 dark:text-blue-400 bg-slate-50 dark:bg-slate-800/80",
              errorField === "amount" && ERR_CLS
            )}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            เงินโอน{form.payment_type === "2" ? " *" : ""}
          </label>
          <Input
            readOnly={isReadOnly}
            value={form.ref_no}
            maxLength={20}
            onChange={(e) => { clearError(); onChange({ ref_no: e.target.value }) }}
            placeholder="เลขที่อ้างอิงเงินโอน"
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono", errorField === "ref_no" && ERR_CLS)}
          />
          {duplicateTransferLabel && (
            <span className="px-1.5 py-0.5 rounded bg-pink-100 text-pink-700 border border-pink-300 text-[10px] font-mono font-bold shrink-0" title="เลขที่อ้างอิงเงินโอนซ้ำ">
              ซ้ำ {duplicateTransferLabel}
            </span>
          )}
        </div>

        <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            ธนาคาร <span className="text-rose-500">*</span>
          </label>
          <select
            value={form.bank_code}
            disabled={isReadOnly}
            onChange={(e) => { clearError(); onChange({ bank_code: e.target.value }) }}
            className={cn(SEL_CLS, errorField === "bank_code" && ERR_CLS)}
          >
            <option value="">-- เลือกรหัสธนาคาร --</option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 4: เขตเช็ค | เลขที่เช็ค | วันที่ครบกำหนด | รายละเอียด */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เขตเช็ค</label>
          <select
            value={form.cheque_in_type}
            disabled={isReadOnly}
            onChange={(e) => onChange({ cheque_in_type: e.target.value })}
            className={SEL_CLS}
          >
            <option value="L">L — ในเขต</option>
            <option value="U">U — ต่างจังหวัด</option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขเช็ค</label>
          <Input
            readOnly={isReadOnly}
            value={form.cheque_no}
            maxLength={8}
            onChange={(e) => { clearError(); onChange({ cheque_no: e.target.value }) }}
            placeholder="เลขที่เช็ค"
            className={cn("h-7 flex-1 min-w-0 text-xs font-mono", errorField === "cheque_no" && ERR_CLS)}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ครบกำหนด</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              value={form.due_date}
              disabled={isReadOnly}
              onChange={(v) => { clearError(); onChange({ due_date: v }) }}
              className="h-7 text-xs w-full"
            />
          </div>
        </div>

        <div className="md:col-span-5 flex items-center gap-1.5 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">รายละเอียด</label>
          <Input
            readOnly={isReadOnly}
            value={form.narration}
            maxLength={50}
            onChange={(e) => onChange({ narration: e.target.value })}
            placeholder="เว้นว่างเพื่อให้ระบบสร้างอัตโนมัติ (เลขเล่มจอง + ประเภท + ชื่อลูกค้า)"
            className="h-7 flex-1 min-w-0 text-xs"
          />
        </div>
      </div>

      {addrText && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate px-1 pt-0.5">
          <strong className="text-slate-600 dark:text-slate-300">ที่อยู่ลูกค้า:</strong> {addrText}
        </div>
      )}

      {formError && (
        <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
