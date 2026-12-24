"use client"

import React, { useEffect, useMemo } from "react"
import { AlertTriangle, Printer, X } from "lucide-react"
import { fmtMoney } from "./service-utils"

export interface ReportColDef {
  key: string
  header: string
  align?: "left" | "center" | "right"
  format?: "text" | "mono" | "money"
}

export interface ReportSubtotalRow {
  level: "date" | "customer" | "rec_type" | "branch" | "company"
  label: string
  company_code?: string
  branch_code?: string
  cust_code?: string
  doc_date?: string
  sale_type?: string
  count: number
  after_index: number
  totals: Record<string, number>
}

export interface ReportCompanyHeader {
  company_code?: string
  branch_code?: string
  company_name_th?: string
  company_name_en?: string
  branch_name_th?: string
  branch_name_en?: string
  address?: string
  tax_id?: string
  tax_id_10?: string
}

export interface ReportSectionData {
  code: string
  title: string
  items: Record<string, unknown>[]
  subtotals: ReportSubtotalRow[]
  headers?: Record<string, ReportCompanyHeader>
  summary: Record<string, unknown>
}

interface Props {
  open: boolean
  prog?: "mrr210" | "mrr220" | "mrr230"
  title: string
  companyLabel: string
  branchLabel: string
  periodLabel: string
  reportType?: string
  companyHeader?: ReportCompanyHeader
  columns: ReportColDef[]
  items: Record<string, unknown>[]
  summaryItems: { label: string; value: string }[]
  sections?: ReportSectionData[]
  getColumnsForSection?: (code: string) => ReportColDef[]
  getSummaryForSection?: (summary: Record<string, unknown>, code: string) => { label: string; value: string }[]
  onClose: () => void
}

function escapeHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function formatHeaderLines(
  hdr: ReportCompanyHeader | undefined,
  reportType: string,
  fallbackCompany: string,
  fallbackBranch: string
): { companyLines: string[]; branchText: string } {
  const thC = hdr?.company_name_th || ""
  const enC = hdr?.company_name_en || ""
  const thB = hdr?.branch_name_th || ""
  const enB = hdr?.branch_name_en || ""
  const cCode = hdr?.company_code || ""
  const bCode = hdr?.branch_code || ""
  const fmtBrn = (code: string, name: string) => (code && name ? `${code} — ${name}` : name || code)

  if (reportType === "2") {
    const c = enC || thC || fallbackCompany
    const b = fmtBrn(bCode, enB || thB) || fallbackBranch
    return { companyLines: [cCode && (enC || thC) ? `${cCode} — ${c}` : c], branchText: b }
  }
  if (reportType === "3") {
    const lines: string[] = []
    if (thC) lines.push(cCode ? `${cCode} — ${thC}` : thC)
    if (enC) lines.push(enC)
    if (!lines.length) lines.push(fallbackCompany)
    const bParts = [fmtBrn(bCode, thB), enB && enB !== thB ? enB : ""].filter(Boolean)
    return { companyLines: lines, branchText: bParts.join(" / ") || fallbackBranch }
  }
  const c = thC || enC || fallbackCompany
  const b = fmtBrn(bCode, thB || enB) || fallbackBranch
  return { companyLines: [cCode && (thC || enC) ? `${cCode} — ${c}` : c], branchText: b }
}

function subtotalStyleClass(level: ReportSubtotalRow["level"]): string {
  switch (level) {
    case "company": return "bg-slate-200 font-bold border-t-2 border-b-2 border-slate-700 text-slate-900"
    case "branch": return "bg-blue-50 font-bold border-t border-b border-blue-400 text-slate-900"
    case "customer":
    case "rec_type": return "bg-sky-50 font-semibold border-t border-slate-400 text-slate-800"
    default: return "bg-slate-50 font-semibold border-t border-slate-300 text-slate-800"
  }
}

function subtotalHtmlClass(level: ReportSubtotalRow["level"]): string {
  switch (level) {
    case "company": return "sub-company"
    case "branch": return "sub-branch"
    case "customer":
    case "rec_type": return "sub-group"
    default: return "sub-date"
  }
}

function buildSubtotalMap(subtotals: ReportSubtotalRow[]): Map<number, ReportSubtotalRow[]> {
  const m = new Map<number, ReportSubtotalRow[]>()
  for (const s of subtotals) {
    const arr = m.get(s.after_index) || []
    arr.push(s)
    m.set(s.after_index, arr)
  }
  return m
}

function firstMoneyIndex(cols: ReportColDef[]): number {
  const idx = cols.findIndex((c) => c.format === "money")
  return idx >= 0 ? idx : cols.length
}

