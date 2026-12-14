"use client"

import React from "react"
import { Printer } from "lucide-react"
import { fmtMoney } from "./service-utils"

export interface ReportColDef {
  key: string
  header: string
  align?: "left" | "center" | "right"
  format?: "text" | "mono" | "money"
}

interface Props {
  open: boolean
  title: string
  companyLabel: string
  branchLabel: string
  periodLabel: string
  columns: ReportColDef[]
  items: Record<string, unknown>[]
  summaryItems: { label: string; value: string }[]
  onClose: () => void
}

function escapeHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

export function ServiceReportPrintModal({
  open, title, companyLabel, branchLabel, periodLabel, columns, items, summaryItems, onClose,
}: Props) {
  if (!open) return null

  const handlePrint = () => {
    const thead = [
      `<th class="center" style="width:28px;">#</th>`,
      ...columns.map((c) => `<th class="${c.align || "left"}">${escapeHtml(c.header)}</th>`),
    ].join("")
    const tbody = items.length === 0
      ? `<tr><td colspan="${columns.length + 1}" class="center" style="padding:12px;">ไม่พบข้อมูลตามเงื่อนไข</td></tr>`
      : items.map((r, i) => `
          <tr>
            <td class="center mono">${i + 1}</td>
            ${columns.map((c) => {
              const v = r[c.key]
              const txt = c.format === "money" ? fmtMoney(v) : (v ? String(v) : "-")
              const cls = [c.align || "left", c.format === "mono" || c.format === "money" ? "mono" : ""].filter(Boolean).join(" ")
              return `<td class="${cls}">${escapeHtml(txt)}</td>`
            }).join("")}
          </tr>
        `).join("")

    const sumHtml = summaryItems.map((s) => `<span><strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.value)}</span>`).join(" &nbsp;|&nbsp; ")

    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun","TH Sarabun New","Tahoma",sans-serif; font-size: 9.5px; color: #0f172a; margin: 0; }
  .header { text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 6px; margin-bottom: 8px; }
  .header h1 { font-size: 14px; margin: 0 0 2px 0; } .header h2 { font-size: 12px; margin: 0 0 4px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 9.5px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #f8fafc; border-top: 1px solid #334155; border-bottom: 1px solid #334155; padding: 4px; text-align: left; }
  td { border-bottom: 0.5px solid #e2e8f0; padding: 3.5px 4px; }
  .right { text-align: right; } .center { text-align: center; } .mono { font-family: ui-monospace, monospace; }
  .footer { margin-top: 8px; border-top: 1.5px solid #334155; padding-top: 6px; display: flex; justify-content: space-between; font-weight: 700; }
</style></head><body>
  <div class="header">
    <h1>${escapeHtml(companyLabel)}</h1><h2>${escapeHtml(title)}</h2>
    <div class="meta"><span>สาขา: ${escapeHtml(branchLabel)} | ${escapeHtml(periodLabel)}</span><span>รวม ${items.length} รายการ</span></div>
  </div>
  <table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>
  <div class="footer"><span>*** จบรายงาน ***</span><div>${sumHtml}</div></div>
</body></html>`

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"; iframe.style.width = "0"; iframe.style.height = "0"; iframe.style.border = "0"
    document.body.appendChild(iframe)
    const doc = iframe.contentWindow?.document
    if (doc) {
      doc.open(); doc.write(html); doc.close(); iframe.contentWindow?.focus()
      setTimeout(() => { iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1000) }, 250)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-100 w-full max-w-6xl h-[88vh] rounded-lg shadow-2xl border border-slate-300 flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 py-2.5 bg-white border-b flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">{title}</h2>
            <p className="text-[11px] text-slate-500">{companyLabel} • สาขา: {branchLabel} • {periodLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงาน</span>
            </button>
            <button type="button" onClick={onClose} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer">
              ปิด (F3)
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-5">
          <div className="bg-white border border-slate-300 shadow p-6 rounded min-w-[920px] text-[10.5px]">
            <div className="text-center border-b-2 border-slate-700 pb-2 mb-3">
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-bold">{title}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">สาขา: {branchLabel} | {periodLabel}</div>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-700">
                  <th className="py-1.5 px-1.5 text-center w-8">#</th>
                  {columns.map((c) => (
                    <th key={c.key} className={`py-1.5 px-1.5 ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"}`}>{c.header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.slice(0, 200).map((r, i) => (
                  <tr key={i}>
                    <td className="py-1 px-1.5 text-center font-mono text-slate-400">{i + 1}</td>
                    {columns.map((c) => (
                      <td key={c.key} className={`py-1 px-1.5 ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"} ${c.format === "mono" || c.format === "money" ? "font-mono" : ""}`}>
                        {c.format === "money" ? fmtMoney(r[c.key]) : (r[c.key] ? String(r[c.key]) : "-")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
