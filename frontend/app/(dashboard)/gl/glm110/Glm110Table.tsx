"use client"

import React from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { Glm110CodeItem } from "./types"

interface Glm110TableProps {
  items: Glm110CodeItem[]
  loading: boolean
  page: number
  pageSize: number
  selectedKey: string | null
  categoryMap: Record<string, string>
  onSelect: (row: Glm110CodeItem) => void
  onDoubleClick: (row: Glm110CodeItem) => void
}

export function getGlm110RowKey(row: Glm110CodeItem): string {
  return `${row.code_id.trim()}::${row.code_no.trim()}`
}

function formatVal(val: number | string | null | undefined, decimals?: number): string {
  if (val === null || val === undefined || val === "") return "-"
  const num = Number(val)
  if (Number.isNaN(num)) return String(val)
  if (num === 0) return "-"
  if (decimals !== undefined) {
    return num.toLocaleString("th-TH", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  }
  return num.toLocaleString("th-TH")
}

export function Glm110Table({
  items,
  loading,
  page,
  pageSize,
  selectedKey,
  categoryMap,
  onSelect,
  onDoubleClick,
}: Glm110TableProps) {
  return (
    <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
      <div className="flex-1 min-h-0 bg-white dark:bg-card rounded-lg border border-slate-200 dark:border-border shadow-sm overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-900 z-10">
            <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
              <TableHead className="w-12 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                #
              </TableHead>
              <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                สถานะ
              </TableHead>
              <TableHead className="w-40 text-xs font-semibold text-slate-700 dark:text-slate-300">
                หมวดรหัสหลัก
              </TableHead>
              <TableHead className="w-28 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                รหัสย่อย
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                ชื่อภาษาไทย
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                ชื่อภาษาอังกฤษ
              </TableHead>
              <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                ชื่อย่อ
              </TableHead>
              <TableHead className="w-24 text-right text-xs font-semibold text-slate-700 dark:text-slate-300">
                ค่าตัวเลข 1
              </TableHead>
              <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-300">
                ค่าตัวเลข 2
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="h-56 text-center text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                  กำลังโหลดข้อมูลรหัสหลักของระบบ...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-56 text-center text-xs text-slate-400">
                  ไม่พบข้อมูลรหัสตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              items.map((row, idx) => {
                const rKey = getGlm110RowKey(row)
                const isSelected = selectedKey === rKey
                const isCancelled = (row.status || "A").trim().toUpperCase() === "I"
                const catName = categoryMap[row.code_id.trim()] || ""

                return (
                  <TableRow
                    key={rKey}
                    onClick={() => onSelect(row)}
                    onDoubleClick={() => onDoubleClick(row)}
                    title="ดับเบิลคลิกเพื่อแก้ไขข้อมูล"
                    className={cn(
                      "h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-border/50 transition-colors",
                      isSelected
                        ? "bg-emerald-50 dark:bg-emerald-950/30 font-medium"
                        : "hover:bg-slate-50 dark:hover:bg-muted/40",
                      isCancelled && !isSelected && "bg-rose-50/30 text-slate-500"
                    )}
                  >
                    <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                      {(page - 1) * pageSize + idx + 1}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <GlStatusBadge status={row.status} statusText={row.status_text} />
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] px-1.5 py-0 h-5 bg-slate-50 dark:bg-slate-900 shrink-0"
                        >
                          {row.code_id}
                        </Badge>
                        {catName && (
                          <span className="truncate text-[11px] text-slate-500" title={catName}>
                            {catName}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                      {row.code_no}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900 dark:text-slate-100 py-1 truncate max-w-[240px]">
                      {row.thai_name || "-"}
                    </TableCell>
                    <TableCell className="text-slate-500 py-1 truncate max-w-[200px]">
                      {row.eng_name || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 dark:text-slate-300 py-1">
                      {row.short_name || "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300 py-1">
                      {formatVal(row.val1, 0)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300 py-1">
                      {formatVal(row.val2, 4)}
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
