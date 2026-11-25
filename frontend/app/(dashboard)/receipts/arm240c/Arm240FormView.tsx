"use client"

import React from "react"
import {
  AlertCircle, ArrowLeft, Check, Printer, Search, Trash2, X, Repeat,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm240FormMode,
  Arm240FormState,
  Arm240Lookups,
  formatDocNo6,
} from "./types"

interface Arm240FormViewProps {
  mode: Arm240FormMode
  lookups: Arm240Lookups
  form: Arm240FormState
  setForm: React.Dispatch<React.SetStateAction<Arm240FormState>>
  saving: boolean
  formError: string | null
  successMessage: string | null
  errorField: string | null
  onClearError: (field?: string) => void
  onOpenLookup: (target: "customer" | "department" | "bank" | "refCheque") => void
  onCustomerBlur: (code: string) => void
  onDepartmentBlur: (code: string) => void
  onBankBlur: (code: string) => void
  onRequestSave: () => void
  onRequestCancelDoc: () => void
  onPrintCurrent: () => void
  onBackToList: () => void
  onExit: () => void
}

export function Arm240FormView({
  mode,
  lookups,
  form,
  setForm,
  saving,
  formError,
  successMessage,
  errorField,
  onClearError,
  onOpenLookup,
  onCustomerBlur,
  onDepartmentBlur,
  onBankBlur,
  onRequestSave,
  onRequestCancelDoc,
  onPrintCurrent,
  onBackToList,
  onExit,
}: Arm240FormViewProps) {
  const isCreate = mode === "create"
  const isView = mode === "view"
  const branchOptions = lookups.branches.filter((b) => b.company_code === form.company_code)

  const errRing =
    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

  const headerTitle = isCreate
    ? "บันทึกการเปลี่ยนหรือแลกเช็ค"
    : isView
      ? `รายละเอียดเอกสารเปลี่ยนเช็คเลขที่ ${formatDocNo6(form.dn_no)}`
      : `แก้ไขเอกสารเปลี่ยนเช็คเลขที่ ${formatDocNo6(form.dn_no)}`

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <Repeat className="w-4 h-4" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            {headerTitle}
          </h2>
          {!isCreate && (
            <span
              className={cn(
                "font-medium px-2 py-0.5 rounded-full border text-[11px]",
                form.activity === "A"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                  : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
              )}
            >
              {form.activity === "A" ? "ใช้งาน" : "ยกเลิก"}
            </span>
          )}
        </div>
      </div>

      {/* เนื้อหาหลัก 1 Viewport กระชับ แบ่งการ์ดเปรียบเทียบ ซ้าย–ขวา */}
      <div className="flex-1 overflow-auto p-3 sm:p-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 max-w-7xl mx-auto">
          {/* ฝั่งซ้าย: ข้อมูลเช็คเดิม & ข้อมูลลูกหนี้ */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="bg-card rounded-lg border border-border p-3 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between border-b border-border pb-1.5">
                <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
                  1. ข้อมูลเช็คเดิมที่รับมา
                </span>
                {isCreate && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenLookup("refCheque")}
                    className="h-6 px-2 text-[11px] text-blue-600 border-blue-200 hover:bg-blue-50 gap-1 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    เลือกจากเช็ครับเดิม
                  </Button>
                )}
              </div>

              {form.ref_cheque ? (
                <div className="space-y-1.5 text-xs bg-slate-50/80 dark:bg-slate-900/50 rounded p-2.5 border border-border">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">เลขเอกสารอ้างอิง</span>
                    <span className="font-mono font-bold">{formatDocNo6(form.ref_cheque.doc_no)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">วันที่รับเช็คเดิม</span>
                    <span className="font-mono">{form.ref_cheque.cheque_date || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">เลขที่เช็คเดิม</span>
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {form.ref_cheque.cheque_no}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">ธนาคารเดิม</span>
                    <span>
                      {form.ref_cheque.bank_code} — {form.ref_cheque.bank_name || "-"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">วันครบกำหนดเดิม</span>
                    <span className="font-mono">{form.ref_cheque.cheque_due_date || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">พื้นที่นำฝากเดิม</span>
                    <span>{form.ref_cheque.pay_in_type_label}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1.5">
                    <span className="font-semibold">ยอดเงินตามเช็คเดิม</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(form.ref_cheque.amount)} บาท
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-muted-foreground bg-muted/30 rounded p-3 text-center border border-dashed border-border">
                  ยังไม่ได้อ้างอิงเช็ครับเดิม สามารถกดปุ่มเลือกเช็ครับเดิมหรือกรอกข้อมูลทางฝั่งขวาได้โดยตรง
                </div>
              )}
            </div>

            {/* ข้อมูลลูกหนี้และที่อยู่ + ยอดเงินตัวอักษรไทย */}
            <div className="bg-card rounded-lg border border-border p-3 shadow-xs space-y-2">
              <div className="font-bold text-xs text-slate-800 dark:text-slate-100 border-b border-border pb-1.5">
                ข้อมูลลูกหนี้และยอดเงินสุทธิ
              </div>
              <div className="space-y-1 text-xs">
                <div className="text-[11px] text-muted-foreground">ชื่อลูกหนี้</div>
                <div className="font-semibold text-foreground min-h-[20px]">
                  {form.customer_name || "-"}
                </div>
                {form.customer_eng_name && (
                  <div className="text-[11px] text-muted-foreground">{form.customer_eng_name}</div>
                )}
                <div className="text-[11px] text-muted-foreground pt-1">ที่อยู่</div>
                <div className="text-foreground min-h-[32px] space-y-0.5">
                  <div>{form.customer_address1 || "-"}</div>
                  {form.customer_address2 && <div>{form.customer_address2}</div>}
                </div>
              </div>

              <div className="mt-2 rounded-md bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-2.5 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                    จำนวนเงินตามเช็ค
                  </span>
                  <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(form.amount)} บาท
                  </span>
                </div>
                <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                  ( {thaiBahtText(form.amount)} )
                </div>
              </div>
            </div>
          </div>

          {/* ฝั่งขวา: ฟอร์มบันทึก/แก้ไขข้อมูลการเปลี่ยนหรือแลกเช็ค (ครบทั้ง 9 ช่อง) */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="bg-card rounded-lg border border-border p-3 shadow-xs space-y-2.5 flex-1">
              <div className="font-bold text-xs text-slate-800 dark:text-slate-100 border-b border-border pb-1.5">
                2. ข้อมูลเช็คใบใหม่ / รายละเอียดการเปลี่ยนหรือแลกเช็ค
              </div>

              {/* แถว 1: บริษัท, สาขา */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2">
                  <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    บริษัท <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={!isCreate || isView}
                    value={form.company_code}
                    onChange={(e) => {
                      const nextCmp = e.target.value
                      const firstBrn =
                        lookups.branches.find((b) => b.company_code === nextCmp)?.code || "00"
                      setForm((p) => ({ ...p, company_code: nextCmp, branch_code: firstBrn }))
                      onClearError("company_code")
                    }}
                    className={cn(
                      "flex-1 min-w-0 h-7 px-2 rounded border border-border bg-background text-xs font-semibold",
                      errorField === "company_code" && errRing
                    )}
                  >
                    {lookups.companies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="w-24 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    สาขา <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={!isCreate || isView}
                    value={form.branch_code}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, branch_code: e.target.value }))
                      onClearError("branch_code")
                    }}
                    className="flex-1 min-w-0 h-7 px-2 rounded border border-border bg-background text-xs font-semibold"
                  >
                    {branchOptions.map((b) => (
                      <option key={`${b.company_code}-${b.code}`} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* แถว 2: เลขที่เอกสาร + 1. สถานะรายการ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2">
                  <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    เลขที่เอกสาร
                  </label>
                  <Input
                    disabled={!isCreate || isView}
                    value={form.dn_no}
                    maxLength={6}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, dn_no: e.target.value.replace(/\D/g, "") }))
                      onClearError("dn_no")
                    }}
                    placeholder="ปล่อยว่างเพื่อรันเลขอัตโนมัติ"
                    className={cn(
                      "flex-1 h-7 text-xs font-mono font-bold",
                      errorField === "dn_no" && errRing
                    )}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="w-24 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    สถานะรายการ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={isView}
                    value={form.activity}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, activity: e.target.value as "A" | "I" }))
                      onClearError("activity")
                    }}
                    className={cn(
                      "flex-1 h-7 px-2 rounded border border-border bg-background text-xs font-semibold",
                      errorField === "activity" && errRing
                    )}
                  >
                    <option value="A">ใช้งาน</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </div>
              </div>

              {/* แถว 3: 2. วันที่ทำรายการ + 5. ประเภทพื้นที่นำฝาก */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2">
                  <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    วันที่เปลี่ยนเช็ค <span className="text-rose-500">*</span>
                  </label>
                  <div
                    className={cn(
                      "flex-1 rounded",
                      errorField === "return_date" && errRing
                    )}
                  >
                    <AS400DatePicker
                      disabled={isView}
                      value={form.return_date}
                      onChange={(v) => {
                        setForm((p) => ({ ...p, return_date: v }))
                        onClearError("return_date")
                      }}
                      placeholder="วว/ดด/ปป"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="w-24 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    พื้นที่นำฝาก <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={isView}
                    value={form.pay_in_type}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, pay_in_type: e.target.value as "L" | "U" }))
                      onClearError("pay_in_type")
                    }}
                    className={cn(
                      "flex-1 h-7 px-2 rounded border border-border bg-background text-xs font-semibold",
                      errorField === "pay_in_type" && errRing
                    )}
                  >
                    <option value="L">เช็คในเขต</option>
                    <option value="U">เช็คต่างจังหวัด</option>
                  </select>
                </div>
              </div>

              {/* แถว 4: 3. รหัสลูกหนี้ + ปุ่มค้นหา */}
              <div className="flex items-center gap-2">
                <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                  รหัสลูกหนี้ <span className="text-rose-500">*</span>
                </label>
                <Input
                  disabled={isView}
                  value={form.customer_code}
                  maxLength={8}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, customer_code: e.target.value }))
                    onClearError("customer_code")
                  }}
                  onBlur={(e) => !isView && onCustomerBlur(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isView) {
                      e.preventDefault()
                      onCustomerBlur(form.customer_code)
                    }
                  }}
                  placeholder="เช่น 2406030"
                  className={cn(
                    "w-28 shrink-0 h-7 text-xs font-mono font-bold",
                    errorField === "customer_code" && errRing
                  )}
                />
                <Input
                  disabled
                  value={form.customer_name}
                  placeholder="ชื่อลูกหนี้"
                  className="flex-1 min-w-0 h-7 text-xs bg-muted/40 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                {!isView && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenLookup("customer")}
                    className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] gap-1 shrink-0 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    ค้นหา
                  </Button>
                )}
              </div>

              {/* แถว 5: 4. แผนก + ปุ่มค้นหา */}
              <div className="flex items-center gap-2">
                <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                  รหัสแผนก <span className="text-rose-500">*</span>
                </label>
                <Input
                  disabled={isView}
                  value={form.department_code}
                  maxLength={2}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, department_code: e.target.value }))
                    onClearError("department_code")
                  }}
                  onBlur={(e) => !isView && onDepartmentBlur(e.target.value)}
                  placeholder="01"
                  className={cn(
                    "w-28 shrink-0 h-7 text-xs font-mono font-bold",
                    errorField === "department_code" && errRing
                  )}
                />
                <Input
                  disabled
                  value={form.department_name}
                  placeholder="ชื่อแผนก"
                  className="flex-1 min-w-0 h-7 text-xs bg-muted/40 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                {!isView && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenLookup("department")}
                    className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] gap-1 shrink-0 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    ค้นหา
                  </Button>
                )}
              </div>

              {/* แถว 6: 6. เลขที่เช็ค + 8. วันครบกำหนดเช็ค */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2">
                  <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    เลขที่เช็คใหม่ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled={isView}
                    value={form.cheque_no}
                    maxLength={8}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, cheque_no: e.target.value.slice(0, 8) }))
                      onClearError("cheque_no")
                    }}
                    placeholder="กรอกเลขที่เช็ค"
                    className={cn(
                      "flex-1 h-7 text-xs font-mono font-bold",
                      errorField === "cheque_no" && errRing
                    )}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="w-24 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    วันครบกำหนด <span className="text-rose-500">*</span>
                  </label>
                  <div
                    className={cn(
                      "flex-1 rounded",
                      errorField === "cheque_due_date" && errRing
                    )}
                  >
                    <AS400DatePicker
                      disabled={isView}
                      value={form.cheque_due_date}
                      onChange={(v) => {
                        setForm((p) => ({ ...p, cheque_due_date: v }))
                        onClearError("cheque_due_date")
                      }}
                      placeholder="วว/ดด/ปป"
                    />
                  </div>
                </div>
              </div>

              {/* แถว 7: 7. รหัสธนาคาร + ปุ่มค้นหา */}
              <div className="flex items-center gap-2">
                <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                  รหัสธนาคาร <span className="text-rose-500">*</span>
                </label>
                <Input
                  disabled={isView}
                  value={form.bank_code}
                  maxLength={3}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, bank_code: e.target.value.toUpperCase().slice(0, 3) }))
                    onClearError("bank_code")
                  }}
                  onBlur={(e) => !isView && onBankBlur(e.target.value)}
                  placeholder="เช่น SCB"
                  className={cn(
                    "w-28 shrink-0 h-7 text-xs font-mono font-bold uppercase",
                    errorField === "bank_code" && errRing
                  )}
                />
                <Input
                  disabled
                  value={form.bank_name}
                  placeholder="ชื่อธนาคาร"
                  className="flex-1 min-w-0 h-7 text-xs bg-muted/40 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                {!isView && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenLookup("bank")}
                    className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] gap-1 shrink-0 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    ค้นหา
                  </Button>
                )}
              </div>

              {/* แถว 8: 9. จำนวนเงินตามเช็ค */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                <div className="flex items-center gap-2">
                  <label className="w-28 text-[11px] font-semibold text-muted-foreground text-right shrink-0">
                    จำนวนเงิน (บาท) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled={isView}
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.amount || ""}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value)
                      setForm((p) => ({ ...p, amount: isNaN(v) ? 0 : v }))
                      onClearError("amount")
                    }}
                    placeholder="0.00"
                    className={cn(
                      "flex-1 h-7 text-xs font-mono font-bold text-right text-emerald-700 dark:text-emerald-400",
                      errorField === "amount" && errRing
                    )}
                  />
                </div>

                {isCreate && form.ref_cheque && (
                  <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.link_original_cheque}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, link_original_cheque: e.target.checked }))
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                    />
                    <span>ปรับสถานะเช็คเดิมเป็นเปลี่ยน/แลกเช็คแล้ว</span>
                  </label>
                )}
              </div>

              {/* แถบคำเตือนสีแดงอ่อนภายในหน้าจอ (Inline Soft-Red Alert Banner) */}
              {formError && (
                <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onClearError()}
                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* แถบแจ้งผลสำเร็จ */}
              {successMessage && (
                <div className="mt-2 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่าง (Bottom Action Bar) */}
      <div className="bg-slate-50 dark:bg-slate-900 border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBackToList}
            className="h-7 text-xs gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับหน้ารายการ
          </Button>

          {!isCreate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onPrintCurrent}
              className="h-7 text-xs gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสำคัญเปลี่ยนเช็ค
            </Button>
          )}

          {!isCreate && !isView && form.activity === "A" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={onRequestCancelDoc}
              className="h-7 text-xs gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ยกเลิกเอกสาร
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isView && (
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={onRequestSave}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูล"}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExit}
            className="h-7 text-xs gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            ออก
          </Button>
        </div>
      </div>
    </div>
  )
}
