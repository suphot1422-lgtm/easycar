"use client"

import React from "react"
import { RefreshCw } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { formatGlAccountCode, formatGlPrefix } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { GlBudgetItem, getBudgetRowKey, sumQuarter } from "./types"

interface Glm140TableProps {
  items: GlBudgetItem[]
  loading: boolean
  page: number
  pageSize: number
  selectedKey: string | null
  onSelect: (item: GlBudgetItem) => void
  onDoubleClick: (item: GlBudgetItem) => void
}

export function Glm140Table({
  items,
  loading,
  page,
  pageSize,
  selectedKey,
  onSelect,
  onDoubleClick,
}: Glm140TableProps) {
  return (
    <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
      <div className="shrink-0 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/70">
        <span className="font-medium text-slate-600 dark:text-slate-300">
          รายการค่างบประมาณรายบัญชี (12 งวด)
        </span>
        <span>(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
            <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
              <TableHead className="w-12 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                #
              </TableHead>
              <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                สถานะ
              </TableHead>
              <TableHead className="w-32 text-xs font-semibold text-slate-700 dark:text-slate-200">
                รหัสบัญชี
              </TableHead>
              <TableHead className="min-w-[180px] text-xs font-semibold text-slate-700 dark:text-slate-200">
                ชื่อบัญชี
              </TableHead>
              <TableHead className="min-w-[160px] text-xs font-semibold text-slate-700 dark:text-slate-200">
                แผนก/หน่วยงาน
              </TableHead>
              <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                ไตรมาส 1
              </TableHead>
              <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                ไตรมาส 2
              </TableHead>
              <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                ไตรมาส 3
              </TableHead>
              <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                ไตรมาส 4
              </TableHead>
              <TableHead className="w-36 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                งบประมาณรวมทั้งปี
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-36 text-center text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                  กำลังโหลดข้อมูลค่างบประมาณ...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-36 text-center text-xs text-slate-400">
                  ไม่พบข้อมูลค่างบประมาณตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              items.map((row, idx) => {
                const key = getBudgetRowKey(row)
                const isSelected = selectedKey === key
                const isInactive = (row.status || "").trim().toUpperCase() === "I"
                const displayAcc = row.full_account_code || formatGlAccountCode(row.account_code)
                const displayPfx = formatGlPrefix(row.prefix_code)
                const q1 = sumQuarter(row.periods, 0)
                const q2 = sumQuarter(row.periods, 1)
                const q3 = sumQuarter(row.periods, 2)
                const q4 = sumQuarter(row.periods, 3)

                return (
                  <TableRow
                    key={key}
                    onClick={() => onSelect(row)}
                    onDoubleClick={() => onDoubleClick(row)}
                    className={cn(
                      "cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800/70 transition-colors select-none",
                      isSelected
                        ? "bg-blue-50/90 dark:bg-blue-950/50 font-medium"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50",
                      isInactive && !isSelected && "bg-rose-50/30 dark:bg-rose-950/20 text-slate-500"
                    )}
                  >
                    <TableCell className="py-2 text-center font-mono text-slate-500">
                      {(page - 1) * pageSize + idx + 1}
                    </TableCell>
                    <TableCell className="py-2 text-center">
                      <GlStatusBadge status={row.status} statusText={row.status_text} />
                    </TableCell>
                    <TableCell className="py-2 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      {displayAcc}
                    </TableCell>
                    <TableCell className="py-2 text-slate-900 dark:text-slate-100">
                      <div className="truncate max-w-[240px]">{row.account_name || "-"}</div>
                    </TableCell>
                    <TableCell className="py-2 text-slate-700 dark:text-slate-300">
                      <div className="truncate max-w-[220px]">
                        <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                          {displayPfx || "-"}
                        </span>
                        {row.prefix_name ? (
                          <span className="text-slate-500 dark:text-slate-400"> — {row.prefix_name}</span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatCurrency(q1)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatCurrency(q2)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatCurrency(q3)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatCurrency(q4)}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(row.total_budget)}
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
