"use client"

import React from "react"
import {
  Search, RefreshCw, Plus, AlertCircle, Printer, ArrowLeft, Check, X, ShoppingCart,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm200BillingLine,
  Arm200FormHeader,
  Arm200FormMode,
  Arm200Lookups,
  formatCustomerCode,
  getTodayDateDMY,
} from "./types"

interface Arm200FormViewProps {
  mode: Arm200FormMode
  lookups: Arm200Lookups
  header: Arm200FormHeader
  setHeader: React.Dispatch<React.SetStateAction<Arm200FormHeader>>
  lines: Arm200BillingLine[]
  loadingLines: boolean
  saving: boolean
  formError: string | null
  errorField: string | null
  onClearError: (field?: string) => void
  onOpenLookup: (target: "company" | "branch" | "customer" | "toCustomer") => void
  onCustomerBlur: (code: string) => void
  onToCustomerBlur: (code: string) => void
  onToggleLine: (idx: number) => void
  onSelectAll: () => void
  onDeselectAll: () => void
  onUpdateLineField: (idx: number, field: "reg_no" | "whrep_no" | "po_no" | "custm_ref", val: string) => void
  onDeleteLineInEdit: (idx: number) => void
  onOpenAddPendingModal: () => void
  onRefreshPending: () => void
  onRequestSaveConfirm: () => void
  onPrintCurrent: () => void
  onCancelDocument: () => void
  onBackToList: () => void
}

