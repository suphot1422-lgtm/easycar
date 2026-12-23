"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AlertCircle, Search, X } from "lucide-react"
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
  isEditing,
  isReadOnly,
  onOpenCustomerModal,
  formError,
  errorField,
  clearError,
}: Crm220HeaderCardProps) {
  const branches = (lookups?.branches || []).filter((b) => b.company_code === form.company_code)
  const isChequeOrTransfer = form.payment_type === "2" || form.payment_type === "3"

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 space-y-2 shrink-0 shadow-xs">
      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1">
        1. ข้อมูลหัวเอกสารใบรับเงิน
      </div>

      {/* แถวที่ 1: บริษัท · สาขา · เลขที่เอกสาร · วันที่รับเงิน · ประเภทใบรับเงิน */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท:</span>
          <select
            value={form.company_code}
            disabled={isEditing || isReadOnly}
            onChange={(e) => onChange({ company_code: e.target.value, branch_code: "00" })}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100"
          >
            {(lookups?.companies || []).map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา:</span>
          <select
            value={form.branch_code}
            disabled={isEditing || isReadOnly}
            onChange={(e) => onChange({ branch_code: e.target.value })}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100"
          >
            {branches.map((b) => (
              <option key={b.full_code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">งวดบัญชี:</span>
          <Input
            readOnly={isReadOnly}
            value={form.period}
            onChange={(e) => onChange({ period: e.target.value })}
            placeholder="ดด/ปป"
            maxLength={5}
            className="h-7 w-16 text-xs font-mono text-center"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขที่เอกสาร:</span>
          <Input
            readOnly
            value={form.doc_no > 0 ? String(form.doc_no) : "ออกเลขอัตโนมัติ"}
            className="h-7 w-28 text-xs font-mono bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วันที่รับเงิน *:</span>
          <div className="w-[120px]">
            <AS400DatePicker
              value={form.doc_date}
              disabled={isReadOnly}
              onChange={(v) => { clearError(); onChange({ doc_date: v }) }}
              className={`h-7 text-xs ${errorField === "doc_date" ? ERR_CLS : ""}`}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทใบรับเงิน *:</span>
          <select
            value={form.voucher_type}
            disabled={isReadOnly}
            onChange={(e) => { clearError(); onChange({ voucher_type: e.target.value }) }}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100"
          >
            {(lookups?.voucher_types || []).map((v) => (
              <option key={v.code} value={v.code}>{v.code} — {v.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 2: ประเภทลูกค้า · ลูกค้า · วิธีรับเงิน · บัญชีธนาคาร */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทลูกค้า:</span>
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
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100"
          >
            <option value="1">1 — บุคคลธรรมดา</option>
            <option value="2">2 — บริษัท / นิติบุคคล</option>
          </select>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ลูกค้า *:</span>
          <Input
            readOnly
            value={form.customer_code ? `${form.customer_code} - ${form.customer_name}` : ""}
            placeholder="กดค้นหาเพื่อเลือกลูกค้า..."
            className={`h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-950 ${errorField === "customer_code" ? ERR_CLS : ""}`}
          />
          {!isReadOnly && (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => { clearError(); onOpenCustomerModal() }}
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
              </Button>
              {form.customer_code && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onChange({ customer_code: "", customer_name: "" })}
                  className="h-7 px-2 text-xs"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วิธีรับเงิน *:</span>
          <select
            value={form.payment_type}
            disabled={isReadOnly}
            onChange={(e) => { clearError(); onChange({ payment_type: e.target.value }) }}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:bg-slate-100"
          >
            {(lookups?.payment_types || []).map((p) => (
              <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บัญชีธนาคาร:</span>
          <select
            value={form.bank_code}
            disabled={isReadOnly}
            onChange={(e) => { clearError(); onChange({ bank_code: e.target.value }) }}
            className={`h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs max-w-[220px] disabled:bg-slate-100 ${errorField === "bank_code" ? ERR_CLS : ""}`}
          >
            <option value="">-- เลือกบัญชีธนาคาร --</option>
            {(lookups?.banks || []).map((b) => (
              <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 3: เช็ค/โอน · จำนวนเงินรับ · หมายเหตุ */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {isChequeOrTransfer && (
          <>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทเช็ค:</span>
              <select
                value={form.cheque_in_type}
                disabled={isReadOnly}
                onChange={(e) => onChange({ cheque_in_type: e.target.value })}
                className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
              >
                <option value="L">L — ในประเทศ / ในเขต</option>
                <option value="U">U — ต่างจังหวัด</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขที่เช็ค/อ้างอิง *:</span>
              <Input
                readOnly={isReadOnly}
                value={form.cheque_no}
                onChange={(e) => { clearError(); onChange({ cheque_no: e.target.value }) }}
                placeholder="เลขที่เช็ค..."
                className={`h-7 w-28 text-xs font-mono ${errorField === "cheque_no" ? ERR_CLS : ""}`}
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วันที่เช็ค/โอน *:</span>
              <div className="w-[115px]">
                <AS400DatePicker
                  value={form.due_date}
                  disabled={isReadOnly}
                  onChange={(v) => { clearError(); onChange({ due_date: v }) }}
                  className="h-7 text-xs"
                />
              </div>
            </div>

            {form.payment_type === "2" && (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขที่อ้างอิงโอน *:</span>
                <Input
                  readOnly={isReadOnly}
                  value={form.ref_no}
                  onChange={(e) => { clearError(); onChange({ ref_no: e.target.value }) }}
                  placeholder="เลขที่อ้างอิง..."
                  className={`h-7 w-32 text-xs font-mono ${errorField === "ref_no" ? ERR_CLS : ""}`}
                />
              </div>
            )}
          </>
        )}

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">จำนวนเงินรับ *:</span>
          <Input
            type="number"
            step="0.01"
            readOnly={isReadOnly}
            value={form.amount}
            onChange={(e) => { clearError(); onChange({ amount: e.target.value }) }}
            className={`h-7 w-32 text-xs text-right font-mono font-bold text-emerald-700 ${errorField === "amount" ? ERR_CLS : ""}`}
          />
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">หมายเหตุ:</span>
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
        <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
