"use client"

import React, { useEffect, useMemo } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import {
  fmtMoney,
  RedFilterState,
  RedReportColumn,
  RedReportConfig,
  RedReportOptions,
  RedSummaryDef,
  translateBadgeLabel,
} from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  config: RedReportConfig
  options: RedReportOptions
  columns: RedReportColumn[]
  summaryDefs: RedSummaryDef[]
  items: Record<string, unknown>[]
  summary: Record<string, unknown>
  filter: RedFilterState
}

/**
 * Isolated hidden iframe A4 Landscape printer using standard #printable-area (AGENTS.md #23).
 * Strictly NO window.print() fallback on the main document.
 */
function printLandscapePrintableArea(title: string): boolean {
  if (typeof window === "undefined") return false
  const element = document.getElementById("printable-area")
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
          @page { size: A4 landscape; margin: 8mm 10mm; }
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
          table { width: 100% !important; border-collapse: collapse !important; }
          th, td { page-break-inside: avoid !important; }
          .summary-container, .signature-container {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        </style>
      </head>
      <body>
        <div id="printable-area">${element.innerHTML}</div>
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
        if (document.body.contains(iframe)) document.body.removeChild(iframe)
      }, 1500)
    }
  }, 400)

  return true
}

interface BranchSection {
  key: string
  companyCode: string
  branchCode: string
  branchName: string
  rows: Record<string, unknown>[]
}

function groupByBranch(items: Record<string, unknown>[]): BranchSection[] {
  const sections: BranchSection[] = []
  let current: BranchSection | null = null
  for (const row of items) {
    const cmp = String(row.company_code || "")
    const brn = String(row.branch_code || "")
    const bnm = String(row.branch_name || brn)
    const key = `${cmp}-${brn}`
    if (!current || current.key !== key) {
      current = { key, companyCode: cmp, branchCode: brn, branchName: bnm, rows: [] }
      sections.push(current)
    }
    current.rows.push(row)
  }
  return sections
}

function buildBranchSubtotalText(
  config: RedReportConfig,
  filter: RedFilterState,
  sec: BranchSection
): string[] {
  const rows = sec.rows
  const isEn = config.id === "rpr310" && filter.lang === "2"
  if (config.id === "rpr310") {
    const onHand = rows.filter((r) => String(r.status_code) === "1").length
    const used = rows.filter((r) => String(r.status_code) === "2").length
    return isEn
      ? [
          `On Hand: ${onHand.toLocaleString("th-TH")} Unit`,
          `On Used: ${used.toLocaleString("th-TH")} Unit`,
          `Total By Branch (${sec.branchCode}): ${rows.length.toLocaleString("th-TH")} Unit`,
        ]
      : [
          `รวมพร้อมใช้งาน: ${onHand.toLocaleString("th-TH")} ป้าย`,
          `รวมกำลังใช้งาน: ${used.toLocaleString("th-TH")} ป้าย`,
          `รวมตามสาขา (${sec.branchCode}): ${rows.length.toLocaleString("th-TH")} ป้าย`,
        ]
  }
  if (config.id === "rpr320") {
    const lastRows = rows.filter((r) => Boolean(r.is_last_in_group))
    const onHand = lastRows.filter((r) => String(r.plate_status) === "ON HAND").length
    const used = lastRows.filter((r) => String(r.plate_status) === "ON USED").length
    const amt = rows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
    return [
      `คืนป้ายแล้ว: ${onHand} ป้าย`,
      `กำลังใช้งาน: ${used} ป้าย`,
      `รวมตามสาขา (${sec.branchCode}): ${rows.length} รายการ`,
      `ยอดเงินมัดจำ: ${fmtMoney(amt)} บาท`,
    ]
  }
  if (config.id === "rpr330") {
    if (filter.selectMode === "1") {
      const advSum = rows.reduce((acc, r) => acc + (Number(r.advance_amt) || 0), 0)
      return [`รวมตามสาขา (${sec.branchCode}): ${rows.length} รายการ`, `ยอดเบิกทดรองรวม: ${fmtMoney(advSum)} บาท`]
    }
    const dr = rows.reduce((acc, r) => acc + (Number(r.debit_amt) || 0), 0)
    const cr = rows.reduce((acc, r) => acc + (Number(r.credit_amt) || 0), 0)
    return [
      `รวมตามสาขา (${sec.branchCode}): เบิก ${fmtMoney(dr)} บาท`,
      `คืน ${fmtMoney(cr)} บาท`,
      `คงเหลือ ${fmtMoney(dr - cr)} บาท`,
    ]
  }
  if (config.id === "rpr340") {
    const s1 = rows.filter((r) => String(r.status_code) === "1")
    const s2 = rows.filter((r) => String(r.status_code) === "2")
    const s1Amt = s1.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
    const s2Amt = s2.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
    return [
      `รอเบิกเงินทดรอง: ${s1.length} รายการ (${fmtMoney(s1Amt)} บาท)`,
      `รอเคลียร์เงินทดรอง: ${s2.length} รายการ (${fmtMoney(s2Amt)} บาท)`,
      `รวมสาขา (${sec.branchCode}): ${fmtMoney(s1Amt + s2Amt)} บาท`,
    ]
  }
  if (config.id === "rpr350") {
    const dr = rows.reduce((acc, r) => acc + (Number(r.dr_amt) || 0), 0)
    const adv = rows.reduce((acc, r) => acc + (Number(r.adv_amt) || 0), 0)
    const cr = rows.reduce((acc, r) => acc + (Number(r.cr_amt) || 0), 0)
    return [
      `รวมตามสาขา (${sec.branchCode}): เดบิต ${fmtMoney(dr)}`,
      `เบิกทดรอง ${fmtMoney(adv)}`,
      `เครดิต ${fmtMoney(cr)}`,
      `คงเหลือ ${fmtMoney(dr - cr)} บาท`,
    ]
  }
  const amt = rows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
  return [`รวมตามสาขา (${sec.branchCode}): ${rows.length} รายการ`, `ยอดเงินรวม: ${fmtMoney(amt)} บาท`]
}

