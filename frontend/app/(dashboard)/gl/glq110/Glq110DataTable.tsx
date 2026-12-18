"use client"

import React from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ArrowUpRight, RefreshCw } from "lucide-react"
import { cn, formatDocNo } from "@/lib/utils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { GLQMode, GlqRow } from "./types"
import {
  formatSignedAmount,
  getActTypeThaiLabel,
  getGlqRowKey,
  getSttTypeThaiLabel,
  translateF3Narration,
} from "./glq110Utils"

interface Glq110DataTableProps {
  mode: GLQMode
  rows: GlqRow[]
  loading: boolean
  page: number
  pageSize: number
  selectedRowKey: string | null
  highlightedRowKey: string | null
  onSelectRow: (key: string) => void
  onOpenVoucherModal: (docCode: string, docNo: number | string, branchCode?: string) => void
  onOpenAccountModal: (accountCode: string) => void
  onDrillToF3: (accountCode: string, prefixCode?: string, rowKey?: string) => void
  onDrillToF4: (prefixCode: string, rowKey?: string) => void
  onDrillToF2: (docCode: string, docNo?: number | string, rowKey?: string) => void
}

export function Glq110DataTable({
  mode,
  rows,
  loading,
  page,
  pageSize,
  selectedRowKey,
  highlightedRowKey,
  onSelectRow,
  onOpenVoucherModal,
  onOpenAccountModal,
  onDrillToF3,
  onDrillToF4,
  onDrillToF2,
}: Glq110DataTableProps) {
  const rowClass = (
    key: string,
    groupIdx: number,
    isGrouped: boolean,
    extra?: string
  ) => {
    const isHighlighted = highlightedRowKey === key
    const isSelected = selectedRowKey === key
    return cn(
      "h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-border/50 transition-colors",
      isHighlighted
        ? "!bg-amber-100 dark:!bg-amber-900/40 font-semibold"
        : isSelected
          ? "bg-emerald-50/70 dark:bg-emerald-950/30 font-medium"
          : isGrouped
            ? groupIdx % 2 === 0
              ? "bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted/40"
              : "bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            : "hover:bg-slate-50 dark:hover:bg-muted/40",
      extra
    )
  }

  const colSpan =
    mode === "F3" ? 10 : mode === "F2" ? 9 : mode === "F5" ? 8 : 7

  const renderLoadingOrEmpty = () => {
    if (loading) {
      return (
        <TableRow>
          <TableCell
            colSpan={colSpan}
            className="h-48 text-center text-xs text-slate-400"
          >
            <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
            กำลังโหลดข้อมูลบัญชีแยกประเภท...
          </TableCell>
        </TableRow>
      )
    }
    return (
      <TableRow>
        <TableCell
          colSpan={colSpan}
          className="h-48 text-center text-xs text-slate-400"
        >
          ไม่พบข้อมูลตามเงื่อนไขที่ระบุ
        </TableCell>
      </TableRow>
    )
  }

  const f3BfRow =
    mode === "F3" && !loading
      ? rows.find((r) => r.row_type === "BALANCE_FORWARD")
      : undefined
  const f3BlRow =
    mode === "F3" && !loading
      ? rows.find((r) => r.row_type === "BALANCE_LEFT")
      : undefined
  const f3TxRows =
    mode === "F3"
      ? rows.filter(
          (r) =>
            r.row_type !== "BALANCE_FORWARD" && r.row_type !== "BALANCE_LEFT"
        )
      : []

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3">
      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          {/* ─── F1: รายละเอียดผังบัญชี ─── */}
          {mode === "F1" && (
            <>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                  <TableHead className="w-36 font-mono text-xs font-semibold">รหัสบัญชี</TableHead>
                  <TableHead className="min-w-[200px] text-xs font-semibold">ชื่อบัญชี (ภาษาไทย)</TableHead>
                  <TableHead className="min-w-[180px] text-xs font-semibold">ชื่อบัญชี (ภาษาอังกฤษ)</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold">ลักษณะบัญชี</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold">ประเภตรงบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading || rows.length === 0
                  ? renderLoadingOrEmpty()
                  : rows.map((row, idx) => {
                      const key = getGlqRowKey("F1", row, idx)
                      const code = row.full_account_code || row.account_code || ""
                      const isHeader = row.is_posting_account === false
                      return (
                        <TableRow
                          key={key}
                          onClick={() => onSelectRow(key)}
                          onDoubleClick={() => onOpenAccountModal(code)}
                          title="ดับเบิลคลิกเพื่อดูบัตรบัญชี 12 งวด"
                          className={rowClass(
                            key,
                            idx,
                            false,
                            isHeader ? "bg-slate-50/70 dark:bg-slate-900/40 font-semibold" : undefined
                          )}
                        >
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {(page - 1) * pageSize + idx + 1}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <GlStatusBadge status={row.status} statusText={row.status_text} />
                          </TableCell>
                          <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectRow(key)
                                onDrillToF3(code, undefined, key)
                              }}
                              className="hover:underline inline-flex items-center gap-1 cursor-pointer"
                              title="คลิกเพื่อดูแยกประเภทตามรหัสบัญชี"
                            >
                              {code}
                              <ArrowUpRight className="w-3 h-3 opacity-70" />
                            </button>
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 dark:text-slate-100 font-medium">
                            {row.thai_name || row.display_name || "-"}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "py-1 font-mono",
                              isHeader
                                ? "font-normal text-slate-500 dark:text-slate-400"
                                : "font-semibold text-slate-800 dark:text-slate-200"
                            )}
                          >
                            {row.eng_name || "-"}
                          </TableCell>
                          <TableCell className="text-center py-1 text-slate-700 dark:text-slate-300">
                            {getActTypeThaiLabel(row.act_code || row.ac_code, row.act_label)}
                          </TableCell>
                          <TableCell className="text-center py-1 text-slate-700 dark:text-slate-300">
                            {getSttTypeThaiLabel(row.stt_code || row.st_code, row.stt_label)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
              </TableBody>
            </>
          )}

          {/* ─── F2: แยกประเภทตามเอกสาร ─── */}
          {mode === "F2" && (
            <>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                  <TableHead className="w-28 font-mono text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-center font-mono text-xs font-semibold">วันที่</TableHead>
                  <TableHead className="w-24 text-center font-mono text-xs font-semibold">รหัสหน่วยงาน</TableHead>
                  <TableHead className="w-28 font-mono text-xs font-semibold">รหัสบัญชี</TableHead>
                  <TableHead className="min-w-[220px] text-xs font-semibold">ชื่อบัญชี / คำอธิบาย</TableHead>
                  <TableHead className="w-32 text-right text-xs font-semibold">เดบิต</TableHead>
                  <TableHead className="w-32 text-right text-xs font-semibold">เครดิต</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading || rows.length === 0
                  ? renderLoadingOrEmpty()
                  : rows.map((row, idx) => {
                      const key = getGlqRowKey("F2", row, idx)
                      const dcd = row.doc_code || ""
                      const dno = row.doc_no ?? ""
                      return (
                        <TableRow
                          key={key}
                          onClick={() => onSelectRow(key)}
                          onDoubleClick={() => {
                            if (dno) onOpenVoucherModal(dcd, dno, row.branch_code)
                          }}
                          title="ดับเบิลคลิกเพื่อดูรายละเอียดใบสำคัญ"
                          className={rowClass(
                            key,
                            row.groupIndex ?? 0,
                            true,
                            row.isFirstInGroup && idx > 0
                              ? "border-t-2 border-slate-200 dark:border-slate-700"
                              : undefined
                          )}
                        >
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {(page - 1) * pageSize + idx + 1}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <GlStatusBadge status={row.status} statusText={row.status_text} />
                          </TableCell>
                          <TableCell className="font-mono font-bold text-amber-700 dark:text-amber-400 py-1 whitespace-nowrap">
                            {row.suppressedDocNo || ""}
                          </TableCell>
                          <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1 whitespace-nowrap">
                            {row.suppressedDocDate || ""}
                          </TableCell>
                          <TableCell className="text-center font-mono text-indigo-700 dark:text-indigo-400 py-1 whitespace-nowrap">
                            {row.prefix_code ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onSelectRow(key)
                                  onDrillToF4(row.prefix_code_raw || row.prefix_code || "", key)
                                }}
                                className="hover:underline cursor-pointer"
                                title="คลิกเพื่อดูงบทดลองตามแผนก"
                              >
                                {row.prefix_code}
                              </button>
                            ) : (
                              ""
                            )}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                            {row.account_code ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onSelectRow(key)
                                  onDrillToF3(row.account_code || "", undefined, key)
                                }}
                                className="hover:underline cursor-pointer"
                                title="คลิกเพื่อดูแยกประเภทตามรหัสบัญชี"
                              >
                                {row.account_code}
                              </button>
                            ) : (
                              ""
                            )}
                          </TableCell>
                          <TableCell className="py-1 max-w-[300px]">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {row.description || row.account_name || "-"}
                            </div>
                            {row.narration && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {row.narration}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                            {(row.debit || 0) > 0 ? formatSignedAmount(row.debit) : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-rose-700 dark:text-rose-400 py-1 whitespace-nowrap">
                            {(row.credit || 0) > 0 ? formatSignedAmount(row.credit) : ""}
                          </TableCell>
                        </TableRow>
                      )
                    })}
              </TableBody>
            </>
          )}

          {/* ─── F3: แยกประเภทตามรหัสบัญชี ─── */}
          {mode === "F3" && (
            <>
              <TableHeader className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent [&>th]:bg-slate-100 dark:[&>th]:bg-slate-800">
                  <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-mono text-xs font-semibold">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-mono text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-24 font-mono text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-center font-mono text-xs font-semibold">รหัสหน่วยงาน</TableHead>
                  <TableHead className="min-w-[200px] text-xs font-semibold">คำอธิบายรายการ</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold">เดบิต</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold">เครดิต</TableHead>
                  <TableHead className="w-32 text-right text-xs font-semibold">ยอดคงเหลือ</TableHead>
                </TableRow>
                {f3BfRow && (() => {
                  const bfKey = getGlqRowKey("F3", f3BfRow, 0)
                  const bfLabel = translateF3Narration(f3BfRow.narration, f3BfRow.row_type)
                  return (
                    <TableRow
                      key={bfKey}
                      onClick={() => onSelectRow(bfKey)}
                      title={bfLabel}
                      className="h-8 text-xs cursor-pointer bg-amber-50 dark:bg-amber-950 hover:bg-amber-50 dark:hover:bg-amber-950 [&>td]:bg-amber-50 dark:[&>td]:bg-amber-950 font-bold border-b-2 border-amber-200 dark:border-amber-800 shadow-[inset_0_-2px_0_0_rgba(253,230,138,1)] dark:shadow-[inset_0_-2px_0_0_rgba(146,64,14,1)]"
                    >
                      <TableCell className="text-center font-mono text-[11px] text-amber-700/70 dark:text-amber-400/70 py-1">
                        -
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <GlStatusBadge status={f3BfRow.status} statusText={f3BfRow.status_text} />
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1 whitespace-nowrap">
                        {f3BfRow.display_date || f3BfRow.doc_date_formatted || ""}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1 whitespace-nowrap" />
                      <TableCell className="font-mono py-1 whitespace-nowrap" />
                      <TableCell className="text-center font-mono py-1 whitespace-nowrap" />
                      <TableCell
                        className="py-1 truncate max-w-[260px] text-amber-900 dark:text-amber-300 font-bold"
                        title={bfLabel}
                      >
                        {bfLabel}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                        {(f3BfRow.debit || 0) > 0 || ((f3BfRow.debit || 0) === 0 && (f3BfRow.credit || 0) === 0)
                          ? formatSignedAmount(f3BfRow.debit)
                          : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-rose-700 dark:text-rose-400 py-1 whitespace-nowrap">
                        {(f3BfRow.credit || 0) > 0 ? formatSignedAmount(f3BfRow.credit) : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-slate-900 dark:text-slate-100 py-1 whitespace-nowrap">
                        {f3BfRow.running_balance !== undefined
                          ? formatSignedAmount(f3BfRow.running_balance)
                          : ""}
                      </TableCell>
                    </TableRow>
                  )
                })()}
              </TableHeader>
              <TableBody>
                {loading || rows.length === 0 ? (
                  renderLoadingOrEmpty()
                ) : f3TxRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-24 text-center text-xs text-slate-400">
                      ไม่มีรายการเคลื่อนไหวในงวดนี้
                    </TableCell>
                  </TableRow>
                ) : (
                  f3TxRows.map((row, idx) => {
                    const key = getGlqRowKey("F3", row, idx)
                    const label = translateF3Narration(row.narration, row.row_type)
                    return (
                      <TableRow
                        key={key}
                        onClick={() => onSelectRow(key)}
                        onDoubleClick={() => {
                          if (row.doc_no) {
                            onOpenVoucherModal(row.doc_code || "", row.doc_no, row.branch_code)
                          }
                        }}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียดใบสำคัญ"
                        className={rowClass(key, row.groupIndex ?? 0, true)}
                      >
                        <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                          {(page - 1) * pageSize + idx + 1}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <GlStatusBadge status={row.status} statusText={row.status_text} />
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1 whitespace-nowrap">
                          {row.display_date || row.doc_date_formatted || ""}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-amber-700 dark:text-amber-400 py-1 whitespace-nowrap">
                          {row.doc_code ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectRow(key)
                                onDrillToF2(row.doc_code || "", undefined, key)
                              }}
                              className="hover:underline cursor-pointer"
                              title="คลิกเพื่อดูแยกประเภทตามเอกสาร"
                            >
                              {row.doc_code}
                            </button>
                          ) : (
                            ""
                          )}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-100 py-1 whitespace-nowrap">
                          {row.doc_no && Number(row.doc_no) > 0
                            ? formatDocNo(row.doc_no)
                            : ""}
                        </TableCell>
                        <TableCell className="text-center font-mono text-indigo-700 dark:text-indigo-400 py-1 whitespace-nowrap">
                          {row.prefix_code ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectRow(key)
                                onDrillToF4(row.prefix_code_raw || row.prefix_code || "", key)
                              }}
                              className="hover:underline cursor-pointer"
                              title="คลิกเพื่อดูงบทดลองตามแผนก"
                            >
                              {row.prefix_code}
                            </button>
                          ) : (
                            ""
                          )}
                        </TableCell>
                        <TableCell
                          className="py-1 truncate max-w-[260px] text-slate-800 dark:text-slate-200"
                          title={label}
                        >
                          {label}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                          {(row.debit || 0) > 0 ? formatSignedAmount(row.debit) : ""}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-rose-700 dark:text-rose-400 py-1 whitespace-nowrap">
                          {(row.credit || 0) > 0 ? formatSignedAmount(row.credit) : ""}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-slate-900 dark:text-slate-100 py-1 whitespace-nowrap">
                          {row.running_balance !== undefined
                            ? formatSignedAmount(row.running_balance)
                            : ""}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
              {f3BlRow && (() => {
                const blKey = getGlqRowKey("F3", f3BlRow, rows.length)
                const blLabel = translateF3Narration(f3BlRow.narration, f3BlRow.row_type)
                return (
                  <TableFooter className="sticky bottom-0 z-20 !bg-emerald-50 dark:!bg-emerald-950 border-t-2 border-emerald-300 dark:border-emerald-700 !border-b-0 [&>tr]:!border-b-0 [&>tr>td]:!border-b-0 shadow-[inset_0_2px_0_0_rgba(110,231,183,1)] dark:shadow-[inset_0_2px_0_0_rgba(4,120,87,1)]">
                    <TableRow
                      key={blKey}
                      onClick={() => onSelectRow(blKey)}
                      title={blLabel}
                      className="h-8 text-xs cursor-pointer bg-emerald-50 dark:bg-emerald-950 hover:bg-emerald-50 dark:hover:bg-emerald-950 [&>td]:bg-emerald-50 dark:[&>td]:bg-emerald-950 font-bold"
                    >
                      <TableCell className="text-center font-mono text-[11px] text-emerald-700/70 dark:text-emerald-400/70 py-1">
                        -
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <GlStatusBadge status={f3BlRow.status} statusText={f3BlRow.status_text} />
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1 whitespace-nowrap">
                        {f3BlRow.display_date || f3BlRow.doc_date_formatted || ""}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1 whitespace-nowrap" />
                      <TableCell className="font-mono py-1 whitespace-nowrap" />
                      <TableCell className="text-center font-mono py-1 whitespace-nowrap" />
                      <TableCell
                        className="py-1 truncate max-w-[260px] text-emerald-900 dark:text-emerald-300 font-bold"
                        title={blLabel}
                      >
                        {blLabel}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                        {(f3BlRow.debit || 0) > 0 ? formatSignedAmount(f3BlRow.debit) : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-rose-700 dark:text-rose-400 py-1 whitespace-nowrap">
                        {(f3BlRow.credit || 0) > 0 ? formatSignedAmount(f3BlRow.credit) : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-slate-900 dark:text-slate-100 py-1 whitespace-nowrap">
                        {f3BlRow.running_balance !== undefined
                          ? formatSignedAmount(f3BlRow.running_balance)
                          : ""}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )
              })()}
            </>
          )}

          {/* ─── F4: งบทดลองตามแผนก (แยกตามรหัสหน่วยงาน) ─── */}
          {mode === "F4" && (
            <>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                  <TableHead className="w-32 font-mono text-xs font-semibold">รหัสบัญชี</TableHead>
                  <TableHead className="w-28 text-center font-mono text-xs font-semibold">รหัสหน่วยงาน</TableHead>
                  <TableHead className="min-w-[220px] text-xs font-semibold">ชื่อบัญชี</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold">ยอดประจำงวด</TableHead>
                  <TableHead className="w-40 text-right text-xs font-semibold">ยอดสะสมต้นปี</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading || rows.length === 0
                  ? renderLoadingOrEmpty()
                  : rows.map((row, idx) => {
                      const key = getGlqRowKey("F4", row, idx)
                      const curAmt = Number(row.current_month_amount || 0)
                      const ytdAmt = Number(row.ytd_amount || 0)
                      return (
                        <TableRow
                          key={key}
                          onClick={() => onSelectRow(key)}
                          onDoubleClick={() =>
                            onDrillToF3(
                              row.account_code || "",
                              row.prefix_code_raw || row.prefix_code || "",
                              key
                            )
                          }
                          title="ดับเบิลคลิกเพื่อดูแยกประเภทตามรหัสบัญชี"
                          className={rowClass(key, row.groupIndex ?? 0, true)}
                        >
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {(page - 1) * pageSize + idx + 1}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <GlStatusBadge status={row.status} statusText={row.status_text} />
                          </TableCell>
                          <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                            {row.account_code}
                          </TableCell>
                          <TableCell className="text-center font-mono font-semibold text-indigo-700 dark:text-indigo-400 py-1 whitespace-nowrap">
                            {row.prefix_code ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onSelectRow(key)
                                  onDrillToF4(row.prefix_code_raw || row.prefix_code || "", key)
                                }}
                                className="hover:underline cursor-pointer"
                                title={
                                  row.prefix_name
                                    ? `${row.prefix_code} — ${row.prefix_name}`
                                    : "คลิกเพื่อกรองเฉพาะแผนกนี้"
                                }
                              >
                                {row.prefix_code}
                              </button>
                            ) : (
                              "-"
                            )}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[320px]">
                            <span>{row.account_name || row.thai_name || "-"}</span>
                            {row.prefix_name && (
                              <span className="ml-1.5 text-[11px] text-slate-400">
                                ({row.prefix_name})
                              </span>
                            )}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-semibold py-1 whitespace-nowrap",
                              curAmt < 0
                                ? "text-rose-700 dark:text-rose-400"
                                : curAmt > 0
                                  ? "text-slate-900 dark:text-slate-100"
                                  : "text-slate-300 dark:text-slate-600"
                            )}
                          >
                            {formatSignedAmount(curAmt, true)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-bold py-1 whitespace-nowrap",
                              ytdAmt < 0
                                ? "text-rose-700 dark:text-rose-400"
                                : ytdAmt > 0
                                  ? "text-sky-700 dark:text-sky-300"
                                  : "text-slate-300 dark:text-slate-600"
                            )}
                          >
                            {formatSignedAmount(ytdAmt, true)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
              </TableBody>
            </>
          )}

          {/* ─── F5: งบทดลองตามบริษัท (รวมยอดทุกหน่วยงาน) ─── */}
          {mode === "F5" && (
            <>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                  <TableHead className="w-32 font-mono text-xs font-semibold">รหัสบัญชี</TableHead>
                  <TableHead className="min-w-[200px] text-xs font-semibold">ชื่อบัญชี</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold">ลักษณะบัญชี</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold">ประเภตรงบ</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold">ยอดประจำงวด</TableHead>
                  <TableHead className="w-40 text-right text-xs font-semibold">ยอดสะสมต้นปี</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading || rows.length === 0
                  ? renderLoadingOrEmpty()
                  : rows.map((row, idx) => {
                      const key = getGlqRowKey("F5", row, idx)
                      const curAmt = Number(row.current_month_amount || 0)
                      const ytdAmt = Number(row.ytd_amount || 0)
                      return (
                        <TableRow
                          key={key}
                          onClick={() => onSelectRow(key)}
                          onDoubleClick={() =>
                            onDrillToF3(row.account_code || "", "", key)
                          }
                          title="ดับเบิลคลิกเพื่อดูแยกประเภทตามรหัสบัญชี"
                          className={rowClass(key, idx, false)}
                        >
                          <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                            {(page - 1) * pageSize + idx + 1}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <GlStatusBadge status={row.status} statusText={row.status_text} />
                          </TableCell>
                          <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                            {row.account_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[280px]">
                            {row.account_name || row.thai_name || "-"}
                          </TableCell>
                          <TableCell className="text-center py-1 text-slate-700 dark:text-slate-300">
                            {getActTypeThaiLabel(row.ac_code || row.act_code, row.act_label)}
                          </TableCell>
                          <TableCell className="text-center py-1 text-slate-700 dark:text-slate-300">
                            {getSttTypeThaiLabel(row.sc_code || row.stt_code, row.stt_label)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-semibold py-1 whitespace-nowrap",
                              curAmt < 0
                                ? "text-rose-700 dark:text-rose-400"
                                : curAmt > 0
                                  ? "text-slate-900 dark:text-slate-100"
                                  : "text-slate-300 dark:text-slate-600"
                            )}
                          >
                            {formatSignedAmount(curAmt, true)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-bold py-1 whitespace-nowrap",
                              ytdAmt < 0
                                ? "text-rose-700 dark:text-rose-400"
                                : ytdAmt > 0
                                  ? "text-sky-700 dark:text-sky-300"
                                  : "text-slate-300 dark:text-slate-600"
                            )}
                          >
                            {formatSignedAmount(ytdAmt, true)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
              </TableBody>
            </>
          )}
        </Table>
      </div>
    </div>
  )
}
