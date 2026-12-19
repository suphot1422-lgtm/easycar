"use client"

import React, { useMemo } from "react"
import { Printer } from "lucide-react"
import { CarReportConfig, GroupByConfig, ReportColumnDef, SummaryCardDef, fmtMoney } from "./types"
import { buildDetailPrintHtml, computeGroupMeta, findSubtotalColIndex, getDetailRows } from "./grouping"

interface Props {
  open: boolean
  config: CarReportConfig
  columns?: ReportColumnDef[]
  summaryCards?: SummaryCardDef[]
  detailType?: "freebies" | "payments" | "gl_lines"
  groupBy?: GroupByConfig
  companyLabel: string
  branchLabel: string
  periodLabel: string
  items: Record<string, unknown>[]
  summary: Record<string, unknown>
  onClose: () => void
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function renderCellText(val: unknown, format?: string): string {
  if (val === null || val === undefined || val === "") return "-"
  if (format === "money") return fmtMoney(val)
  if (format === "number") return Number(val).toLocaleString("th-TH")
  if (format === "bool") return val ? "อนุมัติแล้ว" : "รออนุมัติ"
  return String(val)
}

export function CarSalesReportPrintModal({
  open,
  config,
  columns: columnsProp,
  summaryCards: summaryCardsProp,
  detailType: detailTypeProp,
  groupBy,
  companyLabel,
  branchLabel,
  periodLabel,
  items,
  summary,
  onClose,
}: Props) {
  const columns = columnsProp ?? config.columns
  const summaryCards = summaryCardsProp ?? config.summaryCards
  const detailType = detailTypeProp ?? config.detailType
  const groupMeta = useMemo(() => (groupBy ? computeGroupMeta(items, groupBy) : []), [items, groupBy])
  const subtotalColIdx = groupBy ? findSubtotalColIndex(columns, groupBy.subtotalKey) : -1
  const hideSet = useMemo(() => new Set(groupBy?.hideRepeatKeys || (groupBy ? [groupBy.key] : [])), [groupBy])

  if (!open) return null

  const nowStr = new Date().toLocaleString("th-TH", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

  const handleDirectPrint = () => {
    const theadCols = [
      `<th style="width:28px;" class="center">#</th>`,
      ...columns.map(
        (c) => `<th class="${c.align === "right" ? "right" : c.align === "center" ? "center" : ""}">${escapeHtml(c.header)}</th>`
      ),
    ].join("")

    const subtotalMode = groupBy?.subtotalMode || "row"
    const tbodyRows =
      items.length === 0
        ? `<tr><td colspan="${columns.length + 1}" class="center" style="padding:12px;">ไม่พบข้อมูลตามเงื่อนไขที่กำหนด</td></tr>`
        : items
            .map((row, idx) => {
              const gm = groupBy ? groupMeta[idx] : undefined
              const rowCls = [
                gm && gm.groupIndex % 2 === 1 ? "grp-alt" : "",
                gm && gm.isFirstInGroup && idx > 0 ? "grp-start" : "",
              ]
                .filter(Boolean)
                .join(" ")
              const cells = columns
                .map((c) => {
                  const hideThis = Boolean(gm && !gm.isFirstInGroup && hideSet.has(c.key))
                  if (hideThis) return `<td></td>`
                  if (gm && groupBy?.subtotalKey === c.key && subtotalMode === "replace") {
                    return `<td class="right mono">${gm.isLastInGroup ? `<strong>${fmtMoney(gm.groupSubtotal)}</strong>` : ""}</td>`
                  }
                  const main = escapeHtml(renderCellText(row[c.key], c.format))
                  const sub = c.subKey && row[c.subKey] ? `<div class="sub">${escapeHtml(String(row[c.subKey]))}</div>` : ""
                  const cls = [
                    c.align === "right" ? "right" : c.align === "center" ? "center" : "",
                    c.format === "mono" || c.format === "money" || c.format === "number" ? "mono" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                  return `<td class="${cls}">${main}${sub}</td>`
                })
                .join("")
              const mainTr = `<tr${rowCls ? ` class="${rowCls}"` : ""}><td class="center mono">${idx + 1}</td>${cells}</tr>`
              const detailHtml = detailType ? buildDetailPrintHtml(detailType, row) : ""
              const detailTr = detailHtml
                ? `<tr${rowCls ? ` class="${rowCls}"` : ""}><td colspan="${columns.length + 1}" class="detail-cell">${detailHtml}</td></tr>`
                : ""
              const subTr =
                gm && gm.isLastInGroup && groupBy?.subtotalKey && subtotalMode === "row" && subtotalColIdx >= 0
                  ? `<tr class="grp-sub${gm.groupIndex % 2 === 1 ? " grp-alt" : ""}"><td colspan="${subtotalColIdx + 1}" class="right">${escapeHtml(groupBy.subtotalLabel || "รวมกลุ่ม")} ${escapeHtml(gm.groupLabel)} (${gm.groupCount.toLocaleString("th-TH")} รายการ):</td><td class="right mono">${fmtMoney(gm.groupSubtotal)}</td>${columns.length - subtotalColIdx - 1 > 0 ? `<td colspan="${columns.length - subtotalColIdx - 1}"></td>` : ""}</tr>`
                  : ""
              return mainTr + detailTr + subTr
            })
            .join("")

    const summaryHtml = summaryCards
      .map((sc) => {
        const val =
          sc.format === "money"
            ? `${fmtMoney(summary[sc.key])} บาท`
            : `${(Number(summary[sc.key]) || 0).toLocaleString("th-TH")}${sc.unit ? ` ${sc.unit}` : ""}`
        return `<span><strong>${escapeHtml(sc.label)}:</strong> ${escapeHtml(val)}</span>`
      })
      .join(" &nbsp;|&nbsp; ")

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(config.title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun", "TH Sarabun New", "Tahoma", sans-serif; font-size: 9.5px; color: #0f172a; margin: 0; }
  .header { text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 6px; margin-bottom: 8px; }
  .header h1 { font-size: 14px; margin: 0 0 2px 0; }
  .header h2 { font-size: 12px; margin: 0 0 4px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 9.5px; color: #334155; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #f8fafc; border-top: 1px solid #334155; border-bottom: 1px solid #334155; padding: 4px 4px; text-align: left; font-weight: 700; }
  td { border-bottom: 0.5px solid #e2e8f0; padding: 3.5px 4px; vertical-align: top; }
  .sub { font-size: 8.5px; color: #64748b; }
  .right { text-align: right; }
  .center { text-align: center; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .footer { margin-top: 8px; padding-top: 6px; border-top: 1.5px solid #334155; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; font-size: 10px; }
  .grp-alt td { background: #fff1f2; }
  .grp-start td { border-top: 1.5px solid #94a3b8; }
  .grp-sub td { border-top: 1px solid #94a3b8; font-weight: 700; color: #0f172a; }
  .detail-cell { padding: 3px 8px 5px 28px; background: #f8fafc; }
  .detail-box { font-size: 8.5px; color: #334155; display: flex; flex-wrap: wrap; gap: 4px 8px; }
  .detail-chip { border: 0.5px solid #cbd5e1; background: #fff; padding: 1px 4px; border-radius: 2px; }
  .sub-table { width: 100%; border-collapse: collapse; font-size: 8.5px; background: #fff; }
  .sub-table th { background: #e2e8f0; border: 0.5px solid #cbd5e1; padding: 2px 4px; }
  .sub-table td { border: 0.5px solid #e2e8f0; padding: 2px 4px; }
</style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(companyLabel)}</h1>
    <h2>${escapeHtml(config.title)}</h2>
    <div class="meta">
      <span>สาขา: ${escapeHtml(branchLabel)} | เงื่อนไข: ${escapeHtml(periodLabel)}</span>
      <span>วันที่พิมพ์: ${escapeHtml(nowStr)}</span>
    </div>
  </div>
  <table>
    <thead><tr>${theadCols}</tr></thead>
    <tbody>${tbodyRows}</tbody>
  </table>
  <div class="footer">
    <span>*** จบรายงาน ***</span>
    <div>${summaryHtml}</div>
  </div>
</body>
</html>`

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)
    const doc = iframe.contentWindow?.document
    if (doc) {
      doc.open()
      doc.write(html)
      doc.close()
      iframe.contentWindow?.focus()
      setTimeout(() => {
        iframe.contentWindow?.print()
        setTimeout(() => document.body.removeChild(iframe), 1000)
      }, 250)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-100 dark:bg-slate-900 w-full max-w-6xl h-[90vh] rounded-lg shadow-2xl border border-slate-300 dark:border-slate-700 flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{config.title}</h2>
            <p className="text-[11px] text-slate-500">
              {companyLabel} • สาขา: {branchLabel} • {periodLabel} • {items.length.toLocaleString()} รายการ
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDirectPrint}
              className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงาน</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ปิด (F3)
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5">
          <div className="bg-white text-slate-900 shadow-lg border border-slate-300 rounded mx-auto p-6 min-w-[960px] text-[10.5px]">
            <div className="text-center border-b-2 border-slate-700 pb-2 mb-3">
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-bold mt-0.5">{config.title}</div>
              <div className="flex justify-between text-[10px] text-slate-600 mt-1">
                <span>สาขา: {branchLabel} | {periodLabel}</span>
                <span>วันที่พิมพ์: {nowStr}</span>
              </div>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-700">
                  <th className="py-1.5 px-1.5 text-center w-8">#</th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={`py-1.5 px-1.5 ${
                        c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                      }`}
                    >
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.slice(0, 200).map((row, idx) => {
                  const gm = groupBy ? groupMeta[idx] : undefined
                  const rowBg = gm && gm.groupIndex % 2 === 1 ? "bg-rose-50/70" : "bg-white"
                  const dividerCls = gm && gm.isFirstInGroup && idx > 0 ? "border-t-2 border-slate-300" : ""
                  const subtotalMode = groupBy?.subtotalMode || "row"
                  const dRows = detailType ? getDetailRows(detailType, row) : []
                  return (
                    <React.Fragment key={idx}>
                      <tr className={`${rowBg} ${dividerCls} align-top`}>
                        <td className="py-1 px-1.5 text-center font-mono text-slate-400">{idx + 1}</td>
                        {columns.map((c) => {
                          const hideThis = Boolean(gm && !gm.isFirstInGroup && hideSet.has(c.key))
                          const isReplaceSub = Boolean(gm && groupBy?.subtotalKey === c.key && subtotalMode === "replace")
                          return (
                            <td
                              key={c.key}
                              className={`py-1 px-1.5 ${
                                c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                              } ${c.format === "mono" || c.format === "money" || c.format === "number" ? "font-mono" : ""}`}
                            >
                              {hideThis ? null : isReplaceSub ? (
                                gm?.isLastInGroup ? <strong>{fmtMoney(gm.groupSubtotal)}</strong> : null
                              ) : (
                                <>
                                  <div>{renderCellText(row[c.key], c.format)}</div>
                                  {c.subKey && Boolean(row[c.subKey]) && (
                                    <div className="text-[9.5px] text-slate-500">{String(row[c.subKey])}</div>
                                  )}
                                </>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                      {dRows.length > 0 && (
                        <tr className={`${rowBg}`}>
                          <td colSpan={columns.length + 1} className="px-4 py-1 bg-slate-50/80 text-[9.5px]">
                            {detailType === "freebies" && (
                              <div className="flex flex-wrap gap-1">
                                <span className="font-semibold text-slate-700">ของแถม ({dRows.length}):</span>
                                {dRows.map((it, i) => (
                                  <span key={i} className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">
                                    {String(it.code || "")} — {String(it.name || "")} (x{Number(it.qty) || 0}) <strong className="font-mono">{fmtMoney(it.amount)}</strong>
                                  </span>
                                ))}
                              </div>
                            )}
                            {detailType === "payments" && (
                              <div className="space-y-0.5">
                                {dRows.map((p, i) => (
                                  <div key={i} className="flex justify-between gap-2 font-mono text-slate-700">
                                    <span>{String(p.stage || "-")} • {String(p.doc_no || "-")} ({String(p.doc_date || "-")}) • {String(p.receive_type || "-")}</span>
                                    <span>เดบิต {fmtMoney(p.dr_amt)} / เครดิต {fmtMoney(p.cr_amt)}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {detailType === "gl_lines" && (
                              <div className="space-y-0.5">
                                {dRows.map((ln, i) => (
                                  <div key={i} className="flex justify-between gap-2 font-mono text-slate-700">
                                    <span>{String(ln.account_code || "-")} {String(ln.account_name || "-")} ({String(ln.prefix || "-")})</span>
                                    <span>ก่อน {fmtMoney(ln.bef_dr)}/{fmtMoney(ln.bef_cr)} • อนุมัติ {fmtMoney(ln.app_dr)}/{fmtMoney(ln.app_cr)} • หลัง {fmtMoney(ln.aft_dr)}/{fmtMoney(ln.aft_cr)} • คงเหลือ <strong>{fmtMoney(ln.balance)}</strong></span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                      {gm && gm.isLastInGroup && groupBy?.subtotalKey && subtotalMode === "row" && subtotalColIdx >= 0 && (
                        <tr className={`${rowBg} border-t border-slate-300 font-bold text-slate-800 text-[10px]`}>
                          <td colSpan={subtotalColIdx + 1} className="py-1 px-1.5 text-right">
                            {groupBy.subtotalLabel || "รวมกลุ่ม"} {gm.groupLabel} ({gm.groupCount.toLocaleString("th-TH")} รายการ):
                          </td>
                          <td className="py-1 px-1.5 text-right font-mono text-red-700">{fmtMoney(gm.groupSubtotal)}</td>
                          {columns.length - subtotalColIdx - 1 > 0 && <td colSpan={columns.length - subtotalColIdx - 1} />}
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
            {summaryCards.length > 0 && (
              <div className="mt-3 pt-2 border-t-2 border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                <span className="text-slate-500 font-semibold">*** จบรายงาน ***</span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {summaryCards.map((sc) => (
                    <span key={sc.key}>
                      <strong>{sc.label}:</strong>{" "}
                      <span className="font-mono">
                        {sc.format === "money"
                          ? `${fmtMoney(summary[sc.key])} บาท`
                          : `${(Number(summary[sc.key]) || 0).toLocaleString("th-TH")}${sc.unit ? ` ${sc.unit}` : ""}`}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {items.length > 200 && (
              <div className="mt-2 text-center text-[10px] text-slate-500">
                (แสดงตัวอย่าง 200 รายการแรก — เมื่อกด &ldquo;พิมพ์รายงาน&rdquo; จะพิมพ์ครบทั้ง {items.length.toLocaleString()} รายการ)
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
