"use client"

import React, { useEffect } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { ExternalLink, FileSearch } from "lucide-react"
import { fmtMoney, RegReportColumn } from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  columns: RegReportColumn[]
  row: Record<string, unknown> | null
  groupRows: Record<string, unknown>[]
  onDrillToInquiry?: (chassisNo: string) => void
}

function fmtVal(col: RegReportColumn, raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "-"
  if (col.format === "money" || col.format === "blank_zero_money" || col.format === "group_end_money") {
    return `${fmtMoney(raw)} บาท`
  }
  if (col.format === "number") return Number(raw).toLocaleString("th-TH")
  return String(raw)
}

export function RegReportDetailModal({
  open,
  onOpenChange,
  title,
  columns,
  row,
  groupRows,
  onDrillToInquiry,
}: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  if (!row) return null
  const chassisNo = String(row.chassis_no || "").trim()
  const showSiblings = groupRows.length > 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl w-[94vw] max-h-[88vh] p-0 flex flex-col overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
      >
        <DialogHeader className="shrink-0 px-5 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-emerald-600" />
            รายละเอียดรายการ — {title}
          </DialogTitle>
          {row.branch_code ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              สาขา {String(row.branch_code)} {row.branch_name ? `— ${String(row.branch_name)}` : ""}
            </span>
          ) : null}
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/50 dark:bg-slate-800/40">
            {columns.map((c) => (
              <div key={c.key} className="flex items-baseline justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  {c.header}:
                </span>
                <span className="font-mono text-slate-900 dark:text-slate-100 text-right break-words">
                  {fmtVal(c, row[c.key])}
                </span>
              </div>
            ))}
          </div>

          {showSiblings && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                รายการทั้งหมดในกลุ่มเดียวกัน ({groupRows.length.toLocaleString("th-TH")} รายการ)
              </div>
              <div className="max-h-[210px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-1 text-center w-8">#</th>
                      {columns.map((c) => (
                        <th
                          key={c.key}
                          className={`border-b border-slate-200 dark:border-slate-700 px-2 py-1 font-bold whitespace-nowrap ${
                            c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                          }`}
                        >
                          {c.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {groupRows.map((gr, gIdx) => (
                      <tr key={gIdx} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="px-2 py-1 text-center font-mono text-slate-500">{gIdx + 1}</td>
                        {columns.map((c) => (
                          <td
                            key={c.key}
                            className={`px-2 py-1 whitespace-nowrap ${
                              c.align === "right" ? "text-right font-mono" : c.align === "center" ? "text-center" : "text-left"
                            }`}
                          >
                            {gr[c.key] === null || gr[c.key] === undefined || gr[c.key] === ""
                              ? ""
                              : c.format === "money" || c.format === "blank_zero_money" || c.format === "group_end_money"
                              ? fmtMoney(gr[c.key])
                              : String(gr[c.key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 px-5 py-2.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
          <div>
            {chassisNo && onDrillToInquiry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                onClick={() => onDrillToInquiry(chassisNo)}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                ตรวจสอบสถานะงานจดทะเบียน
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs border-slate-300 dark:border-slate-600"
            onClick={() => onOpenChange(false)}
          >
            ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
