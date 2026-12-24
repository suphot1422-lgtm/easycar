"use client"

import React, { useEffect, useMemo } from "react"
import { Printer } from "lucide-react"
import { fmtMoney } from "./service-utils"

export interface ProcessGlLine {
  doc_code: string
  doc_no: string
  doc_date: string
  branch_code: string
  batch_no?: number
  seq: number
  prefix: string
  prefix_display?: string
  account_code: string
  account_name: string
  account_name_th?: string
  account_name_en?: string
  dr_amt: number
  cr_amt: number
  narration: string
  ref_code: string
  ref_no?: string
  cheque_no?: string
}

export interface ProcessArEntry {
  section: string
  section_key?: string
  branch_code: string
  doc_no: string
  doc_date: string
  mirai_cust: string
  obss_cust: string
  cust_name: string
  ref_inv: string
  before_vat: number
  vat_amt: number
  total_amt: number
  already_posted?: boolean
  is_unmapped?: boolean
}

export interface ProcessApEntry {
  section: string
  branch_code: string
  mirai_vendor: string
  obss_vendor: string
  gl_vendor?: string
  vendor_name: string
  doc_no: string
  inv_date: string
  ref_no: string
  rec_date: string
  before_vat: number
  vat_amt: number
  total_amt: number
  is_unmapped?: boolean
  is_locked?: boolean
}

interface Props {
  open: boolean
  title: string
  companyLabel: string
  orgName?: string
  docCode?: string
  docCodeName?: string
  periodFrom?: string
  periodTo?: string
  periodLabel: string
  modeLabel: string
  reportType?: string
  glVouchers: ProcessGlLine[]
  arEntries?: ProcessArEntry[]
  apEntries?: ProcessApEntry[]
  onClose: () => void
}