export function RedReportPrintModal({
  open,
  onOpenChange,
  config,
  options,
  columns,
  summaryDefs,
  items,
  summary,
  filter,
}: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const sections = useMemo(() => groupByBranch(items), [items])
  const isEn = config.id === "rpr310" && filter.lang === "2"
  const preserveEnglishBadge = config.id === "rpr310" && (filter.lang === "2" || filter.lang === "3")

  const companyLabel = useMemo(() => {
    if (filter.companyCode === "ALL") return "ทั้งหมด"
    const hit = options.companies.find((c) => c.code === filter.companyCode)
    return hit ? `${hit.code} — ${hit.name}` : filter.companyCode
  }, [filter.companyCode, options.companies])

  const branchLabel = useMemo(() => {
    if (filter.branchCode === "ALL") return "ทั้งหมด"
    const hit = options.branches.find(
      (b) =>
        b.code === filter.branchCode &&
        (filter.companyCode === "ALL" || !b.company_code || b.company_code === filter.companyCode)
    )
    return hit ? `${hit.code} — ${hit.name}` : filter.branchCode
  }, [filter.branchCode, filter.companyCode, options.branches])

  const bankLabel = useMemo(() => {
    if (!filter.bankCode || filter.bankCode === "ALL") return "ทั้งหมด"
    const hit = options.banks.find((b) => b.code === filter.bankCode)
    return hit ? `${hit.code} — ${hit.name}` : filter.bankCode
  }, [filter.bankCode, options.banks])

  const sortLabel = config.sortOptions?.find((o) => o.value === filter.option)?.label
  const modeLabel = config.modes?.find((m) => m.value === filter.selectMode)?.label
  const statusLabel = config.statusFilterOptions?.find((o) => o.value === filter.statusFilter)?.label
  const langLabel =
    filter.lang === "2" ? "อังกฤษ" : filter.lang === "3" ? "ไทย + อังกฤษ" : "ไทย"

  const reportHeading = isEn && config.englishTitle ? config.englishTitle : config.title

  const handlePrint = () => {
    printLandscapePrintableArea(reportHeading)
  }

  let globalRowNo = 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-6xl w-[95vw] p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl"
      >
        <DialogHeader className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900">
            ตัวอย่างก่อนพิมพ์ — {reportHeading}
          </DialogTitle>
          <span className="text-xs text-slate-500">
            ทั้งหมด {items.length.toLocaleString("th-TH")} รายการ
          </span>
        </DialogHeader>

        <div className="max-h-[75vh] overflow-auto p-5 bg-slate-100">
          <div
            id="printable-area"
            className="bg-white text-black p-6 shadow-sm border border-slate-200 mx-auto"
          >
            <div className="border-b-2 border-slate-900 pb-3 mb-3 flex justify-between items-start text-xs">
              <div>
                <div className="text-base font-bold">
                  {isEn ? "Rayong Isuzu Sales Co.,Ltd." : "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                </div>
                <div className="text-sm font-semibold mt-0.5">{reportHeading}</div>
                <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {config.useCompany !== false && <span>บริษัท: {companyLabel}</span>}
                  {config.useBranch !== false && <span>สาขา: {branchLabel}</span>}
                  {config.useDateRange && (filter.dateFrom || filter.dateTo) && (
                    <span>
                      {config.dateRangeLabel || "ช่วงวันที่"}: {filter.dateFrom || "-"} ถึง {filter.dateTo || "-"}
                    </span>
                  )}
                  {config.useAsOfDate && filter.asOfDate && (
                    <span>
                      {config.asOfDateLabel || "ณ วันที่"}: {filter.asOfDate}
                    </span>
                  )}
                  {config.usePlateRange && (filter.plateFrom || filter.plateTo) && (
                    <span>
                      ช่วงเลขป้ายแดง: {filter.plateFrom || "-"} ถึง {filter.plateTo || "-"}
                    </span>
                  )}
                  {config.useSortOption && sortLabel && (
                    <span>
                      {config.sortOptionLabel || "เรียงตาม"}:{" "}
                      {filter.showAddress === "Y" ? "1 — เลขที่ป้ายแดง (แสดงที่อยู่)" : sortLabel}
                    </span>
                  )}
                  {config.useShowAddress && (
                    <span>
                      {config.showAddressLabel || "แสดงที่อยู่"}: {filter.showAddress === "Y" ? "แสดง" : "ไม่แสดง"}
                    </span>
                  )}
                  {config.useLang && <span>ภาษา: {langLabel}</span>}
                  {config.modes && modeLabel && (
                    <span>
                      {config.modeLabel || "รูปแบบรายงาน"}: {modeLabel}
                    </span>
                  )}
                  {config.useStatusFilter && statusLabel && (
                    <span>
                      {config.statusFilterLabel || "สถานะ"}: {statusLabel}
                    </span>
                  )}
                  {config.useBankFilter && <span>ธนาคาร: {bankLabel}</span>}
                  {filter.search.trim() && <span>คำค้นหา: {filter.search.trim()}</span>}
                </div>
              </div>
              <div className="text-right text-[11px] font-mono shrink-0 ml-4">
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
                <div>จำนวนรายการ: {items.length.toLocaleString("th-TH")}</div>
              </div>
            </div>

            {sections.map((sec) => {
              const branchHasNoOnHand =
                config.id === "rpr310" && !sec.rows.some((r) => String(r.status_code) === "1")
              const subtotals = buildBranchSubtotalText(config, filter, sec)

              return (
                <div key={sec.key} className="mb-4 last:mb-0">
                  <div className="px-2 py-1 bg-slate-100 border border-b-0 border-slate-400 text-[11px] font-bold flex justify-between">
                    <span>
                      บริษัท {sec.companyCode} · สาขา {sec.branchCode} — {sec.branchName}
                    </span>
                    <span className="font-mono">{sec.rows.length.toLocaleString("th-TH")} รายการ</span>
                  </div>

                  {branchHasNoOnHand && (
                    <div className="px-2 py-1 border border-b-0 border-slate-400 text-[11px] italic text-slate-600 bg-slate-50">
                      {isEn
                        ? "*** No Red Plate On-Hand *** (Total Red Plate On Hand: 0 Unit)"
                        : "*** ไม่มีป้ายแดงคงเหลือพร้อมใช้งาน *** (รวมป้ายแดงพร้อมใช้งาน: 0 ป้าย)"}
                    </div>
                  )}

                  <table className="w-full text-[11px] border-collapse border border-slate-400">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-400">
                        <th className="border border-slate-400 px-1.5 py-1 text-center w-9">#</th>
                        {columns.map((c) => (
                          <th
                            key={c.key}
                            className={`border border-slate-400 px-1.5 py-1 font-bold ${
                              c.align === "right"
                                ? "text-right"
                                : c.align === "center"
                                ? "text-center"
                                : "text-left"
                            }`}
                          >
                            {c.header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sec.rows.map((row, rIdx) => {
                        globalRowNo += 1
                        const isFirst = row.is_first_in_group !== false || rIdx === 0
                        return (
                          <tr
                            key={rIdx}
                            className={row.is_first_in_group && rIdx > 0 ? "border-t-2 border-slate-400" : ""}
                          >
                            <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                              {globalRowNo}
                            </td>
                            {columns.map((c) => {
                              const raw = row[c.key]
                              const hide = Boolean(c.hideOnRepeat && !isFirst)
                              let textVal = ""
                              if (!hide && raw !== null && raw !== undefined && raw !== "") {
                                if (c.format === "money") textVal = fmtMoney(raw)
                                else if (c.format === "blank_zero_money")
                                  textVal = Number(raw) === 0 ? "" : fmtMoney(raw)
                                else if (c.format === "number")
                                  textVal = Number(raw).toLocaleString("th-TH")
                                else if (c.format === "badge")
                                  textVal = translateBadgeLabel(String(raw), preserveEnglishBadge)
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

                  <div className="px-2 py-1 border border-t-0 border-slate-400 bg-slate-50 text-[11px] font-semibold flex flex-wrap justify-end gap-x-5 gap-y-0.5 font-mono">
                    {subtotals.map((txt, sIdx) => (
                      <span key={sIdx}>{txt}</span>
                    ))}
                  </div>
                </div>
              )
            })}

            <div className="summary-container mt-4 pt-3 border-t-2 border-slate-800 flex flex-wrap gap-6 justify-end text-xs font-bold">
              {summaryDefs.map((sdef) => {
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

            <div className="signature-container mt-8 grid grid-cols-3 gap-8 text-center text-[11px] text-slate-700">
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onOpenChange(false)}
          >
            ปิด (F3)
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
            onClick={handlePrint}
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงาน
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
