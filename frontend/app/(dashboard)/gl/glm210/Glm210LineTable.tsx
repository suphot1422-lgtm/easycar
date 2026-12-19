"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Link2,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import {
  fetchGlAccountLiveOptions,
  fetchGlPrefixLiveOptions,
} from "../_shared/glLiveSearchFetchers"
import {
  ERROR_INPUT_CLASS,
  formatGlAccountCode,
  formatGlPrefix,
} from "../_shared/glUtils"
import { getSubLedgerThaiLabel, Glm210LineForm, SubLedgerLinkType } from "./types"

const SUB_LEDGER_DROPDOWN_OPTIONS: { value: SubLedgerLinkType; label: string }[] = [
  { value: "N", label: "ไม่เชื่อมต่อ" },
  { value: "1", label: "ระบบซื้อ" },
  { value: "2", label: "ระบบขาย" },
  { value: "3", label: "เพิ่มทรัพย์สิน" },
  { value: "4", label: "จำหน่ายทรัพย์สิน" },
  { value: "5", label: "หัก ณ ที่จ่าย (จ่าย)" },
  { value: "6", label: "หัก ณ ที่จ่าย (รับ)" },
  { value: "7", label: "ค่าใช้จ่ายจ่ายล่วงหน้า" },
]

interface Glm210LineTableProps {
  companyCode: string
  lines: Glm210LineForm[]
  isReadOnly: boolean
  batchAmount: number
  errorLineIndex: number | null
  errorField: string | null
  onUpdateLine: (idx: number, patch: Partial<Glm210LineForm>) => void
  onAddLine: () => void
  onDeleteLine: (idx: number) => void
  onResequence: () => void
  onOpenPrefixLookup: (idx: number) => void
  onOpenAccountLookup: (idx: number) => void
  onOpenSubLedger: (idx: number) => void
  onChangeSubLedgerType: (idx: number, nextType: SubLedgerLinkType) => void
}

function inferAutoLinkType(
  accountCode: string,
  debit: number,
  credit: number
): SubLedgerLinkType {
  const c = (accountCode || "").replace(/-/g, "").trim()
  if (c === "093000" || c === "541000" || (c >= "535500" && c <= "535900")) return "1"
  if (c === "580100" || c === "580200" || c === "580300") return "5"
  if (c === "091100" || c === "091200") return "6"
  if (c === "090900" && credit <= 0) return "7"
  if (
    [
      "210000", "220000", "230000", "240000", "250000", "260000", "261000",
      "290000", "291000", "310000", "320000", "330000", "340000", "350000", "390000",
    ].includes(c)
  ) {
    return credit > 0 && debit <= 0 ? "4" : "3"
  }
  return "N"
}

