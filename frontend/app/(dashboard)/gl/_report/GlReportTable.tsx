"use client"

import React from "react"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { RefreshCw } from "lucide-react"
import { cn, formatDocNo } from "@/lib/utils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { formatGlAccountCode, formatGlPrefix } from "../_shared/glUtils"
import {
  fmtReportMoney,
  fmtReportPercent,
  getRowType,
  getRowVal,
  GlReportColumn,
  GlReportFilterState,
  GlReportRow,
} from "./types"

interface GlReportTableProps {
  columns: GlReportColumn[]
  rows: GlReportRow[]
  filter: GlReportFilterState
  loading: boolean
  page: number
  pageSize: number
  selectedRow: number | null
  onSelectRow: (idx: number) => void
  onRowDoubleClick?: (row: GlReportRow) => void
}

export function formatGlReportCellValue(
  col: GlReportColumn,
  row: GlReportRow,
  filter: GlReportFilterState,
  forExport = false
): React.ReactNode {
  if (!forExport && col.render) {
    return col.render(row, filter)
  }
  const raw = getRowVal(row, col.key, col.altKeys)
  const rType = getRowType(row)

  if (col.format === "status") {
    if (rType !== "normal") return ""
    const st = String(raw ?? "A").trim().toUpperCase()
    const stText = String(row.status_text ?? "").trim()
    if (forExport) return st === "I" ? "ยกเลิก" : "ปกติ"
    return <GlStatusBadge status={st} statusText={stText} />
  }

  if (col.format === "balance_status") {
    if (rType !== "normal") return ""
    const isBal = raw === true || String(raw).toLowerCase() === "true" || String(raw) === "สมดุล"
    if (forExport) return isBal ? "สมดุล" : "ไม่สมดุล"
    return (
      <Badge
        variant="outline"
        className={cn(
          "text-[11px] font-semibold px-2 py-0 h-5",
          isBal
            ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300"
            : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300"
        )}
      >
        {isBal ? "สมดุล" : "ไม่สมดุล"}
      </Badge>
    )
  }

  if (col.format === "money") {
    if (raw === undefined || raw === null || raw === "") return forExport ? 0 : "-"
    return forExport ? Number(raw) : fmtReportMoney(raw, false)
  }

  if (col.format === "blank_zero_money") {
    if (raw === undefined || raw === null || raw === "") return ""
    const n = Number(raw)
    if (!Number.isFinite(n) || Math.abs(n) < 0.005) return ""
    return forExport ? n : fmtReportMoney(n, true)
  }

  if (col.format === "percent") {
    if (raw === undefined || raw === null || raw === "") return ""
    return forExport ? Number(raw) : fmtReportPercent(raw)
  }

  if (col.format === "number") {
    if (raw === undefined || raw === null || raw === "") return ""
    const n = Number(raw)
    if (!Number.isFinite(n)) return String(raw)
    return forExport ? n : n.toLocaleString("th-TH")
  }

  if (col.format === "doc_no") {
    const str = String(raw ?? "").trim()
    if (!str || str === "0") return ""
    return formatDocNo(str) || str
  }

  if (col.format === "account") {
    const str = String(raw ?? "").trim()
    if (!str) return ""
    return str.includes("-") ? str : formatGlAccountCode(str)
  }

  if (col.format === "prefix") {
    const str = String(raw ?? "").trim()
    if (!str) return ""
    return str.includes("-") ? str : formatGlPrefix(str)
  }

  if (col.format === "badge") {
    const str = String(raw ?? "").trim()
    if (!str) return ""
    if (forExport) return str
    return (
      <Badge variant="outline" className="text-[11px] font-mono px-1.5 py-0 h-5">
        {str}
      </Badge>
    )
  }

  const text = String(raw ?? "").trim()
  return text || ""
}

