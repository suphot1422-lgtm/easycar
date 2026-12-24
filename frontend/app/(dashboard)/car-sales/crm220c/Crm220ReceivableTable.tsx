"use client"

import { RefreshCw, ShoppingCart, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency } from "@/lib/utils"
import { InitLookups, ReceivableAllocationRow } from "./types"

interface Crm220ReceivableTableProps {
  lookups: InitLookups | null
  allocations: ReceivableAllocationRow[]
  loadingReceivables: boolean
  isReadOnly: boolean
  hasCustomer: boolean
  defaultReceiptType: string
  onDefaultReceiptTypeChange: (code: string) => void
  deptFilter: string
  onDeptFilterChange: (code: string) => void
  isAdvanceMode: boolean
  onToggleAdvanceMode: (val: boolean) => void
  onRefreshReceivables: () => void
  onPullCampaigns?: () => void
  onToggleRow: (key: string) => void
  onUpdateRowAmount: (key: string, amountPaid: number) => void
  onUpdateRowReceiptType: (key: string, receiptType: string) => void
}

export function Crm220ReceivableTable({
  lookups,
  allocations,
  loadingReceivables,
  isReadOnly,
  hasCustomer,
  defaultReceiptType,
  onDefaultReceiptTypeChange,
  deptFilter,
  onDeptFilterChange,
  isAdvanceMode,
  onToggleAdvanceMode,
  onRefreshReceivables,
  onPullCampaigns,
  onToggleRow,
  onUpdateRowAmount,
  onUpdateRowReceiptType,
}: Crm220ReceivableTableProps) {
  const visibleRows = deptFilter === "ALL"
    ? allocations
    : allocations.filter((r) => r.dept_code === deptFilter)

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* แถบตัวเลือกเงื่อนไขรายการค้างชำระ (เหมือน ARM210C) */}
      <div className="shrink-0 px-3 py-1.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              disabled={isReadOnly}
              checked={isAdvanceMode}
              onChange={(e) => onToggleAdvanceMode(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
            />
            <span>รับเงินล่วงหน้า (ไม่อ้างเอกสารค้างชำระ)</span>
          </label>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ประเภทรายการ</span>
            <select
              disabled={isReadOnly}
              value={defaultReceiptType}
              onChange={(e) => onDefaultReceiptTypeChange(e.target.value)}
              className="h-6 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
            >
              {(lookups?.receipt_types || []).map((r) => (
                <option key={r.code} value={r.code}>{r.code} — {r.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">แผนก</span>
            <select
              disabled={isReadOnly || isAdvanceMode}
              value={deptFilter}
              onChange={(e) => onDeptFilterChange(e.target.value)}
              className="h-6 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
            >
              <option value="ALL">ทั้งหมด</option>
              {(lookups?.departments || []).map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>
        </div>

        {!isReadOnly && hasCustomer && !isAdvanceMode && (
          <div className="flex items-center gap-1.5">
            {onPullCampaigns && allocations.some((a) => a.selected && a.ref_doc_no > 0) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onPullCampaigns}
                className="h-6 px-2 text-[11px] gap-1 bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100"
              >
                <Sparkles className="w-3 h-3" /> ดึงแคมเปญจากใบคำขอ
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefreshReceivables}
              className="h-6 px-2 text-[11px] gap-1 bg-white dark:bg-slate-800"
            >
              <RefreshCw className={`w-3 h-3 ${loadingReceivables ? "animate-spin" : ""}`} /> โหลดรายการค้างชำระใหม่
            </Button>
          </div>
        )}
      </div>

      {/* ตารางรายการค้างชำระ (เหมือน ARM210C) */}
      <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
            <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
              <TableHead className="w-10 text-center text-[11px] font-bold">เลือก</TableHead>
              <TableHead className="w-12 text-center text-[11px] font-bold">แผนก</TableHead>
              <TableHead className="w-10 text-center text-[11px] font-bold">ปี</TableHead>
              <TableHead className="w-14 text-center text-[11px] font-bold">ประเภท</TableHead>
              <TableHead className="w-24 text-center text-[11px] font-bold">เลขที่เอกสาร</TableHead>
              <TableHead className="w-20 text-center text-[11px] font-bold">วันที่</TableHead>
              <TableHead className="text-[11px] font-bold">รุ่นรถ / เลขคัสซี</TableHead>
              <TableHead className="w-24 text-right text-[11px] font-bold">ยอดเอกสาร</TableHead>
              <TableHead className="w-24 text-right text-[11px] font-bold">ยอดคงเหลือ</TableHead>
              <TableHead className="w-32 text-right text-[11px] font-bold text-blue-700 dark:text-blue-400">ยอดรับตัดหนี้</TableHead>
              <TableHead className="w-40 text-[11px] font-bold">ประเภทรายการรับ</TableHead>
              <TableHead className="w-24 text-right text-[11px] font-bold text-emerald-700 dark:text-emerald-400">คงเหลือหลังตัด</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loadingReceivables ? (
              <TableRow>
                <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1 text-blue-500" />
                  กำลังโหลดรายการค้างชำระของลูกค้า...
                </TableCell>
              </TableRow>
            ) : !hasCustomer ? (
              <TableRow>
                <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                  <ShoppingCart className="w-6 h-6 mx-auto mb-1 opacity-40" />
                  กรุณาเลือกลูกค้าด้านบนเพื่อโหลดรายการค้างชำระอัตโนมัติ
                </TableCell>
              </TableRow>
            ) : visibleRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                  ไม่พบรายการค้างชำระของลูกค้านี้ (สามารถติ๊ก &quot;รับเงินล่วงหน้า (ไม่อ้างเอกสารค้างชำระ)&quot; เพื่อบันทึกโดยตรงได้)
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map((row) => {
                const remainAfter = Math.max(0, Number((row.balance_amount - (row.selected ? row.amount_paid : 0)).toFixed(2)))
                return (
                  <TableRow
                    key={row.key}
                    onClick={() => { if (!isReadOnly) onToggleRow(row.key) }}
                    className={`h-9 border-b border-slate-100 dark:border-slate-800 transition-colors ${
                      row.selected
                        ? "bg-blue-50/70 dark:bg-blue-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    } ${!isReadOnly ? "cursor-pointer" : ""}`}
                  >
                    <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        disabled={isReadOnly}
                        checked={row.selected}
                        onChange={() => onToggleRow(row.key)}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{row.dept_code}</TableCell>
                    <TableCell className="text-center font-mono py-1">{row.ref_year}</TableCell>
                    <TableCell className="text-center font-mono py-1">{row.ref_doc_code}</TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                      {row.ref_doc_no}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{row.ref_date_formatted || "-"}</TableCell>
                    <TableCell className="py-1 text-slate-700 dark:text-slate-300 truncate max-w-[200px]">
                      {row.model_name || "-"} {row.chassis_no ? `/ ${row.chassis_no}` : ""}
                    </TableCell>
                    <TableCell className="text-right font-mono py-1">{formatCurrency(row.original_amount)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold py-1">{formatCurrency(row.balance_amount)}</TableCell>
                    <TableCell className="py-1" onClick={(e) => e.stopPropagation()}>
                      <AS400AmountInput
                        value={row.selected ? row.amount_paid : 0}
                        disabled={isReadOnly || !row.selected}
                        onChange={(v) => onUpdateRowAmount(row.key, v)}
                        className="h-7 w-full text-xs text-right font-mono font-bold text-blue-700 dark:text-blue-400 px-1.5 border border-blue-200 dark:border-blue-800 rounded bg-white dark:bg-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
                      />
                    </TableCell>
                    <TableCell className="py-1" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={row.receipt_type}
                        disabled={isReadOnly || !row.selected}
                        onChange={(e) => onUpdateRowReceiptType(row.key, e.target.value)}
                        className="h-7 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 text-[11px] disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        {(lookups?.receipt_types || []).map((r) => (
                          <option key={r.code} value={r.code}>{r.code} — {r.name}</option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                      {formatCurrency(remainAfter)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
