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
import { formatGlPrefix } from "../_shared/glUtils"
import { Glm120OrgItem, ORG_LEVEL_LABEL_MAP } from "./types"

interface Glm120TableProps {
  items: Glm120OrgItem[]
  loading: boolean
  page: number
  pageSize: number
  selectedKey: string | null
  onSelect: (row: Glm120OrgItem) => void
  onDoubleClick: (row: Glm120OrgItem) => void
}

export function getGlm120RowKey(row: Pick<Glm120OrgItem, "company_code" | "div_code" | "dep_code" | "sec_code">): string {
  return [
    (row.company_code || "").trim(),
    (row.div_code || "").trim(),
    (row.dep_code || "").trim(),
    (row.sec_code || "").trim(),
  ].join("|")
}

function getLevelBadgeClass(level: number): string {
  switch (level) {
    case 1:
      return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
    case 2:
      return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800"
    case 3:
      return "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800"
    default:
      return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300"
  }
}

export function Glm120Table({
  items,
  loading,
  page,
  pageSize,
  selectedKey,
  onSelect,
  onDoubleClick,
}: Glm120TableProps) {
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
              <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                ระดับโครงสร้าง
              </TableHead>
              <TableHead className="w-16 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                บริษัท
              </TableHead>
              <TableHead className="w-16 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                สาขา
              </TableHead>
              <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                ฝ่าย/แผนก
              </TableHead>
              <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                หน่วยงานย่อย
              </TableHead>
              <TableHead className="w-32 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                รหัสแผนก/หน่วยงาน
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                ชื่อหน่วยงาน (ภาษาไทย)
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                ชื่อหน่วยงาน (ภาษาอังกฤษ)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-56 text-center text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                  กำลังโหลดข้อมูลแผนผังองค์กร...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-56 text-center text-xs text-slate-400">
                  ไม่พบข้อมูลแผนผังองค์กรตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              items.map((row, idx) => {
                const rKey = getGlm120RowKey(row)
                const isSelected = selectedKey === rKey
                const isCancelled = (row.status || "A").trim().toUpperCase() === "I"
                const levelText = row.level_label || ORG_LEVEL_LABEL_MAP[row.level] || "-"
                const formattedPfx = formatGlPrefix(row.prefix_code)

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
                    <TableCell className="text-center py-1">
                      <Badge
                        variant="outline"
                        className={cn("text-[10px] px-1.5 py-0 h-5 font-semibold", getLevelBadgeClass(row.level))}
                      >
                        {levelText}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-800 dark:text-slate-200 py-1">
                      {row.company_code || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                      {row.div_code || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                      {row.dep_code || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                      {row.sec_code || "-"}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      {formattedPfx ? (
                        <Badge
                          variant="outline"
                          className="font-mono text-[11px] px-1.5 py-0 h-5 text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800"
                        >
                          {formattedPfx}
                        </Badge>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900 dark:text-slate-100 py-1 truncate max-w-[260px]">
                      {row.thai_name || "-"}
                    </TableCell>
                    <TableCell className="text-slate-500 py-1 truncate max-w-[220px]">
                      {row.eng_name || "-"}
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