export function Arm200FormView({
  mode,
  lookups,
  header,
  setHeader,
  lines,
  loadingLines,
  saving,
  formError,
  errorField,
  onClearError,
  onOpenLookup,
  onCustomerBlur,
  onToCustomerBlur,
  onToggleLine,
  onSelectAll,
  onDeselectAll,
  onUpdateLineField,
  onDeleteLineInEdit,
  onOpenAddPendingModal,
  onRefreshPending,
  onRequestSaveConfirm,
  onPrintCurrent,
  onCancelDocument,
  onBackToList,
}: Arm200FormViewProps) {
  const isCreate = mode === "create"
  const isEdit = mode === "edit"
  const isAppend = mode === "append"
  const isReadOnly = mode === "view" || header.status === "I" || header.payment_status === "PAID"
  const isCancelled = header.status === "I" || header.payment_status === "CANCELLED"
  const isPaidLocked = header.payment_status === "PAID"

  const branchOptions = lookups.branches.filter((b) => b.company_code === header.company_code)
  const selectedLines = lines.filter((l) => l.selected)
  const totalSelectedAmount = selectedLines.reduce((sum, l) => sum + Number(l.bill_amount || 0), 0)
  const totalInvoiceAmount = selectedLines.reduce((sum, l) => sum + Number(l.invoice_amount || 0), 0)

  const errRing =
    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

  const formTitle = isCreate
    ? "ออกใบวางบิล อ้างอิงใบกำกับภาษี"
    : isAppend
      ? `เพิ่มใบกำกับภาษีเข้าใบวางบิลเลขที่ ${header.display_no}`
      : isReadOnly
        ? `รายละเอียดใบวางบิลเลขที่ ${header.display_no}`
        : `แก้ไขใบวางบิลเลขที่ ${header.display_no}`

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* หัวหน้าจอภาษาไทยล้วน — ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{formTitle}</h2>
          {!isCreate && (
            isCancelled ? (
              <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                ยกเลิก
              </span>
            ) : isPaidLocked ? (
              <span className="bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                รับชำระแล้ว (ดูรายละเอียดอย่างเดียว)
              </span>
            ) : (
              <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                ปกติ
              </span>
            )
          )}
        </div>
      </div>

      {/* การ์ด 1: ข้อมูลหัวเอกสาร (SCRN01 + SCRN02) */}
      <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs">
          {/* แถว 1: บริษัท, สาขา, เลขที่ใบวางบิล, วันที่วางบิล */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
            <div className="md:col-span-4 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                บริษัท <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={!isCreate}
                value={header.company_code}
                onChange={(e) => {
                  const nextCmp = e.target.value
                  const firstBrn = lookups.branches.find((b) => b.company_code === nextCmp)?.code || "00"
                  setHeader((p) => ({ ...p, company_code: nextCmp, branch_code: firstBrn }))
                  onClearError("company_code")
                }}
                className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold ${
                  errorField === "company_code" ? errRing : ""
                } ${isCancelled ? "text-red-700 font-bold" : ""}`}
              >
                {lookups.companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              {isCreate && (
                <button
                  type="button"
                  onClick={() => onOpenLookup("company")}
                  className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  ค้นหา
                </button>
              )}
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                สาขา <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={!isCreate}
                value={header.branch_code}
                onChange={(e) => {
                  setHeader((p) => ({ ...p, branch_code: e.target.value }))
                  onClearError("branch_code")
                }}
                className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold ${
                  errorField === "branch_code" ? errRing : ""
                }`}
              >
                {branchOptions.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
              {isCreate && (
                <button
                  type="button"
                  onClick={() => onOpenLookup("branch")}
                  className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  ค้นหา
                </button>
              )}
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                เลขที่ใบวางบิล
              </label>
              <Input
                disabled
                value={!isCreate && header.billing_no > 0 ? header.display_no : header.display_no || "(อัตโนมัติ)"}
                className={`h-7 flex-1 min-w-0 text-xs font-mono font-bold ${
                  !isCreate
                    ? "text-red-700 dark:text-red-400 bg-red-50/40 border-red-300 dark:border-red-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    : "bg-slate-50 dark:bg-slate-800/60 text-blue-600 dark:text-blue-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                }`}
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                วันที่วางบิล <span className="text-rose-500">*</span>
              </label>
              <div className={`flex-1 min-w-0 rounded ${errorField === "billing_date" ? errRing : ""}`}>
                <AS400DatePicker
                  disabled={!isCreate}
                  value={header.billing_date}
                  onChange={(v) => {
                    setHeader((p) => ({ ...p, billing_date: v }))
                    onClearError("billing_date")
                  }}
                  placeholder="วว/ดด/ปป"
                />
              </div>
            </div>
          </div>

          {/* แถว 2: ลูกหนี้ + ที่อยู่ */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
            <div className="md:col-span-6 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                รหัสลูกหนี้ <span className="text-rose-500">*</span>
              </label>
              <Input
                disabled={!isCreate}
                value={header.customer_code}
                onChange={(e) => {
                  setHeader((p) => ({ ...p, customer_code: e.target.value }))
                  onClearError("customer_code")
                }}
                onBlur={(e) => isCreate && onCustomerBlur(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && isCreate) {
                    e.preventDefault()
                    onCustomerBlur(header.customer_code)
                  }
                }}
                maxLength={8}
                placeholder="เช่น 2500060"
                className={`w-24 shrink-0 h-7 px-1.5 font-mono text-xs font-bold bg-white dark:bg-slate-800 ${
                  errorField === "customer_code" ? errRing : ""
                }`}
              />
              <Input
                disabled
                value={header.customer_name}
                className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
              {isCreate && (
                <button
                  type="button"
                  onClick={() => onOpenLookup("customer")}
                  className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหา</span>
                </button>
              )}
            </div>

            <div className="md:col-span-6 flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                ที่อยู่
              </label>
              <Input
                disabled
                value={`${header.address1 || ""} ${header.address2 || ""}`.trim()}
                className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
          </div>

          {/* แถว 3: โอนเปลี่ยนรหัสลูกหนี้ (เฉพาะโหมดสร้างใหม่ ตาม F9) */}
          {isCreate && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
              <div className="md:col-span-4 flex items-center gap-2">
                <input
                  id="arm200-transfer-cus"
                  type="checkbox"
                  checked={header.enable_transfer_customer}
                  onChange={(e) =>
                    setHeader((p) => ({
                      ...p,
                      enable_transfer_customer: e.target.checked,
                      to_customer_code: e.target.checked ? p.to_customer_code : "",
                      to_customer_name: e.target.checked ? p.to_customer_name : "",
                    }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                />
                <label htmlFor="arm200-transfer-cus" className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 cursor-pointer">
                  โอนเปลี่ยนรหัสลูกหนี้ปลายทาง (F9)
                </label>
              </div>

              {header.enable_transfer_customer && (
                <div className="md:col-span-8 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 shrink-0 whitespace-nowrap">
                    ลูกหนี้ปลายทาง <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={header.to_customer_code}
                    onChange={(e) => {
                      setHeader((p) => ({ ...p, to_customer_code: e.target.value }))
                      onClearError("to_customer_code")
                    }}
                    onBlur={(e) => onToCustomerBlur(e.target.value)}
                    maxLength={8}
                    placeholder="รหัสลูกหนี้ใหม่"
                    className={`w-24 shrink-0 h-7 px-1.5 font-mono text-xs font-bold ${
                      errorField === "to_customer_code" ? errRing : ""
                    }`}
                  />
                  <Input
                    disabled
                    value={header.to_customer_name}
                    className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                  <button
                    type="button"
                    onClick={() => onOpenLookup("toCustomer")}
                    className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    <span>ค้นหา</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Inline Soft-Red Alert Banner */}
          {formError && (
            <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>
      </div>

      {/* การ์ด 2: ตารางรายการใบกำกับภาษีที่จะวางบิล (flex-1 min-h-0 เลื่อนเฉพาะในตาราง) */}
      <div className="flex-1 min-h-0 px-3 sm:px-4 pb-2 pt-1 flex flex-col">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
          {/* Toolbar หัวตาราง */}
          <div className="shrink-0 flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 px-4 py-1.5 gap-2">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                รายการใบกำกับภาษีที่จะวางบิล
              </span>
              <Badge variant="outline" className="text-[11px] rounded-full bg-blue-100 text-blue-700 border-blue-200 font-mono">
                เลือกแล้ว {selectedLines.length}/{lines.length} ฉบับ
              </Badge>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {!isReadOnly && (
                <div className="flex items-center gap-1.5">
                  {(isEdit || isAppend) && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onOpenAddPendingModal}
                      className="h-6 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" /> เพิ่มใบกำกับค้างวางบิล
                    </Button>
                  )}
                  {lines.length > 0 && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onSelectAll}
                        className="h-6 text-[11px] px-2 bg-white dark:bg-slate-800"
                      >
                        เลือกทั้งหมด
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onDeselectAll}
                        className="h-6 text-[11px] px-2 bg-white dark:bg-slate-800"
                      >
                        ยกเลิกการเลือก
                      </Button>
                    </>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 px-3 py-0.5 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded-md">
                <span className="text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                  ยอดรวมวางบิลสุทธิ:
                </span>
                <span className="font-mono font-bold text-xs text-fuchsia-700 dark:text-fuchsia-300">
                  {formatCurrency(totalSelectedAmount)} บาท
                </span>
              </div>
            </div>
          </div>

          {/* พื้นที่เลื่อนตาราง */}
          <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
                <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="w-10 text-center px-1 py-1.5 whitespace-nowrap">เลือก</TableHead>
                  <TableHead className="w-12 text-center px-1 py-1.5 whitespace-nowrap">แผนก</TableHead>
                  <TableHead className="w-10 text-center px-1 py-1.5 whitespace-nowrap">ปี</TableHead>
                  <TableHead className="w-32 text-center px-1.5 py-1.5 text-blue-800 dark:text-blue-300 whitespace-nowrap">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="w-20 text-center px-1 py-1.5 whitespace-nowrap">วันที่ใบกำกับ</TableHead>
                  <TableHead className="w-14 text-center px-1 py-1.5 whitespace-nowrap">สกุลเงิน</TableHead>
                  <TableHead className="w-14 text-center px-1 py-1.5 whitespace-nowrap">เครดิต</TableHead>
                  <TableHead className="w-24 text-right px-1.5 py-1.5 whitespace-nowrap">ยอดตามใบกำกับ</TableHead>
                  <TableHead className="w-24 text-right px-1.5 py-1.5 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">ยอดวางบิล</TableHead>
                  <TableHead className="w-24 px-1.5 py-1.5 whitespace-nowrap">เลขทะเบียน</TableHead>
                  <TableHead className="w-28 px-1.5 py-1.5 whitespace-nowrap">ส่งอู่ / เลขที่เคลม</TableHead>
                  <TableHead className="w-28 px-1.5 py-1.5 whitespace-nowrap">เลขที่ใบสั่งซื้อ</TableHead>
                  <TableHead className="w-28 px-1.5 py-1.5 whitespace-nowrap">รหัสอ้างอิงลูกค้า *</TableHead>
                  {isEdit && !isReadOnly && (
                    <TableHead className="w-10 text-center px-1 py-1.5 whitespace-nowrap">ลบ</TableHead>
                  )}
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loadingLines ? (
                  <TableRow>
                    <TableCell colSpan={isEdit && !isReadOnly ? 14 : 13} className="text-center py-12 text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                      <span>กำลังโหลดรายการใบกำกับภาษีค้างวางบิล...</span>
                    </TableCell>
                  </TableRow>
                ) : lines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isEdit && !isReadOnly ? 14 : 13} className="text-center py-12 text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                        <span className="font-medium text-slate-500">
                          {header.customer_code.trim()
                            ? `ไม่พบใบกำกับภาษีค้างวางบิลสำหรับลูกหนี้ ${formatCustomerCode(header.customer_code)}`
                            : "กรุณาระบุหรือค้นหารหัสลูกหนี้ เพื่อโหลดรายการใบกำกับภาษีอัตโนมัติ"}
                        </span>
                        {isCreate && header.customer_code.trim() && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={onRefreshPending}
                            className="mt-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> โหลดรายการใบกำกับภาษี
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  lines.map((line, idx) => {
                    const isNeg = line.bill_amount < 0
                    const custmErr = errorField === `custm_${idx}`
                    return (
                      <TableRow
                        key={`${line.ref_doc_code}-${line.invoice_no}-${line.ref_seq}-${idx}`}
                        className={`transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                          line.selected ? "bg-blue-50/60 dark:bg-blue-950/30" : "hover:bg-slate-50/70 opacity-65"
                        }`}
                      >
                        <TableCell className="text-center py-1 px-1">
                          <input
                            type="checkbox"
                            disabled={isReadOnly || isAppend}
                            checked={line.selected}
                            onChange={() => onToggleLine(idx)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer align-middle"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono py-1 px-1">{line.dept_code || "-"}</TableCell>
                        <TableCell className="text-center font-mono py-1 px-1">{line.fiscal_year}</TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1 px-1.5">
                          {line.invoice_no}
                        </TableCell>
                        <TableCell className="text-center font-mono py-1 px-1">{line.invoice_date}</TableCell>
                        <TableCell className="text-center font-mono py-1 px-1">{line.currency_code}</TableCell>
                        <TableCell className="text-center font-mono py-1 px-1">{line.credit_days}</TableCell>
                        <TableCell className="text-right font-mono py-1 px-1.5">{formatCurrency(line.invoice_amount)}</TableCell>
                        <TableCell
                          className={`text-right font-mono font-bold py-1 px-1.5 ${
                            isNeg ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {formatCurrency(line.bill_amount)}
                        </TableCell>
                        <TableCell className="py-1 px-1">
                          <Input
                            disabled={isReadOnly}
                            maxLength={10}
                            value={line.reg_no}
                            onChange={(e) => onUpdateLineField(idx, "reg_no", e.target.value)}
                            className="h-6 text-xs px-1.5 bg-white dark:bg-slate-800"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1">
                          <Input
                            disabled={isReadOnly}
                            maxLength={15}
                            value={line.whrep_no}
                            onChange={(e) => onUpdateLineField(idx, "whrep_no", e.target.value)}
                            className="h-6 text-xs px-1.5 bg-white dark:bg-slate-800"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1">
                          <Input
                            disabled={isReadOnly}
                            maxLength={15}
                            value={line.po_no}
                            onChange={(e) => onUpdateLineField(idx, "po_no", e.target.value)}
                            className="h-6 text-xs px-1.5 bg-white dark:bg-slate-800"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1">
                          <Input
                            disabled={isReadOnly}
                            maxLength={12}
                            value={line.custm_ref}
                            onChange={(e) => onUpdateLineField(idx, "custm_ref", e.target.value)}
                            className={`h-6 text-xs font-mono px-1.5 bg-white dark:bg-slate-800 ${custmErr ? errRing : ""}`}
                          />
                        </TableCell>
                        {isEdit && !isReadOnly && (
                          <TableCell className="text-center py-1 px-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onDeleteLineInEdit(idx)}
                              className="h-5 w-5 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50 mx-auto"
                              title="นำรายการนี้ออก"
                            >
                              ✕
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* แถบยอดรวม + จำนวนเงินตัวอักษรภาษาไทย */}
          <div className="shrink-0 p-2.5 sm:px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
            <div className="text-xs">
              <span className="text-slate-500 font-medium">จำนวนเงินตัวอักษร: </span>
              <span className="font-bold text-blue-700 dark:text-blue-400 ml-1">
                ( {thaiBahtText(totalSelectedAmount)} )
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-right text-xs font-mono">
              <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
                <span className="text-[11px] text-slate-500 font-sans block">จำนวนที่เลือก</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{selectedLines.length} ฉบับ</span>
              </div>
              <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
                <span className="text-[11px] text-slate-500 font-sans block">ยอดตามใบกำกับ</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(totalInvoiceAmount)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 font-sans block">ยอดวางบิลสุทธิ</span>
                <span className="font-bold text-base text-blue-700 dark:text-blue-400">
                  {formatCurrency(totalSelectedAmount)} บาท
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar (รวมปุ่มคำสั่งทั้งหมดไว้ด้านล่าง) */}
      <div className="border-t bg-muted/5 shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 text-slate-500">
          <Button type="button" variant="outline" size="sm" onClick={onBackToList} className="h-7 text-xs gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
          </Button>
          <span className="text-slate-600 dark:text-slate-400 font-mono text-[11px] hidden sm:inline">
            วันที่: {header.billing_date || getTodayDateDMY()} | สถานะ:{" "}
            <strong className={isCancelled ? "text-rose-600" : isPaidLocked ? "text-blue-600" : "text-emerald-600"}>
              {isCancelled ? "ยกเลิก" : isPaidLocked ? "รับชำระแล้ว (อ่านอย่างเดียว)" : "ปกติ"}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isCreate && header.billing_no > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onPrintCurrent}
              className="h-7 text-xs text-blue-700 border-blue-200 hover:bg-blue-50 gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-blue-600" /> พิมพ์ใบวางบิล (F8)
            </Button>
          )}
          {isEdit && header.is_cancellable && !isReadOnly && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={onCancelDocument}
              className="h-7 text-xs text-rose-700 border-rose-200 hover:bg-rose-50 gap-1.5 font-semibold"
            >
              <X className="w-3.5 h-3.5 text-rose-600" /> ยกเลิกใบวางบิล (F21)
            </Button>
          )}
          {!isReadOnly && (
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={onRequestSaveConfirm}
              className="h-7 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs gap-1.5 shadow-xs"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? "กำลังบันทึก..." : isAppend ? "ยืนยันเพิ่มรายการเข้าใบเดิม (F10)" : "บันทึกใบวางบิล (F10)"}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBackToList}
            className="h-7 text-xs text-slate-700 dark:text-slate-200 border-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 font-medium"
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
