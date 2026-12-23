"use client"

import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AlertCircle, Search, X } from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import { LookupOption } from "./types"

interface Crm250HeaderCardProps {
  mode: "create" | "edit" | "view"
  companies: LookupOption[]
  branches: LookupOption[]
  docNo: number
  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  issueType: string
  onChangeIssueType: (v: string) => void
  docDate: string
  setDocDate: (v: string) => void
  bookingYear: number
  bookingOrderNo: string
  customerName: string
  modelName: string
  colorName: string
  chassisNo: string
  engineNo: string
  vendorCode: string
  vendorName: string
  vendorAddress?: string
  onClearVendor: () => void
  vatFlag: string
  setVatFlag: (v: string) => void
  onOpenBookingLookup: () => void
  onOpenVendorLookup: () => void
  formError: string
  errorField: string
  clearError: () => void
}

export function Crm250HeaderCard({
  mode,
  companies,
  branches,
  docNo,
  companyCode,
  setCompanyCode,
  branchCode,
  setBranchCode,
  issueType,
  onChangeIssueType,
  docDate,
  setDocDate,
  bookingYear,
  bookingOrderNo,
  customerName,
  modelName,
  colorName,
  chassisNo,
  engineNo,
  vendorCode,
  vendorName,
  vendorAddress,
  onClearVendor,
  vatFlag,
  setVatFlag,
  onOpenBookingLookup,
  onOpenVendorLookup,
  formError,
  errorField,
  clearError,
}: Crm250HeaderCardProps) {
  const isReadOnly = mode === "view"
  const isKeyLocked = mode !== "create"

  const errCls =
    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
  const selectCls =
    "h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 dark:disabled:bg-slate-800"

  return (
    <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 space-y-2 shadow-sm">
      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1">
        1. ข้อมูลหัวเอกสารและใบสั่งจองรถยนต์
      </div>

      {/* Row 1: Company, Branch, Issue Type, Doc Date, Doc No */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">บริษัท</span>
          <select
            value={companyCode}
            disabled={isKeyLocked}
            onChange={(e) => {
              setCompanyCode(e.target.value)
              clearError()
            }}
            className={selectCls}
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">สาขา</span>
          <select
            value={branchCode}
            disabled={isKeyLocked}
            onChange={(e) => {
              setBranchCode(e.target.value)
              clearError()
            }}
            className={selectCls}
          >
            {branches
              .filter((b) => b.company_code === companyCode)
              .map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ประเภทเอกสาร</span>
          <select
            value={issueType}
            disabled={isKeyLocked}
            onChange={(e) => {
              onChangeIssueType(e.target.value)
              clearError()
            }}
            className={selectCls}
          >
            <option value="1">1 — ใบสั่งซื้ออุปกรณ์ตกแต่ง</option>
            <option value="2">2 — ใบสั่งติดตั้งอุปกรณ์ตกแต่ง</option>
            <option value="3">3 — ของแถม TIS</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">วันที่เอกสาร</span>
          <div className="w-[122px]">
            <AS400DatePicker
              value={docDate}
              disabled={isReadOnly}
              onChange={(v) => {
                setDocDate(v)
                clearError()
              }}
              className={cn("h-7 text-xs", errorField === "docDate" && errCls)}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">เลขที่เอกสาร</span>
          <Input
            readOnly
            value={docNo > 0 ? String(docNo) : "ออกเลขอัตโนมัติ"}
            className="h-7 w-32 text-xs font-mono bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Row 2: Booking Order, Vendor, VAT */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ใบสั่งจองรถยนต์ *</span>
          <Input
            readOnly
            value={bookingOrderNo ? `${bookingYear}/${bookingOrderNo}` : ""}
            placeholder="เลือกใบสั่งจอง..."
            className={cn(
              "h-7 w-36 text-xs font-mono bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100",
              errorField === "booking" && errCls
            )}
          />
          {!isKeyLocked && (
            <Button
              type="button"
              size="sm"
              onClick={onOpenBookingLookup}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Search className="w-3.5 h-3.5 mr-1" />
              ค้นหา
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[300px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ผู้จำหน่าย / ร้านค้า *</span>
          <Input
            readOnly
            value={vendorCode ? `${vendorCode} - ${vendorName}` : ""}
            placeholder="เลือกรหัสผู้จำหน่าย/ร้านค้า..."
            className={cn(
              "h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100",
              errorField === "vendor" && errCls
            )}
          />
          {!isReadOnly && (
            <>
              <Button
                type="button"
                size="sm"
                onClick={onOpenVendorLookup}
                className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              >
                <Search className="w-3.5 h-3.5 mr-1" />
                ค้นหา
              </Button>
              {vendorCode && (
                <Button type="button" size="sm" variant="outline" onClick={onClearVendor} className="h-7 px-2 text-xs shrink-0">
                  <X className="w-3.5 h-3.5 mr-0.5" />
                  ล้าง
                </Button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">ภาษีมูลค่าเพิ่ม</span>
          <select
            value={vatFlag}
            disabled={isReadOnly}
            onChange={(e) => {
              setVatFlag(e.target.value)
              clearError()
            }}
            className={selectCls}
          >
            <option value="Y">แยกภาษีมูลค่าเพิ่ม 7%</option>
            <option value="N">ไม่คิดภาษีมูลค่าเพิ่ม</option>
          </select>
        </div>
      </div>

      {/* Row 3: Vehicle, Customer & Vendor Address Summary */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-0.5 text-slate-700 dark:text-slate-200">
        {vendorAddress && (
          <div className="flex items-center gap-2 basis-full text-[11px] text-slate-500">
            <span className="font-semibold">ที่อยู่ผู้จำหน่าย:</span>
            <span>{vendorAddress}</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-500">ลูกค้า:</span>
          <span className="font-medium">{customerName || "-"}</span>
        </div>
        <div className="flex items-center gap-2 ml-2">
          <span className="font-semibold text-slate-500">แบบรถ / สี:</span>
          <span className="font-medium">{modelName ? `${modelName} (${colorName || "-"})` : "-"}</span>
        </div>
        <div className="flex items-center gap-2 ml-2">
          <span className="font-semibold text-slate-500">เลขตัวถัง:</span>
          <span className="font-mono">{chassisNo || "-"}</span>
        </div>
        <div className="flex items-center gap-2 ml-2">
          <span className="font-semibold text-slate-500">เลขเครื่อง:</span>
          <span className="font-mono">{engineNo || "-"}</span>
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
