"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatGlReportCellValue } from "./GlReportTable"
import {
  fmtReportMoney,
  getRowType,
  getRowVal,
  GlReportColumn,
  GlReportConfig,
  GlReportFilterState,
  GlReportRow,
} from "./types"

interface GlReportPrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  config: GlReportConfig
  columns: GlReportColumn[]
  rows: GlReportRow[]
  summary: Record<string, unknown>
  filter: GlReportFilterState
  companyName: string
  subtitleText: string
  criteriaLines: { label: string; value: string }[]
}

function printIsolatedIframe(
  elementId: string,
  title: string,
  orientation: "portrait" | "landscape"
): boolean {
  if (typeof window === "undefined") return false
  const element = document.getElementById(elementId)
  if (!element) return false

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = orientation === "landscape" ? "1123px" : "794px"
  iframe.style.height = orientation === "landscape" ? "794px" : "1123px"
  iframe.style.border = "0"
  iframe.style.opacity = "0"
  iframe.style.pointerEvents = "none"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    if (document.body.contains(iframe)) document.body.removeChild(iframe)
    return false
  }

  const styles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
    .map((el) => el.outerHTML)
    .join("\n")

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${styles}
        <style>
          @page {
            size: A4 ${orientation};
            margin: 8mm 8mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
            font-family: 'Sarabun', 'Inter', -apple-system, sans-serif !important;
          }
          #printable-area {
            display: block !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid !important; }
          .summary-container { page-break-inside: avoid !important; break-inside: avoid !important; }
        </style>
      </head>
      <body>
        <div id="printable-area">
          ${element.innerHTML}
        </div>
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }
  }, 400)

  return true
}

