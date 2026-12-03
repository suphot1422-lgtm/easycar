"use client"

import React, { useMemo } from "react"
import { BookOpen } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"

export interface StandardGlTabEntry {
  seq_no?: number
  status?: string
  prefix_code?: string
  prefix?: string
  account_code?: string
  account_name?: string
  narration?: string
  description?: string
  dcr?: string
  amount?: number
  debit?: number
  credit?: number
}

interface StandardGlTabButtonProps {
  active: boolean
  count: number
  onClick: () => void
  label?: string
}

export function StandardGlTabButton({
  active,
  count,
  onClick,
  label = "การลงบัญชีแยกประเภท",
}: StandardGlTabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-3 py-1 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
        active
          ? "bg-emerald-600 text-white shadow-xs"
          : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      )}
    >
      <BookOpen className="w-3.5 h-3.5" />
      <span>{label}</span>
      <span
        className={cn(
          "ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono",
          active
            ? "bg-emerald-100 text-emerald-800"
            : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
        )}
      >
        {count}
      </span>
    </button>
  )
}

function formatGlPrefix(raw?: string): string {
  const s = (raw || "").trim()
  if (!s) return "-"
  if (s.includes("-")) return s
  if (s.length >= 4) return `${s.slice(0, 2)}-${s.slice(2)}`
  return s
}

function formatGlAccountCode(raw?: string): string {
  const s = (raw || "").trim()
  if (!s) return "-"
  if (s.includes("-")) return s
  if (s.length >= 6) {
    return `${s.slice(0, 1)}-${s.slice(1, 2)}-${s.slice(2, 4)}-${s.slice(4).padStart(2, "0")}`
  }
  return s
}

interface StandardGlTabViewProps {
  entries: StandardGlTabEntry[]
  journalLabel?: string
  emptyMessage?: string
  isPreview?: boolean
}

export function StandardGlTabView({
  entries,
  journalLabel = "บันทึกเข้าผังบัญชีอัตโนมัติ (สมุดรายวันโอนสินค้าระหว่างคลัง 422)",
  emptyMessage = "ยังไม่มีรายการลงบัญชีแยกประเภท (ระบบจะคำนวณอัตโนมัติเมื่อเลือกรายการสินค้า)",
  isPreview = false,
}: StandardGlTabViewProps) {
  const normalized = useMemo(() => {
    return entries.map((g, idx) => {
      const amt = Math.abs(Number(g.amount ?? 0))
      const dc = (g.dcr || "").trim().toUpperCase()
      const debit =
        g.debit !== undefined && g.debit !== null ? Number(g.debit) : dc === "D" ? amt : 0
      const credit =
        g.credit !== undefined && g.credit !== null ? Number(g.credit) : dc === "C" ? amt : 0
      const narration = (g.narration ?? g.description ?? "").trim()
      const accountName = (g.account_name || "").trim() || narration || "-"
      const status = (g.status || "A").trim().toUpperCase() === "I" ? "I" : "A"
      return {
        seqNo: g.seq_no ?? idx + 1,
        prefix: formatGlPrefix(g.prefix_code ?? g.prefix),
        accountCode: formatGlAccountCode(g.account_code),
        accountName,
        narration,
        debit,
        credit,
        status,
      }
    })
  }, [entries])

  const totalDebit = useMemo(
    () => normalized.filter((g) => g.status !== "I").reduce((sum, g) => sum + g.debit, 0),
    [normalized]
  )
  const totalCredit = useMemo(
    () => normalized.filter((g) => g.status !== "I").reduce((sum, g) => sum + g.credit, 0),
    [normalized]
  )
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-card">
      <div className="shrink-0 p-2 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {normalized.length > 0 && (
            <Badge
              variant="outline"
              className={cn(
                "text-[11px]",
                isBalanced
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                  : "bg-rose-50 text-rose-700 border-rose-300"
              )}
            >
              {isBalanced ? "✓ ยอดเดบิต/เครดิตสมดุล" : "ยอดเดบิต/เครดิตไม่สมดุล"}
            </Badge>
          )}
          {isPreview && normalized.length > 0 && (
            <Badge variant="outline" className="text-[11px] bg-blue-50 text-blue-700 border-blue-300">
              ตัวอย่างก่อนบันทึก
            </Badge>
          )}
          <span className="text-xs text-slate-500 dark:text-slate-400">{journalLabel}</span>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600 dark:text-slate-300">
            รวมเดบิต: <strong className="text-slate-900 dark:text-slate-100">{formatCurrency(totalDebit)}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            รวมเครดิต: <strong className="text-slate-900 dark:text-slate-100">{formatCurrency(totalCredit)}</strong>
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
              <TableHead className="w-14 text-center px-1 py-1.5">ลำดับ</TableHead>
              <TableHead className="w-24 text-center px-1.5 py-1.5">สาขา/แผนก</TableHead>
              <TableHead className="w-28 text-center px-1.5 py-1.5">รหัสบัญชี</TableHead>
              <TableHead className="min-w-[220px] text-left px-2 py-1.5">ชื่อบัญชี / คำอธิบายรายการ</TableHead>
              <TableHead className="w-32 text-right px-2 py-1.5 font-bold">เดบิต</TableHead>
              <TableHead className="w-32 text-right px-2 py-1.5 font-bold">เครดิต</TableHead>
              <TableHead className="w-20 text-center px-1 py-1.5">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
            {normalized.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              normalized.map((gl, idx) => (
                <TableRow
                  key={`${gl.seqNo}-${gl.accountCode}-${idx}`}
                  className={cn(
                    "divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70 dark:hover:bg-slate-900/40",
                    gl.status === "I" && "opacity-60"
                  )}
                >
                  <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{gl.seqNo}</TableCell>
                  <TableCell className="text-center font-mono font-semibold py-1.5">{gl.prefix}</TableCell>
                  <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">
                    {gl.accountCode}
                  </TableCell>
                  <TableCell className="py-1.5 px-2">
                    <div className="font-medium text-slate-800 dark:text-slate-200">{gl.accountName}</div>
                    {gl.narration && (
                      <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">{gl.narration}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                    {gl.debit > 0 ? formatCurrency(gl.debit) : ""}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                    {gl.credit > 0 ? formatCurrency(gl.credit) : ""}
                  </TableCell>
                  <TableCell className="text-center py-1.5 px-1">
                    {gl.status === "I" ? (
                      <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-300">
                        ยกเลิก
                      </span>
                    ) : (
                      <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-300">
                        ปกติ
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
