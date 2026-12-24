"use client"

import React, { useEffect, useMemo } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import { printLandscapeArea } from "./printLandscape"
import { buildBranchSubtotalText, groupByBranch, resolveCompanyTitle } from "./printSectionHelpers"
import { localizeRpr310Cols } from "./reportConfigs"
import {
  fmtMoney,
  RedFilterState,
  RedReportColumn,
  RedReportConfig,
  RedReportOptions,
  RedReportSection,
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
  sections?: RedReportSection[]
  filter: RedFilterState
}

function getRowCellValue(row: Record<string, unknown>, col: RedReportColumn, isEn: boolean): unknown {
  if (isEn) {
    if (col.key === "status_label" && row.status_label_en) return row.status_label_en
    if (col.key === "province_name" && row.province_name_en) return row.province_name_en
    if (col.key === "branch_name" && row.branch_name_en) return row.branch_name_en
  }
  return row[col.key]
}

function formatPrintCell(raw: unknown, col: RedReportColumn, hide: boolean, isEn: boolean): string {
  if (hide || raw === null || raw === undefined || raw === "") return ""
  if (col.format === "money") return fmtMoney(raw)
  if (col.format === "blank_zero_money") return Number(raw) === 0 ? "" : fmtMoney(raw)
  if (col.format === "number") return Number(raw).toLocaleString("th-TH")
  if (col.format === "badge") return translateBadgeLabel(String(raw), isEn)
  return String(raw)
}

interface SectionRenderProps {
  config: RedReportConfig
  options: RedReportOptions
  filter: RedFilterState
  mode: string
  sectionTitle: string
  baseCols: RedReportColumn[]
  secLineCols: RedReportColumn[]
  summaryDefs: RedSummaryDef[]
  items: Record<string, unknown>[]
  summary: Record<string, unknown>
  isEn: boolean
  breakBeforeFirst: boolean
}

