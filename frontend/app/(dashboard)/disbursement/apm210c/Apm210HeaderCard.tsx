"use client"

import React from "react"
import { Search, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Apm210Lookups, FormHeaderState, formatDocNo } from "./types"

interface HeaderCardProps {
  header: FormHeaderState
  lookups: Apm210Lookups
  errorField: string | null
  formError: string | null
  onChange: (patch: Partial<FormHeaderState>) => void
  onOpenLookup: (target: "branch" | "vendor" | "bank") => void
  onNextStep: () => void
  onCancelForm: () => void
}

export function Apm210HeaderCard({
  header,
  lookups,
  errorField,
  formError,
  onChange,
  onOpenLookup,
  onNextStep,
  onCancelForm,
}: HeaderCardProps) {
  const errCls = "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
  const lockedCls = "bg-slate-100 dark:bg-slate-800/70 text-red-700 dark:text-red-400 font-semibold"
  const branchOptions = lookups.branches.filter((b) => !b.company_code || b.company_code === header.company_code)
  const isCheque = header.payment_type === "2" || header.payment_type === "3"

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 px-4 py-2">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
          1. ข้อมูลหัวเอกสารใบจ่ายเงินสด
        </span>
        <span className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400">
          {header.is_edit ? `แก้ไขเลขที่ ${formatDocNo(header.payment_no)}` : `เลขที่ถัดไป: ${formatDocNo(header.payment_no)}`}
        </span>
      </div>

      <div className="p-3 space-y-2.5 text-xs">
        {/* Row 1: SCRN00 fields (ประเภท, บริษัท, สาขา, งวดบัญชี) */}
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              ประเภทใบกำกับ
            </label>
            <select
              value={header.pv_type}
              disabled={header.is_edit}
              onChange={(e) => onChange({ pv_type: e.target.value })}
              className={`h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 px-2 text-xs ${header.is_edit ? lockedCls : "bg-white dark:bg-slate-950"}`}
            >
              <option value="S">จ่ายสด / ค่าใช้จ่าย</option>
              <option value="C">จ่ายเจ้าหนี้การค้า</option>
            </select>
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              บริษัท *
            </label>
            <select
              value={header.company_code}
              disabled={header.is_edit}
              onChange={(e) => {
                const cmp = lookups.companies.find((c) => c.code === e.target.value)
                onChange({ company_code: e.target.value, company_name: cmp?.name || "" })
              }}
              className={`h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 px-2 text-xs ${header.is_edit ? lockedCls : "bg-white dark:bg-slate-950"}`}
            >
              {lookups.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-6 md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              สาขา *
            </label>
            <div className="flex gap-1">
              <select
                value={header.branch_code}
                disabled={header.is_edit}
                onChange={(e) => {
                  const br = branchOptions.find((b) => b.code === e.target.value)
                  onChange({ branch_code: e.target.value, branch_name: br?.name || "" })
                }}
                className={`h-7 flex-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 text-xs ${header.is_edit ? lockedCls : "bg-white dark:bg-slate-950"}`}
              >
                {branchOptions.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} - {b.name}
                  </option>
                ))}
              </select>
              {!header.is_edit && (
                <Button type="button" variant="outline" size="sm" onClick={() => onOpenLookup("branch")} className="h-7 px-2 text-[11px]">
                  <Search className="h-3 w-3" />
                </Button>
              )}
            </div>
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              งวดบัญชี (ดดปป) *
            </label>
            <Input
              value={header.period}
              readOnly={header.is_edit}
              onChange={(e) => onChange({ period: e.target.value })}
              className={`h-7 text-xs font-mono text-center ${header.is_edit ? lockedCls : ""} ${errorField === "period" ? errCls : ""}`}
            />
          </div>
        </div>

        {/* Row 2: Voucher No, Cash Receipt No, Date, Department */}
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              เลขที่ใบจ่ายเงินสด
            </label>
            <Input
              value={header.payment_no > 0 ? String(header.payment_no).padStart(6, "0") : "000000"}
              readOnly
              className={`h-7 text-xs font-mono ${lockedCls}`}
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              เลขที่ใบเสร็จรับเงิน
            </label>
            <Input
              value={header.cash_receipt_no}
              onChange={(e) => onChange({ cash_receipt_no: e.target.value })}
              maxLength={15}
              className="h-7 text-xs font-mono"
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              วันที่ใบจ่ายเงินสด *
            </label>
            <Input
              value={header.payment_date}
              onChange={(e) => onChange({ payment_date: e.target.value })}
              className={`h-7 text-xs font-mono text-center ${errorField === "payment_date" ? errCls : ""}`}
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              แผนก *
            </label>
            <select
              value={header.department}
              onChange={(e) => onChange({ department: e.target.value })}
              className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
            >
              {lookups.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} - {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 3: Vendor Code + Name + Address */}
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-4 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              รหัสผู้จำหน่าย / ผู้รับเงิน *
            </label>
            <div className="flex gap-1">
              <Input
                value={header.vendor_code}
                onChange={(e) => {
                  const v = lookups.vendors.find((x) => x.code === e.target.value.trim())
                  onChange({
                    vendor_code: e.target.value,
                    payee_name: v?.name || "",
                    vendor_addr1: v?.addr1 || "",
                    vendor_addr2: v?.addr2 || "",
                  })
                }}
                className={`h-7 text-xs font-mono ${errorField === "vendor_code" ? errCls : ""}`}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenLookup("vendor")} className="h-7 px-2 text-[11px]">
                <Search className="h-3 w-3 mr-1" /> ค้นหา
              </Button>
            </div>
          </div>

          <div className="col-span-8 md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              ชื่อผู้จำหน่าย / ผู้รับเงิน
            </label>
            <Input value={header.payee_name} readOnly className={`h-7 text-xs ${lockedCls}`} />
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              ที่อยู่ผู้รับเงิน
            </label>
            <Input
              value={[header.vendor_addr1, header.vendor_addr2].filter(Boolean).join(" ")}
              readOnly
              className={`h-7 text-xs ${lockedCls}`}
            />
          </div>
        </div>

        {/* Row 4: Payment Type, Amount, Bank, Payin Type, Cheque No, Cheque Date */}
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              ประเภทการจ่าย *
            </label>
            <select
              value={header.payment_type}
              onChange={(e) => onChange({ payment_type: e.target.value })}
              className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
            >
              <option value="1">1 - เงินสด</option>
              <option value="2">2 - เช็ค</option>
              <option value="3">3 - เช็คลงวันที่ล่วงหน้า</option>
              <option value="4">4 - โอนเงิน</option>
            </select>
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              จำนวนเงินจ่าย *
            </label>
            <Input
              type="number"
              step="0.01"
              value={header.amount || ""}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onChange({ amount: Number(e.target.value || 0) })}
              className={`h-7 text-xs font-mono text-right font-bold ${errorField === "amount" ? errCls : ""}`}
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              รหัสธนาคาร / เงินสด
            </label>
            <div className="flex gap-1">
              <select
                value={header.bank_code}
                onChange={(e) => {
                  const bk = lookups.banks.find((b) => b.code === e.target.value)
                  onChange({ bank_code: e.target.value, bank_name: bk?.name || "" })
                }}
                className="h-7 flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
              >
                {lookups.banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} - {b.name}
                  </option>
                ))}
              </select>
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenLookup("bank")} className="h-7 px-2 text-[11px]">
                <Search className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <div className="col-span-6 md:col-span-1">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              ชนิดเช็ค
            </label>
            <select
              value={header.payin_type}
              disabled={!isCheque}
              onChange={(e) => onChange({ payin_type: e.target.value })}
              className={`h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 px-1 text-xs ${!isCheque ? lockedCls : "bg-white dark:bg-slate-950"}`}
            >
              <option value="">-</option>
              <option value="L">L - ขีดคร่อม</option>
              <option value="U">U - ไม่ขีดคร่อม</option>
            </select>
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              เลขที่เช็ค
            </label>
            <Input
              value={header.cheque_no}
              readOnly={!isCheque}
              onChange={(e) => onChange({ cheque_no: e.target.value })}
              className={`h-7 text-xs font-mono ${!isCheque ? lockedCls : ""}`}
            />
          </div>

          <div className="col-span-6 md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
              วันที่เช็ค
            </label>
            <Input
              value={header.cheque_date}
              readOnly={!isCheque}
              onChange={(e) => onChange({ cheque_date: e.target.value })}
              className={`h-7 text-xs font-mono text-center ${!isCheque ? lockedCls : ""}`}
            />
          </div>
        </div>

        {/* Row 5: Narrative */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">
            คำอธิบายรายการบัญชีแยกประเภท
          </label>
          <Input
            value={header.narrative}
            maxLength={60}
            onChange={(e) => onChange({ narrative: e.target.value })}
            className="h-7 text-xs"
          />
        </div>

        {/* Inline Soft-Red Alert Banner */}
        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="outline" size="sm" onClick={onCancelForm} className="h-7 text-xs">
            ยกเลิก / กลับหน้ารายการ
          </Button>
          <Button type="button" size="sm" onClick={onNextStep} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white">
            ถัดไป: เลือกบิลตัดยอดหนี้
          </Button>
        </div>
      </div>
    </div>
  )
}
