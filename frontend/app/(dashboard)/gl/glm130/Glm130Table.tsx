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
import { cn } from "@/lib/utils"
import { formatGlAccountCode } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import {
  GlAccountItem,
  getAccountLevelLabel,
  getAccountNatureLabel,
  getAccountRowKey,
  getStatementTypeLabel,
} from "./types"

interface Glm130TableProps {
  items: GlAccountItem[]
  loading: boolean
  page: number
  pageSize: number
  selectedKey: string | null
  onSelect: (item: GlAccountItem) => void
  onDoubleClick: (item: GlAccountItem) => void
}

export function Glm130Table({
  items,
  loading,
  page,
  pageSize,
  selectedKey,
  onSelect,
  onDoubleClick,
}: Glm130TableProps) {
  const levelBadgeClass = (level: number) => {
    switch (level) {
      case 1:
        return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
      case 2:
        return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800"
      case 3:
        return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
      default:
        return "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
    }
  }

  return (
    <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
      <div className="shrink-0 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/70">
        <span className="font-medium text-slate-600 dark:text-slate-300">
          รายการผังรหัสบัญชี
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
              <TableHead className="w-36 text-xs font-semibold text-slate-700 dark:text-slate-200">
                รหัสบัญชี
              </TableHead>
              <TableHead className="w-36 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                ระดับ
              </TableHead>
              <TableHead className="min-w-[200px] text-xs font-semibold text-slate-700 dark:text-slate-200">
                ชื่อบัญชี (ภาษาไทย)
              </TableHead>
              <TableHead className="min-w-[180px] text-xs font-semibold text-slate-700 dark:text-slate-200">
                ชื่อบัญชี (ภาษาอังกฤษ)
              </TableHead>
              <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                ลักษณะบัญชี
              </TableHead>
              <TableHead className="w-32 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                ประเภทงบ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-36 text-center text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                  กำลังโหลดข้อมูลแผนผังรหัสบัญชี...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-36 text-center text-xs text-slate-400">
                  ไม่พบข้อมูลรหัสบัญชีตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              items.map((row, idx) => {
                const key = getAccountRowKey(row)
                const isSelected = selectedKey === key
                const isInactive = (row.status || "").trim().toUpperCase() === "I"
                const displayCode = row.full_account_code || formatGlAccountCode(row.account_code)
                const indentPx = Math.max(0, (row.level - 1) * 12)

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
                      {displayCode}
                    </TableCell>
                    <TableCell className="py-2 text-center whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={cn("text-[11px] font-medium", levelBadgeClass(row.level))}
                      >
                        {getAccountLevelLabel(row.level)}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 text-slate-900 dark:text-slate-100">
                      <div style={{ paddingLeft: `${indentPx}px` }} className="truncate max-w-[320px]">
                        {row.thai_name || "-"}
                      </div>
                    </TableCell>
                    <TableCell className="py-2 text-slate-600 dark:text-slate-300">
                      <div className="truncate max-w-[260px]">{row.eng_name || "-"}</div>
                    </TableCell>
                    <TableCell className="py-2 text-center whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {getAccountNatureLabel(row.act_code)}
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
                        {getStatementTypeLabel(row.stt_code)}
                      </Badge>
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
