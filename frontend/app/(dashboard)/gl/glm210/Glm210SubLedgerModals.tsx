"use client"

import React, { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Check, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  GlCustomerLookupModal,
  GlVendorLookupModal,
} from "../_shared/GlLinkingLookups"
import {
  Glm210LineForm,
  Glm210SubLedgerPayload,
  SubLedgerLinkType,
} from "./types"

interface Glm210SubLedgerModalsProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  line: Glm210LineForm | null
  initialLinkType?: SubLedgerLinkType | null
  defaultDate: string
  defaultPartnerCode: string
  defaultPartnerName: string
  isReadOnly: boolean
  onSave: (linkType: SubLedgerLinkType, payload: Glm210SubLedgerPayload | null) => void
}

const LINK_OPTIONS: { value: SubLedgerLinkType; label: string }[] = [
  { value: "N", label: "ไม่เชื่อมต่อ" },
  { value: "1", label: "ภาษีซื้อ" },
  { value: "2", label: "ภาษีขาย" },
  { value: "3", label: "เพิ่มทรัพย์สิน" },
  { value: "4", label: "จำหน่ายทรัพย์สิน" },
  { value: "5", label: "หัก ณ ที่จ่าย (จ่าย)" },
  { value: "6", label: "หัก ณ ที่จ่าย (รับ)" },
  { value: "7", label: "ค่าใช้จ่ายจ่ายล่วงหน้า" },
]

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"

