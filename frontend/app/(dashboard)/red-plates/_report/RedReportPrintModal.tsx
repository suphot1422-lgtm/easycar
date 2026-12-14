"use client"

import React from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import { fmtMoney, RedFilterState, RedReportColumn, RedReportConfig } from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  config: RedReportConfig
  columns: RedReportColumn[]
  items: Record<string, unknown>[]
  summary: Record<string, unknown>
  filter: RedFilterState
}

function printLandscapeElement(elementId: string, title: string): boolean {
  if (typeof window === "undefined") return false
  const element = document.getElementById(elementId)
  if (!element) return false

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = "1123px"
  iframe.style.height = "794px"
  iframe.style.border = "0"
  iframe.style.opacity = "0"
  iframe.style.pointerEvents = "none"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    window.print()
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
            size: A4 landscape;
            margin: 8mm 10mm;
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
          th, td {
            page-break-inside: avoid !important;
          }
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

export function RedReportPrintModal({
  open,
  onOpenChange,
  config,
  columns,
  items,
  summary,
  filter,
}: Props) {
  const printId = `red-print-modal-${config.id}`

  const handlePrint = () => {
    printLandscapeElement(printId, config.title)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-6xl w-[95vw] p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900">
            ตัวอย่างก่อนพิมพ์ — {config.title}
          </DialogTitle>
          <span className="text-xs text-slate-500">ทั้งหมด {items.length.toLocaleString("th-TH")} รายการ</span>
        </DialogHeader>

        <div className="max-h-[75vh] overflow-auto p-5 bg-slate-100">
          <div id={printId} className="bg-white text-black p-6 shadow-sm border border-slate-200 mx-auto">
            <div className="border-b-2 border-slate-900 pb-3 mb-3 flex justify-between items-start text-xs">
              <div>
                <div className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-sm font-semibold mt-0.5">{config.title}</div>
                <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-3">
                  {config.useCompany !== false && (
                    <span>บริษัท: {filter.companyCode === "ALL" ? "ทั้งหมด" : filter.companyCode}</span>
                  )}
                  {config.useBranch !== false && (
                    <span>สาขา: {filter.branchCode === "ALL" ? "ทั้งหมด" : filter.branchCode}</span>
                  )}
                  {config.useDateRange && (filter.dateFrom || filter.dateTo) && (
                    <span>{config.dateRangeLabel || "ช่วงวันที่"}: {filter.dateFrom || "-"} ถึง {filter.dateTo || "-"}</span>
                  )}
                  {config.useAsOfDate && filter.asOfDate && (
                    <span>{config.asOfDateLabel || "ณ วันที่"}: {filter.asOfDate}</span>
                  )}
                  {config.usePlateRange && (filter.plateFrom || filter.plateTo) && (
                    <span>ช่วงเลขป้ายแดง: {filter.plateFrom || "-"} ถึง {filter.plateTo || "-"}</span>
                  )}
                </div>
              </div>
              <div className="text-right text-[11px] font-mono">
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
                <div>จำนวนรายการ: {items.length.toLocaleString("th-TH")}</div>
              </div>
            </div>

            <table className="w-full text-[11px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400">
                  <th className="border border-slate-400 px-1.5 py-1 text-center w-9">#</th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={`border border-slate-400 px-1.5 py-1 font-bold ${
                        c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                      }`}
                    >
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((row, idx) => {
                  const isFirst = row.is_first_in_group !== false
                  return (
                    <tr key={idx} className={row.is_first_in_group && idx > 0 ? "border-t-2 border-slate-400" : ""}>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{idx + 1}</td>
                      {columns.map((c) => {
                        const raw = row[c.key]
                        const hide = c.hideOnRepeat && !isFirst
                        let textVal = ""
                        if (!hide && raw !== null && raw !== undefined && raw !== "") {
                          if (c.format === "money") textVal = fmtMoney(raw)
                          else if (c.format === "blank_zero_money") textVal = Number(raw) === 0 ? "" : fmtMoney(raw)
                          else if (c.format === "number") textVal = Number(raw).toLocaleString("th-TH")
                          else textVal = String(raw)
                        }
                        return (
                          <td
                            key={c.key}
                            className={`border border-slate-300 px-1.5 py-1 ${
                              c.align === "right"
                                ? "text-right font-mono"
                                : c.align === "center"
                                ? "text-center"
                                : "text-left"
                            }`}
                          >
                            {textVal}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <div className="mt-4 pt-3 border-t border-slate-300 flex flex-wrap gap-6 justify-end text-xs font-semibold">
              {config.summaryDefs.map((sdef) => {
                const val = summary[sdef.key]
                if (val === undefined || val === null) return null
                return (
                  <div key={sdef.key} className="font-mono">
                    {sdef.label}:{" "}
                    {sdef.format === "money"
                      ? `${fmtMoney(val)} บาท`
                      : `${Number(val).toLocaleString("th-TH")} ${sdef.unit || ""}`}
                  </div>
                )
              })}
            </div>

            <div className="mt-8 grid grid-cols-3 gap-8 text-center text-[11px] text-slate-700">
              <div>
                <div className="border-b border-dotted border-slate-500 pb-6 mb-1" />
                <div>ผู้จัดทำรายงาน</div>
              </div>
              <div>
                <div className="border-b border-dotted border-slate-500 pb-6 mb-1" />
                <div>ผู้ตรวจสอบ</div>
              </div>
              <div>
                <div className="border-b border-dotted border-slate-500 pb-6 mb-1" />
                <div>ผู้อนุมัติ</div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
            ปิด
          </Button>
          <Button type="button" size="sm" className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5" onClick={handlePrint}>
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงาน
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
