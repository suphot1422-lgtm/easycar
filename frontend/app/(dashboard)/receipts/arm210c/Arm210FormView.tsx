"use client"

import React from "react"
import {
  AlertCircle, ArrowLeft, Check, FileSpreadsheet, Layers, Printer,
  RotateCcw, Search, ShoppingCart, Trash2, Receipt,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm210AllocationRow, Arm210GlLine, Arm210HeaderState, Arm210Lookups,
  Arm210VatRow, Arm210WhtRow, formatDocNo6,
} from "./types"
import { Arm210InvoiceTab, EditCodeAmountInput } from "./Arm210InvoiceTab"
import { Arm210GlTab, Arm210VatWhtTab } from "./Arm210GlVatWhtTabs"

interface Arm210FormViewProps {
  lookups: Arm210Lookups
  header: Arm210HeaderState
  onHeaderChange: (patch: Partial<Arm210HeaderState>) => void
  onCustomerCodeBlur: (code: string) => void
  onOpenLookup: (target: "customer" | "bank" | "branch" | "billing") => void
  formTab: "invoices" | "gl" | "tax"
  onFormTabChange: (tab: "invoices" | "gl" | "tax") => void
  isEditMode: boolean
  saving: boolean
  formError: string | null
  errorField: string | null
  onClearError: (field?: string) => void
  allocations: Arm210AllocationRow[]
  loadingInvoices: boolean
  onRefreshInvoices: () => void
  onToggleInvoiceRow: (invNo: string) => void
  onUpdateInvoiceAmount: (invNo: string, amountPaid: number, beforeVat?: number) => void
  onUpdateInvoiceVat: (invNo: string, vatFlag: "Y" | "N") => void
  onUpdateInvoiceWhtType: (invNo: string, typeCode: string) => void
  onWithholdingTaxFlagChange: (flag: "Y" | "N") => void
  onSelectAllInvoices: () => void
  onDeselectAllInvoices: () => void
  glLines: Arm210GlLine[]
  isGlCustomized: boolean
  onUpdateGlField: (id: string, field: keyof Arm210GlLine, val: any) => void
  onAccountBlur: (id: string, accCode: string) => void
  onOpenAccountLookup: (lineId?: string) => void
  onDeleteGlLine: (id: string) => void
  onResetAutoGl: () => void
  vatRecords: Arm210VatRow[]
  onAddVat: () => void
  onUpdateVat: (id: string, field: keyof Arm210VatRow, val: any) => void
  onDeleteVat: (id: string) => void
  whtRecords: Arm210WhtRow[]
  onAddWht: (mode: "A" | "B" | "R") => void
  onUpdateWht: (id: string, field: keyof Arm210WhtRow, val: any) => void
  onDeleteWht: (id: string) => void
  onOpenWhtTypeLookup: (whtId: string) => void
  onBackToList: () => void
  onSave: () => void
  onPrint: () => void
  onRequestCancel: () => void
  onRequestReset: () => void
}

