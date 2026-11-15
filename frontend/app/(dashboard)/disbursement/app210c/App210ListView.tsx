"use client"

import React from "react"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  LogOut,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  App210ChequeItem,
  App210Lookups,
  ERR_INPUT_CLS,
  LOCKED_INPUT_CLS,
  formatDocNo6,
  formatMoney,
  getFirstOfMonthDmy,
  getTodayDmy,
} from "./types"

export interface ListFilterState {
  company: string
  branch: string
  clearDate: string
  payinType: string
  noteType: string
  vendorCode: string
  bankCode: string
  clearStatus: string
  dateFrom: string
  dateTo: string
  search: string
  page: number
}

interface ListViewProps {
  items: App210ChequeItem[]
  totalCount: number
  totalPages: number
  pageSize: number
  unclearedCount: number
  clearedCount: number
  unclearedAmountSum: number
  loading: boolean
  lookups: App210Lookups
  filters: ListFilterState
  selectedKeys: Record<string, App210ChequeItem>
  focusedItem: App210ChequeItem | null
  listError: string
  errorField: string
  listSuccess: string
  onFilterChange: (patch: Partial<ListFilterState>) => void
  onToggleSelect: (item: App210ChequeItem) => void
  onSelectAllPageUncleared: () => void
  onClearSelection: () => void
  onFocusItem: (item: App210ChequeItem) => void
  onOpenVendorLookup: () => void
  onOpenBankLookup: () => void
  onBatchClear: () => void
  onOpenFormDetail: (item?: App210ChequeItem, initialTab?: "invoices" | "gl" | "change") => void
  onOpenPrintReport: () => void
  onExportCsv: () => void
  onRefresh: () => void
  onExit: () => void
}

