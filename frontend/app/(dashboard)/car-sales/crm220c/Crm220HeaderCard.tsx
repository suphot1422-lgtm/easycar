"use client"

import { Button } from "@/components/ui/button"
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
  voucher_type: string
  payment_type: string
  cheque_in_type: string
  bank_code: string
  cheque_no: string
  due_date: string
  ref_no: string
  amount: string
  narration: string
}

interface Crm220HeaderCardProps {
  lookups: InitLookups | null
  form: HeaderFormState
  onChange: (patch: Partial<HeaderFormState>) => void
  whtEnabled: boolean
  onWhtFlagChange: (enabled: boolean) => void
  isEditing: boolean
  isReadOnly: boolean
  onOpenCustomerModal: () => void
  formError: string
  errorField: string
  clearError: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Crm220HeaderCard({
  lookups,
  form,
  onChange,
  whtEnabled,
  onWhtFlagChange,
  isEditing,
  isReadOnly,
  onOpenCustomerModal,
  formError,
  errorField,
  clearError,
}: Crm220HeaderCardProps) {
  const branches = (lookups?.branches || []).filter((b) => b.company_code === form.company_code)
  const isChequeOrTransfer = form.payment_type === "2" || form.payment_type === "3"
  const isBankDisabled = form.payment_type === "1"

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs shrink-0">
      {/* แถวที่ 1: ประเภท | บริษัท | สาขา | งวดบัญชี | เลขที่ | วันที่รับเงิน */}
      <div className="flex flex-nowrap items-center gap-x-2 min-w-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ประเภท</label>
          <select
            disabled={isReadOnly}
            value={form.voucher_type}
            onChange={(e) => { clearError(); onChange({ voucher_type: e.target.value }) }}
            className="h-7 w-[124px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            {(lookups?.voucher_types || []).map((v) => (
              <option key={v.code} value={v.code}>{v.name}</option>
            ))}
          </select>
        </div>

        <div className="flex-[1.2] min-w-[170px] flex items-center gap-1">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">บริษัท</label>
          <select
            disabled={isEditing || isReadOnly}
            value={form.company_code}
            onChange={(e) => { clearError(); onChange({ company_code: e.target.value, branch_code: "00" }) }}
            className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-red-700 dark:text-red-400 truncate"
          >
            {(lookups?.companies || []).map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[155px] flex items-center gap-1">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
            สาขา <span className="text-rose-500">*</span>
          </label>
          <select
            disabled={isEditing || isReadOnly}
            value={form.branch_code}
            onChange={(e) => { clearError(); onChange({ branch_code: e.target.value }) }}
            className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold truncate"
          >
            {branches.map((b) => (
              <option key={b.full_code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">งวดบัญชี</label>
          <Input
            readOnly={isReadOnly}
            value={form.period}
            onChange={(e) => onChange({ period: e.target.value })}
            placeholder="ดด/ปป"
            maxLength={5}
            className="h-7 w-14 px-1 text-center font-mono text-xs bg-white dark:bg-slate-800"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขที่</label>
          <Input
            disabled
            value={isEditing && form.doc_no > 0 ? String(form.doc_no).padStart(6, "0") : "(อัตโนมัติ)"}
            className={cn(
              "h-7 w-[100px] px-1.5 text-xs font-mono font-bold",
              isEditing ? "text-red-700 bg-red-50/40 border-red-300" : "bg-slate-50 dark:bg-slate-800/60 text-blue-600"
            )}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
            วันที่รับเงิน <span className="text-rose-500">*</span>
          </label>
          <div className="w-[116px]">
            <AS400DatePicker
              value={form.doc_date}
              disabled={isReadOnly}
              onChange={(v) => { clearError(); onChange({ doc_date: v }) }}
              className={cn("h-7 text-xs", errorField === "doc_date" && ERR_CLS)}
            />
          </div>
        </div>
      </div>

      {/* แถวที่ 2: กลุ่มลูกค้า | ลูกค้า * | ค้นหา */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">กลุ่มลูกค้า</label>
          <select
            value={form.customer_type}
            disabled={isReadOnly}
            onChange={(e) =>
              onChange({
                customer_type: e.target.value as "1" | "2",
                customer_code: "",
                customer_name: "",
              })
            }
            className="h-7 w-[132px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="1">บุคคลธรรมดา</option>
            <option value="2">นิติบุคคล</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[300px]">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
            ลูกค้า <span className="text-rose-500">*</span>
          </label>
          <Input
            readOnly
            value={form.customer_code}
            placeholder="รหัสลูกค้า"
            className={cn(
              "h-7 w-[95px] text-xs font-mono font-bold bg-white dark:bg-slate-800 shrink-0",
              errorField === "customer_code" && ERR_CLS
            )}
          />
          <Input
            readOnly
            value={form.customer_name}
            placeholder="กดค้นหาเพื่อเลือกลูกค้า..."
            className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200"
          />
          {!isReadOnly && (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => { clearError(); onOpenCustomerModal() }}
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              >
                <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
              </Button>
              {form.customer_code && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onChange({ customer_code: "", customer_name: "" })}
                  className="h-7 px-2 text-xs shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* แถวที่ 3: วิธีชำระ | ยอดรับจริง * | ธนาคาร | เขตเช็ค/โอน | เลขเช็ค/วันที่ */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">วิธีชำระ</label>
          <select
            value={form.payment_type}
            disabled={isReadOnly}
            onChange={(e) => { clearError(); onChange({ payment_type: e.target.value }) }}
            className="h-7 w-[112px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            {(lookups?.payment_types || []).map((p) => (
              <option key={p.code} value={p.code}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
            ยอดรับจริง <span className="text-rose-500">*</span>
          </label>
          <AS400AmountInput
            value={parseFloat(form.amount || "0") || 0}
            disabled={isReadOnly}
            onChange={(val) => { clearError(); onChange({ amount: String(val) }) }}
            className={cn(
              "h-7 w-[128px] text-xs text-right font-mono font-bold text-blue-700 dark:text-blue-400 bg-slate-50 dark:bg-slate-800/80",
              errorField === "amount" && ERR_CLS
            )}
          />
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[190px]">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ธนาคาร</label>
          <select
            value={form.bank_code}
            disabled={isReadOnly || isBankDisabled}
            onChange={(e) => { clearError(); onChange({ bank_code: e.target.value }) }}
            className={cn(
              "h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium truncate disabled:bg-slate-100 disabled:text-slate-400",
              errorField === "bank_code" && ERR_CLS
            )}
          >
            <option value="">-- เลือกบัญชีธนาคาร --</option>
            {(lookups?.banks || []).map((b) => (
              <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>

        {isChequeOrTransfer && (
          <>
            <div className="flex items-center gap-1 shrink-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เขตเช็ค/โอน</label>
              <select
                value={form.cheque_in_type}
                disabled={isReadOnly}
                onChange={(e) => onChange({ cheque_in_type: e.target.value })}
                className="h-7 w-[92px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="L">ในเขต</option>
                <option value="U">ต่างจังหวัด</option>
              </select>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขเช็ค/วันที่</label>
              <Input
                readOnly={isReadOnly}
                value={form.cheque_no}
                onChange={(e) => { clearError(); onChange({ cheque_no: e.target.value }) }}
                placeholder="เลขที่เช็ค/โอน"
                className={cn("h-7 w-[108px] text-xs font-mono", errorField === "cheque_no" && ERR_CLS)}
              />
              <div className="w-[112px]">
                <AS400DatePicker
                  value={form.due_date}
                  disabled={isReadOnly}
                  onChange={(v) => { clearError(); onChange({ due_date: v }) }}
                  className="h-7 text-xs"
                />
              </div>
            </div>

            {form.payment_type === "2" && (
              <div className="flex items-center gap-1 shrink-0">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">อ้างอิงโอน *</label>
                <Input
                  readOnly={isReadOnly}
                  value={form.ref_no}
                  onChange={(e) => { clearError(); onChange({ ref_no: e.target.value }) }}
                  placeholder="เลขที่อ้างอิง"
                  className={cn("h-7 w-[105px] text-xs font-mono", errorField === "ref_no" && ERR_CLS)}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* แถวที่ 4: หัก ณ ที่จ่าย | คำอธิบายรายการ */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">หัก ณ ที่จ่าย</label>
          <select
            disabled={isReadOnly}
            value={whtEnabled ? "Y" : "N"}
            onChange={(e) => onWhtFlagChange(e.target.value === "Y")}
            className="h-7 w-[195px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="N">N — ไม่มีหักภาษี ณ ที่จ่าย</option>
            <option value="Y">Y — มีการหักภาษี ณ ที่จ่าย</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คำอธิบายรายการ</label>
          <Input
            readOnly={isReadOnly}
            value={form.narration}
            onChange={(e) => onChange({ narration: e.target.value })}
            placeholder="ระบุรายละเอียดเพิ่มเติม..."
            className="h-7 flex-1 text-xs"
          />
        </div>
      </div>

      {formError && (
        <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
