"use client"

import { useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Printer } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElementContent } from "@/lib/print-utils"

export interface ReportPrintCol {
  header: string
  key: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "number"
}

export interface ReportSubtotalRow {
  label: string
  values: Record<string, number>
}

interface AssetReportPrintModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  companyName: string
  subtitle: string
  columns: ReportPrintCol[]
  rows: any[]
  subtotals?: ReportSubtotalRow[]
  grandTotal?: Record<string, number>
}

export function AssetReportPrintModal({
  open,
  onOpenChange,
  title,
  companyName,
  subtitle,
  columns,
  rows,
  subtotals,
  grandTotal,
}: AssetReportPrintModalProps) {
  const printRef = useRef<HTMLDivElement>(null)

  const fmtCell = (val: any, fmt?: string) => {
    if (val === null || val === undefined || val === "") return "-"
    if (fmt === "currency") return formatCurrency(Number(val) || 0)
    if (fmt === "number") return Number(val).toLocaleString("th-TH")
    return String(val)
  }

  const handlePrint = () => {
    if (printRef.current) {
      printElementContent(printRef.current, title)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-6xl bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <DialogHeader className="bg-slate-900 text-white px-5 py-3 shrink-0 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-white">{title}</DialogTitle>
          <span className="text-xs text-slate-300">ทั้งหมด {rows.length} รายการ</span>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-6">
          <div ref={printRef} className="space-y-4 text-[11px] text-slate-800 dark:text-slate-200">
            <div className="border-b border-slate-300 pb-2.5 flex justify-between items-end">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">{companyName}</h2>
                <div className="font-bold text-slate-700 dark:text-slate-300">{title}</div>
                <div className="text-slate-500">{subtitle}</div>
              </div>
              <div className="text-right font-mono text-slate-500">
                <div>จำนวนข้อมูล: {rows.length} รายการ</div>
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 font-bold">
                  <th className="border border-slate-300 p-1 w-8 text-center">#</th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={`border border-slate-300 p-1 ${
                        c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                      }`}
                    >
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="border border-slate-300 p-1 text-center font-mono">{i + 1}</td>
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={`border border-slate-300 p-1 ${
                          c.align === "right"
                            ? "text-right font-mono"
                            : c.align === "center"
                            ? "text-center font-mono"
                            : ""
                        }`}
                      >
                        {fmtCell(r[c.key], c.format)}
                      </td>
                    ))}
                  </tr>
                ))}

                {subtotals &&
                  subtotals.map((st, idx) => (
                    <tr key={`st-${idx}`} className="bg-slate-50 dark:bg-slate-800/40 font-semibold">
                      <td colSpan={2} className="border border-slate-300 p-1">
                        {st.label}
                      </td>
                      {columns.slice(1).map((c) => (
                        <td key={c.key} className="border border-slate-300 p-1 text-right font-mono">
                          {st.values[c.key] !== undefined ? fmtCell(st.values[c.key], c.format || "currency") : ""}
                        </td>
                      ))}
                    </tr>
                  ))}

                {grandTotal && (
                  <tr className="bg-slate-200/70 dark:bg-slate-800 font-bold">
                    <td colSpan={2} className="border border-slate-300 p-1.5">
                      รวมทั้งสิ้น
                    </td>
                    {columns.slice(1).map((c) => (
                      <td key={c.key} className="border border-slate-300 p-1.5 text-right font-mono">
                        {grandTotal[c.key] !== undefined ? fmtCell(grandTotal[c.key], c.format || "currency") : ""}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="p-3 bg-slate-50 dark:bg-slate-900 border-t flex items-center justify-end gap-2">
          <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-slate-800 hover:bg-slate-900 text-white">
            <Printer className="h-3.5 w-3.5 mr-1.5" />
            สั่งพิมพ์รายงานฉบับเต็ม
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
            ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