function escapeHtml(t: string): string {
  return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function pickAcctDesc(g: ProcessGlLine, reportType: string): string {
  const th = g.account_name_th || g.account_name || ""
  const en = g.account_name_en || g.account_name || ""
  if (reportType === "2") return en || th || "-"
  if (reportType === "3") {
    if (th && en && th !== en) return `${th} / ${en}`
    return th || en || "-"
  }
  return th || en || "-"
}

function statusBadgeText(modeLabel: string): string {
  if (!modeLabel) return "*บันทึกใหม่*"
  return `*${modeLabel}*`
}

interface VoucherGroup {
  key: string
  docNo: string
  docDate: string
  branchCode: string
  lines: ProcessGlLine[]
  subDr: number
  subCr: number
}

function groupGlVouchers(rows: ProcessGlLine[]): VoucherGroup[] {
  const groups: VoucherGroup[] = []
  let current: VoucherGroup | null = null
  for (const r of rows) {
    const k = `${r.branch_code}|${r.doc_code}|${r.doc_no}|${r.narration}`
    if (!current || current.key !== k) {
      current = {
        key: k,
        docNo: r.doc_no,
        docDate: r.doc_date,
        branchCode: r.branch_code,
        lines: [],
        subDr: 0,
        subCr: 0,
      }
      groups.push(current)
    }
    current.lines.push(r)
    current.subDr = Number((current.subDr + (r.dr_amt || 0)).toFixed(2))
    current.subCr = Number((current.subCr + (r.cr_amt || 0)).toFixed(2))
  }
  return groups
}

interface ArDateGroup {
  date: string
  rows: ProcessArEntry[]
  subBef: number
  subVat: number
  subTot: number
}

function groupArByDate(rows: ProcessArEntry[]): ArDateGroup[] {
  const map = new Map<string, ArDateGroup>()
  for (const r of rows) {
    const dt = r.doc_date || "-"
    let g = map.get(dt)
    if (!g) {
      g = { date: dt, rows: [], subBef: 0, subVat: 0, subTot: 0 }
      map.set(dt, g)
    }
    g.rows.push(r)
    g.subBef = Number((g.subBef + (r.before_vat || 0)).toFixed(2))
    g.subVat = Number((g.subVat + (r.vat_amt || 0)).toFixed(2))
    g.subTot = Number((g.subTot + (r.total_amt || 0)).toFixed(2))
  }
  return Array.from(map.values())
}


export function ServiceProcessPrintModal({
  open, title, companyLabel, orgName, docCode, docCodeName,
  periodFrom, periodTo, periodLabel, modeLabel, reportType = "1",
  glVouchers, arEntries = [], apEntries = [], onClose,
}: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F3") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  const glGroups = useMemo(() => groupGlVouchers(glVouchers), [glVouchers])
  const arParts = useMemo(() => arEntries.filter((x) => (x.section_key || (x.section === "อะไหล่" ? "parts" : "service")) === "parts"), [arEntries])
  const arServices = useMemo(() => arEntries.filter((x) => (x.section_key || (x.section === "อะไหล่" ? "parts" : "service")) === "service"), [arEntries])

  if (!open) return null

  const totalDr = glVouchers.reduce((s, x) => s + (x.dr_amt || 0), 0)
  const totalCr = glVouchers.reduce((s, x) => s + (x.cr_amt || 0), 0)
  const totalApBef = apEntries.reduce((s, x) => s + (x.before_vat || 0), 0)
  const totalApVat = apEntries.reduce((s, x) => s + (x.vat_amt || 0), 0)
  const totalApNet = apEntries.reduce((s, x) => s + (x.total_amt || 0), 0)
  const displayOrg = orgName || companyLabel
  const displayPeriod = periodFrom && periodTo ? `${periodFrom} - ${periodTo}` : periodLabel
  const statusTag = statusBadgeText(modeLabel)
  const docCodeHeader = docCode ? `${docCode}${docCodeName ? ` — ${docCodeName}` : ""}` : ""

  const buildArSectionHtml = (sectionTitle: string, rows: ProcessArEntry[]) => {
    if (rows.length === 0) return ""
    const groups = groupArByDate(rows)
    const gBef = rows.reduce((s, x) => s + (x.before_vat || 0), 0)
    const gVat = rows.reduce((s, x) => s + (x.vat_amt || 0), 0)
    const gTot = rows.reduce((s, x) => s + (x.total_amt || 0), 0)
    const body = groups.map((g) => {
      const trs = g.rows.map((r) => `
        <tr>
          <td class="mono">${escapeHtml(r.doc_no)}</td>
          <td class="center mono">${escapeHtml(r.doc_date)}</td>
          <td class="mono">${escapeHtml(r.obss_cust || r.mirai_cust || "-")}</td>
          <td>${escapeHtml(r.cust_name)}</td>
          <td class="mono">${escapeHtml(r.ref_inv || "-")}</td>
          <td class="right mono">${fmtMoney(r.before_vat)}</td>
          <td class="right mono">${fmtMoney(r.vat_amt)}</td>
          <td class="right mono">${fmtMoney(r.total_amt)}</td>
        </tr>`).join("")
      const sub = `<tr class="sub-row">
        <td colspan="5" class="right">รวมประจำวันที่ ${escapeHtml(g.date)} (${g.rows.length} รายการ)</td>
        <td class="right mono">${fmtMoney(g.subBef)}</td>
        <td class="right mono">${fmtMoney(g.subVat)}</td>
        <td class="right mono">${fmtMoney(g.subTot)}</td>
      </tr>`
      return trs + sub
    }).join("")
    return `
      <div class="section-title">${escapeHtml(sectionTitle)}</div>
      <table>
        <thead><tr>
          <th>เลขที่ใบรับ</th><th class="center">วันที่</th><th>รหัสลูกค้า</th><th>ชื่อลูกค้า</th>
          <th>ใบกำกับอ้างอิง</th><th class="right">ก่อนภาษี</th><th class="right">ภาษี</th><th class="right">รวมสุทธิ</th>
        </tr></thead>
        <tbody>
          ${body}
          <tr class="grand-row">
            <td colspan="5" class="right">รวมทั้งบริษัท (${rows.length} รายการ)</td>
            <td class="right mono">${fmtMoney(gBef)}</td>
            <td class="right mono">${fmtMoney(gVat)}</td>
            <td class="right mono">${fmtMoney(gTot)}</td>
          </tr>
        </tbody>
      </table>`
  }

  const handleDirectPrint = () => {
    let contentHtml = ""
    if (glGroups.length > 0) {
      const rowsHtml = glGroups.map((grp) => {
        const lineRows = grp.lines.map((g, idx) => `
          <tr>
            <td class="mono">${idx === 0 ? escapeHtml(g.doc_no) : ""}</td>
            <td class="center mono">${idx === 0 ? escapeHtml(g.doc_date) : ""}</td>
            <td class="center mono">${idx === 0 ? escapeHtml(g.branch_code) : ""}</td>
            <td>${idx === 0 ? escapeHtml(g.narration) : ""}</td>
            <td class="center mono">${g.seq}</td>
            <td class="center mono">${escapeHtml(g.prefix_display || g.prefix)}</td>
            <td class="mono">${escapeHtml(g.account_code)}</td>
            <td>${escapeHtml(pickAcctDesc(g, reportType))}</td>
            <td class="mono">${escapeHtml(g.ref_code || "-")}</td>
            <td class="right mono">${g.dr_amt ? fmtMoney(g.dr_amt) : "-"}</td>
            <td class="right mono">${g.cr_amt ? fmtMoney(g.cr_amt) : "-"}</td>
          </tr>`).join("")
        const subRow = `<tr class="sub-row">
          <td colspan="9" class="right">รวมตามเลขที่เอกสาร ${escapeHtml(grp.docNo)}</td>
          <td class="right mono">${fmtMoney(grp.subDr)}</td>
          <td class="right mono">${fmtMoney(grp.subCr)}</td>
        </tr>`
        return lineRows + subRow
      }).join("")
      contentHtml += `
        <table>
          <thead><tr>
            <th>เลขที่เอกสาร</th><th class="center">วันที่</th><th class="center">สาขา</th><th>คำอธิบายรายการ</th>
            <th class="center">ลำดับ</th><th class="center">รหัสย่อย</th><th>รหัสบัญชี</th><th>ชื่อบัญชี</th>
            <th>รหัสคู่ค้า / อ้างอิง</th><th class="right">เดบิต</th><th class="right">เครดิต</th>
          </tr></thead>
          <tbody>
            ${rowsHtml}
            <tr class="grand-row">
              <td colspan="9" class="right">รวมทั้งสิ้น</td>
              <td class="right mono">${fmtMoney(totalDr)}</td>
              <td class="right mono">${fmtMoney(totalCr)}</td>
            </tr>
          </tbody>
        </table>`
    }

    contentHtml += buildArSectionHtml("รายงานรับเงินขายเชื่ออะไหล่", arParts)
    contentHtml += buildArSectionHtml("รายงานรับเงินขายเชื่อบริการ", arServices)

    if (glGroups.length === 0 && apEntries.length > 0) {
      const apRows = apEntries.map((a) => `
        <tr>
          <td class="center">${escapeHtml(a.section)}</td>
          <td class="center mono">${escapeHtml(a.branch_code)}</td>
          <td class="mono">${escapeHtml(a.doc_no)}</td>
          <td class="center mono">${escapeHtml(a.inv_date)}</td>
          <td class="mono">${escapeHtml(a.ref_no || "-")}</td>
          <td class="mono">${escapeHtml(a.mirai_vendor)}</td>
          <td class="mono">${escapeHtml(a.obss_vendor || "ยังไม่จับคู่")}</td>
          <td>${escapeHtml(a.vendor_name)}</td>
          <td class="right mono">${fmtMoney(a.before_vat)}</td>
          <td class="right mono">${fmtMoney(a.vat_amt)}</td>
          <td class="right mono">${fmtMoney(a.total_amt)}</td>
        </tr>`).join("")
      contentHtml += `
        <div class="section-title">สรุปรายการตั้งเจ้าหนี้ (ไม่ลงบัญชีแยกประเภท)</div>
        <table>
          <thead><tr>
            <th class="center">งาน</th><th class="center">สาขา</th><th>เลขที่เอกสาร</th><th class="center">วันที่ใบกำกับ</th>
            <th>เลขที่อ้างอิง</th><th>รหัสผู้ขายเดิม</th><th>รหัสเจ้าหนี้</th><th>ชื่อเจ้าหนี้</th>
            <th class="right">ก่อนภาษี</th><th class="right">ภาษี</th><th class="right">รวมสุทธิ</th>
          </tr></thead>
          <tbody>
            ${apRows}
            <tr class="grand-row">
              <td colspan="8" class="right">รวมทั้งสิ้น (${apEntries.length} รายการ)</td>
              <td class="right mono">${fmtMoney(totalApBef)}</td>
              <td class="right mono">${fmtMoney(totalApVat)}</td>
              <td class="right mono">${fmtMoney(totalApNet)}</td>
            </tr>
          </tbody>
        </table>`
    }

    const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun","TH Sarabun New","Tahoma",sans-serif; font-size: 9px; color: #0f172a; margin: 0; }
  .header { text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 6px; margin-bottom: 8px; }
  .header h1 { font-size: 13px; margin: 0 0 2px 0; }
  .header h2 { font-size: 11px; margin: 0 0 4px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 9px; margin-top: 2px; }
  .section-title { font-size: 10px; font-weight: 700; margin: 10px 0 4px 0; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  th { background: #f8fafc; border-top: 1px solid #334155; border-bottom: 1px solid #334155; padding: 3.5px; text-align: left; }
  td { border-bottom: 0.5px solid #e2e8f0; padding: 3px 3.5px; }
  .sub-row td { background: #f8fafc; font-weight: 700; border-top: 0.5px solid #94a3b8; border-bottom: 1px solid #64748b; }
  .grand-row td { background: #f1f5f9; font-weight: 700; border-top: 1.5px solid #334155; border-bottom: 1.5px solid #334155; }
  .right { text-align: right; } .center { text-align: center; } .mono { font-family: ui-monospace, monospace; }
  .footer { margin-top: 8px; border-top: 1px solid #334155; padding-top: 5px; display: flex; justify-content: space-between; font-weight: 700; }
</style></head><body>
  <div class="header">
    <h1>${escapeHtml(displayOrg)}</h1>
    <h2>${escapeHtml(title)} ${escapeHtml(statusTag)}</h2>
    <div class="meta">
      <span>งวดวันที่: ${escapeHtml(displayPeriod)}</span>
      <span>${docCodeHeader ? `รหัสเอกสาร: ${escapeHtml(docCodeHeader)}` : ""}</span>
    </div>
  </div>
  ${contentHtml}
  <div class="footer"><span>*** จบรายงาน ***</span><span></span></div>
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


  const renderArPreview = (sectionTitle: string, rows: ProcessArEntry[]) => {
    if (rows.length === 0) return null
    const groups = groupArByDate(rows)
    const gBef = rows.reduce((s, x) => s + (x.before_vat || 0), 0)
    const gVat = rows.reduce((s, x) => s + (x.vat_amt || 0), 0)
    const gTot = rows.reduce((s, x) => s + (x.total_amt || 0), 0)
    return (
      <div className="mt-4">
        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 mb-1.5">{sectionTitle}</div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800 border-t border-b border-slate-700 dark:border-slate-500">
              <th className="py-1.5 px-1.5 text-left">เลขที่ใบรับ</th>
              <th className="py-1.5 px-1.5 text-center">วันที่</th>
              <th className="py-1.5 px-1.5 text-left">รหัสลูกค้า</th>
              <th className="py-1.5 px-1.5 text-left">ชื่อลูกค้า</th>
              <th className="py-1.5 px-1.5 text-left">ใบกำกับอ้างอิง</th>
              <th className="py-1.5 px-1.5 text-right">ก่อนภาษี</th>
              <th className="py-1.5 px-1.5 text-right">ภาษี</th>
              <th className="py-1.5 px-1.5 text-right">รวมสุทธิ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {groups.map((g) => (
              <React.Fragment key={g.date}>
                {g.rows.map((r, i) => (
                  <tr key={`${g.date}-${i}`}>
                    <td className="py-1 px-1.5 font-mono">{r.doc_no}</td>
                    <td className="py-1 px-1.5 text-center font-mono">{r.doc_date}</td>
                    <td className="py-1 px-1.5 font-mono">{r.obss_cust || r.mirai_cust || "-"}</td>
                    <td className="py-1 px-1.5">{r.cust_name}</td>
                    <td className="py-1 px-1.5 font-mono">{r.ref_inv || "-"}</td>
                    <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(r.before_vat)}</td>
                    <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(r.vat_amt)}</td>
                    <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(r.total_amt)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 dark:bg-slate-800/70 font-bold border-t border-slate-400 dark:border-slate-600">
                  <td colSpan={5} className="py-1 px-1.5 text-right">รวมประจำวันที่ {g.date} ({g.rows.length} รายการ)</td>
                  <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(g.subBef)}</td>
                  <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(g.subVat)}</td>
                  <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(g.subTot)}</td>
                </tr>
              </React.Fragment>
            ))}
            <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-b-2 border-slate-700 dark:border-slate-500">
              <td colSpan={5} className="py-1.5 px-1.5 text-right">รวมทั้งบริษัท ({rows.length} รายการ)</td>
              <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(gBef)}</td>
              <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(gVat)}</td>
              <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(gTot)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-100 dark:bg-slate-900 w-full max-w-6xl h-[88vh] rounded-lg shadow-2xl border border-slate-300 dark:border-slate-700 flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 py-2.5 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">ตัวอย่างรายงาน — {title}</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{displayOrg} • งวด {displayPeriod} • {statusTag}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDirectPrint} className="h-8 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงาน</span>
            </button>
            <button type="button" onClick={onClose} className="h-8 px-3.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer">
              ปิด (F3)
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-5">
          <div className="bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 shadow p-6 rounded min-w-[960px] text-[11px] text-slate-900 dark:text-slate-100">
            <div className="text-center border-b-2 border-slate-700 dark:border-slate-500 pb-2 mb-3">
              <div className="text-sm font-bold">{displayOrg}</div>
              <div className="text-xs font-bold">{title} <span className="ml-1 text-amber-700 dark:text-amber-400">{statusTag}</span></div>
              <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 flex justify-between">
                <span>งวดวันที่: {displayPeriod}</span>
                <span>{docCodeHeader ? `รหัสเอกสาร: ${docCodeHeader}` : ""}</span>
              </div>
            </div>

            {glGroups.length > 0 && (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 border-t border-b border-slate-700 dark:border-slate-500">
                    <th className="py-1.5 px-1.5 text-left">เลขที่เอกสาร</th>
                    <th className="py-1.5 px-1.5 text-center">วันที่</th>
                    <th className="py-1.5 px-1.5 text-center">สาขา</th>
                    <th className="py-1.5 px-1.5 text-left">คำอธิบายรายการ</th>
                    <th className="py-1.5 px-1.5 text-center">ลำดับ</th>
                    <th className="py-1.5 px-1.5 text-center">รหัสย่อย</th>
                    <th className="py-1.5 px-1.5 text-left">รหัสบัญชี</th>
                    <th className="py-1.5 px-1.5 text-left">ชื่อบัญชี</th>
                    <th className="py-1.5 px-1.5 text-left">รหัสคู่ค้า / อ้างอิง</th>
                    <th className="py-1.5 px-1.5 text-right">เดบิต</th>
                    <th className="py-1.5 px-1.5 text-right">เครดิต</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {glGroups.map((grp) => (
                    <React.Fragment key={grp.key}>
                      {grp.lines.map((g, i) => (
                        <tr key={`${grp.key}-${i}`}>
                          <td className="py-1 px-1.5 font-mono font-semibold">{i === 0 ? g.doc_no : ""}</td>
                          <td className="py-1 px-1.5 text-center font-mono">{i === 0 ? g.doc_date : ""}</td>
                          <td className="py-1 px-1.5 text-center font-mono">{i === 0 ? g.branch_code : ""}</td>
                          <td className="py-1 px-1.5">{i === 0 ? g.narration : ""}</td>
                          <td className="py-1 px-1.5 text-center font-mono">{g.seq}</td>
                          <td className="py-1 px-1.5 text-center font-mono">{g.prefix_display || g.prefix}</td>
                          <td className="py-1 px-1.5 font-mono">{g.account_code}</td>
                          <td className="py-1 px-1.5">{pickAcctDesc(g, reportType)}</td>
                          <td className="py-1 px-1.5 font-mono">{g.ref_code || "-"}</td>
                          <td className="py-1 px-1.5 text-right font-mono">{g.dr_amt ? fmtMoney(g.dr_amt) : "-"}</td>
                          <td className="py-1 px-1.5 text-right font-mono">{g.cr_amt ? fmtMoney(g.cr_amt) : "-"}</td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50 dark:bg-slate-800/70 font-bold border-t border-slate-400 dark:border-slate-600">
                        <td colSpan={9} className="py-1 px-1.5 text-right">รวมตามเลขที่เอกสาร {grp.docNo}</td>
                        <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(grp.subDr)}</td>
                        <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(grp.subCr)}</td>
                      </tr>
                    </React.Fragment>
                  ))}
                  <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-b-2 border-slate-700 dark:border-slate-500">
                    <td colSpan={9} className="py-1.5 px-1.5 text-right">รวมทั้งสิ้น</td>
                    <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(totalDr)}</td>
                    <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(totalCr)}</td>
                  </tr>
                </tbody>
              </table>
            )}

            {renderArPreview("รายงานรับเงินขายเชื่ออะไหล่", arParts)}
            {renderArPreview("รายงานรับเงินขายเชื่อบริการ", arServices)}

            {glGroups.length === 0 && apEntries.length > 0 && (
              <div className="mt-2">
                <div className="text-[11px] font-bold mb-1.5">สรุปรายการตั้งเจ้าหนี้ (ไม่ลงบัญชีแยกประเภท)</div>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 border-t border-b border-slate-700 dark:border-slate-500">
                      <th className="py-1.5 px-1.5 text-center">งาน</th>
                      <th className="py-1.5 px-1.5 text-center">สาขา</th>
                      <th className="py-1.5 px-1.5 text-left">เลขที่เอกสาร</th>
                      <th className="py-1.5 px-1.5 text-center">วันที่ใบกำกับ</th>
                      <th className="py-1.5 px-1.5 text-left">เลขที่อ้างอิง</th>
                      <th className="py-1.5 px-1.5 text-left">รหัสผู้ขายเดิม</th>
                      <th className="py-1.5 px-1.5 text-left">รหัสเจ้าหนี้</th>
                      <th className="py-1.5 px-1.5 text-left">ชื่อเจ้าหนี้</th>
                      <th className="py-1.5 px-1.5 text-right">ก่อนภาษี</th>
                      <th className="py-1.5 px-1.5 text-right">ภาษี</th>
                      <th className="py-1.5 px-1.5 text-right">รวมสุทธิ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {apEntries.map((a, i) => (
                      <tr key={i}>
                        <td className="py-1 px-1.5 text-center">{a.section}</td>
                        <td className="py-1 px-1.5 text-center font-mono">{a.branch_code}</td>
                        <td className="py-1 px-1.5 font-mono">{a.doc_no}</td>
                        <td className="py-1 px-1.5 text-center font-mono">{a.inv_date}</td>
                        <td className="py-1 px-1.5 font-mono">{a.ref_no || "-"}</td>
                        <td className="py-1 px-1.5 font-mono">{a.mirai_vendor}</td>
                        <td className="py-1 px-1.5 font-mono">{a.obss_vendor || "ยังไม่จับคู่"}</td>
                        <td className="py-1 px-1.5">{a.vendor_name}</td>
                        <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(a.before_vat)}</td>
                        <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(a.vat_amt)}</td>
                        <td className="py-1 px-1.5 text-right font-mono">{fmtMoney(a.total_amt)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-b-2 border-slate-700 dark:border-slate-500">
                      <td colSpan={8} className="py-1.5 px-1.5 text-right">รวมทั้งสิ้น ({apEntries.length} รายการ)</td>
                      <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(totalApBef)}</td>
                      <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(totalApVat)}</td>
                      <td className="py-1.5 px-1.5 text-right font-mono">{fmtMoney(totalApNet)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 pt-2 border-t border-slate-700 dark:border-slate-500 flex justify-between font-bold">
              <span>*** จบรายงาน ***</span>
              <span></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
