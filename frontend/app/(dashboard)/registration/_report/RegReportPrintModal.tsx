"use client"

import React, { useEffect, useMemo } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import { printRegReport } from "./printRegReport"
import {
  buildBranchFooterParts,
  buildCompanyFooterParts,
  groupRowsByBranch,
  resolveCompanyTitle,
} from "./printSectionHelpers"
import {
  fmtMoney,
  RegFilterState,
  RegReportColumn,
  RegReportConfig,
  RegReportOptions,
  RegReportSection,
  RegSummaryDef,
} from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  config: RegReportConfig
  options: RegReportOptions
  columns: RegReportColumn[]
  summaryDefs: RegSummaryDef[]
  items: Record<string, unknown>[]
  summary: Record<string, unknown>
  sections?: RegReportSection[]
  filter: RegFilterState
}

function fmtPrintCell(col: RegReportColumn, raw: unknown, hide: boolean): string {
  if (hide || raw === null || raw === undefined || raw === "") return ""
  if (col.format === "money" || col.format === "group_end_money") return fmtMoney(raw)
  if (col.format === "blank_zero_money") return Number(raw) === 0 ? "" : fmtMoney(raw)
  if (col.format === "number") return Number(raw).toLocaleString("th-TH")
  return String(raw)
}

interface BlockProps {
  config: RegReportConfig
  options: RegReportOptions
  filter: RegFilterState
  mode: string
  sectionTitle: string
  allCols: RegReportColumn[]
  summaryDefs: RegSummaryDef[]
  items: Record<string, unknown>[]
  summary: Record<string, unknown>
  breakBeforeFirst: boolean
}

