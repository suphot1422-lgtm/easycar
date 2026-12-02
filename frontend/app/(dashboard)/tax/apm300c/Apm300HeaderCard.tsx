"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Search, X, AlertCircle, Lock } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Apm300Meta, Apm300Mode, VendorInfo } from "./types"

interface Apm300HeaderCardProps {
  meta: Apm300Meta | null
  mode: Apm300Mode
  processDate: string
  onProcessDateChange: (val: string) => void
  companyCode: string
  onCompanyChange: (val: string) => void
  branchCode: string
  onBranchChange: (val: string) => void
  editYear: string
  onEditYearChange: (val: string) => void
  vendorCodeInput: string
  onVendorCodeInputChange: (val: string) => void
  onVendorCodeSubmit: () => void
  selectedVendor: VendorInfo | null
  onOpenVendorSearch: () => void
  onClearVendor: () => void
  tableSearch: string
  onTableSearchChange: (val: string) => void
  formError: string
  errorField: string
}

const ERR_CLASS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Apm300HeaderCard({
  meta,
  mode,
  processDate,
  onProcessDateChange,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  editYear,
  onEditYearChange,
  vendorCodeInput,
  onVendorCodeInputChange,
  onVendorCodeSubmit,
  selectedVendor,
  onOpenVendorSearch,
  onClearVendor,
  tableSearch,
  onTableSearchChange,
  formError,
  errorField,
}: Apm300HeaderCardProps) {
  const vendorDisplay = selectedVendor
    ? `${selectedVendor.vendor_code} - ${selectedVendor.vendor_name}`
    : vendorCodeInput

  return (
    <div className="shrink-0 bg-card border-b border-border px-3.5 py-2 space-y-2">
      {/* แถวที่ 1: วันที่ประมวลผล · บริษัท · สาขา · ปีที่บันทึก (เฉพาะโหมดแก้ไข/คืนสถานะ) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            วันที่ประมวลผล <span className="text-rose-500">*</span>
          </label>
          <AS400DatePicker
            value={processDate}
            onChange={onProcessDateChange}
            className="w-28"
            inputClassName={cn("h-7 text-xs font-mono", errorField === "process_date" && ERR_CLASS)}
          />
          {meta?.lock_date_dmy && (
            <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
              <Lock className="w-3 h-3 text-slate-400" />
              ปิดงวดถึง {meta.lock_date_dmy}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            บริษัท <span className="text-rose-500">*</span>
          </label>
          <select
            value={companyCode}
            onChange={(e) => onCompanyChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              errorField === "company_code" && ERR_CLASS
            )}
          >
            {(meta?.companies?.length ? meta.companies : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            สาขา <span className="text-rose-500">*</span>
          </label>
          <select
            value={branchCode}
            onChange={(e) => onBranchChange(e.target.value)}
            className={cn(
              "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-100",
              errorField === "branch_code" && ERR_CLASS
            )}
          >
            {(meta?.branches?.length ? meta.branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        {mode === "EDIT" && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
              ปีที่บันทึก
            </label>
            <Input
              value={editYear}
              maxLength={2}
              onChange={(e) => onEditYearChange(e.target.value.replace(/\D/g, "").slice(0, 2))}
              className="h-7 w-14 text-xs font-mono text-center font-bold border-amber-300 bg-amber-50/60"
            />
          </div>
        )}
      </div>

      {/* แถวที่ 2: ผู้จำหน่าย / เจ้าหนี้ + ค้นหาในตาราง */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2 flex-1 min-w-[340px]">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            ผู้จำหน่าย / เจ้าหนี้ <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center gap-1.5 flex-1 max-w-xl">
            <Input
              value={selectedVendor ? vendorDisplay : vendorCodeInput}
              readOnly={Boolean(selectedVendor)}
              onChange={(e) => onVendorCodeInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !selectedVendor) {
                  e.preventDefault()
                  onVendorCodeSubmit()
                }
              }}
              placeholder="ระบุรหัสเจ้าหนี้แล้วกด Enter หรือกดปุ่มค้นหา..."
              className={cn(
                "h-7 text-xs flex-1",
                selectedVendor
                  ? "bg-slate-50 dark:bg-slate-800/70 font-semibold text-slate-900 dark:text-slate-100"
                  : "bg-white dark:bg-slate-900 font-mono",
                errorField === "vendor_code" && ERR_CLASS
              )}
            />
            <Button
              type="button"
              size="sm"
              onClick={onOpenVendorSearch}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              ค้นหา
            </Button>
            {(selectedVendor || vendorCodeInput) && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onClearVendor}
                className="h-7 px-2 text-xs gap-1 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                ล้าง
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            กรองรายการ
          </label>
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={tableSearch}
              onChange={(e) => onTableSearchChange(e.target.value)}
              placeholder={selectedVendor ? "ค้นหาเลขที่ใบส่งของ / ใบรับ..." : "ค้นหารหัส / ชื่อผู้จำหน่าย..."}
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-900"
            />
          </div>
        </div>
      </div>

      {/* แถบคำเตือนสีแดงอ่อนภายในหน้าจอ (Inline Soft-Red Alert Banner) */}
      {formError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}
    </div>
  )
}
