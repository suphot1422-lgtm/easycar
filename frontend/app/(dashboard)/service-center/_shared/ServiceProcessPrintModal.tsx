"use client"

import React from "react"
import { Printer } from "lucide-react"
import { fmtMoney } from "./service-utils"

interface GlLine {
  doc_code: string
  doc_no: string
  doc_date: string
  branch_code: string
  seq: number
  prefix: string
  account_code: string
  account_name: string
  dr_amt: number
  cr_amt: number
  narration: string
  ref_code: string
}

interface Props {
  open: boolean
  title: string
  companyLabel: string
  periodLabel: string
  modeLabel: string
  glVouchers: GlLine[]
  onClose: () => void
}

function escapeHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

export function ServiceProcessPrintModal({
  open, title, companyLabel, periodLabel, modeLabel, glVouchers, onClose,
}: Props) {
  if (!open) return null

  const totalDr = glVouchers.reduce((s, x) => s + (x.dr_amt || 0), 0)
  const totalCr = glVouchers.reduce((s, x) => s + (x.cr_amt || 0), 0)

  const handleDirectPrint = () => {
    const rowsHtml = glVouchers.length === 0
      ? `<tr><td colspan="10" style="text-align:center;padding:12px;">ไม่พบรายการใบสำคัญลงบัญชี</td></tr>`
      : glVouchers.map((g) => `
          <tr>
            <td class="mono">${escapeHtml(g.doc_no)}</td>
            <td class="center mono">${escapeHtml(g.doc_date)}</td>
            <td class="center mono">${escapeHtml(g.branch_code)}</td>
            <td>${escapeHtml(g.narration)}</td>
            <td class="center mono">${g.seq}</td>
            <td class="center mono">${escapeHtml(g.prefix)}</td>
            <td class="mono">${escapeHtml(g.account_code)}</td>
            <td>${escapeHtml(g.account_name || "-")}</td>
            <td class="right mono">${g.dr_amt ? fmtMoney(g.dr_amt) : "-"}</td>
            <td class="right mono">${g.cr_amt ? fmtMoney(g.cr_amt) : "-"}</td>
          </tr>
        `).join("")

    const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun","TH Sarabun New","Tahoma",sans-serif; font-size: 9.5px; color: #0f172a; margin: 0; }
  .header { text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 6px; margin-bottom: 8px; }
  .header h1 { font-size: 14px; margin: 0 0 2px 0; }
  .header h2 { font-size: 12px; margin: 0 0 4px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 9.5px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #f8fafc; border-y: 1px solid #334155; border-top: 1px solid #334155; border-bottom: 1px solid #334155; padding: 4px; text-align: left; }
  td { border-bottom: 0.5px solid #e2e8f0; padding: 3.5px 4px; }
  .right { text-align: right; } .center { text-align: center; } .mono { font-family: ui-monospace, monospace; }
  .footer { margin-top: 8px; border-top: 1.5px solid #334155; padding-top: 6px; display: flex; justify-content: space-between; font-weight: 700; }
</style></head><body>
  <div class="header">
    <h1>${escapeHtml(companyLabel)}</h1>
    <h2>${escapeHtml(title)} (${escapeHtml(modeLabel)})</h2>
    <div class="meta"><span>เงื่อนไข: ${escapeHtml(periodLabel)}</span><span>จำนวน ${glVouchers.length} บรรทัด</span></div>
  </div>
  <table>
    <thead><tr>
      <th>เลขที่ใบสำคัญ</th><th class="center">วันที่</th><th class="center">สาขา</th><th>คำอธิบายรายการ</th>
      <th class="center">ลำดับ</th><th class="center">รหัสย่อย</th><th>รหัสบัญชี</th><th>ชื่อบัญชี</th>
      <th class="right">เดบิต</th><th class="right">เครดิต</th>
    </tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="footer">
    <span>*** จบรายงาน ***</span>
    <span>รวมเดบิต: ${fmtMoney(totalDr)} บาท &nbsp;|&nbsp; รวมเครดิต: ${fmtMoney(totalCr)} บาท</span>
  </div>
</body></html>`

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"; iframe.style.width = "0"; iframe.style.height = "0"; iframe.style.border = "0"
    document.body.appendChild(iframe)
    const doc = iframe.contentWindow?.document
    if (doc) {
      doc.open(); doc.write(html); doc.close()
      iframe.contentWindow?.focus()
      setTimeout(() => { iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1000) }, 250)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-100 w-full max-w-6xl h-[88vh] rounded-lg shadow-2xl border border-slate-300 flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 py-2.5 bg-white border-b flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">รายงานใบสำคัญการโอนบัญชี — {title}</h2>
            <p className="text-[11px] text-slate-500">{companyLabel} • {periodLabel} • {modeLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDirectPrint} className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงาน</span>
            </button>
            <button type="button" onClick={onClose} className="h-8 px-3.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer">
              ปิด (F3)
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-5">
          <div className="bg-white border border-slate-300 shadow p-6 rounded min-w-[920px] text-[11px]">
            <div className="text-center border-b-2 border-slate-700 pb-2 mb-3">
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-bold">{title} ({modeLabel})</div>
              <div className="text-[10px] text-slate-600 mt-0.5">{periodLabel}</div>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-700">
                  <th className="py-1.5 px-1.5 text-left">เลขที่ใบสำคัญ</th>
                  <th className="py-1.5 px-1.5 text-center">วันที่</th>
                  <th className="py-1.5 px-1.5 text-center">สาขา</th>
                  <th className="py-1.5 px-1.5 text-left">คำอธิบายรายการ</th>
                  <th className="py-1.5 px-1.5 text-center">ลำดับ</th>
                  <th className="py-1.5 px-1.5 text-center">รหัสย่อย</th>
                  <th className="py-1.5 px-1.5 text-left">รหัสบัญชี</th>
                  <th className="py-1.5 px-1.5 text-left">ชื่อบัญชี</th>
                  <th className="py-1.5 px-1.5 text-right">เดบิต</th>
                  <th className="py-1.5 px-1.5 text-right">เครดิต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {glVouchers.map((g, i) => (
                  <tr key={i}>
                    <td className="py-1 px-1.5 font-mono font-semibold">{g.doc_no}</td>
                    <td className="py-1 px-1.5 text-center font-mono">{g.doc_date}</td>
                    <td className="py-1 px-1.5 text-center font-mono">{g.branch_code}</td>
                    <td className="py-1 px-1.5">{g.narration}</td>
                    <td className="py-1 px-1.5 text-center font-mono">{g.seq}</td>
                    <td className="py-1 px-1.5 text-center font-mono">{g.prefix}</td>
                    <td className="py-1 px-1.5 font-mono">{g.account_code}</td>
                    <td className="py-1 px-1.5">{g.account_name || "-"}</td>
                    <td className="py-1 px-1.5 text-right font-mono">{g.dr_amt ? fmtMoney(g.dr_amt) : "-"}</td>
                    <td className="py-1 px-1.5 text-right font-mono">{g.cr_amt ? fmtMoney(g.cr_amt) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 pt-2 border-t border-slate-700 flex justify-between font-bold">
              <span>*** จบรายงาน ***</span>
              <span>รวมเดบิต: {fmtMoney(totalDr)} บาท • รวมเครดิต: {fmtMoney(totalCr)} บาท</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