export function Glm210LineTable({
  companyCode,
  lines,
  isReadOnly,
  batchAmount,
  errorLineIndex,
  errorField,
  onUpdateLine,
  onAddLine,
  onDeleteLine,
  onResequence,
  onOpenPrefixLookup,
  onOpenAccountLookup,
  onOpenSubLedger,
  onChangeSubLedgerType,
}: Glm210LineTableProps) {
  const activeLines = lines.filter((l) => l.status !== "I")
  const totalDebit = activeLines.reduce((acc, l) => acc + (Number(l.debit) || 0), 0)
  const totalCredit = activeLines.reduce((acc, l) => acc + (Number(l.credit) || 0), 0)
  const diff = Math.round((totalDebit - totalCredit) * 100) / 100
  const isBalanced = Math.abs(diff) < 0.005 && totalDebit > 0
  const batchVariance =
    batchAmount > 0 ? Math.round((totalDebit - batchAmount) * 100) / 100 : 0
  const [focusedPrefixIdx, setFocusedPrefixIdx] = React.useState<number | null>(null)
  const [selectedLineIdx, setSelectedLineIdx] = React.useState<number | null>(null)
  const [deleteConfirmIdx, setDeleteConfirmIdx] = React.useState<number | null>(null)

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3 gap-2">
      {/* Sub-header toolbar (shrink-0) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-900 dark:text-slate-100">
            2. รายการลงบัญชี (เดบิต / เครดิต)
          </span>
          <span className="text-[11px] text-slate-500">
            ทั้งหมด {lines.length} บรรทัด
          </span>
        </div>

        {!isReadOnly && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onResequence}
              className="h-7 px-2.5 text-xs gap-1"
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
              จัดเรียงลำดับ (F9)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onAddLine}
              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มบรรทัด
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={lines.length <= 1}
              onClick={() => {
                const target =
                  selectedLineIdx !== null && selectedLineIdx < lines.length
                    ? selectedLineIdx
                    : lines.length - 1
                setDeleteConfirmIdx(target)
              }}
              className="h-7 px-2.5 text-xs bg-red-600 hover:bg-red-700 text-white font-semibold gap-1 shadow-xs ring-1 ring-red-700/40 disabled:opacity-45"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ลบบรรทัด
            </Button>
          </div>
        )}
      </div>

      {/* Scrollable Editable Table (ONLY this scrolls!) */}
      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-xs font-semibold">
                #
              </TableHead>
              <TableHead className="w-44 text-center text-xs font-semibold">
                หน่วยงาน
              </TableHead>
              <TableHead className="min-w-[280px] text-xs font-semibold">
                รหัสบัญชี
              </TableHead>
              <TableHead className="w-32 text-center text-xs font-semibold">
                เลขที่เช็ค
              </TableHead>
              <TableHead className="w-36 text-right text-xs font-semibold">
                เดบิต
              </TableHead>
              <TableHead className="w-36 text-right text-xs font-semibold">
                เครดิต
              </TableHead>
              <TableHead className="w-48 text-center text-xs font-semibold">
                เชื่อมระบบย่อย
              </TableHead>
              <TableHead className="w-24 text-center text-xs font-semibold">
                สถานะ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line, idx) => {
              const isErrRow = errorLineIndex === idx
              const isInactive = line.status === "I"
              const rowDisabled = isReadOnly || isInactive
              const subLabel = getSubLedgerThaiLabel(line.link_type)
              const hasLink = line.link_type !== "N" && Boolean(subLabel)
              return (
                <TableRow
                  key={line.id}
                  onClick={() => setSelectedLineIdx(idx)}
                  onFocusCapture={() => setSelectedLineIdx(idx)}
                  className={cn(
                    "border-b border-slate-100 dark:border-border/50 align-middle",
                    selectedLineIdx === idx && !isInactive && "bg-sky-50/40 dark:bg-sky-950/20",
                    isInactive && "bg-rose-50/60 dark:bg-rose-950/25"
                  )}
                >
                  <TableCell className="p-0.5 text-center font-mono text-[11px] text-slate-500 align-middle">
                    {line.seq_no || idx + 1}
                  </TableCell>

                  {/* หน่วยงาน (Prefix + F4 + Inline Name inside box) */}
                  <TableCell className="p-0.5">
                    {(() => {
                      const isEditingPfx = focusedPrefixIdx === idx && !rowDisabled
                      const rawPfx = rowDisabled
                        ? formatGlPrefix(line.prefix_code) || line.prefix_code
                        : line.prefix_code
                      const displayPfx = isEditingPfx
                        ? line.prefix_code
                        : rawPfx && line.prefix_name
                          ? `${rawPfx} — ${line.prefix_name}`
                          : rawPfx
                      return (
                        <AS400LiveSearchInput
                          value={line.prefix_code}
                          displayValue={displayPfx}
                          maxLength={isEditingPfx ? 6 : undefined}
                          disabled={rowDisabled}
                          uppercase
                          stripDashes
                          title={
                            line.prefix_name
                              ? `${line.prefix_code} — ${line.prefix_name}`
                              : line.prefix_code
                          }
                          buttonTitle="ค้นหารหัสหน่วยงาน (F4)"
                          buttonStyle={rowDisabled ? "none" : "inline-icon"}
                          fetchOptions={(q) => fetchGlPrefixLiveOptions(companyCode, q)}
                          onOpenLookup={rowDisabled ? undefined : () => onOpenPrefixLookup(idx)}
                          onFocusCustom={() => setFocusedPrefixIdx(idx)}
                          onBlurCustom={() =>
                            setFocusedPrefixIdx((cur) => (cur === idx ? null : cur))
                          }
                          onChange={(next) =>
                            onUpdateLine(idx, { prefix_code: next, prefix_name: "" })
                          }
                          onSelect={(opt) => {
                            const r = opt.raw
                            onUpdateLine(idx, {
                              prefix_code: r.prefix_code,
                              prefix_name: r.thai_name || r.display_name || "",
                            })
                          }}
                          inputClassName={cn(
                            "h-7 flex-1 min-w-0 px-1.5 text-xs truncate",
                            isEditingPfx || !line.prefix_name
                              ? "font-mono uppercase text-center"
                              : "text-left",
                            isErrRow && errorField === "prefix_code" && ERROR_INPUT_CLASS
                          )}
                        />
                      )
                    })()}
                  </TableCell>

                  {/* รหัสบัญชี (Account + F4 + Inline Name) */}
                  <TableCell className="p-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AS400LiveSearchInput
                        value={line.account_code}
                        displayValue={
                          rowDisabled
                            ? line.full_account_code ||
                              formatGlAccountCode(line.account_code)
                            : line.account_code
                        }
                        maxLength={10}
                        disabled={rowDisabled}
                        uppercase
                        stripDashes
                        wrapperClassName="w-32 shrink-0"
                        buttonTitle="ค้นหารหัสบัญชี (F4)"
                        buttonStyle={rowDisabled ? "none" : "inline-icon"}
                        fetchOptions={(q) => fetchGlAccountLiveOptions(companyCode, q, true)}
                        onOpenLookup={rowDisabled ? undefined : () => onOpenAccountLookup(idx)}
                        onChange={(clean) => {
                          const patch: Partial<Glm210LineForm> = {
                            account_code: clean,
                            full_account_code: formatGlAccountCode(clean),
                            account_name: "",
                          }
                          if (clean.length === 6 && line.link_type === "N" && !line.sub_ledger) {
                            const autoLt = inferAutoLinkType(clean, line.debit, line.credit)
                            if (autoLt !== "N") patch.link_type = autoLt
                          }
                          onUpdateLine(idx, patch)
                        }}
                        onSelect={(opt) => {
                          const r = opt.raw
                          const patch: Partial<Glm210LineForm> = {
                            account_code: r.account_code,
                            full_account_code:
                              r.full_account_code || formatGlAccountCode(r.account_code),
                            account_name: r.thai_name || r.display_name || "",
                          }
                          if (line.link_type === "N" && !line.sub_ledger) {
                            const autoLt = inferAutoLinkType(r.account_code, line.debit, line.credit)
                            if (autoLt !== "N") patch.link_type = autoLt
                          }
                          onUpdateLine(idx, patch)
                        }}
                        inputClassName={cn(
                          "h-7 w-full px-1.5 text-xs font-mono font-bold uppercase",
                          isErrRow && errorField === "account_code" && ERROR_INPUT_CLASS
                        )}
                      />
                      <span
                        className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-border rounded px-2 h-7 flex items-center"
                        title={line.account_name || ""}
                      >
                        {line.account_name || "-"}
                      </span>
                    </div>
                  </TableCell>

                  {/* เลขที่เช็ค */}
                  <TableCell className="p-0.5">
                    <Input
                      value={line.cheque_no}
                      maxLength={12}
                      disabled={rowDisabled}
                      onChange={(e) =>
                        onUpdateLine(idx, {
                          cheque_no: e.target.value.toUpperCase(),
                        })
                      }
                      className="h-7 w-full px-1.5 text-xs font-mono text-center"
                    />
                  </TableCell>

                  {/* เดบิต */}
                  <TableCell className="p-0.5">
                    <AS400AmountInput
                      value={line.debit}
                      decimals={2}
                      disabled={rowDisabled}
                      onChange={(val) =>
                        onUpdateLine(idx, {
                          debit: Math.max(0, val),
                          credit: val > 0 ? 0 : line.credit,
                        })
                      }
                      className={cn(
                        "h-7 w-full px-1.5 text-xs font-mono font-semibold text-right",
                        isInactive && "line-through text-slate-400",
                        isErrRow &&
                          errorField === "amount" &&
                          ERROR_INPUT_CLASS
                      )}
                    />
                  </TableCell>

                  {/* เครดิต */}
                  <TableCell className="p-0.5">
                    <AS400AmountInput
                      value={line.credit}
                      decimals={2}
                      disabled={rowDisabled}
                      onChange={(val) =>
                        onUpdateLine(idx, {
                          credit: Math.max(0, val),
                          debit: val > 0 ? 0 : line.debit,
                        })
                      }
                      className={cn(
                        "h-7 w-full px-1.5 text-xs font-mono font-semibold text-right",
                        isInactive && "line-through text-slate-400",
                        isErrRow &&
                          errorField === "amount" &&
                          ERROR_INPUT_CLASS
                      )}
                    />
                  </TableCell>

                  {/* เชื่อมระบบย่อย */}
                  <TableCell className="p-0.5">
                    <div className="flex items-center gap-1">
                      <select
                        value={(line.link_type || "N") as SubLedgerLinkType}
                        disabled={rowDisabled}
                        onChange={(e) =>
                          onChangeSubLedgerType(idx, e.target.value as SubLedgerLinkType)
                        }
                        className={cn(
                          "h-7 flex-1 min-w-0 px-1.5 rounded border text-xs transition-colors",
                          hasLink
                            ? "border-amber-400 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 font-semibold"
                            : "border-slate-300 dark:border-border bg-white dark:bg-background text-slate-700 dark:text-slate-300"
                        )}
                      >
                        {SUB_LEDGER_DROPDOWN_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {hasLink && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenSubLedger(idx)}
                          className="h-7 w-7 p-0 shrink-0 border-amber-300 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          title="ดู/แก้ไขรายละเอียดเชื่อมระบบย่อย"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>

                  {/* สถานะ (ปกติ / ยกเลิก — เก็บร่องรอย GL ไม่ลบแถวทิ้ง) */}
                  <TableCell className="p-0.5 text-center">
                    {isReadOnly ? (
                      <span
                        className={cn(
                          "inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold border",
                          isInactive
                            ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                            : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                        )}
                      >
                        {isInactive ? "ยกเลิก" : "ปกติ"}
                      </span>
                    ) : (
                      <select
                        value={line.status || "A"}
                        onChange={(e) =>
                          onUpdateLine(idx, { status: e.target.value as "A" | "I" })
                        }
                        title="เลือกสถานะบรรทัดบัญชี (ปกติ / ยกเลิก)"
                        className={cn(
                          "h-7 w-full px-1.5 rounded border text-xs font-semibold text-center cursor-pointer transition-colors",
                          isInactive
                            ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                            : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        )}
                      >
                        <option value="A">ปกติ</option>
                        <option value="I">ยกเลิก</option>
                      </select>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* Totals Strip (shrink-0) */}
      <div className="shrink-0 bg-card border border-border rounded-lg px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-semibold">รวมเดบิต:</span>
            <span className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalDebit)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-semibold">รวมเครดิต:</span>
            <span className="font-mono font-bold text-sm text-sky-700 dark:text-sky-400">
              {formatCurrency(totalCredit)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-semibold">ผลต่าง:</span>
            <span
              className={cn(
                "font-mono font-bold text-sm",
                Math.abs(diff) < 0.005
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
            >
              {formatCurrency(Math.abs(diff))}
            </span>
          </div>
          {batchAmount > 0 && (
            <div className="flex items-center gap-1.5 border-l border-border pl-3">
              <span className="text-slate-500 font-semibold">
                ผลต่างยอดคุมชุด:
              </span>
              <span
                className={cn(
                  "font-mono font-bold",
                  Math.abs(batchVariance) < 0.005
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                )}
              >
                {formatCurrency(batchVariance)}
              </span>
            </div>
          )}
        </div>

        <div
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border",
            isBalanced
              ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
              : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
          )}
        >
          {isBalanced ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              สมดุล
            </>
          ) : (
            <>
              <XCircle className="w-3.5 h-3.5" />
              ไม่สมดุล
            </>
          )}
        </div>
      </div>

      {/* Delete Line Confirmation Dialog (showClose={false}, ZERO window.confirm!) */}
      <Dialog
        open={deleteConfirmIdx !== null}
        onOpenChange={(o) => {
          if (!o) setDeleteConfirmIdx(null)
        }}
      >
        <DialogContent
          showClose={false}
          className="max-w-md w-[95vw] p-0 gap-0 overflow-hidden border-red-300 dark:border-red-900"
        >
          <DialogHeader className="px-4 py-3 border-b border-red-200 dark:border-red-900 bg-red-600 text-white">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-white">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              ยืนยันการลบบรรทัดรายการ
            </DialogTitle>
          </DialogHeader>
          <div className="p-4 text-xs text-slate-700 dark:text-slate-300 space-y-3">
            <div className="flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                บรรทัดที่จะลบ
              </label>
              <select
                value={deleteConfirmIdx ?? 0}
                onChange={(e) => setDeleteConfirmIdx(Number(e.target.value))}
                className="h-7 flex-1 min-w-0 rounded border border-red-300 dark:border-red-800 bg-white dark:bg-background px-2 text-xs font-mono text-slate-800 dark:text-foreground"
              >
                {lines.map((ln, i) => {
                  const amt = Number(ln.debit || 0) > 0
                    ? `เดบิต ${formatCurrency(Number(ln.debit || 0))}`
                    : Number(ln.credit || 0) > 0
                      ? `เครดิต ${formatCurrency(Number(ln.credit || 0))}`
                      : "0.00"
                  return (
                    <option key={ln.id} value={i}>
                      #{ln.seq_no || i + 1} — {ln.account_code || "(ยังไม่ระบุ)"} {ln.account_name || ""} ({amt})
                    </option>
                  )
                })}
              </select>
            </div>
            <p className="font-bold text-red-700 dark:text-red-400">
              คุณแน่ใจหรือไม่ว่าต้องการลบบรรทัดนี้?
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              เมื่อลบแล้ว บรรทัดนี้และข้อมูลเชื่อมระบบย่อยที่ผูกอยู่จะถูกนำออกจากรายการทันที หากต้องการเก็บร่องรอยทางบัญชีไว้ กรุณาเปลี่ยนช่องสถานะเป็น &ldquo;ยกเลิก&rdquo; แทน
            </p>
          </div>
          <DialogFooter className="px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row justify-end gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (deleteConfirmIdx !== null && lines.length > 1) {
                  onDeleteLine(deleteConfirmIdx)
                  setSelectedLineIdx(null)
                }
                setDeleteConfirmIdx(null)
              }}
              className="h-7 px-3 text-xs bg-red-600 hover:bg-red-700 text-white font-semibold gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ยืนยันลบบรรทัด
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDeleteConfirmIdx(null)}
              className="h-7 px-3 text-xs"
            >
              ยกเลิก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