export function App210ListView({
  items,
  totalCount,
  totalPages,
  pageSize,
  unclearedCount,
  clearedCount,
  unclearedAmountSum,
  loading,
  lookups,
  filters,
  selectedKeys,
  focusedItem,
  listError,
  errorField,
  listSuccess,
  onFilterChange,
  onToggleSelect,
  onSelectAllPageUncleared,
  onClearSelection,
  onFocusItem,
  onOpenVendorLookup,
  onOpenBankLookup,
  onBatchClear,
  onOpenFormDetail,
  onOpenPrintReport,
  onExportCsv,
  onRefresh,
  onExit,
}: ListViewProps) {
  const selectedList = Object.values(selectedKeys)
  const selectedSum = selectedList.reduce((s, r) => s + Number(r.amount || 0), 0)
  const vendorObj = lookups.vendors.find((v) => v.code === filters.vendorCode)
  const vendorDisplay =
    filters.vendorCode === "ALL" || !filters.vendorCode
      ? "ทุกเจ้าหนี้ทั้งหมด"
      : vendorObj
      ? vendorObj.name
      : filters.vendorCode

  return (
    <div className="flex flex-col flex-1 min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 text-xs">
      {/* แถบหัวหน้าจอ (ไม่มีปุ่มคำสั่งบนหัวหน้าจอ) */}
      <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            ตัดเช็คที่ถึงกำหนดขึ้นเงิน
          </h1>
          <p className="text-xs text-slate-500">
            บันทึกตัดเช็คจ่ายขึ้นเงินกับธนาคาร ตรวจสอบใบกำกับภาษีอ้างอิง และออกใบสำคัญลงบัญชีแยกประเภท
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300">
            ยังไม่ขึ้นเงิน {unclearedCount} ฉบับ ({formatMoney(unclearedAmountSum)} บาท)
          </Badge>
          <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300">
            ขึ้นเงินแล้ว {clearedCount} ฉบับ
          </Badge>
        </div>
      </div>

      <div className="flex-1 p-3 space-y-2.5 overflow-auto">
        {/* การ์ดตัวกรองและวันที่ตัดเช็คขึ้นเงิน */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2.5">
          {/* แถวตัวกรองที่ 1 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-3">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">บริษัท</label>
              <select
                value={filters.company}
                onChange={(e) => onFilterChange({ company: e.target.value, page: 1 })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
              >
                {lookups.companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">สาขา</label>
              <select
                value={filters.branch}
                onChange={(e) => onFilterChange({ branch: e.target.value, page: 1 })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
              >
                <option value="ALL">ทุกสาขา</option>
                {lookups.branches.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mb-1 block">
                วันที่ตัดเช็คขึ้นเงิน <span className="text-rose-600 font-bold">*</span>
              </label>
              <div className={cn("rounded-md", errorField === "clearDate" && ERR_INPUT_CLS)}>
                <AS400DatePicker
                  value={filters.clearDate}
                  onChange={(val) => onFilterChange({ clearDate: val })}
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">ชนิดการนำฝาก</label>
              <select
                value={filters.payinType}
                onChange={(e) => onFilterChange({ payinType: e.target.value, page: 1 })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="L">ในเขต</option>
                <option value="U">ข้ามเขต</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">ประเภทตราสาร</label>
              <select
                value={filters.noteType}
                onChange={(e) => onFilterChange({ noteType: e.target.value, page: 1 })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="3">เช็ค/ดร๊าฟ</option>
                <option value="4">อื่นๆ</option>
              </select>
            </div>
          </div>


          {/* แถวตัวกรองที่ 2 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-5">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                รหัสเจ้าหนี้ / ผู้รับเงิน
              </label>
              <div className="flex items-center gap-1">
                <Input
                  value={filters.vendorCode === "ALL" ? "" : filters.vendorCode}
                  maxLength={10}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) =>
                    onFilterChange({ vendorCode: e.target.value.trim() ? e.target.value : "ALL", page: 1 })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "F4") {
                      e.preventDefault()
                      onOpenVendorLookup()
                    }
                  }}
                  className="h-7 w-20 text-xs font-mono font-bold"
                />
                <Input value={vendorDisplay} disabled className={cn("h-7 flex-1 text-xs", LOCKED_INPUT_CLS)} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenVendorLookup}
                  className="h-7 px-2 text-[11px] gap-1 shrink-0"
                >
                  <Search className="w-3 h-3" /> ค้นหา (F4)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onFilterChange({ vendorCode: "ALL", page: 1 })}
                  className="h-7 px-2 text-[11px] shrink-0"
                >
                  ทั้งหมด
                </Button>
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">ธนาคาร</label>
              <div className="flex items-center gap-1">
                <select
                  value={filters.bankCode}
                  onChange={(e) => onFilterChange({ bankCode: e.target.value, page: 1 })}
                  className="h-7 flex-1 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
                >
                  <option value="ALL">ทุกธนาคาร</option>
                  {lookups.banks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenBankLookup}
                  className="h-7 px-2 text-[11px] shrink-0"
                >
                  <Search className="w-3 h-3" />
                </Button>
              </div>
            </div>

            <div className="md:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">ช่วงวันที่เช็ค</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onFilterChange({ dateFrom: getFirstOfMonthDmy(), dateTo: getTodayDmy(), page: 1 })
                    }
                    className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full border font-semibold cursor-pointer transition-colors",
                      !filters.dateFrom && !filters.dateTo
                        ? "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                        : "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700"
                    )}
                  >
                    เดือนปัจจุบัน
                  </button>
                  <button
                    type="button"
                    onClick={() => onFilterChange({ dateFrom: "", dateTo: "", page: 1 })}
                    className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full border font-semibold cursor-pointer transition-colors",
                      !filters.dateFrom && !filters.dateTo
                        ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                    )}
                  >
                    ทุกช่วงเวลา
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <AS400DatePicker
                  value={filters.dateFrom}
                  onChange={(val) => onFilterChange({ dateFrom: val, page: 1 })}
                />
                <AS400DatePicker
                  value={filters.dateTo}
                  onChange={(val) => onFilterChange({ dateTo: val, page: 1 })}
                />
              </div>
            </div>
          </div>

          {/* แถบปุ่มเลือกเช็ค สถานะ และช่องค้นหา */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSelectAllPageUncleared}
                className="h-7 text-xs px-2.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              >
                เลือกทั้งหมดในหน้านี้
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClearSelection}
                className="h-7 text-xs px-2.5"
              >
                ล้างการเลือก
              </Button>

              <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden ml-1">
                {[
                  { key: "ALL", label: "ทั้งหมด" },
                  { key: "N", label: "ยังไม่ขึ้นเงิน" },
                  { key: "Y", label: "ขึ้นเงินแล้ว" },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => onFilterChange({ clearStatus: st.key, page: 1 })}
                    className={cn(
                      "px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                      filters.clearStatus === st.key
                        ? "bg-blue-600 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">คำค้นหา:</span>
              <Input
                value={filters.search}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => onFilterChange({ search: e.target.value, page: 1 })}
                className="h-7 w-48 text-xs"
              />
              <span className="text-[11px] text-slate-500 font-medium">(พบ {totalCount} ฉบับ)</span>
            </div>
          </div>

          {listError && (
            <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{listError}</span>
            </div>
          )}

          {listSuccess && !listError && (
            <div className="mt-1 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{listSuccess}</span>
            </div>
          )}
        </div>


        {/* ตารางรายการเช็ค (แสดงหน้าละ 10 แถว) */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100/90 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-2.5 py-2 text-center font-semibold w-12">เลือก</th>
                  <th className="px-2 py-2 text-center font-semibold w-12">ลำดับ</th>
                  <th className="px-2.5 py-2 text-center font-semibold w-24">สถานะ</th>
                  <th className="px-2.5 py-2 text-left font-semibold">เลขที่เช็ค</th>
                  <th className="px-2.5 py-2 text-center font-semibold w-24">วันที่เช็ค</th>
                  <th className="px-2.5 py-2 text-left font-semibold">ธนาคาร</th>
                  <th className="px-2 py-2 text-center font-semibold w-16">นำฝาก</th>
                  <th className="px-2.5 py-2 text-center font-semibold w-24">ใบสำคัญจ่าย</th>
                  <th className="px-2.5 py-2 text-center font-semibold w-24">วันที่ใบจ่าย</th>
                  <th className="px-2.5 py-2 text-left font-semibold w-20">รหัสผู้ขาย</th>
                  <th className="px-2.5 py-2 text-left font-semibold">ชื่อผู้รับเงิน / เจ้าหนี้</th>
                  <th className="px-2.5 py-2 text-right font-semibold w-32">ยอดเงินตามเช็ค</th>
                  <th className="px-2.5 py-2 text-center font-semibold w-24">วันที่ขึ้นเงิน</th>
                  <th className="px-2.5 py-2 text-center font-semibold w-28">ใบสำคัญบัญชี</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={14} className="text-center py-10 text-slate-500">
                      กำลังโหลดรายการเช็ค...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="text-center py-10 text-slate-500">
                      ไม่พบรายการเช็คตามเงื่อนไขที่กำหนด (กดปุ่ม ทุกช่วงเวลา หากต้องการดูเช็คย้อนหลัง)
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => {
                    const isCleared = it.clear_status === "Y"
                    const isChecked = Boolean(selectedKeys[it.row_key])
                    const isFocused = focusedItem?.row_key === it.row_key
                    const rowNo = (filters.page - 1) * pageSize + idx + 1
                    return (
                      <tr
                        key={it.row_key}
                        onClick={() => onFocusItem(it)}
                        onDoubleClick={() => onOpenFormDetail(it, "invoices")}
                        className={cn(
                          "transition-colors cursor-pointer",
                          isCleared && "opacity-65 bg-slate-50/50 dark:bg-slate-900/40",
                          isFocused
                            ? "bg-blue-50/90 dark:bg-blue-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        )}
                      >
                        <td
                          className="px-2.5 py-2 text-center"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!isCleared) onToggleSelect(it)
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isCleared}
                            onChange={() => {
                              if (!isCleared) onToggleSelect(it)
                            }}
                            className={cn(
                              "h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600",
                              isCleared ? "cursor-not-allowed opacity-40" : "cursor-pointer"
                            )}
                          />
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-slate-500">{rowNo}</td>
                        <td className="px-2.5 py-2 text-center">
                          <Badge
                            variant="outline"
                            className={
                              isCleared
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-semibold"
                                : "bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-semibold"
                            }
                          >
                            {it.status_label}
                          </Badge>
                        </td>
                        <td className="px-2.5 py-2 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {it.cheque_no}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono">{it.cheque_date}</td>
                        <td className="px-2.5 py-2 truncate max-w-[160px]">
                          {it.bank_code ? `${it.bank_code} — ${it.bank_name}` : "-"}
                        </td>
                        <td className="px-2 py-2 text-center">{it.payin_type === "U" ? "ข้ามเขต" : "ในเขต"}</td>
                        <td className="px-2.5 py-2 text-center font-mono font-bold text-indigo-700 dark:text-indigo-400">
                          {it.payment_voucher_no ? formatDocNo6(it.payment_voucher_no) : "-"}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono">{it.payment_date || "-"}</td>
                        <td className="px-2.5 py-2 font-mono font-semibold">{it.vendor_code}</td>
                        <td className="px-2.5 py-2 truncate max-w-[200px]">{it.vendor_name}</td>
                        <td className="px-2.5 py-2 text-right font-mono font-bold">{formatMoney(it.amount)}</td>
                        <td className="px-2.5 py-2 text-center font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                          {it.clear_date || "-"}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono">
                          {it.gl_voucher_no ? formatDocNo6(it.gl_voucher_no) : "-"}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
              <span>
                ทั้งหมด: <strong>{totalCount}</strong> ฉบับ (แสดงหน้าละ {pageSize} แถว)
              </span>
              <span>•</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                เลือกตัดขึ้นเงิน: {selectedList.length} ฉบับ ({formatMoney(selectedSum)} บาท)
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 dark:text-slate-400 mr-1">
                หน้า <strong>{filters.page}</strong> / <strong>{Math.max(1, totalPages)}</strong>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={filters.page <= 1}
                onClick={() => onFilterChange({ page: filters.page - 1 })}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={filters.page >= totalPages}
                onClick={() => onFilterChange({ page: filters.page + 1 })}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* แถบปุ่มคำสั่งด้านล่างบรรทัดเดียว (ปุ่ม ออก (F3) อยู่ขวาสุดเสมอ) */}
      <div className="sticky bottom-0 z-10 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Button
            type="button"
            size="sm"
            onClick={onBatchClear}
            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <Check className="w-3.5 h-3.5" /> บันทึกตัดเช็คที่เลือก (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenFormDetail(focusedItem || undefined, "invoices")}
            className="h-8 text-xs gap-1.5 text-blue-700 border-blue-200 hover:bg-blue-50 dark:text-blue-300"
          >
            <FileText className="w-3.5 h-3.5" /> รายละเอียดเช็คและการลงบัญชี (F5)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenFormDetail(focusedItem || undefined, "change")}
            className="h-8 text-xs gap-1.5 text-amber-700 border-amber-200 hover:bg-amber-50 dark:text-amber-300"
          >
            <Edit3 className="w-3.5 h-3.5" /> แก้ไขข้อมูลเช็ค (F2)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenPrintReport}
            className="h-8 text-xs gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> พิมพ์รายงานเช็คตัดจ่าย (F8)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportCsv}
            className="h-8 text-xs gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> ส่งออกตาราง
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-8 text-xs gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช (F12)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExit}
          className="h-8 text-xs gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" /> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