export function GlReportPrintModal({
  open,
  onOpenChange,
  config,
  columns,
  rows,
  summary,
  filter,
  companyName,
  subtitleText,
  criteriaLines,
}: GlReportPrintModalProps) {
  const [orientation, setOrientation] = useState<"portrait" | "landscape">(
    config.printOrientation
  )

  useEffect(() => {
    setOrientation(config.printOrientation)
  }, [config.printOrientation, open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const hasGroupHeaders = columns.some((c) => Boolean(c.groupHeader))
  const headerGroups = useMemo(() => {
    if (!hasGroupHeaders) return []
    const groups: { label: string; span: number }[] = []
    for (const col of columns) {
      const lbl = col.groupHeader || ""
      const prev = groups[groups.length - 1]
      if (prev && prev.label === lbl) prev.span += 1
      else groups.push({ label: lbl, span: 1 })
    }
    return groups
  }, [columns, hasGroupHeaders])

  const printAreaId = `gl-report-prtf-${config.key}`
  const isCompact = columns.length >= 10
  const normalRowCount = useMemo(
    () => rows.filter((r) => getRowType(r) === "normal").length,
    [rows]
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-6xl w-[96vw] max-h-[92vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ตัวอย่างก่อนพิมพ์ — {config.title}
            </DialogTitle>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">
                ทั้งหมด <strong className="font-mono text-slate-900 dark:text-slate-100">{normalRowCount.toLocaleString("th-TH")}</strong> รายการ
              </span>
              <div className="flex items-center rounded border border-input overflow-hidden bg-background">
                <button
                  type="button"
                  onClick={() => setOrientation("portrait")}
                  className={cn(
                    "h-7 px-2.5 text-[11px] font-semibold transition-colors",
                    orientation === "portrait"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  แนวตั้ง
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation("landscape")}
                  className={cn(
                    "h-7 px-2.5 text-[11px] font-semibold transition-colors",
                    orientation === "landscape"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  แนวนอน
                </button>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto p-4 bg-slate-100 dark:bg-slate-950">
          <div
            id={printAreaId}
            className="bg-white text-black p-5 border border-slate-300 shadow-xs mx-auto"
          >
            {/* PRTF Report Header */}
            <div className="border-b-2 border-slate-900 pb-2.5 mb-3 flex items-start justify-between gap-4">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-950">{companyName}</div>
                <div className="text-base font-bold text-slate-950">{config.title}</div>
                {subtitleText && (
                  <div className="text-xs text-slate-700">{subtitleText}</div>
                )}
                {criteriaLines.length > 0 && (
                  <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
                    {criteriaLines.map((c, idx) => (
                      <span key={idx}>
                        <strong>{c.label}:</strong> {c.value}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="text-right text-[11px] font-mono text-slate-700 shrink-0 space-y-0.5">
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
                <div>เวลาพิมพ์: {new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</div>
                <div>จำนวนรายการ: {normalRowCount.toLocaleString("th-TH")}</div>
              </div>
            </div>

            {/* Full Dataset PRTF Table */}
            <table
              className={cn(
                "w-full border-collapse border border-slate-400",
                isCompact ? "text-[9px]" : "text-[11px]"
              )}
            >
              <thead>
                {hasGroupHeaders && (
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-1 py-0.5 text-center w-8" />
                    {headerGroups.map((g, idx) => (
                      <th
                        key={`${g.label}-${idx}`}
                        colSpan={g.span}
                        className="border border-slate-400 px-1 py-0.5 text-center font-bold"
                      >
                        {g.label}
                      </th>
                    ))}
                  </tr>
                )}
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-1 py-1 text-center w-8 font-bold">#</th>
                  {columns.map((col, idx) => (
                    <th
                      key={`${col.key}-${idx}`}
                      className={cn(
                        "border border-slate-400 px-1.5 py-1 font-bold",
                        col.align === "right"
                          ? "text-right"
                          : col.align === "center"
                            ? "text-center"
                            : "text-left"
                      )}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length + 1}
                      className="border border-slate-400 py-8 text-center text-slate-500"
                    >
                      ไม่พบข้อมูลรายการตามเงื่อนไขที่กำหนด
                    </td>
                  </tr>
                ) : (
                  (() => {
                    let seq = 0
                    return rows.map((row, idx) => {
                      const rType = getRowType(row)
                      if (rType === "normal") seq += 1
                      const prevRow = idx > 0 ? rows[idx - 1] : null
                      const prevType = prevRow ? getRowType(prevRow) : null
                      const indent = Math.max(
                        0,
                        Math.min(4, Number(row.indent ?? (row.level ? Number(row.level) - 1 : 0)) || 0)
                      )

                      return (
                        <tr
                          key={idx}
                          className={cn(
                            rType === "group_header" && "bg-slate-100 font-bold",
                            rType === "subtotal" && "bg-slate-50 font-bold",
                            rType === "grand_total" && "bg-slate-200 font-bold",
                            (rType === "bf" || rType === "cf") && "bg-amber-50 font-semibold italic"
                          )}
                        >
                          <td className="border border-slate-300 px-1 py-0.5 text-center font-mono text-slate-500">
                            {rType === "normal" ? seq : ""}
                          </td>
                          {columns.map((col, cIdx) => {
                            const isRepeat =
                              col.hideOnRepeat &&
                              rType === "normal" &&
                              prevRow &&
                              prevType === "normal" &&
                              String(getRowVal(row, col.key, col.altKeys) ?? "") ===
                                String(getRowVal(prevRow, col.key, col.altKeys) ?? "")

                            const val = isRepeat
                              ? ""
                              : formatGlReportCellValue(col, row, filter, true)
                            const formatted =
                              typeof val === "number" &&
                              (col.format === "money" || col.format === "blank_zero_money")
                                ? fmtReportMoney(val, col.format === "blank_zero_money")
                                : typeof val === "number" && col.format === "percent"
                                  ? `${val.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
                                  : typeof val === "number"
                                    ? val.toLocaleString("th-TH")
                                    : String(val ?? "")

                            return (
                              <td
                                key={`${col.key}-${cIdx}`}
                                style={
                                  col.indentByLevel && indent > 0
                                    ? { paddingLeft: `${6 + indent * 12}px` }
                                    : undefined
                                }
                                className={cn(
                                  "border border-slate-300 px-1.5 py-0.5",
                                  col.align === "right"
                                    ? "text-right font-mono"
                                    : col.align === "center"
                                      ? "text-center"
                                      : "text-left"
                                )}
                              >
                                {formatted}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })
                  })()
                )}
              </tbody>
            </table>

            {/* Summary Footer Box */}
            {config.summaryFields && config.summaryFields.length > 0 && (
              <div className="summary-container mt-3 pt-2 border-t-2 border-slate-800 flex flex-wrap items-center justify-end gap-5 text-xs">
                {config.summaryFields.map((sf) => {
                  const raw = getRowVal(summary, sf.key, sf.altKeys)
                  const display =
                    sf.format === "money"
                      ? fmtReportMoney(raw ?? 0)
                      : Number(raw ?? 0).toLocaleString("th-TH")
                  return (
                    <div key={sf.key} className="flex items-center gap-1.5">
                      <span className="text-slate-600">{sf.label}:</span>
                      <span className="font-mono font-bold text-slate-950">
                        {display}
                        {sf.unit ? ` ${sf.unit}` : ""}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => printIsolatedIframe(printAreaId, config.title, orientation)}
            className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            สั่งพิมพ์รายงาน
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-7 px-3 text-xs"
          >
            ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
