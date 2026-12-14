"use client"

import React, { useMemo } from "react"
import { Printer } from "lucide-react"
import { CustomerReportItem, CustomerReportMode } from "./types"

interface CustomerReportPrintModalProps {
  open: boolean
  mode: CustomerReportMode
  reportTitle: string
  companyLabel: string
  branchLabel: string
  statusLabel: string
  rangeLabel: string
  items: CustomerReportItem[]
  onClose: () => void
}

function fmtMoney(v: number): string {
  return v.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function buildRowsHtml(rows: CustomerReportItem[]): string {
  if (rows.length === 0) {
    return `<tr><td colspan="11" style="text-align:center;padding:12px;color:#64748b;">ไม่พบข้อมูลตามเงื่อนไขที่กำหนด</td></tr>`
  }
  return rows
    .map((r) => {
      const addrLine2Parts = [
        r.address_2,
        r.zip_code ? `รหัสไปรษณีย์ ${r.zip_code}` : "",
        r.phone ? `โทร. ${r.phone}` : "",
      ].filter(Boolean)
      const card1 = r.id_card_1_no
        ? `${escapeHtml(r.id_card_1_name || "บัตรประชาชน")} : <span class="mono">${escapeHtml(r.id_card_1_no)}</span>`
        : "-"
      const card2 = r.id_card_2_no
        ? `${escapeHtml(r.id_card_2_name || "บัตรผู้เสียภาษี")} : <span class="mono">${escapeHtml(r.id_card_2_no)}</span>`
        : ""
      return `
        <tr class="row-top">
          <td class="mono bold">${escapeHtml(r.customer_code)}</td>
          <td>${escapeHtml(r.customer_name || "-")}</td>
          <td class="center">${escapeHtml(r.sex_label)}</td>
          <td class="center">${escapeHtml(r.marital_label)}</td>
          <td class="center mono">${escapeHtml(r.birth_date || "-")}</td>
          <td>${escapeHtml(r.address_1 || "-")}</td>
          <td class="right mono">${fmtMoney(r.salary)}</td>
          <td class="right mono">${fmtMoney(r.other_income)}</td>
          <td class="right mono">${fmtMoney(r.expense)}</td>
          <td class="right mono">${escapeHtml(r.couple_work === "Y" ? "ทำงาน " : "")}${fmtMoney(r.couple_income)}</td>
          <td>${card1}</td>
        </tr>
        <tr class="row-sub">
          <td></td>
          <td colspan="4" class="muted">${r.branch_code ? `สาขา ${escapeHtml(r.branch_code)} ${escapeHtml(r.branch_name)}` : ""}</td>
          <td colspan="5" class="muted">${escapeHtml(addrLine2Parts.join("  ")) || "&nbsp;"}</td>
          <td class="muted">${card2 || "&nbsp;"}</td>
        </tr>
      `
    })
    .join("")
}

export function CustomerReportPrintModal({
  open,
  mode,
  reportTitle,
  companyLabel,
  branchLabel,
  statusLabel,
  rangeLabel,
  items,
  onClose,
}: CustomerReportPrintModalProps) {
  const isStatusReport = mode === "CRR130C"
  const isGuarantor = mode === "CRR120C"

  const grouped = useMemo(() => {
    if (!isStatusReport) {
      return [{ key: "ALL", title: "", rows: items }]
    }
    const map = new Map<string, { key: string; title: string; rows: CustomerReportItem[] }>()
    for (const item of items) {
      const k = item.status_type_code || "__EMPTY__"
      if (!map.has(k)) {
        const label = item.status_type_code
          ? `${item.status_type_code} — ${item.status_type_name}`
          : "ไม่ระบุสถานะ"
        map.set(k, { key: k, title: label, rows: [] })
      }
      map.get(k)!.rows.push(item)
    }
    return Array.from(map.values())
  }, [isStatusReport, items])

  if (!open) return null

  const nowStr = new Date().toLocaleString("th-TH", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

  const handleDirectPrint = () => {
    const sectionsHtml = grouped
      .map((g, idx) => {
        const groupHeader = g.title
          ? `<div class="group-banner">ประเภทสถานะลูกค้า: ${escapeHtml(g.title)} (จำนวน ${g.rows.length.toLocaleString()} รายการ)</div>`
          : ""
        const pageBreak = idx > 0 ? "page-break-before: always;" : ""
        return `
          <div style="${pageBreak}">
            ${groupHeader}
            <table>
              <thead>
                <tr>
                  <th style="width:74px;">${isGuarantor ? "รหัสผู้ค้ำ" : "รหัสลูกค้า"}</th>
                  <th style="width:155px;">${isGuarantor ? "ชื่อ-นามสกุลผู้ค้ำประกัน" : "ชื่อ-นามสกุลลูกค้า"}</th>
                  <th style="width:36px;">เพศ</th>
                  <th style="width:46px;">สถานภาพ</th>
                  <th style="width:72px;">วันเกิด</th>
                  <th>ที่อยู่ 1–2 / โทรศัพท์</th>
                  <th style="width:74px;" class="right">เงินเดือน</th>
                  <th style="width:70px;" class="right">รายได้อื่น</th>
                  <th style="width:70px;" class="right">ค่าใช้จ่าย</th>
                  <th style="width:82px;" class="right">รายได้คู่สมรส</th>
                  <th style="width:155px;">บัตรประจำตัว / เลขที่บัตร</th>
                </tr>
              </thead>
              <tbody>${buildRowsHtml(g.rows)}</tbody>
            </table>
          </div>
        `
      })
      .join("")

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(reportTitle)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun", "TH Sarabun New", "Tahoma", sans-serif; font-size: 10px; color: #0f172a; margin: 0; }
  .header { text-align: center; margin-bottom: 8px; border-bottom: 1.5px solid #334155; padding-bottom: 6px; }
  .header h1 { font-size: 14px; margin: 0 0 2px 0; }
  .header h2 { font-size: 12px; margin: 0 0 4px 0; font-weight: 700; }
  .meta { display: flex; justify-content: space-between; font-size: 9.5px; color: #334155; }
  .group-banner { margin: 8px 0 4px 0; padding: 4px 8px; background: #f1f5f9; border-left: 3px solid #1e293b; font-weight: 700; font-size: 10.5px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { background: #f8fafc; border-top: 1px solid #334155; border-bottom: 1px solid #334155; padding: 4px 4px; text-align: left; font-weight: 700; font-size: 9.5px; }
  td { padding: 3px 4px; vertical-align: top; word-break: break-word; }
  tr.row-top td { border-top: 0.5px solid #cbd5e1; padding-bottom: 1px; }
  tr.row-sub td { padding-top: 1px; padding-bottom: 4px; font-size: 9px; color: #475569; }
  .right { text-align: right; }
  .center { text-align: center; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .bold { font-weight: 700; }
  .muted { color: #475569; }
  .footer { margin-top: 10px; border-top: 1px solid #334155; padding-top: 5px; display: flex; justify-content: space-between; font-weight: 700; font-size: 10px; }
</style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(companyLabel)}</h1>
    <h2>${escapeHtml(reportTitle)}</h2>
    <div class="meta">
      <span>สาขา: ${escapeHtml(branchLabel)}${isStatusReport ? ` | ประเภทสถานะ: ${escapeHtml(statusLabel)}` : ""} | ช่วงรหัส: ${escapeHtml(rangeLabel)}</span>
      <span>วันที่พิมพ์: ${escapeHtml(nowStr)}</span>
    </div>
  </div>
  ${sectionsHtml}
  <div class="footer">
    <span>*** จบรายงาน ***</span>
    <span>รวมทั้งหมด ${items.length.toLocaleString()} รายการ</span>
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
        {/* Toolbar — strictly 2 primary actions per AGENTS.md (no duplicate X button) */}
        <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{reportTitle}</h2>
            <p className="text-[11px] text-slate-500">
              {companyLabel} • สาขา: {branchLabel} • ช่วงรหัส: {rangeLabel} • ทั้งหมด {items.length.toLocaleString()} รายการ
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

        {/* Paper Sheet Preview */}
        <div className="flex-1 overflow-auto p-5">
          <div className="bg-white text-slate-900 shadow-lg border border-slate-300 rounded mx-auto p-6 min-w-[960px] text-[11px]">
            <div className="text-center border-b-2 border-slate-700 pb-2.5 mb-3">
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-bold mt-0.5">{reportTitle}</div>
              <div className="flex items-center justify-between text-[10px] text-slate-600 mt-1">
                <span>
                  สาขา: {branchLabel}
                  {isStatusReport ? ` | ประเภทสถานะ: ${statusLabel}` : ""} | ช่วงรหัส: {rangeLabel}
                </span>
                <span>วันที่พิมพ์: {nowStr}</span>
              </div>
            </div>

            {grouped.map((group) => (
              <div key={group.key} className="mb-4">
                {group.title && (
                  <div className="px-2.5 py-1 mb-1.5 bg-slate-100 border-l-4 border-slate-700 font-bold text-[11px]">
                    ประเภทสถานะลูกค้า: {group.title} ({group.rows.length.toLocaleString()} รายการ)
                  </div>
                )}
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-700 text-slate-800">
                      <th className="py-1.5 px-1.5 text-left w-20">{isGuarantor ? "รหัสผู้ค้ำ" : "รหัสลูกค้า"}</th>
                      <th className="py-1.5 px-1.5 text-left w-40">{isGuarantor ? "ชื่อ-นามสกุลผู้ค้ำประกัน" : "ชื่อ-นามสกุลลูกค้า"}</th>
                      <th className="py-1.5 px-1 text-center w-10">เพศ</th>
                      <th className="py-1.5 px-1 text-center w-12">สถานภาพ</th>
                      <th className="py-1.5 px-1 text-center w-20">วันเกิด</th>
                      <th className="py-1.5 px-1.5 text-left">ที่อยู่ 1–2 / โทรศัพท์</th>
                      <th className="py-1.5 px-1.5 text-right w-20">เงินเดือน</th>
                      <th className="py-1.5 px-1.5 text-right w-20">รายได้อื่น</th>
                      <th className="py-1.5 px-1.5 text-right w-20">ค่าใช้จ่าย</th>
                      <th className="py-1.5 px-1.5 text-right w-24">รายได้คู่สมรส</th>
                      <th className="py-1.5 px-1.5 text-left w-40">บัตรประจำตัว / เลขที่บัตร</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.rows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-6 text-center text-slate-400">
                          ไม่พบข้อมูลตามเงื่อนไขที่กำหนด
                        </td>
                      </tr>
                    ) : (
                      group.rows.map((r) => (
                        <React.Fragment key={`${r.company_code}-${r.branch_code}-${r.customer_code}`}>
                          <tr className="border-t border-slate-200 align-top">
                            <td className="pt-1.5 pb-0.5 px-1.5 font-mono font-bold text-slate-900">{r.customer_code}</td>
                            <td className="pt-1.5 pb-0.5 px-1.5 font-medium">{r.customer_name || "-"}</td>
                            <td className="pt-1.5 pb-0.5 px-1 text-center">{r.sex_label}</td>
                            <td className="pt-1.5 pb-0.5 px-1 text-center">{r.marital_label}</td>
                            <td className="pt-1.5 pb-0.5 px-1 text-center font-mono">{r.birth_date || "-"}</td>
                            <td className="pt-1.5 pb-0.5 px-1.5">{r.address_1 || "-"}</td>
                            <td className="pt-1.5 pb-0.5 px-1.5 text-right font-mono">{fmtMoney(r.salary)}</td>
                            <td className="pt-1.5 pb-0.5 px-1.5 text-right font-mono">{fmtMoney(r.other_income)}</td>
                            <td className="pt-1.5 pb-0.5 px-1.5 text-right font-mono">{fmtMoney(r.expense)}</td>
                            <td className="pt-1.5 pb-0.5 px-1.5 text-right font-mono">
                              {r.couple_work === "Y" ? "ทำงาน " : ""}
                              {fmtMoney(r.couple_income)}
                            </td>
                            <td className="pt-1.5 pb-0.5 px-1.5">
                              {r.id_card_1_no ? (
                                <span>
                                  {r.id_card_1_name || "บัตรประชาชน"}:{" "}
                                  <span className="font-mono">{r.id_card_1_no}</span>
                                </span>
                              ) : (
                                "-"
                              )}
                            </td>
                          </tr>
                          <tr className="text-[9.5px] text-slate-500 align-top">
                            <td className="pb-1.5 px-1.5" />
                            <td colSpan={4} className="pb-1.5 px-1.5">
                              {r.branch_code ? `สาขา ${r.branch_code} ${r.branch_name}` : ""}
                            </td>
                            <td colSpan={5} className="pb-1.5 px-1.5">
                              {[
                                r.address_2,
                                r.zip_code ? `รหัสไปรษณีย์ ${r.zip_code}` : "",
                                r.phone ? `โทร. ${r.phone}` : "",
                              ]
                                .filter(Boolean)
                                .join("  ")}
                            </td>
                            <td className="pb-1.5 px-1.5">
                              {r.id_card_2_no ? (
                                <span>
                                  {r.id_card_2_name || "บัตรผู้เสียภาษี"}:{" "}
                                  <span className="font-mono">{r.id_card_2_no}</span>
                                </span>
                              ) : (
                                ""
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ))}

            <div className="mt-4 pt-2 border-t border-slate-700 flex items-center justify-between font-bold text-[11px]">
              <span>*** จบรายงาน ***</span>
              <span>รวมทั้งหมด {items.length.toLocaleString()} รายการ</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