function buildSectionHtml(
  sec: ReportSectionData,
  cols: ReportColDef[],
  prog: string | undefined,
  reportType: string,
  title: string,
  periodLabel: string,
  fallbackCompany: string,
  fallbackBranch: string,
  sumItems: { label: string; value: string }[],
  showSecTitle: boolean,
  isLast: boolean,
): string {
  const subMap = buildSubtotalMap(sec.subtotals || [])
  const labelSpan = firstMoneyIndex(cols) + 1
  const supVendor = prog === "mrr220" && sec.code === "2"
  const thead = `<th class="center" style="width:28px;">#</th>` + cols.map((c) => `<th class="${c.align || "left"}">${escapeHtml(c.header)}</th>`).join("")

  let prevBrnKey = ""
  let prevSaleType = ""
  let prevVendorKey = ""
  const rowsHtml: string[] = []
  if (sec.items.length === 0) {
    rowsHtml.push(`<tr><td colspan="${cols.length + 1}" class="center" style="padding:10px;">ไม่พบข้อมูลตามเงื่อนไข</td></tr>`)
  } else {
    sec.items.forEach((r, idx) => {
      const cmp = String(r.company_code || "")
      const brn = String(r.branch_code || "")
      const brnKey = `${cmp}|${brn}`
      if (brnKey && brnKey !== prevBrnKey) {
        const hdr = sec.headers?.[brnKey]
        const info = formatHeaderLines(hdr, reportType, fallbackCompany, fallbackBranch)
        rowsHtml.push(`<tr class="brn-hdr"><td colspan="${cols.length + 1}">${escapeHtml(info.companyLines.join(" | "))} &nbsp;•&nbsp; สาขา: ${escapeHtml(info.branchText)}</td></tr>`)
        prevBrnKey = brnKey
        prevSaleType = ""
        prevVendorKey = ""
      }
      if (prog === "mrr230") {
        const st = String(r.sale_type || "")
        if (st && st !== prevSaleType) {
          rowsHtml.push(`<tr class="type-hdr"><td colspan="${cols.length + 1}">ประเภทการรับเงิน: ${escapeHtml(String(r.sale_type_label || st))}</td></tr>`)
          prevSaleType = st
        }
      }
      const vKey = `${brnKey}|${String(r.mirai_vendor || "")}`
      const hideVendor = supVendor && vKey === prevVendorKey
      prevVendorKey = vKey
      const cells = cols.map((c) => {
        const isVCol = hideVendor && (c.key === "mirai_vendor" || c.key === "obss_vendor" || c.key === "vendor_name")
        const v = r[c.key]
        const txt = isVCol ? "" : c.format === "money" ? fmtMoney(v) : (v ? String(v) : "-")
        const cls = [c.align || "left", c.format === "mono" || c.format === "money" ? "mono" : ""].filter(Boolean).join(" ")
        return `<td class="${cls}">${escapeHtml(txt)}</td>`
      }).join("")
      rowsHtml.push(`<tr><td class="center mono">${idx + 1}</td>${cells}</tr>`)
      const subs = subMap.get(idx)
      if (subs) {
        for (const sub of subs) {
          const moneyCells = cols.slice(labelSpan - 1).map((c) =>
            c.format === "money" ? `<td class="right mono">${escapeHtml(fmtMoney(sub.totals[c.key] ?? 0))}</td>` : `<td></td>`
          ).join("")
          rowsHtml.push(`<tr class="${subtotalHtmlClass(sub.level)}"><td colspan="${labelSpan}" class="right">${escapeHtml(sub.label)} (${sub.count} รายการ)</td>${moneyCells}</tr>`)
        }
        prevVendorKey = ""
      }
    })
  }
  const sumHtml = sumItems.map((s) => `<span><strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.value)}</span>`).join(" &nbsp;|&nbsp; ")
  const brk = isLast ? "" : ` style="page-break-after:always;"`
  const subTitle = showSecTitle ? `<div style="font-size:11px;font-weight:700;margin-bottom:2px;">หมวด: ${escapeHtml(sec.title)}</div>` : ""
  return `<div class="section"${brk}>${subTitle}<table><thead><tr>${thead}</tr></thead><tbody>${rowsHtml.join("")}</tbody></table><div class="sec-sum"><div>${sumHtml}</div><span>${isLast ? "*** จบรายงาน ***" : ""}</span></div></div>`
}