function PrintSectionBlock({
  config,
  options,
  filter,
  mode,
  sectionTitle,
  baseCols,
  secLineCols,
  summaryDefs,
  items,
  summary,
  isEn,
  breakBeforeFirst,
}: SectionRenderProps) {
  const hideSet = useMemo(() => new Set(config.hideInBranchPrint || []), [config.hideInBranchPrint])
  const printCols = useMemo(() => {
    const filtered = baseCols.filter((c) => !hideSet.has(c.key))
    return config.id === "rpr310" && isEn ? localizeRpr310Cols(filtered, "2") : filtered
  }, [baseCols, hideSet, config.id, isEn])

  const branchSections = useMemo(() => groupByBranch(items), [items])
  const multiCompany = useMemo(
    () => new Set(branchSections.map((b) => b.companyCode)).size > 1,
    [branchSections]
  )
  const heading = isEn && config.englishTitle ? config.englishTitle : sectionTitle
  let rowNo = 0

  const renderInlineSubtotal = (label: string, valueText: string, keyStr: string) => (
    <tr key={keyStr} className="bg-slate-100 border-t border-b border-slate-400 font-semibold">
      <td colSpan={printCols.length + 1} className="px-2 py-1 text-right font-mono text-[10px]">
        {label}: {valueText}
      </td>
    </tr>
  )

  return (
    <div className={breakBeforeFirst ? "print-page-break" : ""}>
      {branchSections.map((sec, secIdx) => {
        const branchCompName = resolveCompanyTitle(options, sec.companyCode || filter.companyCode, isEn)
        const branchHasNoOnHand =
          config.id === "rpr310" && !sec.rows.some((r) => String(r.status_code) === "1")
        const subtotals = buildBranchSubtotalText(config, mode, isEn, sec)
        const nextSec = branchSections[secIdx + 1]
        const showCompanyTotal =
          config.id === "rpr350" && multiCompany && (!nextSec || nextSec.companyCode !== sec.companyCode)

        const companyRows = showCompanyTotal ? items.filter((r) => String(r.company_code) === sec.companyCode) : []
        const cmpDr = companyRows.reduce((a, r) => a + (Number(r.dr_amt) || 0), 0)
        const cmpAdv = companyRows.reduce((a, r) => a + (Number(r.adv_amt) || 0), 0)
        const cmpCr = companyRows.reduce((a, r) => a + (Number(r.cr_amt) || 0), 0)
        const cmpVar = companyRows.reduce((a, r) => a + (Number(r.variance_amt) || 0), 0)

        return (
          <div
            key={`${mode}-${isEn ? "en" : "th"}-${sec.key}`}
            className={secIdx > 0 ? "print-page-break mt-4" : "mb-4"}
          >
            {/* Repeated Company / Branch Header per Page (SKIPB(002)) */}
            <div className="border-b-2 border-slate-900 pb-2 mb-2 flex justify-between items-start text-xs">
              <div>
                <div className="text-sm font-bold">{branchCompName}</div>
                <div className="text-xs font-semibold mt-0.5">{heading}</div>
                <div className="text-[10px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3">
                  <span>
                    {isEn ? `Branch ${sec.branchCode} — ${sec.branchNameEn || sec.branchName}` : `สาขา ${sec.branchCode} — ${sec.branchName}`}
                  </span>
                  {config.useDateRange && (filter.dateFrom || filter.dateTo) && (
                    <span>{config.dateRangeLabel || "ช่วงวันที่"}: {filter.dateFrom || "-"} ถึง {filter.dateTo || "-"}</span>
                  )}
                  {config.useAsOfDate && filter.asOfDate && (
                    <span>{config.asOfDateLabel || "ณ วันที่"}: {filter.asOfDate}</span>
                  )}
                  {config.usePlateRange && (filter.plateFrom || filter.plateTo) && (
                    <span>ช่วงป้ายแดง: {filter.plateFrom || "-"} ถึง {filter.plateTo || "-"}</span>
                  )}
                </div>
              </div>
              <div className="text-right text-[10px] font-mono shrink-0 ml-4">
                <div>{isEn ? "Print Date" : "วันที่พิมพ์"}: {new Date().toLocaleDateString("th-TH")}</div>
                <div>{isEn ? "Rows" : "จำนวนรายการ"}: {sec.rows.length.toLocaleString("th-TH")}</div>
              </div>
            </div>

            {branchHasNoOnHand && (
              <div className="px-2 py-1 border border-b-0 border-slate-400 text-[10px] italic text-slate-600 bg-slate-50">
                {isEn
                  ? "*** No Red Plate On-Hand *** (Total Red Plate On Hand: 0 Unit)"
                  : "*** ไม่มีป้ายแดงคงเหลือพร้อมใช้งาน *** (รวมป้ายแดงพร้อมใช้งาน: 0 ป้าย)"}
              </div>
            )}

            <table className="w-full text-[10px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-400">
                  <th className="border border-slate-400 px-1 py-1 text-center w-8">#</th>
                  {printCols.map((c) => (
                    <th
                      key={c.key}
                      className={`border border-slate-400 px-1 py-1 font-bold ${
                        c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left"
                      }`}
                    >
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sec.rows.map((row, rIdx) => {
                  rowNo += 1
                  const isFirst = row.is_first_in_group !== false || rIdx === 0
                  const nextRow = sec.rows[rIdx + 1]
                  const statusCode = String(row.status_code || "")
                  const nextStatusCode = nextRow ? String(nextRow.status_code || "") : ""
                  const isStatusBreak = (config.id === "rpr310" || config.id === "rpr340") && statusCode !== nextStatusCode
                  const isAdvVoucherBreak = config.id === "rpr330" && mode === "1" && Boolean(row.is_last_in_group)
                  const secLineParts = secLineCols
                    .map((sc) => {
                      const v = String(row[sc.key] ?? "").trim()
                      return v ? `${sc.header}: ${v}` : ""
                    })
                    .filter(Boolean)

                  let inlineSub: React.ReactNode = null
                  if (isStatusBreak && config.id === "rpr310") {
                    const cnt = sec.rows.filter((x) => String(x.status_code) === statusCode).length
                    const lbl = isEn
                      ? (statusCode === "1" ? "Total Red Plate On Hand" : "Total Red Plate On Used")
                      : (statusCode === "1" ? "รวมป้ายแดงพร้อมใช้งาน" : "รวมป้ายแดงกำลังใช้งาน")
                    inlineSub = renderInlineSubtotal(lbl, `${cnt.toLocaleString("th-TH")} ${isEn ? "Unit" : "ป้าย"}`, `st-${rIdx}`)
                  } else if (isStatusBreak && config.id === "rpr340") {
                    const groupRows = sec.rows.filter((x) => String(x.status_code) === statusCode)
                    const sumAmt = groupRows.reduce((a, x) => a + (Number(x.amount) || 0), 0)
                    const lbl = statusCode === "1" ? "รวมตามสถานะ — รอเบิกเงินทดรอง" : "รวมตามสถานะ — รอเคลียร์เงินทดรอง"
                    inlineSub = renderInlineSubtotal(lbl, `${groupRows.length} รายการ / ${fmtMoney(sumAmt)} บาท`, `st-${rIdx}`)
                  } else if (isAdvVoucherBreak) {
                    const grpSum = Number(row.group_net_total) || 0
                    inlineSub = renderInlineSubtotal(
                      `รวมตามใบเบิกทดรอง ADV-${String(row.doc_no || "")}`,
                      `${fmtMoney(grpSum)} บาท`,
                      `adv-${rIdx}`
                    )
                  }

                  return (
                    <React.Fragment key={rIdx}>
                      <tr className={row.is_first_in_group && rIdx > 0 ? "border-t-2 border-slate-400" : ""}>
                        <td className="border border-slate-300 px-1 py-0.5 text-center font-mono">{rowNo}</td>
                        {printCols.map((c) => {
                          const raw = getRowCellValue(row, c, isEn)
                          const hide = Boolean(c.hideOnRepeat && !isFirst)
                          return (
                            <td
                              key={c.key}
                              className={`border border-slate-300 px-1 py-0.5 ${
                                c.align === "right" ? "text-right font-mono" : c.align === "center" ? "text-center" : "text-left"
                              }`}
                            >
                              {formatPrintCell(raw, c, hide, isEn)}
                            </td>
                          )
                        })}
                      </tr>
                      {secLineParts.length > 0 && (
                        <tr className="bg-slate-50/60">
                          <td className="border border-slate-300 px-1 py-0.5" />
                          <td colSpan={printCols.length} className="border border-slate-300 px-2 py-0.5 text-[9.5px] text-slate-700">
                            {secLineParts.join("   |   ")}
                          </td>
                        </tr>
                      )}
                      {inlineSub}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>

            <div className="px-2 py-1 border border-t-0 border-slate-400 bg-slate-50 text-[10px] font-semibold flex flex-wrap justify-end gap-x-4 gap-y-0.5 font-mono">
              {subtotals.map((txt, sIdx) => <span key={sIdx}>{txt}</span>)}
            </div>

            {showCompanyTotal && (
              <div className="mt-1.5 px-2 py-1 border border-slate-500 bg-slate-100 text-[10px] font-bold flex flex-wrap justify-end gap-x-4 font-mono">
                <span>รวมบริษัท ({sec.companyCode}):</span>
                <span>เดบิต {fmtMoney(cmpDr)}</span>
                <span>เบิกทดรอง {fmtMoney(cmpAdv)}</span>
                <span>เครดิต {fmtMoney(cmpCr)}</span>
                <span>คงเหลือ {fmtMoney(cmpDr - cmpCr)}</span>
                <span>ส่วนต่าง {fmtMoney(cmpVar)} บาท</span>
              </div>
            )}
          </div>
        )
      })}

      <div className="summary-container mt-3 pt-2 border-t-2 border-slate-800 flex flex-wrap gap-5 justify-end text-xs font-bold">
        {summaryDefs.map((sdef) => {
          const val = summary[sdef.key]
          if (val === undefined || val === null) return null
          if (sdef.hideZero && Number(val) === 0) return null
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

      <div className="text-center text-[11px] font-semibold text-slate-600 mt-3 font-mono">
        {isEn ? "*** End Of Report ***" : "*** จบรายงาน ***"}
      </div>
    </div>
  )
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
  sections,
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

  const isAllMode = Boolean(sections && sections.length > 0)
  const isDualLang = config.id === "rpr310" && filter.lang === "3"
  const isSingleEn = config.id === "rpr310" && filter.lang === "2"
  const secLineCols = useMemo(
    () => (config.getSecondaryLineCols ? config.getSecondaryLineCols(filter) : []),
    [config, filter]
  )
  const basePrintCols = useMemo(
    () => (config.getPrintColumns ? config.getPrintColumns(filter) : columns),
    [config, filter, columns]
  )
  const reportHeading = isSingleEn && config.englishTitle ? config.englishTitle : config.title
  const totalCount = isAllMode
    ? (sections || []).reduce((acc, s) => acc + s.total, 0)
    : items.length

  const handlePrint = () => {
    printLandscapeArea("printable-area", reportHeading)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-6xl w-[95vw] p-0 overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
      >
        <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ตัวอย่างก่อนพิมพ์ — {reportHeading}
          </DialogTitle>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            ทั้งหมด {totalCount.toLocaleString("th-TH")} รายการ
          </span>
        </DialogHeader>

        <div className="max-h-[75vh] overflow-auto p-5 bg-slate-100 dark:bg-slate-950">
          <div
            id="printable-area"
            className="bg-white text-black p-6 shadow-sm border border-slate-200 mx-auto"
          >
            {isAllMode && sections ? (
              sections.map((sec, idx) => {
                const modeCols = config.getModeColumns ? config.getModeColumns(sec.mode, filter) : columns
                const modeSumDefs = config.getModeSummaryDefs ? config.getModeSummaryDefs(sec.mode) : summaryDefs
                return (
                  <PrintSectionBlock
                    key={sec.mode}
                    config={config}
                    options={options}
                    filter={filter}
                    mode={sec.mode}
                    sectionTitle={`${config.title} — ${sec.title}`}
                    baseCols={modeCols}
                    secLineCols={[]}
                    summaryDefs={modeSumDefs}
                    items={sec.items}
                    summary={sec.summary}
                    isEn={false}
                    breakBeforeFirst={idx > 0}
                  />
                )
              })
            ) : isDualLang ? (
              <>
                <PrintSectionBlock
                  config={config}
                  options={options}
                  filter={filter}
                  mode={filter.selectMode}
                  sectionTitle={config.title}
                  baseCols={basePrintCols}
                  secLineCols={secLineCols}
                  summaryDefs={summaryDefs}
                  items={items}
                  summary={summary}
                  isEn={false}
                  breakBeforeFirst={false}
                />
                <PrintSectionBlock
                  config={config}
                  options={options}
                  filter={filter}
                  mode={filter.selectMode}
                  sectionTitle={config.englishTitle || config.title}
                  baseCols={basePrintCols}
                  secLineCols={secLineCols}
                  summaryDefs={summaryDefs.map((s) => ({
                    ...s,
                    label: s.key === "total_records" ? "Total" : s.key === "on_hand_count" ? "On Hand" : s.key === "used_count" ? "Used" : s.label,
                    unit: "Unit",
                  }))}
                  items={items}
                  summary={summary}
                  isEn={true}
                  breakBeforeFirst={true}
                />
              </>
            ) : (
              <PrintSectionBlock
                config={config}
                options={options}
                filter={filter}
                mode={filter.selectMode}
                sectionTitle={reportHeading}
                baseCols={basePrintCols}
                secLineCols={secLineCols}
                summaryDefs={summaryDefs}
                items={items}
                summary={summary}
                isEn={isSingleEn}
                breakBeforeFirst={false}
              />
            )}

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

        <DialogFooter className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs px-3 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200"
            onClick={() => onOpenChange(false)}
          >
            ปิด (F3)
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs px-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 gap-1.5"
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