export function Arm210FormView(props: Arm210FormViewProps) {
  const {
    lookups, header, onHeaderChange, onCustomerCodeBlur, onOpenLookup,
    formTab, onFormTabChange, isEditMode, saving, formError, errorField, onClearError,
    allocations, loadingInvoices, onRefreshInvoices, onToggleInvoiceRow,
    onUpdateInvoiceAmount, onUpdateInvoiceVat, onUpdateInvoiceWhtType, onWithholdingTaxFlagChange,
    onSelectAllInvoices, onDeselectAllInvoices,
    glLines, isGlCustomized, onUpdateGlField, onAccountBlur, onOpenAccountLookup,
    onDeleteGlLine, onResetAutoGl,
    vatRecords, onAddVat, onUpdateVat, onDeleteVat,
    whtRecords, onAddWht, onUpdateWht, onDeleteWht, onOpenWhtTypeLookup,
    onBackToList, onSave, onPrint, onRequestCancel, onRequestReset,
  } = props

  const isCancelled = isEditMode && header.status === "I"
  const isChequeLocked = isEditMode && header.status === "D"
  const isReadOnly = isEditMode && !header.is_editable
  const isBankDisabled = header.payment_type === "1" || header.payment_type === "4"
  const errClass = (field: string) =>
    errorField === field
      ? "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
      : ""

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอฟอร์ม (ห้ามวางปุ่มบนหัวหน้าจอด้านบน) */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0 gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            {isEditMode
              ? isReadOnly
                ? `ดูรายละเอียดใบเสร็จรับเงิน เลขที่ ${formatDocNo6(header.receipt_no)}`
                : `แก้ไขใบเสร็จรับเงิน เลขที่ ${formatDocNo6(header.receipt_no)}`
              : "ใบเสร็จรับเงิน"}
          </h2>
          {isEditMode && (
            isCancelled ? (
              <span className="bg-rose-50 text-rose-700 border-rose-300 px-2 py-0.5 rounded-full border text-[11px] font-medium">ยกเลิก</span>
            ) : isChequeLocked ? (
              <span className="bg-blue-50 text-blue-700 border-blue-300 px-2 py-0.5 rounded-full border text-[11px] font-medium">นำฝากเช็คแล้ว (ดูอย่างเดียว)</span>
            ) : !header.is_editable ? (
              <span className="bg-amber-50 text-amber-700 border-amber-300 px-2 py-0.5 rounded-full border text-[11px] font-medium">ผ่านบัญชีแล้ว (ดูอย่างเดียว)</span>
            ) : (
              <span className="bg-emerald-50 text-emerald-700 border-emerald-300 px-2 py-0.5 rounded-full border text-[11px] font-medium">ปกติ</span>
            )
          )}
        </div>
        {lookups.cutoff.cutoff_formatted && (
          <span className="text-[11px] text-slate-500">
            วันปิดงวดรับเงินล่าสุด: <strong className="font-mono text-slate-700 dark:text-slate-300">{lookups.cutoff.cutoff_formatted}</strong>
          </span>
        )}
      </div>

      {/* การ์ดที่ 1: ข้อมูลหัวเอกสาร (คงที่ด้านบน ไม่เลื่อน) */}
      <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs">
          {/* แถวที่ 1: บริษัท | สาขา | งวดบัญชี | เลขที่ใบเสร็จ | วันที่รับเงิน */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-2.5 gap-y-1.5 items-center">
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">บริษัท</label>
              <select
                disabled={isEditMode}
                value={header.company_code}
                onChange={(e) => {
                  onClearError()
                  onHeaderChange({ company_code: e.target.value })
                }}
                className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-red-700 dark:text-red-400"
              >
                {(lookups.companies.length > 0 ? lookups.companies : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                สาขา <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={isEditMode}
                value={header.branch_code}
                onChange={(e) => {
                  onClearError("branch_code")
                  onHeaderChange({ branch_code: e.target.value })
                }}
                className={cn("flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold", errClass("branch_code"))}
              >
                {lookups.branches.map((b) => (
                  <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                ))}
              </select>
              {!isEditMode && (
                <button type="button" onClick={() => onOpenLookup("branch")} className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0">
                  ค้นหา
                </button>
              )}
            </div>

            <div className="md:col-span-2 flex items-center gap-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">งวดบัญชี</label>
              <Input
                type="number"
                min={1}
                max={12}
                disabled={isEditMode}
                value={header.period_month}
                onChange={(e) => {
                  onClearError("period")
                  onHeaderChange({ period_month: Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)) })
                }}
                className={cn("h-7 w-12 text-center font-mono text-xs bg-white dark:bg-slate-800", errClass("period"))}
              />
              <span className="text-slate-400">/</span>
              <Input
                type="number"
                min={20}
                max={41}
                disabled={isEditMode}
                value={header.period_year}
                onChange={(e) => {
                  onClearError("period")
                  onHeaderChange({ period_year: parseInt(e.target.value, 10) || 26 })
                }}
                className={cn("h-7 w-12 text-center font-mono text-xs bg-white dark:bg-slate-800", errClass("period"))}
              />
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขที่</label>
              <Input
                disabled
                value={isEditMode && header.receipt_no ? formatDocNo6(header.receipt_no) : header.receipt_no ? `${header.receipt_no} (ประมาณการ)` : "(อัตโนมัติ)"}
                className={cn(
                  "h-7 flex-1 min-w-0 text-xs font-mono font-bold",
                  isEditMode ? "text-red-700 bg-red-50/40 border-red-300" : "bg-slate-50 dark:bg-slate-800/60 text-blue-600"
                )}
              />
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                วันที่รับเงิน <span className="text-rose-500">*</span>
              </label>
              <div className="flex-1 min-w-0">
                <AS400DatePicker
                  disabled={isReadOnly}
                  value={header.receipt_date}
                  onChange={(v) => {
                    onClearError("receipt_date")
                    onHeaderChange({ receipt_date: v })
                  }}
                  inputClassName={errClass("receipt_date")}
                  placeholder="วว/ดด/ปป"
                />
              </div>
            </div>
          </div>

          {/* แถวที่ 2: กลุ่มลูกหนี้ | รหัสลูกหนี้ + ชื่อ + ปุ่มค้นหา + ดึงใบวางบิล | ประเภทรับชำระ | เลขใบเสร็จอ้างอิง */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-2.5 gap-y-1.5 items-center">
            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">กลุ่มลูกหนี้</label>
              <select
                disabled={isReadOnly}
                value={header.customer_group}
                onChange={(e) => onHeaderChange({ customer_group: e.target.value as "1" | "2" })}
                className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="2">นิติบุคคล</option>
                <option value="1">บุคคลธรรมดา</option>
              </select>
            </div>

            <div className="md:col-span-6 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                ลูกหนี้ <span className="text-rose-500">*</span>
              </label>
              <Input
                disabled={isReadOnly}
                value={header.customer_code}
                maxLength={8}
                onChange={(e) => {
                  onClearError("customer_code")
                  onHeaderChange({ customer_code: e.target.value })
                }}
                onBlur={(e) => onCustomerCodeBlur(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    onCustomerCodeBlur(header.customer_code)
                  }
                }}
                className={cn("w-22 shrink-0 h-7 px-1.5 font-mono text-xs font-bold bg-white dark:bg-slate-800", errClass("customer_code"))}
              />
              <Input
                disabled
                value={header.customer_name}
                className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
              />
              {!isReadOnly && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenLookup("customer")}
                    className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    <span>ค้นหา</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLookup("billing")}
                    disabled={!header.customer_code.trim()}
                    className="h-7 px-2 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    <span>ดึงใบวางบิล</span>
                  </button>
                </>
              )}
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ประเภท</label>
              <select
                disabled={isReadOnly}
                value={header.receipt_category}
                onChange={(e) => onHeaderChange({ receipt_category: e.target.value as "C" | "S" })}
                className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="C">รับชำระเชื่อ</option>
                <option value="S">รับชำระสด</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เล่มอ้างอิง</label>
              <Input
                disabled={isReadOnly}
                maxLength={15}
                value={header.ref_receipt_no}
                onChange={(e) => onHeaderChange({ ref_receipt_no: e.target.value })}
                className="h-7 flex-1 min-w-0 font-mono text-xs bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          {/* แถวที่ 3: วิธีชำระ | ยอดรับจริง | ธนาคาร | ประเภทเช็ค/โอน | เลขเช็ค | วันที่เช็ค */}
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-x-2.5 gap-y-1.5">
            <div className="flex items-center gap-1.5 shrink-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">วิธีชำระ</label>
              <select
                disabled={isReadOnly}
                value={header.payment_type}
                onChange={(e) => {
                  const pt = e.target.value as "1" | "2" | "3" | "4"
                  onClearError("payment_type")
                  if (pt === "1" || pt === "4") {
                    const defBank = lookups.default_banks[header.branch_code] || header.bank_code
                    const bObj = lookups.banks.find((b) => b.code === defBank)
                    onHeaderChange({
                      payment_type: pt,
                      bank_code: defBank,
                      bank_name: bObj?.name || "",
                      payin_type: "",
                      cheque_no: "",
                      cheque_date: "",
                    })
                  } else {
                    onHeaderChange({
                      payment_type: pt,
                      payin_type: header.payin_type || "L",
                      cheque_date: header.cheque_date || header.receipt_date,
                    })
                  }
                }}
                className="w-[104px] h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="1">เงินสด</option>
                <option value="2">เงินโอน</option>
                <option value="3">เช็ค</option>
                <option value="4">บัตรเครดิต</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                ยอดรับจริง <span className="text-rose-500">*</span>
              </label>
              <EditCodeAmountInput
                disabled={isReadOnly || !header.is_advance}
                value={header.payment_amount || 0}
                onChange={(val) => {
                  onClearError("payment_amount")
                  onHeaderChange({ payment_amount: val })
                }}
                className={cn(
                  "h-7 w-32 text-right font-mono font-bold text-xs text-blue-700 dark:text-blue-400 px-2",
                  isReadOnly || !header.is_advance
                    ? "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    : "bg-white dark:bg-slate-800",
                  errClass("payment_amount")
                )}
              />
            </div>

            <div className="flex-1 min-w-[220px] flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                ธนาคาร <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={isReadOnly}
                value={header.bank_code}
                onChange={(e) => {
                  const b = lookups.banks.find((x) => x.code === e.target.value)
                  onClearError("bank_code")
                  onHeaderChange({ bank_code: e.target.value, bank_name: b?.name || "" })
                }}
                className={cn("flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold", errClass("bank_code"))}
              >
                <option value="">— เลือกธนาคาร —</option>
                {lookups.banks.map((b) => (
                  <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                ))}
              </select>
              {!isReadOnly && (
                <button type="button" onClick={() => onOpenLookup("bank")} className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0">
                  ค้นหา
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เขตเช็ค/โอน</label>
              <select
                disabled={isReadOnly || isBankDisabled}
                value={header.payin_type}
                onChange={(e) => {
                  onClearError("payin_type")
                  onHeaderChange({ payin_type: e.target.value as "" | "L" | "U" })
                }}
                className={cn("w-[96px] h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs disabled:opacity-50", errClass("payin_type"))}
              >
                <option value="">—</option>
                <option value="L">ในเขต</option>
                <option value="U">ต่างจังหวัด</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">เลขเช็ค/วันที่</label>
              <Input
                disabled={isReadOnly || isBankDisabled}
                maxLength={8}
                value={header.cheque_no}
                onChange={(e) => {
                  onClearError("cheque_no")
                  onHeaderChange({ cheque_no: e.target.value })
                }}
                placeholder="เลขเช็ค"
                className={cn("h-7 w-32 font-mono text-xs px-2 bg-white dark:bg-slate-800 disabled:opacity-50", errClass("cheque_no"))}
              />
              <div className="w-[136px] shrink-0">
                <AS400DatePicker
                  disabled={isReadOnly || isBankDisabled}
                  value={header.cheque_date}
                  onChange={(v) => {
                    onClearError("cheque_date")
                    onHeaderChange({ cheque_date: v })
                  }}
                  inputClassName={errClass("cheque_date")}
                  placeholder="วันที่เช็ค"
                />
              </div>
            </div>
          </div>

          {/* แถวที่ 4: หัก ณ ที่จ่าย + คำอธิบายรายการ + ปีเริ่มแสดงใบกำกับ */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-2.5 gap-y-1.5 items-center">
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">หัก ณ ที่จ่าย</label>
              <select
                disabled={isReadOnly}
                value={header.withholding_tax_flag || "N"}
                onChange={(e) => onWithholdingTaxFlagChange(e.target.value as "Y" | "N")}
                className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="Y">Y — มีการหักภาษี ณ ที่จ่าย</option>
                <option value="N">N — ไม่มีการหักภาษี ณ ที่จ่าย</option>
              </select>
            </div>
            <div className="md:col-span-7 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">คำอธิบายรายการ</label>
              <Input
                disabled={isReadOnly}
                maxLength={60}
                value={header.gl_description}
                onChange={(e) => onHeaderChange({ gl_description: e.target.value })}
                className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">แสดงใบกำกับตั้งแต่ปี</label>
              <Input
                type="number"
                disabled={isReadOnly}
                value={header.display_from_year}
                onChange={(e) => onHeaderChange({ display_from_year: parseInt(e.target.value, 10) || 25 })}
                className="h-7 w-14 text-center font-mono text-xs bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          {/* แถบแจ้งเตือนข้อผิดพลาดสีแดงอ่อนภายในหน้าจอ */}
          {formError && (
            <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>
      </div>

      {/* ส่วนที่ 2: แท็บ 3 แท็บกลางหน้าจอ (เลื่อนเฉพาะภายในตาราง) */}
      <div className="flex-1 min-h-0 px-3 sm:px-4 pb-2 pt-1 flex flex-col">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
          <div className="shrink-0 flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 px-4 pt-1.5 gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onFormTabChange("invoices")}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer",
                  formTab === "invoices"
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                )}
              >
                <ShoppingCart className="w-4 h-4" />
                <span>รายการใบกำกับภาษี</span>
                {allocations.length > 0 && (
                  <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 font-mono font-semibold">
                    {allocations.filter((i) => i.selected).length}/{allocations.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onFormTabChange("gl")}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer",
                  formTab === "gl"
                    ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                )}
              >
                <Layers className="w-4 h-4" />
                <span>การลงบัญชีแยกประเภท</span>
                {glLines.length > 0 && (
                  <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-emerald-100 text-emerald-700 font-mono font-semibold">
                    {glLines.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onFormTabChange("tax")}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer",
                  formTab === "tax"
                    ? "border-amber-600 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                )}
              >
                <Receipt className="w-4 h-4" />
                <span>ภาษีขายและหัก ณ ที่จ่าย</span>
                {(vatRecords.length + whtRecords.length) > 0 && (
                  <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-amber-100 text-amber-700 font-mono font-semibold">
                    {vatRecords.length + whtRecords.length}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 pb-1.5">
              {formTab === "invoices" && !isReadOnly && !header.is_advance && allocations.length > 0 && (
                <div className="flex items-center gap-1.5 mr-2">
                  <Button type="button" variant="outline" size="sm" onClick={onSelectAllInvoices} className="h-6 text-[11px] px-2 bg-white dark:bg-slate-800">
                    เลือกทั้งหมด
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={onDeselectAllInvoices} className="h-6 text-[11px] px-2 bg-white dark:bg-slate-800">
                    ยกเลิกการเลือก
                  </Button>
                </div>
              )}
              <div className="flex items-center gap-2 px-3 py-1 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded-md">
                <span className="text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">ยอดรวมรับสุทธิ:</span>
                <span className="font-mono font-bold text-xs text-fuchsia-700 dark:text-fuchsia-300">
                  {formatCurrency(header.payment_amount)} บาท
                </span>
              </div>
            </div>
          </div>

          {formTab === "invoices" && (
            <Arm210InvoiceTab
              lookups={lookups}
              allocations={allocations}
              loadingInvoices={loadingInvoices}
              isReadOnly={isReadOnly}
              isCancelled={isCancelled}
              customerCode={header.customer_code}
              customerName={header.customer_name}
              isAdvance={header.is_advance}
              onToggleAdvance={(val) => onHeaderChange({ is_advance: val })}
              deptCode={header.dept_code}
              onDeptChange={(val) => onHeaderChange({ dept_code: val })}
              referSalesInv={header.refer_sales_inv}
              onReferSalesInvChange={(val) => onHeaderChange({ refer_sales_inv: val })}
              paymentAmount={header.payment_amount}
              withholdingTaxFlag={header.withholding_tax_flag || "N"}
              whtRate={header.wht_rate || 0}
              whtIncomeTypeName={header.wht_income_type_name || ""}
              onRefreshInvoices={onRefreshInvoices}
              onToggleRow={onToggleInvoiceRow}
              onUpdateRowAmount={onUpdateInvoiceAmount}
              onUpdateRowVat={onUpdateInvoiceVat}
              onUpdateRowWhtType={onUpdateInvoiceWhtType}
            />
          )}

          {formTab === "gl" && (
            <Arm210GlTab
              glLines={glLines}
              isReadOnly={isReadOnly}
              isCancelled={isCancelled}
              isGlCustomized={isGlCustomized}
              errorField={errorField}
              onUpdateGlField={onUpdateGlField}
              onAccountBlur={onAccountBlur}
              onOpenAccountLookup={onOpenAccountLookup}
              onDeleteGlLine={onDeleteGlLine}
              onResetAutoGl={onResetAutoGl}
            />
          )}

          {formTab === "tax" && (
            <Arm210VatWhtTab
              lookups={lookups}
              vatRecords={vatRecords}
              whtRecords={whtRecords}
              isReadOnly={isReadOnly}
              errorField={errorField}
              onAddVat={onAddVat}
              onUpdateVat={onUpdateVat}
              onDeleteVat={onDeleteVat}
              onAddWht={onAddWht}
              onUpdateWht={onUpdateWht}
              onDeleteWht={onDeleteWht}
              onOpenWhtTypeLookup={onOpenWhtTypeLookup}
            />
          )}
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่างสุด */}
      <div className="border-t bg-muted/5 shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 text-slate-500">
          <Button type="button" variant="outline" size="sm" onClick={onBackToList} className="h-7 text-xs gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
          </Button>
          <span className="text-slate-600 dark:text-slate-400 font-mono text-[11px] hidden sm:inline">
            วันที่ : {header.receipt_date} | สถานะ :{" "}
            <strong className={isCancelled ? "text-rose-600" : isChequeLocked ? "text-blue-600" : "text-emerald-600"}>
              {isCancelled ? "ยกเลิก" : isChequeLocked ? "นำฝากเช็คแล้ว" : "ปกติ"}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isEditMode && header.receipt_no && (
            <Button type="button" variant="outline" size="sm" onClick={onPrint} className="h-7 text-xs text-blue-700 border-blue-200 hover:bg-blue-50 gap-1.5">
              <Printer className="w-3.5 h-3.5 text-blue-600" /> พิมพ์เอกสาร (F8)
            </Button>
          )}
          {isEditMode && !isReadOnly && (
            <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onRequestCancel} className="h-7 text-xs text-rose-700 border-rose-200 hover:bg-rose-50 gap-1.5 font-semibold">
              <Trash2 className="w-3.5 h-3.5 text-rose-600" /> ยกเลิกเอกสาร (F4)
            </Button>
          )}
          {!isReadOnly && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={onRequestReset} className="h-7 text-xs text-amber-700 border-amber-300 hover:bg-amber-50 gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-amber-600" /> คืนค่าข้อมูล (F5)
              </Button>
              <Button type="button" size="sm" disabled={saving} onClick={onSave} className="h-7 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs gap-1.5 shadow-xs">
                <Check className="h-3.5 w-3.5" />
                {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
              </Button>
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onBackToList} className="h-7 text-xs text-slate-700 border-slate-300 bg-slate-100 hover:bg-slate-200">
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