export function ServiceReportPrintModal({
  open, prog, title, companyLabel, branchLabel, periodLabel,
  reportType = "1", companyHeader, columns, items, summaryItems,
  sections, getColumnsForSection, getSummaryForSection, onClose,
}: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F3") {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, onClose])

  const effectiveSections = useMemo<ReportSectionData[]>(() => {
    if (sections && sections.length > 0) return sections
    return [{ code: "1", title: "", items, subtotals: [], headers: {}, summary: {} }]
  }, [sections, items])

  const totalRows = useMemo(() => effectiveSections.reduce((acc, s) => acc + s.items.length, 0), [effectiveSections])
  const mainHdr = useMemo(() => formatHeaderLines(companyHeader, reportType, companyLabel, branchLabel), [companyHeader, reportType, companyLabel, branchLabel])

  if (!open) return null

  const handlePrint = () => {
    const bodySections = effectiveSections.map((sec, sIdx) => {
      const cols = getColumnsForSection ? getColumnsForSection(sec.code) : columns
      const sumI = getSummaryForSection ? getSummaryForSection(sec.summary, sec.code) : summaryItems
      return buildSectionHtml(
        sec, cols, prog, reportType, title, periodLabel,
        companyLabel, branchLabel, sumI, effectiveSections.length > 1, sIdx === effectiveSections.length - 1
      )
    }).join("")

    const cmpTitleHtml = mainHdr.companyLines.map((l, idx) => (idx === 0 ? `<h1>${escapeHtml(l)}</h1>` : `<div class="sub-en">${escapeHtml(l)}</div>`)).join("")
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 9mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun","TH Sarabun New","Tahoma",sans-serif; font-size: 9px; color: #0f172a; margin: 0; }
  .header { text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 5px; margin-bottom: 8px; }
  .header h1 { font-size: 13.5px; margin: 0 0 1px 0; } .header .sub-en { font-size: 11px; color: #334155; margin-bottom: 2px; }
  .header h2 { font-size: 11.5px; margin: 2px 0 3px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 9px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  th { background: #f8fafc; border-top: 1px solid #334155; border-bottom: 1px solid #334155; padding: 3.5px; text-align: left; }
  td { border-bottom: 0.5px solid #e2e8f0; padding: 3px 3.5px; }
  .right { text-align: right; } .center { text-align: center; } .mono { font-family: ui-monospace, monospace; }
  .brn-hdr td { background: #f1f5f9; font-weight: 700; border-top: 1px solid #64748b; border-bottom: 1px solid #94a3b8; }
  .type-hdr td { background: #eff6ff; font-weight: 700; color: #1e3a8a; border-bottom: 0.5px solid #93c5fd; }
  .sub-date td { background: #f8fafc; font-weight: 600; border-top: 0.5px solid #94a3b8; }
  .sub-group td { background: #f0f9ff; font-weight: 600; border-top: 0.5px solid #64748b; }
  .sub-branch td { background: #eff6ff; font-weight: 700; border-top: 1px solid #3b82f6; border-bottom: 1px solid #3b82f6; }
  .sub-company td { background: #e2e8f0; font-weight: 700; border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; }
  .sec-sum { margin: 4px 0 8px 0; border-top: 1px solid #334155; padding-top: 4px; display: flex; justify-content: space-between; font-weight: 700; font-size: 9px; }
</style></head><body>
  <div class="header">
    ${cmpTitleHtml}<h2>${escapeHtml(title)}</h2>
    <div class="meta"><span>สาขา: ${escapeHtml(mainHdr.branchText)} | ${escapeHtml(periodLabel)}</span><span>รวมทั้งหมด ${totalRows.toLocaleString("th-TH")} รายการ</span></div>
  </div>
  ${bodySections}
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
      <div className="bg-slate-100 dark:bg-slate-900 w-full max-w-6xl h-[90vh] rounded-lg shadow-2xl border border-slate-300 dark:border-slate-700 flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {mainHdr.companyLines.join(" / ")} • สาขา: {mainHdr.branchText} • {periodLabel} • รวม {totalRows.toLocaleString("th-TH")} รายการ
          </p>
        </div>

        {totalRows > 1000 && (
          <div className="shrink-0 mx-5 mt-3 rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>กำลังแสดงครบทั้งหมด {totalRows.toLocaleString("th-TH")} รายการโดยไม่ตัดทอน การเตรียมหน้าพิมพ์อาจใช้เวลาเล็กน้อย</span>
          </div>
        )}

        <div className="flex-1 overflow-auto p-5 space-y-5">
          <div className="bg-white text-slate-900 border border-slate-300 dark:border-slate-600 shadow p-5 rounded min-w-[920px] text-[10.5px]">
            <div className="text-center border-b-2 border-slate-700 pb-2 mb-3">
              {mainHdr.companyLines.map((line, i) => (
                <div key={i} className={i === 0 ? "text-sm font-bold" : "text-xs text-slate-700"}>{line}</div>
              ))}
              <div className="text-xs font-bold mt-0.5">{title}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">
                สาขา: {mainHdr.branchText} | {periodLabel} | รวม {totalRows.toLocaleString("th-TH")} รายการ
              </div>
            </div>

            {effectiveSections.map((sec, sIdx) => {
              const cols = getColumnsForSection ? getColumnsForSection(sec.code) : columns
              const sumI = getSummaryForSection ? getSummaryForSection(sec.summary, sec.code) : summaryItems
              const subMap = buildSubtotalMap(sec.subtotals || [])
              const labelSpan = firstMoneyIndex(cols) + 1
              const supVendor = prog === "mrr220" && sec.code === "2"
              let prevBrn = ""
              let prevSaleType = ""
              let prevVendor = ""
              return (
                <div key={`${sec.code}-${sIdx}`} className={sIdx > 0 ? "mt-6 pt-4 border-t-2 border-dashed border-slate-400" : ""}>
                  {effectiveSections.length > 1 && (
                    <div className="text-xs font-bold text-slate-800 mb-1.5">หมวด: {sec.title} ({sec.items.length.toLocaleString("th-TH")} รายการ)</div>
                  )}
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-700">
                        <th className="py-1.5 px-1.5 text-center w-8">#</th>
                        {cols.map((c) => (
                          <th key={c.key} className={`py-1.5 px-1.5 ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"}`}>{c.header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {sec.items.length === 0 ? (
                        <tr><td colSpan={cols.length + 1} className="py-4 text-center text-slate-400">ไม่พบข้อมูลตามเงื่อนไข</td></tr>
                      ) : sec.items.map((r, idx) => {
                        const brnKey = `${String(r.company_code || "")}|${String(r.branch_code || "")}`
                        const showBrn = brnKey !== "|" && brnKey !== prevBrn
                        if (showBrn) { prevBrn = brnKey; prevSaleType = ""; prevVendor = "" }
                        const hdrInfo = showBrn ? formatHeaderLines(sec.headers?.[brnKey], reportType, companyLabel, branchLabel) : null
                        const saleType = String(r.sale_type || "")
                        const showType = prog === "mrr230" && !!saleType && saleType !== prevSaleType
                        if (showType) prevSaleType = saleType
                        const vKey = `${brnKey}|${String(r.mirai_vendor || "")}`
                        const hideVendor = supVendor && vKey === prevVendor
                        prevVendor = vKey
                        const rowSubs = subMap.get(idx)
                        if (rowSubs && rowSubs.length > 0) prevVendor = ""
                        return (
                          <React.Fragment key={idx}>
                            {showBrn && hdrInfo && (
                              <tr className="bg-slate-100 font-bold border-t border-slate-400">
                                <td colSpan={cols.length + 1} className="py-1 px-2 text-slate-800">{hdrInfo.companyLines.join(" | ")} • สาขา: {hdrInfo.branchText}</td>
                              </tr>
                            )}
                            {showType && (
                              <tr className="bg-blue-50/70 font-bold text-blue-900">
                                <td colSpan={cols.length + 1} className="py-1 px-2">ประเภทการรับเงิน: {String(r.sale_type_label || saleType)}</td>
                              </tr>
                            )}
                            <tr>
                              <td className="py-1 px-1.5 text-center font-mono text-slate-400">{idx + 1}</td>
                              {cols.map((c) => {
                                const isVCol = hideVendor && (c.key === "mirai_vendor" || c.key === "obss_vendor" || c.key === "vendor_name")
                                return (
                                  <td key={c.key} className={`py-1 px-1.5 ${c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"} ${c.format === "mono" || c.format === "money" ? "font-mono" : ""}`}>
                                    {isVCol ? "" : c.format === "money" ? fmtMoney(r[c.key]) : (r[c.key] ? String(r[c.key]) : "-")}
                                  </td>
                                )
                              })}
                            </tr>
                            {rowSubs?.map((sub, si) => (
                              <tr key={`${idx}-sub-${si}`} className={subtotalStyleClass(sub.level)}>
                                <td colSpan={labelSpan} className="py-1 px-2 text-right">{sub.label} ({sub.count} รายการ)</td>
                                {cols.slice(labelSpan - 1).map((c) => (
                                  <td key={c.key} className="py-1 px-1.5 text-right font-mono">{c.format === "money" ? fmtMoney(sub.totals[c.key] ?? 0) : ""}</td>
                                ))}
                              </tr>
                            ))}
                          </React.Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                  <div className="mt-2 pt-1.5 border-t border-slate-500 flex flex-wrap justify-between gap-2 text-[10px] font-semibold">
                    <div className="flex flex-wrap gap-3">{sumI.map((s) => <span key={s.label}>{s.label}: <span className="font-mono">{s.value}</span></span>)}</div>
                    {sIdx === effectiveSections.length - 1 && <span>*** จบรายงาน ***</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
          <button type="button" onClick={handlePrint} className="h-8 px-4 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์รายงาน</span>
          </button>
          <button type="button" onClick={onClose} className="h-8 px-4 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <X className="w-3.5 h-3.5" />
            <span>ปิด (F3 / Esc)</span>
          </button>
        </div>
      </div>
    </div>
  )
}