export function Glm210SubLedgerModals({
  open,
  onOpenChange,
  line,
  initialLinkType,
  defaultDate,
  defaultPartnerCode,
  defaultPartnerName,
  isReadOnly,
  onSave,
}: Glm210SubLedgerModalsProps) {
  const [linkType, setLinkType] = useState<SubLedgerLinkType>("N")
  const [form, setForm] = useState<Glm210SubLedgerPayload>({ link_type: "N" })
  const [modalError, setModalError] = useState<string | null>(null)
  const [vendorLookupOpen, setVendorLookupOpen] = useState(false)
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)

  useEffect(() => {
    if (!open || !line) return
    const lt = (initialLinkType || line.link_type || "N") as SubLedgerLinkType
    const lineAmt = Math.max(Number(line.debit || 0), Number(line.credit || 0))
    const vatDefault = line.sub_ledger?.vat_amount ?? (lt === "1" || lt === "2" ? lineAmt : 0)
    const whtDefault = line.sub_ledger?.wht_amount ?? (lt === "5" || lt === "6" ? lineAmt : 0)
    setLinkType(lt)
    setModalError(null)
    setForm({
      link_type: lt,
      partner_code: line.sub_ledger?.partner_code ?? line.ref_code ?? defaultPartnerCode ?? "",
      partner_name: line.sub_ledger?.partner_name ?? defaultPartnerName ?? "",
      tax_id: line.sub_ledger?.tax_id ?? "",
      tax_invoice_no: line.sub_ledger?.tax_invoice_no ?? line.ref_doc_no ?? "",
      tax_invoice_date: line.sub_ledger?.tax_invoice_date ?? line.ref_date_formatted ?? defaultDate ?? "",
      base_amount: line.sub_ledger?.base_amount ?? lineAmt,
      vat_rate: line.sub_ledger?.vat_rate ?? 7,
      vat_amount: vatDefault,
      wht_doc_code: line.sub_ledger?.wht_doc_code ?? "W53",
      wht_income_type: line.sub_ledger?.wht_income_type ?? "ค่าบริการ",
      wht_rate: line.sub_ledger?.wht_rate ?? 3,
      wht_amount: whtDefault,
      asset_group: line.sub_ledger?.asset_group ?? "",
      asset_type: line.sub_ledger?.asset_type ?? "",
      asset_serial: line.sub_ledger?.asset_serial ?? 0,
      asset_name: line.sub_ledger?.asset_name ?? line.narration ?? "",
      remark: line.sub_ledger?.remark ?? line.narration ?? "",
    })
  }, [open, line, initialLinkType, defaultDate, defaultPartnerCode, defaultPartnerName])

  const patchForm = (patch: Partial<Glm210SubLedgerPayload>) => {
    setForm((prev) => ({ ...prev, ...patch }))
    setModalError(null)
  }

  const isVat = linkType === "1" || linkType === "2"
  const isAsset = linkType === "3" || linkType === "4"
  const isWht = linkType === "5" || linkType === "6"
  const isPrepaid = linkType === "7"

  const handleConfirm = () => {
    if (isPrepaid) {
      setModalError(
        "ระบบยังไม่รองรับการเชื่อมรายการค่าใช้จ่ายจ่ายล่วงหน้าอัตโนมัติในขณะนี้ กรุณาเลือกประเภทอื่นหรือบันทึกเป็นรายการทั่วไป"
      )
      return
    }
    if (linkType === "N") {
      onSave("N", null)
      onOpenChange(false)
      return
    }
    if (isVat && !form.tax_invoice_no?.trim()) {
      setModalError("กรุณาระบุเลขที่ใบกำกับภาษี")
      return
    }
    if (isAsset && !form.asset_name?.trim()) {
      setModalError("กรุณาระบุชื่อทรัพย์สิน")
      return
    }
    onSave(linkType, { ...form, link_type: linkType })
    onOpenChange(false)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showClose={false}
          className="max-w-3xl w-[95vw] max-h-[88vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              เชื่อมโยงระบบย่อย — บรรทัดที่ {line?.seq_no ?? 1}
              {line?.account_code ? ` (${line.account_code})` : ""}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
            {/* Link Type Selector */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                ประเภทการเชื่อมโยงระบบย่อย
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LINK_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => {
                      setLinkType(opt.value)
                      patchForm({ link_type: opt.value })
                    }}
                    className={cn(
                      "h-7 px-2.5 rounded border text-xs font-semibold transition-colors",
                      linkType === opt.value
                        ? opt.value === "7"
                          ? "bg-amber-600 border-amber-600 text-white"
                          : "bg-emerald-600 border-emerald-600 text-white"
                        : "bg-white dark:bg-background border-slate-300 dark:border-border text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prepaid Unsupported Polite Warning */}
            {isPrepaid && (
              <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  ระบบยังไม่รองรับการบันทึกรายการค่าใช้จ่ายจ่ายล่วงหน้าอัตโนมัติในขณะนี้
                  กรุณาเลือกการเชื่อมระบบย่อยประเภทอื่น หรือบันทึกเป็นรายการบัญชีทั่วไป
                </span>
              </div>
            )}

            {/* VAT Purchase (1) / VAT Sales (2) */}
            {isVat && (
              <div className="border border-border rounded-lg p-3 bg-card grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>เลขที่ใบกำกับภาษี *</label>
                  <Input
                    value={form.tax_invoice_no || ""}
                    maxLength={15}
                    disabled={isReadOnly}
                    onChange={(e) => patchForm({ tax_invoice_no: e.target.value })}
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>วันที่ใบกำกับภาษี</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={form.tax_invoice_date || ""}
                      disabled={isReadOnly}
                      onChange={(d) => patchForm({ tax_invoice_date: d })}
                      inputClassName="h-7 text-xs"
                    />
                  </div>
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    {linkType === "1" ? "เจ้าหนี้" : "ลูกหนี้"}
                  </label>
                  <div className="flex flex-1 min-w-0 items-center gap-1">
                    <div className="relative w-28 shrink-0 flex items-center">
                      <Input
                        value={form.partner_code || ""}
                        maxLength={7}
                        disabled={isReadOnly}
                        onKeyDown={(e) => {
                          if (!isReadOnly && e.key === "F4") {
                            e.preventDefault()
                            if (linkType === "1") setVendorLookupOpen(true)
                            else setCustomerLookupOpen(true)
                          }
                        }}
                        onChange={(e) =>
                          patchForm({ partner_code: e.target.value.toUpperCase() })
                        }
                        className={cn(
                          "h-7 w-full text-xs font-mono uppercase",
                          !isReadOnly && "pr-7"
                        )}
                      />
                      {!isReadOnly && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            linkType === "1"
                              ? setVendorLookupOpen(true)
                              : setCustomerLookupOpen(true)
                          }
                          className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                          title={linkType === "1" ? "ค้นหารหัสเจ้าหนี้ (F4)" : "ค้นหารหัสลูกหนี้ (F4)"}
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <Input
                      disabled
                      value={form.partner_name || ""}
                      className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
                    />
                  </div>
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>เลขประจำตัวผู้เสียภาษี</label>
                  <Input
                    value={form.tax_id || ""}
                    maxLength={13}
                    disabled={isReadOnly}
                    onChange={(e) => patchForm({ tax_id: e.target.value })}
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                </div>
                <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                  <label className={LBL}>มูลค่าฐานภาษี</label>
                  <AS400AmountInput
                    value={Number(form.base_amount || 0)}
                    decimals={2}
                    disabled={isReadOnly}
                    onChange={(val) => {
                      const rate = Number(form.vat_rate || 7)
                      patchForm({
                        base_amount: val,
                        vat_amount: Math.round(val * rate) / 100,
                      })
                    }}
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>อัตราภาษี %</label>
                  <AS400AmountInput
                    value={Number(form.vat_rate ?? 7)}
                    decimals={2}
                    disabled={isReadOnly}
                    onChange={(val) => {
                      const base = Number(form.base_amount || 0)
                      patchForm({
                        vat_rate: val,
                        vat_amount: Math.round(base * val) / 100,
                      })
                    }}
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ยอดภาษี</label>
                  <AS400AmountInput
                    value={Number(form.vat_amount || 0)}
                    decimals={2}
                    disabled={isReadOnly}
                    onChange={(val) => patchForm({ vat_amount: val })}
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
              </div>
            )}

            {/* Fixed Assets (3: Add / 4: Dispose) */}
            {isAsset && (
              <div className="border border-border rounded-lg p-3 bg-card grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>หมวดทรัพย์สิน</label>
                  <Input
                    value={form.asset_group || ""}
                    maxLength={2}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      patchForm({ asset_group: e.target.value.toUpperCase() })
                    }
                    className="h-7 flex-1 min-w-0 text-xs font-mono uppercase"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ประเภททรัพย์สิน</label>
                  <Input
                    value={form.asset_type || ""}
                    maxLength={4}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      patchForm({ asset_type: e.target.value.toUpperCase() })
                    }
                    className="h-7 flex-1 min-w-0 text-xs font-mono uppercase"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ลำดับทรัพย์สิน</label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    disabled={isReadOnly}
                    value={String(form.asset_serial ?? 0)}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      patchForm({
                        asset_serial:
                          parseInt(e.target.value.replace(/\D/g, ""), 10) || 0,
                      })
                    }
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ชื่อทรัพย์สิน *</label>
                  <Input
                    value={form.asset_name || ""}
                    maxLength={50}
                    disabled={isReadOnly}
                    onChange={(e) => patchForm({ asset_name: e.target.value })}
                    className="h-7 flex-1 min-w-0 text-xs"
                  />
                </div>
              </div>
            )}

            {/* Withholding Tax (5: Payable / 6: Receivable) */}
            {isWht && (
              <div className="border border-border rounded-lg p-3 bg-card grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>แบบภาษีหัก ณ ที่จ่าย</label>
                  <select
                    value={form.wht_doc_code || "W53"}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      patchForm({
                        wht_doc_code: e.target.value as "W01" | "W03" | "W53",
                      })
                    }
                    className={SEL}
                  >
                    <option value="W53">ภ.ง.ด. 53 (นิติบุคคล)</option>
                    <option value="W03">ภ.ง.ด. 3 (บุคคลธรรมดา)</option>
                    <option value="W01">ภ.ง.ด. 1 (เงินเดือน/ค่าจ้าง)</option>
                  </select>
                </div>
                <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                  <label className={LBL}>
                    {linkType === "6" ? "ผู้หักภาษี (ลูกหนี้)" : "ผู้ถูกหักภาษี (เจ้าหนี้)"}
                  </label>
                  <div className="flex flex-1 min-w-0 items-center gap-1">
                    <div className="relative w-28 shrink-0 flex items-center">
                      <Input
                        value={form.partner_code || ""}
                        maxLength={7}
                        disabled={isReadOnly}
                        onKeyDown={(e) => {
                          if (!isReadOnly && e.key === "F4") {
                            e.preventDefault()
                            if (linkType === "6") setCustomerLookupOpen(true)
                            else setVendorLookupOpen(true)
                          }
                        }}
                        onChange={(e) =>
                          patchForm({ partner_code: e.target.value.toUpperCase() })
                        }
                        className={cn(
                          "h-7 w-full text-xs font-mono uppercase",
                          !isReadOnly && "pr-7"
                        )}
                      />
                      {!isReadOnly && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            linkType === "6"
                              ? setCustomerLookupOpen(true)
                              : setVendorLookupOpen(true)
                          }
                          className="absolute right-2 text-slate-400 hover:text-blue-600 transition-colors"
                          title={linkType === "6" ? "ค้นหารหัสลูกหนี้ (F4)" : "ค้นหารหัสเจ้าหนี้ (F4)"}
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <Input
                      disabled
                      value={form.partner_name || ""}
                      className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
                    />
                  </div>
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ประเภทเงินได้</label>
                  <Input
                    value={form.wht_income_type || ""}
                    maxLength={40}
                    disabled={isReadOnly}
                    onChange={(e) => patchForm({ wht_income_type: e.target.value })}
                    className="h-7 flex-1 min-w-0 text-xs"
                  />
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={LBL}>เลขประจำตัวผู้เสียภาษี</label>
                  <Input
                    value={form.tax_id || ""}
                    maxLength={13}
                    disabled={isReadOnly}
                    onChange={(e) => patchForm({ tax_id: e.target.value })}
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                </div>
                <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                  <label className={LBL}>จำนวนเงินที่จ่าย</label>
                  <AS400AmountInput
                    value={Number(form.base_amount || 0)}
                    decimals={2}
                    disabled={isReadOnly}
                    onChange={(val) => {
                      const rate = Number(form.wht_rate || 3)
                      patchForm({
                        base_amount: val,
                        wht_amount: Math.round(val * rate) / 100,
                      })
                    }}
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className={LBL}>อัตราหัก %</label>
                  <AS400AmountInput
                    value={Number(form.wht_rate ?? 3)}
                    decimals={2}
                    disabled={isReadOnly}
                    onChange={(val) => {
                      const base = Number(form.base_amount || 0)
                      patchForm({
                        wht_rate: val,
                        wht_amount: Math.round(base * val) / 100,
                      })
                    }}
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>ภาษีที่หักไว้</label>
                  <AS400AmountInput
                    value={Number(form.wht_amount || 0)}
                    decimals={2}
                    disabled={isReadOnly}
                    onChange={(val) => patchForm({ wht_amount: val })}
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                  />
                </div>
              </div>
            )}

            {modalError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
            {!isReadOnly && (
              <Button
                type="button"
                size="sm"
                disabled={isPrepaid}
                onClick={handleConfirm}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                ตกลง
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-7 px-3 text-xs"
            >
              ปิด (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GlVendorLookupModal
        open={vendorLookupOpen}
        onOpenChange={setVendorLookupOpen}
        onSelect={(v) => {
          patchForm({
            partner_code: v.code,
            partner_name: v.display_name || v.thai_name,
          })
          setVendorLookupOpen(false)
        }}
      />

      <GlCustomerLookupModal
        open={customerLookupOpen}
        onOpenChange={setCustomerLookupOpen}
        onSelect={(c) => {
          patchForm({
            partner_code: c.code,
            partner_name: c.display_name || c.thai_name,
          })
          setCustomerLookupOpen(false)
        }}
      />
    </>
  )
}
