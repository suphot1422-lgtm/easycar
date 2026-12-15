"use client"

import React from "react"
import { RefreshCw } from "lucide-react"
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
import { formatGlAccountCode, formatGlPrefix } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { GlBalanceForwardItem, getBfRowKey, getStatementLabel } from "./types"

interface Glm150TableProps {
  items: GlBalanceForwardItem[]
  loading: boolean
  page: number
  pageSize: number
  selectedKey: string | null
  onSelect: (item: GlBalanceForwardItem) => void
  onDoubleClick: (item: GlBalanceForwardItem) => void
}

export function Glm150Table({
  items,
  loading,
  page,
  pageSize,
  selectedKey,
  onSelect,
  onDoubleClick,
}: Glm150TableProps) {
  return (
    <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
      <div className="shrink-0 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/70">
        <span className="font-medium text-slate-600 dark:text-slate-300">
          รายการยอดยกมาต้นงวดรายบัญชี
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
              <TableHead className="min-w-[200px] text-xs font-semibold text-slate-700 dark:text-slate-200">
                ชื่อบัญชี
              </TableHead>
              <TableHead className="min-w-[170px] text-xs font-semibold text-slate-700 dark:text-slate-200">
                แผนก/หน่วยงาน
              </TableHead>
              <TableHead className="w-32 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                ประเภทงบ
              </TableHead>
              <TableHead className="w-36 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                ยอดยกมา (เดบิต)
              </TableHead>
              <TableHead className="w-36 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
                ยอดยกมา (เครดิต)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-36 text-center text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                  กำลังโหลดข้อมูลยอดยกมาต้นงวด...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-36 text-center text-xs text-slate-400">
                  ไม่พบข้อมูลยอดยกมาต้นงวดตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              items.map((row, idx) => {
                const key = getBfRowKey(row)
                const isSelected = selectedKey === key
                const isInactive = (row.status || "").trim().toUpperCase() === "I"
                const displayAcc = row.full_account_code || formatGlAccountCode(row.account_code)
                const displayPfx = formatGlPrefix(row.prefix_code)
                const debitAmt = Number(row.debit_bf) || 0
                const creditAmt = Number(row.credit_bf) || 0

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
                      <div className="truncate max-w-[260px]">{row.account_name || "-"}</div>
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
                    <TableCell className="py-2 text-center whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px] font-medium",
                          (row.stt_code || "").trim().toUpperCase() === "B"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300"
                        )}
                      >
                        {getStatementLabel(row.stt_code)}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {debitAmt > 0 ? formatCurrency(debitAmt) : "-"}
                    </TableCell>
                    <TableCell className="py-2 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                      {creditAmt > 0 ? formatCurrency(creditAmt) : "-"}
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
