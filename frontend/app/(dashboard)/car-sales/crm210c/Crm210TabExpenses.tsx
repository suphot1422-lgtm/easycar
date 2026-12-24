"use client"

import React from "react"
import { Input } from "@/components/ui/input"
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
import { Plus, Search, Trash2 } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { ExpenseItem, createEmptyExpense } from "./types"

interface Crm210TabExpensesProps {
  expenses: ExpenseItem[]
  isReadOnly: boolean
  onChange: (next: ExpenseItem[]) => void
  onOpenExpenseTypeModal: (idx: number) => void
}

const PAYER_OPTIONS: Array<{ value: ExpenseItem["payer_type"]; label: string }> = [
  { value: "1", label: "1 — ลูกค้า" },
  { value: "2", label: "2 — บริษัท" },
  { value: "3", label: "3 — TIS" },
  { value: "4", label: "4 — ไฟแนนซ์" },
  { value: "5", label: "5 — โบรกเกอร์" },
]

const COLLECTOR_OPTIONS: Array<{ value: ExpenseItem["collector_type"]; label: string }> = [
  { value: "1", label: "1 — บริษัท" },
  { value: "2", label: "2 — ไฟแนนซ์" },
]

export function Crm210TabExpenses({
  expenses,
  isReadOnly,
  onChange,
  onOpenExpenseTypeModal,
}: Crm210TabExpensesProps) {
  const updateRow = (idx: number, patch: Partial<ExpenseItem>) => {
    const list = [...expenses]
    list[idx] = { ...list[idx], ...patch }
    onChange(list)
  }

  const totalActive = expenses
    .filter((e) => e.status !== "I")
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0)

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md px-2.5 py-1.5">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          รายการค่าใช้จ่ายประกอบใบขอซื้อ (รวมสถานะปกติ:{" "}
          <strong className="font-mono text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalActive)}
          </strong>{" "}
          บาท)
        </div>
        {!isReadOnly && (
          <Button
            type="button"
            size="sm"
            onClick={() => onChange([...expenses, createEmptyExpense()])}
            className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            เพิ่มรายการค่าใช้จ่าย
          </Button>
        )}
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
            <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
              <TableHead className="w-10 px-1.5 py-1.5 text-center font-bold">ลำดับ</TableHead>
              <TableHead className="py-1.5 px-2 font-bold">ประเภทค่าใช้จ่าย</TableHead>
              <TableHead className="w-32 py-1.5 px-2 font-bold text-right">จำนวนเงิน (บาท)</TableHead>
              <TableHead className="w-36 py-1.5 px-2 font-bold">ผู้ออกค่าใช้จ่าย</TableHead>
              <TableHead className="w-32 py-1.5 px-2 font-bold">ผู้รับผิดชอบตามเก็บ</TableHead>
              <TableHead className="w-24 py-1.5 px-2 font-bold text-center">สถานะ</TableHead>
              {!isReadOnly && (
                <TableHead className="w-10 px-1 py-1.5 text-center font-bold">ลบ</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isReadOnly ? 6 : 7} className="text-center py-6 text-slate-400">
                  ยังไม่มีรายการค่าใช้จ่าย — กดปุ่ม &quot;เพิ่มรายการค่าใช้จ่าย&quot; เพื่อเพิ่มข้อมูล
                </TableCell>
              </TableRow>
            ) : (
              expenses.map((exp, idx) => (
                <TableRow
                  key={idx}
                  className={`divide-x divide-slate-200/70 dark:divide-slate-700/70 ${
                    exp.status === "I" ? "opacity-55 bg-slate-50 dark:bg-slate-900/40" : ""
                  }`}
                >
                  <TableCell className="p-1 text-center font-mono text-slate-500">
                    {String(idx + 1).padStart(2, "0")}
                  </TableCell>
                  <TableCell className="p-1">
                    <div className="flex items-center gap-1">
                      <Input
                        readOnly
                        value={
                          exp.expense_code
                            ? `${exp.expense_code}${exp.expense_name ? ` — ${exp.expense_name}` : ""}`
                            : ""
                        }
                        placeholder="กดค้นหาประเภทค่าใช้จ่าย..."
                        className="h-7 text-xs flex-1 bg-slate-50 dark:bg-slate-950"
                      />
                      {!isReadOnly && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenExpenseTypeModal(idx)}
                          className="h-7 px-2 shrink-0"
                          title="ค้นหารหัสประเภทค่าใช้จ่าย"
                        >
                          <Search className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="p-1">
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={exp.amount || 0}
                      onChange={(v) => updateRow(idx, { amount: v })}
                      className="h-7 text-xs text-right font-mono px-1.5 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </TableCell>
                  <TableCell className="p-1">
                    <select
                      disabled={isReadOnly}
                      value={exp.payer_type}
                      onChange={(e) =>
                        updateRow(idx, { payer_type: e.target.value as ExpenseItem["payer_type"] })
                      }
                      className="h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs"
                    >
                      {PAYER_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="p-1">
                    <select
                      disabled={isReadOnly}
                      value={exp.collector_type}
                      onChange={(e) =>
                        updateRow(idx, {
                          collector_type: e.target.value as ExpenseItem["collector_type"],
                        })
                      }
                      className="h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs"
                    >
                      {COLLECTOR_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="p-1 text-center">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() =>
                        updateRow(idx, { status: exp.status === "I" ? "A" : "I" })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        exp.status === "I"
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                      }`}
                    >
                      {exp.status === "I" ? "ยกเลิก" : "ปกติ"}
                    </button>
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="p-1 text-center">
                      <button
                        type="button"
                        onClick={() => onChange(expenses.filter((_, i) => i !== idx))}
                        className="p-1 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
