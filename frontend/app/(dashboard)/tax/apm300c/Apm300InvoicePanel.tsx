"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { Search } from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import type { CodeNameOption, VendorInfo } from "./types"

interface Apm300InvoicePanelProps {
  selectedCount: number
  invoiceNo: string
  onInvoiceNoChange: (val: string) => void
  invoiceDate: string
  onInvoiceDateChange: (val: string) => void
  amount: number
  vatAmount: number
  actualVat: number
  onActualVatChange: (val: number) => void
  postBranchCode: string
  onPostBranchChange: (val: string) => void
  postDepartmentCode: string
  onPostDepartmentChange: (val: string) => void
  branches: CodeNameOption[]
  departments: CodeNameOption[]
  toVendor: VendorInfo | null
  onOpenToVendorSearch: () => void
  errorField: string
  nextDocNoPreview: number | null
}

const ERR_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Apm300InvoicePanel({
  selectedCount,
  invoiceNo,
  onInvoiceNoChange,
  invoiceDate,
  onInvoiceDateChange,
  amount,
  vatAmount,
  actualVat,
  onActualVatChange,
  postBranchCode,
  onPostBranchChange,
  postDepartmentCode,
  onPostDepartmentChange,
  branches,
  departments,
  toVendor,
  onOpenToVendorSearch,
  errorField,
  nextDocNoPreview,
}: Apm300InvoicePanelProps) {
  const totalAmount = Math.round((amount + vatAmount) * 100) / 100
  const vatDiff = Math.round((vatAmount - actualVat) * 100) / 100

  return (
    <div className="shrink-0 border-t-2 border-emerald-500/70 bg-emerald-50/30 dark:bg-slate-900/90 px-3.5 py-2 space-y-2">
      {/* แถวที่ 1: เลขที่ใบกำกับ · วันที่ใบกำกับ · เลขที่เอกสาร · สาขา · แผนก */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            เลขที่ใบกำกับภาษี <span className="text-rose-500">*</span>
          </label>
          <Input
            value={invoiceNo}
            maxLength={15}
            onChange={(e) => onInvoiceNoChange(e.target.value.toUpperCase())}
            placeholder="ระบุเลขที่ใบกำกับ..."
            className={cn(
              "h-7 w-44 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900",
              errorField === "invoice_no" && ERR_CLASS
            )}
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            วันที่ใบกำกับภาษี <span className="text-rose-500">*</span>
          </label>
          <AS400DatePicker
            value={invoiceDate}
            onChange={onInvoiceDateChange}
            className="w-28"
            inputClassName={cn("h-7 text-xs font-mono", errorField === "invoice_date" && ERR_CLASS)}
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            เลขที่เอกสาร
          </label>
          <div className="h-7 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center font-mono font-bold text-xs text-slate-700 dark:text-slate-200">
            {nextDocNoPreview ? String(nextDocNoPreview).padStart(6, "0") : "ออกอัตโนมัติ"}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            สาขา
          </label>
          <select
            value={postBranchCode}
            onChange={(e) => onPostBranchChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold",
              errorField === "post_branch_code" && ERR_CLASS
            )}
          >
            {(branches.length ? branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            แผนก
          </label>
          <select
            value={postDepartmentCode}
            onChange={(e) => onPostDepartmentChange(e.target.value)}
            className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
          >
            {(departments.length ? departments : [{ code: "00", name: "ส่วนกลาง" }]).map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* แถวที่ 2: มูลค่า · ภาษีระบบ · ภาษีจ่ายจริง · ยอดรวม · เจ้าหนี้ปลายทาง */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            มูลค่าสินค้า/บริการ
          </label>
          <div className="h-7 w-28 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-end font-mono font-bold text-xs text-slate-800 dark:text-slate-100">
            {formatCurrency(amount)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            ภาษีมูลค่าเพิ่ม
          </label>
          <div className="h-7 w-24 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-end font-mono font-bold text-xs text-rose-600">
            {formatCurrency(vatAmount)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            ภาษีจ่ายจริง <span className="text-rose-500">*</span>
          </label>
          <AS400AmountInput
            value={actualVat}
            onChange={onActualVatChange}
            className={cn("h-7 w-28 font-bold text-blue-700", errorField === "actual_vat" && ERR_CLASS)}
          />
          {Math.abs(vatDiff) >= 0.01 && (
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[11px] font-mono font-semibold",
                vatDiff > 0
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              )}
            >
              {vatDiff > 0 ? `ผลต่างขาดทุน ${formatCurrency(vatDiff)}` : `ผลต่างกำไร ${formatCurrency(Math.abs(vatDiff))}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            ยอดรวมทั้งสิ้น
          </label>
          <div className="h-7 w-32 px-2 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-end font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalAmount)}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            ออกใบกำกับในนามเจ้าหนี้
          </label>
          <div className="flex items-center gap-1.5 flex-1">
            <div className="h-7 flex-1 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs truncate">
              <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                {toVendor ? `${toVendor.vendor_code} - ${toVendor.vendor_name}` : "-"}
              </span>
              {toVendor && (
                <span className="shrink-0 font-mono text-[11px] text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 rounded">
                  สาขา {toVendor.branch_no}
                </span>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              onClick={onOpenToVendorSearch}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              เปลี่ยน
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