function PrintSectionBlock({
  config,
  options,
  filter,
  mode,
  sectionTitle,
  allCols,
  summaryDefs,
  items,
  summary,
  breakBeforeFirst,
}: BlockProps) {
  const mainCols = useMemo(() => allCols.filter((c) => !c.printSecondLine), [allCols])
  const secLineCols = useMemo(() => allCols.filter((c) => c.printSecondLine), [allCols])
  const subKeys = useMemo(() => new Set(config.getGroupSubtotalCols?.(mode) || []), [config, mode])
  const branchSections = useMemo(() => groupRowsByBranch(config.id, items), [config.id, items])
  const showCmpTotal =
    (config.id === "rgr310" && mode === "2") || config.id === "rgr330" || config.id === "rgr340"
  let rowNo = 0

  return (
    <div className={breakBeforeFirst ? "print-page-break" : ""}>
      {branchSections.map((sec, secIdx) => {
        const compTitle = resolveCompanyTitle(options, sec.companyCode || filter.companyCode, config.companyLockedNote)
        const brnFooter = buildBranchFooterParts(config, mode, sec)
        const nextSec = branchSections[secIdx + 1]
        const isCompanyEnd = showCmpTotal && (!nextSec || nextSec.companyCode !== sec.companyCode)
        const cmpFooter = isCompanyEnd ? buildCompanyFooterParts(config, mode, sec.companyCode, items) : []

        return (
          <div key={`${mode}-${sec.key}-${secIdx}`} className={secIdx > 0 ? "print-page-break mt-4" : "mb-4"}>
            <div className="border-b-2 border-slate-900 pb-2 mb-2 flex justify-between items-start text-xs">
              <div>
                <div className="text-sm font-bold">{compTitle}</div>
                <div className="text-xs font-semibold mt-0.5">{sectionTitle}</div>
                <div className="text-[10px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3">
                  {config.id !== "rgr110" && (
                    <span>สาขา: {sec.branchCode} — {sec.branchName}</span>
                  )}
                  {config.useDateRange && (filter.dateFrom || filter.dateTo) && (
                    <span>{config.dateRangeLabel || "ช่วงวันที่"}: {filter.dateFrom || "-"} ถึง {filter.dateTo || "-"}</span>
                  )}
                  {config.useAsOfDate && filter.asOfDate && (
                    <span>{config.asOfDateLabel || "ณ วันที่"}: {filter.asOfDate}</span>
                  )}
                  {config.useRegType && filter.regType !== "ALL" && (
                    <span>ประเภทค่าทะเบียน: {filter.regType === "1" ? "บริษัทจ่าย" : "ลูกค้าจ่าย"}</span>
                  )}
                </div>
              </div>
              <div className="text-right text-[10px] font-mono shrink-0 ml-4">
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
                <div>จำนวนรายการ: {sec.rows.length.toLocaleString("th-TH")}</div>
              </div>
            </div>

            <table className="w-full text-[10px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400">
                  <th className="border border-slate-400 px-1 py-1 text-center w-8">#</th>
                  {mainCols.map((c) => (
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
                  const isLast = row.is_last_in_group === true
                  const grpSub = row.group_subtotals as Record<string, unknown> | null | undefined
                  const showGrpSub =
                    isLast && grpSub && subKeys.size > 0 && !(config.id === "rgr340" && mode === "3")
                  const nextRow = sec.rows[rIdx + 1]
                  const isRgr320StatusBreak =
                    config.id === "rgr320" &&
                    (!nextRow || String(nextRow.status_code || "") !== String(row.status_code || ""))
                  const secLineParts = secLineCols
                    .map((sc) => {
                      const v = String(row[sc.key] ?? "").trim()
                      return v ? `${sc.header}: ${v}` : ""
                    })
                    .filter(Boolean)

                  return (
                    <React.Fragment key={rIdx}>
                      <tr className={row.is_first_in_group && rIdx > 0 ? "border-t-2 border-slate-400" : ""}>
                        <td className="border border-slate-300 px-1 py-0.5 text-center font-mono">{rowNo}</td>
                        {mainCols.map((c) => {
                          const hide = Boolean(c.hideOnRepeat && (c.repeatScope === "branch" ? rIdx > 0 : !isFirst))
                          return (
                            <td
                              key={c.key}
                              className={`border border-slate-300 px-1 py-0.5 ${
                                c.align === "right" ? "text-right font-mono" : c.align === "center" ? "text-center" : "text-left"
                              }`}
                            >
                              {fmtPrintCell(c, row[c.key], hide)}
                            </td>
                          )
                        })}
                      </tr>
                      {secLineParts.length > 0 && (
                        <tr className="bg-slate-50/70">
                          <td className="border border-slate-300 px-1 py-0.5" />
                          <td colSpan={mainCols.length} className="border border-slate-300 px-2 py-0.5 text-[9.5px] text-slate-700">
                            {secLineParts.join("   |   ")}
                          </td>
                        </tr>
                      )}
                      {showGrpSub && (() => {
                        const firstSubIdx = mainCols.findIndex((c) => subKeys.has(c.key))
                        const leadSpan = firstSubIdx > 0 ? firstSubIdx : 1
                        return (
                          <tr className="bg-slate-50 font-bold text-[9.5px]">
                            <td className="border border-slate-300 px-1 py-0.5" />
                            <td colSpan={leadSpan} className="border border-slate-300 px-2 py-0.5 text-right text-slate-700">
                              {String(grpSub.label || "รวมยอดกลุ่ม")}
                              {grpSub.units !== undefined ? ` (${Number(grpSub.units).toLocaleString("th-TH")} รายการ)` : ""}:
                            </td>
                            {mainCols.slice(leadSpan).map((c) => (
                              <td key={c.key} className="border border-slate-300 px-1 py-0.5 text-right font-mono text-slate-900">
                                {subKeys.has(c.key) && grpSub[c.key] !== undefined ? fmtMoney(grpSub[c.key]) : ""}
                              </td>
                            ))}
                          </tr>
                        )
                      })()}
                      {isRgr320StatusBreak && (() => {
                        const stCode = String(row.status_code || "")
                        const stRows = sec.rows.filter((x) => String(x.status_code || "") === stCode)
                        const sReg = stRows.reduce((a, x) => a + (Number(x.reg_amt) || 0), 0)
                        const sOth = stRows.reduce((a, x) => a + (Number(x.other_amt) || 0), 0)
                        const sTot = stRows.reduce((a, x) => a + (Number(x.total_amt) || 0), 0)
                        const sCo = stRows.reduce((a, x) => a + (Number(x.co_amt) || 0), 0)
                        const lbl = stCode === "1" ? "รวมตามสถานะ — รอเบิกเงินทดรอง" : "รวมตามสถานะ — รอเคลียร์เงินทดรอง"
                        return (
                          <tr className="bg-slate-100 font-bold text-[9.5px] border-t border-b border-slate-400">
                            <td colSpan={mainCols.length - 3} className="border border-slate-400 px-2 py-0.5 text-right">
                              {lbl} ({stRows.length.toLocaleString("th-TH")} รายการ):
                            </td>
                            <td className="border border-slate-400 px-1 py-0.5 text-right font-mono">{fmtMoney(sReg)}</td>
                            <td className="border border-slate-400 px-1 py-0.5 text-right font-mono">{fmtMoney(sOth)}</td>
                            <td className="border border-slate-400 px-1 py-0.5 text-right font-mono">{fmtMoney(sTot)}</td>
                            <td className="border border-slate-400 px-1 py-0.5 text-right font-mono">{fmtMoney(sCo)}</td>
                          </tr>
                        )
                      })()}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>

            {brnFooter.length > 0 && (
              <div className="px-2 py-1 border border-t-0 border-slate-400 bg-slate-50 text-[10px] font-semibold flex flex-wrap justify-end gap-x-4 gap-y-0.5 font-mono">
                {brnFooter.map((t, i2) => <span key={i2}>{t}</span>)}
              </div>
            )}
            {cmpFooter.length > 0 && (
              <div className="px-2 py-1 border border-t-0 border-slate-500 bg-slate-100 text-[10px] font-bold flex flex-wrap justify-end gap-x-4 gap-y-0.5 font-mono">
                {cmpFooter.map((t, i2) => <span key={i2}>{t}</span>)}
              </div>
            )}
          </div>
        )
      })}
      <div className="summary-container mt-2 pt-2 border-t border-slate-300 flex flex-wrap gap-5 justify-end text-[11px] font-semibold">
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
      <div className="mt-2 text-[10px] font-semibold text-slate-600">*** จบรายงาน ***</div>
    </div>
  )
}

export function RegReportPrintModal({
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
  const printId = `reg-print-modal-${config.id}`
  const isAllMode = Boolean(sections && sections.length > 0)
  const orientation = isAllMode
    ? "landscape"
    : config.getOrientation?.(filter.selectMode) || config.orientation || "landscape"

  const handlePrint = () => {
    printRegReport(printId, config.title, orientation)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      } else if (e.key === "F8") {
        e.preventDefault()
        printRegReport(printId, config.title, orientation)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange, printId, config.title, orientation])

  const totalCount = isAllMode
    ? (sections || []).reduce((a, s) => a + s.items.length, 0)
    : items.length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-6xl w-[95vw] p-0 overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
      >
        <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ตัวอย่างก่อนพิมพ์ — {config.title} ({orientation === "landscape" ? "แนวนอน A4" : "แนวตั้ง A4"})
          </DialogTitle>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            ทั้งหมด {totalCount.toLocaleString("th-TH")} รายการ
          </span>
        </DialogHeader>

        <div className="max-h-[75vh] overflow-auto p-5 bg-slate-100 dark:bg-slate-950">
          <div id={printId} className="bg-white text-black p-5 shadow-sm border border-slate-200 mx-auto">
            {isAllMode ? (
              (sections || []).map((sec, idx) => (
                <PrintSectionBlock
                  key={sec.mode}
                  config={config}
                  options={options}
                  filter={filter}
                  mode={sec.mode}
                  sectionTitle={`${config.title} — ${sec.title}`}
                  allCols={config.getModeColumns ? config.getModeColumns(sec.mode) : config.getColumns(sec.mode)}
                  summaryDefs={config.getSummaryDefs ? config.getSummaryDefs(sec.mode) : config.summaryDefs}
                  items={sec.items}
                  summary={sec.summary}
                  breakBeforeFirst={idx > 0}
                />
              ))
            ) : (
              <PrintSectionBlock
                config={config}
                options={options}
                filter={filter}
                mode={filter.selectMode}
                sectionTitle={config.title}
                allCols={columns}
                summaryDefs={summaryDefs}
                items={items}
                summary={summary}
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

        <DialogFooter className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs border-slate-300 dark:border-slate-600"
            onClick={() => onOpenChange(false)}
          >
            ปิด (F3)
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
            onClick={handlePrint}
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงาน (F8)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
