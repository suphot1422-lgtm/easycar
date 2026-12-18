"use client"

import React, { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatGlAccountCode, GL_API_BASE } from "../_shared/glUtils"
import { Glm210SubLedgerMeta, Glm210SubLedgerPayload } from "./types"

interface Glm210WhtSectionProps {
  linkType: "5" | "6"
  companyCode: string
  branchCode: string
  year: number
  period: number
  lineAccountCode: string
  lineAccountName: string
  lineAmount: number
  isDebitLine: boolean
  isReadOnly: boolean
  meta: Glm210SubLedgerMeta | null
  form: Glm210SubLedgerPayload
  onChangeForm: (patch: Partial<Glm210SubLedgerPayload>) => void
  onOpenPartnerLookup: () => void
  onOpenAccountLookup: () => void
  onFetchPartnerInfo: (code: string) => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"

function whtTypeToDocCode(wt?: string): string {
  const u = (wt || "B").toUpperCase()
  if (u === "A" || u === "W03") return "W03"
  if (u === "C" || u === "W01") return "W01"
  return "W53"
}

export function Glm210WhtSection({
  linkType,
  companyCode,
  branchCode,
  year,
  period,
  lineAccountCode,
  lineAccountName,
  lineAmount,
  isDebitLine,
  isReadOnly,
  meta,
  form,
  onChangeForm,
  onOpenPartnerLookup,
  onOpenAccountLookup,
  onFetchPartnerInfo,
}: Glm210WhtSectionProps) {
  const isPayable = linkType === "5"
  const [previewNo, setPreviewNo] = useState<string>("")
  const effWhtType =
    form.wht_type && form.wht_type !== "R"
      ? form.wht_type
      : form.wht_doc_code === "W01"
      ? "C"
      : form.wht_doc_code === "W03"
      ? "A"
      : "B"
  const effWhtDocCode = whtTypeToDocCode(effWhtType)

  useEffect(() => {
    if (!isPayable) return
    if (Number(form.wht_doc_no || 0) > 0) {
      setPreviewNo(`${effWhtDocCode}-${String(form.wht_doc_no).padStart(6, "0")}`)
      return
    }
    const qs = new URLSearchParams({
      company_code: companyCode || "99",
      branch_code: form.branch_code || branchCode || "00",
      year: String(year || 26),
      period: String(period || 1),
      wht_type: effWhtType,
    })
    fetch(`${GL_API_BASE}/glm210/subledger/wht-next-no?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.next_no_formatted) {
          setPreviewNo(`${d.wht_doc_code}-${d.next_no_formatted}`)
        }
      })
      .catch(() => {})
  }, [isPayable, companyCode, branchCode, form.branch_code, form.wht_doc_no, effWhtType, effWhtDocCode, year, period])

  const expenseTypes = meta?.wht_expense_types || []
  const whtAmt = Number(form.wht_amount || 0)
  const diff = Math.abs(Math.abs(whtAmt) - lineAmount)

  return (
    <div className="space-y-3">
      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded border border-slate-200 dark:border-border bg-slate-50 dark:bg-slate-900/50 text-xs">
        <div className="flex items-center gap-3">
          <span>
            ด้านบัญชี:{" "}
            <strong className={isDebitLine ? "text-emerald-700" : "text-blue-700"}>
              {isDebitLine ? "เดบิต" : "เครดิต"}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            ยอดบรรทัดบัญชี:{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
          {isPayable && previewNo && (
            <>
              <span className="text-slate-300">|</span>
              <span>
                เลขที่หนังสือรับรอง:{" "}
                <strong className="font-mono text-emerald-700">{previewNo}</strong>
              </span>
            </>
          )}
        </div>
        <div>
          <span>
            ยอดภาษี:{" "}
            <strong
              className={cn(
                "font-mono",
                diff > 0.01 ? "text-rose-600" : "text-emerald-700"
              )}
            >
              {whtAmt.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>
      </div>

      {/* Section 1: ข้อมูลเอกสารและบัญชี */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          1. ข้อมูลเอกสารและบัญชี
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>สถานะ</label>
            <select
              value={form.status || "A"}
              disabled={isReadOnly}
              onChange={(e) => onChangeForm({ status: e.target.value as "A" | "I" })}
              className={SEL}
            >
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>สาขา</label>
            <select
              value={form.branch_code || branchCode || "00"}
              disabled={isReadOnly}
              onChange={(e) => onChangeForm({ branch_code: e.target.value })}
              className={SEL}
            >
              {(meta?.branches || []).length === 0 && (
                <option value={form.branch_code || branchCode || "00"}>
                  {form.branch_code || branchCode || "00"}
                </option>
              )}
              {(meta?.branches || []).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.thai_name || b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>แผนก</label>
            <select
              value={form.dept_code || "00"}
              disabled={isReadOnly}
              onChange={(e) => onChangeForm({ dept_code: e.target.value })}
              className={SEL}
            >
              {!(meta?.departments || []).some((d) => d.code === (form.dept_code || "00")) && (
                <option value={form.dept_code || "00"}>{form.dept_code || "00"}</option>
              )}
              {(meta?.departments || []).map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.thai_name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>วันที่จ่ายเงิน *</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={form.pay_date || form.tax_invoice_date || ""}
                disabled={isReadOnly}
                onChange={(d) => onChangeForm({ pay_date: d, tax_invoice_date: d })}
                inputClassName="h-7 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-8 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสบัญชี</label>
            <div className="relative w-32 shrink-0 flex items-center">
              <Input
                value={form.account_code || lineAccountCode}
                maxLength={7}
                disabled={isReadOnly}
                onKeyDown={(e) => {
                  if (!isReadOnly && e.key === "F4") {
                    e.preventDefault()
                    onOpenAccountLookup()
                  }
                }}
                onChange={(e) => onChangeForm({ account_code: e.target.value })}
                className={cn("h-7 w-full text-xs font-mono", !isReadOnly && "pr-7")}
              />
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onOpenAccountLookup}
                  className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                  title="ค้นหารหัสบัญชี (F4)"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <Input
              disabled
              value={
                form.account_name || lineAccountName
                  ? `${formatGlAccountCode(form.account_code || lineAccountCode)} — ${form.account_name || lineAccountName}`
                  : formatGlAccountCode(form.account_code || lineAccountCode)
              }
              className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
            />
          </div>
        </div>
      </div>

      {/* Section 2: ข้อมูลผู้ถูกหัก / ผู้หักภาษี และที่อยู่ */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          2. {isPayable ? "ข้อมูลผู้ถูกหักภาษี (ผู้รับเงิน) และที่อยู่" : "ข้อมูลผู้หักภาษี (ลูกค้า) และหนังสือรับรอง"}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>
              {isPayable ? "รหัสเจ้าหนี้ (ค้นหา)" : "รหัสลูกหนี้ / พนักงาน"}
            </label>
            <div className="relative flex-1 min-w-0 flex items-center">
              <Input
                value={form.partner_code || ""}
                maxLength={7}
                disabled={isReadOnly}
                onKeyDown={(e) => {
                  if (!isReadOnly && e.key === "F4") {
                    e.preventDefault()
                    onOpenPartnerLookup()
                  } else if (!isReadOnly && e.key === "Enter") {
                    e.preventDefault()
                    onFetchPartnerInfo(form.partner_code || "")
                  }
                }}
                onBlur={() => {
                  if (!isReadOnly && (form.partner_code || "").trim()) {
                    onFetchPartnerInfo(form.partner_code || "")
                  }
                }}
                onChange={(e) => onChangeForm({ partner_code: e.target.value.toUpperCase() })}
                className={cn("h-7 w-full text-xs font-mono uppercase", !isReadOnly && "pr-7")}
              />
              {!isReadOnly && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onOpenPartnerLookup}
                  className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                  title={isPayable ? "ค้นหารหัสเจ้าหนี้ (F4)" : "ค้นหารหัสลูกหนี้ (F4)"}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="md:col-span-8 flex items-center gap-2 min-w-0">
            <label className={LBL}>
              {isPayable ? "ชื่อผู้รับเงิน / ผู้ถูกหักภาษี *" : "ชื่อผู้หักภาษี / บริษัท *"}
            </label>
            <Input
              value={form.payee_name ?? form.partner_name ?? ""}
              maxLength={40}
              disabled={isReadOnly}
              onChange={(e) => onChangeForm({ payee_name: e.target.value, partner_name: e.target.value })}
              className="h-7 flex-1 min-w-0 text-xs"
            />
          </div>

          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>ที่อยู่ (บรรทัดที่ 1) *</label>
            <Input
              value={form.address1 || ""}
              maxLength={50}
              disabled={isReadOnly}
              onChange={(e) => onChangeForm({ address1: e.target.value })}
              className="h-7 flex-1 min-w-0 text-xs"
            />
          </div>
          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>ที่อยู่ (บรรทัดที่ 2)</label>
            <Input
              value={form.address2 || ""}
              maxLength={50}
              disabled={isReadOnly}
              onChange={(e) => onChangeForm({ address2: e.target.value })}
              className="h-7 flex-1 min-w-0 text-xs"
            />
          </div>

          {isPayable ? (
            <>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>ที่อยู่ (บรรทัดที่ 3)</label>
                <Input
                  value={form.address3 || ""}
                  maxLength={50}
                  disabled={isReadOnly}
                  onChange={(e) => onChangeForm({ address3: e.target.value })}
                  className="h-7 flex-1 min-w-0 text-xs"
                />
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>เลขประจำตัวผู้เสียภาษี *</label>
                <Input
                  value={form.tax_id || ""}
                  maxLength={15}
                  disabled={isReadOnly}
                  onChange={(e) => onChangeForm({ tax_id: e.target.value })}
                  className="h-7 flex-1 min-w-0 text-xs font-mono"
                />
              </div>
              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className={LBL}>ชื่อลูกค้าอ้างอิง</label>
                <Input
                  value={form.address4 || ""}
                  maxLength={50}
                  disabled={isReadOnly}
                  onChange={(e) => onChangeForm({ address4: e.target.value })}
                  className="h-7 flex-1 min-w-0 text-xs"
                />
              </div>
            </>
          ) : (
            <>
              <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                <label className={LBL}>เลขที่หนังสือรับรองที่ถูกหัก *</label>
                <Input
                  value={form.tax_id || ""}
                  maxLength={15}
                  disabled={isReadOnly}
                  onChange={(e) => onChangeForm({ tax_id: e.target.value.toUpperCase() })}
                  className="h-7 flex-1 min-w-0 text-xs font-mono uppercase"
                />
              </div>
              <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                <label className={LBL}>วันที่หนังสือรับรอง *</label>
                <div className="flex-1 min-w-0">
                  <AS400DatePicker
                    value={form.cert_date || form.pay_date || ""}
                    disabled={isReadOnly}
                    onChange={(d) => onChangeForm({ cert_date: d })}
                    inputClassName="h-7 text-xs"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Section 3: ประเภทเงินได้และยอดภาษีหัก ณ ที่จ่าย */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          3. ประเภทเงินได้และจำนวนเงินภาษีหัก ณ ที่จ่าย
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          {isPayable && (
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>แบบภาษีหัก ณ ที่จ่าย *</label>
              <select
                value={effWhtType}
                disabled={isReadOnly}
                onChange={(e) => {
                  const wt = e.target.value as "A" | "B" | "C"
                  const dcd = wt === "A" ? "W03" : wt === "C" ? "W01" : "W53"
                  onChangeForm({ wht_type: wt, wht_doc_code: dcd })
                }}
                className={SEL}
              >
                <option value="B">ภ.ง.ด. 53 (นิติบุคคล)</option>
                <option value="A">ภ.ง.ด. 3 (บุคคลธรรมดา)</option>
                <option value="C">ภ.ง.ด. 1 (เงินเดือน/ค่าจ้าง)</option>
              </select>
            </div>
          )}
          <div className={cn("flex items-center gap-2 min-w-0", isPayable ? "md:col-span-5" : "md:col-span-9")}>
            <label className={LBL}>ประเภทเงินได้ *</label>
            <select
              value={form.expense_type || ""}
              disabled={isReadOnly}
              onChange={(e) => {
                const code = e.target.value
                const opt = expenseTypes.find((x) => x.code === code)
                const rate = opt && Number(opt.rate || 0) > 0 ? Number(opt.rate) : Number(form.wht_rate ?? 3)
                const base = Number(form.base_amount || 0)
                onChangeForm({
                  expense_type: code,
                  wht_income_type: opt?.thai_name || form.wht_income_type,
                  wht_rate: rate,
                  wht_amount: base > 0 ? Math.round(base * rate) / 100 : form.wht_amount,
                })
              }}
              className={SEL}
            >
              <option value="">— เลือกประเภทเงินได้ —</option>
              {expenseTypes.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.code} — {opt.thai_name} ({Number(opt.rate || 0)}%)
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>% ภาษี</label>
            <AS400AmountInput
              value={Number(form.wht_rate ?? 3)}
              decimals={1}
              disabled={isReadOnly}
              onChange={(val) => {
                const base = Number(form.base_amount || 0)
                onChangeForm({
                  wht_rate: val,
                  wht_amount: base > 0 ? Math.round(base * val) / 100 : form.wht_amount,
                })
              }}
              className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
            />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>จำนวนเงินที่จ่าย (ไม่รวมภาษีมูลค่าเพิ่ม) *</label>
            <AS400AmountInput
              value={Number(form.base_amount || 0)}
              decimals={2}
              disabled={isReadOnly}
              onChange={(val) => {
                const rate = Number(form.wht_rate || 3)
                onChangeForm({
                  base_amount: val,
                  wht_amount: Math.round(val * rate) / 100,
                })
              }}
              className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
            />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>ยอดภาษีหัก ณ ที่จ่าย *</label>
            <AS400AmountInput
              value={Number(form.wht_amount || 0)}
              decimals={2}
              disabled={isReadOnly}
              onChange={(val) => onChangeForm({ wht_amount: val })}
              className="h-7 flex-1 min-w-0 text-xs font-mono text-right font-semibold"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