export function GlReportTable({
  columns,
  rows,
  filter,
  loading,
  page,
  pageSize,
  selectedRow,
  onSelectRow,
  onRowDoubleClick,
}: GlReportTableProps) {
  const hasGroupHeaders = columns.some((c) => Boolean(c.groupHeader))

  const headerGroups = React.useMemo(() => {
    if (!hasGroupHeaders) return []
    const groups: { label: string; span: number }[] = []
    for (const col of columns) {
      const lbl = col.groupHeader || ""
      const prev = groups[groups.length - 1]
      if (prev && prev.label === lbl) {
        prev.span += 1
      } else {
        groups.push({ label: lbl, span: 1 })
      }
    }
    return groups
  }, [columns, hasGroupHeaders])

  return (
    <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
      <Table containerClassName="flex-1 min-h-0 overflow-auto">
        <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
          {hasGroupHeaders && (
            <TableRow className="h-7 border-b border-slate-200 dark:border-slate-700 hover:bg-transparent">
              <TableHead className="w-10 text-center text-[11px] font-bold border-r border-slate-200 dark:border-slate-700" />
              {headerGroups.map((g, idx) => (
                <TableHead
                  key={`${g.label}-${idx}`}
                  colSpan={g.span}
                  className={cn(
                    "text-center text-[11px] font-bold py-0.5 border-r border-slate-200 dark:border-slate-700",
                    g.label ? "bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300" : ""
                  )}
                >
                  {g.label}
                </TableHead>
              ))}
            </TableRow>
          )}
          <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700 hover:bg-transparent">
            <TableHead className="w-10 text-center font-mono text-[11px] font-bold">#</TableHead>
            {columns.map((col, idx) => (
              <TableHead
                key={`${col.key}-${idx}`}
                style={col.width ? { minWidth: col.width, width: col.width } : undefined}
                className={cn(
                  "text-[11px] font-bold whitespace-nowrap px-2",
                  col.align === "right"
                    ? "text-right"
                    : col.align === "center"
                      ? "text-center"
                      : "text-left"
                )}
              >
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={columns.length + 1} className="h-52 text-center text-xs text-slate-400">
                <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                กำลังดึงข้อมูลรายงาน...
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length + 1} className="h-52 text-center text-xs text-slate-400">
                ไม่พบข้อมูลรายการตามเงื่อนไขที่กำหนด
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, idx) => {
              const rType = getRowType(row)
              const prevRow = idx > 0 ? rows[idx - 1] : null
              const prevType = prevRow ? getRowType(prevRow) : null
              const isUnbalanced = row.is_balanced === false && rType === "normal"
              const indent = Math.max(
                0,
                Math.min(4, Number(row.indent ?? (row.level ? Number(row.level) - 1 : 0)) || 0)
              )
              const rowNum = (page - 1) * pageSize + idx + 1

              return (
                <TableRow
                  key={idx}
                  onClick={() => onSelectRow(idx)}
                  onDoubleClick={() => {
                    if (rType === "normal" && onRowDoubleClick) onRowDoubleClick(row)
                  }}
                  className={cn(
                    "h-8 text-xs border-b border-slate-100 dark:border-border/50 transition-colors",
                    rType === "group_header" && "bg-slate-100/80 dark:bg-slate-800/70 font-bold text-slate-900 dark:text-slate-100",
                    rType === "subtotal" && "bg-emerald-50/50 dark:bg-emerald-950/20 font-bold border-t border-emerald-200 dark:border-emerald-900",
                    rType === "grand_total" && "bg-emerald-100/70 dark:bg-emerald-950/40 font-bold border-t-2 border-emerald-400",
                    (rType === "bf" || rType === "cf") && "bg-amber-50/60 dark:bg-amber-950/20 font-semibold italic",
                    rType === "normal" && isUnbalanced && "bg-rose-50/70 dark:bg-rose-950/30",
                    rType === "normal" && !isUnbalanced && selectedRow === idx && "bg-emerald-50/70 dark:bg-emerald-950/30",
                    rType === "normal" && !isUnbalanced && selectedRow !== idx && "hover:bg-slate-50 dark:hover:bg-muted/40",
                    rType === "normal" && onRowDoubleClick && "cursor-pointer"
                  )}
                >
                  <TableCell className="text-center font-mono text-[11px] text-slate-400 py-1 px-1.5">
                    {rType === "normal" ? rowNum : ""}
                  </TableCell>
                  {columns.map((col, cIdx) => {
                    const isRepeat =
                      col.hideOnRepeat &&
                      rType === "normal" &&
                      prevRow &&
                      prevType === "normal" &&
                      String(getRowVal(row, col.key, col.altKeys) ?? "") ===
                        String(getRowVal(prevRow, col.key, col.altKeys) ?? "")

                    const rendered = isRepeat ? "" : formatGlReportCellValue(col, row, filter, false)
                    const isMono =
                      col.format === "mono" ||
                      col.format === "money" ||
                      col.format === "blank_zero_money" ||
                      col.format === "number" ||
                      col.format === "percent" ||
                      col.format === "date" ||
                      col.format === "doc_no" ||
                      col.format === "account" ||
                      col.format === "prefix"

                    return (
                      <TableCell
                        key={`${col.key}-${cIdx}`}
                        style={col.indentByLevel && indent > 0 ? { paddingLeft: `${8 + indent * 16}px` } : undefined}
                        className={cn(
                          "py-1 px-2 whitespace-nowrap",
                          col.align === "right"
                            ? "text-right"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left",
                          isMono && "font-mono",
                          col.format === "account" && rType === "normal" && "font-semibold text-emerald-700 dark:text-emerald-400",
                          col.format === "doc_no" && rType === "normal" && "font-semibold text-slate-900 dark:text-slate-100"
                        )}
                      >
                        {rendered}
                      </TableCell>
                    )
                  })}
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
