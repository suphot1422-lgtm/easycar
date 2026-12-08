"use client"

import React, { useMemo, useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { DailyMovementItem } from "./types"

interface Icr130PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  branchLabel: string
  periodLabel: string
  sortBy: "1" | "2"
  items: DailyMovementItem[]
  totalQty: number
  totalQty2: number
  totalAmount: number
}

function printIsolatedIframe(elementId: string, title: string) {
  const area = document.getElementById(elementId)
  if (!area) return
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = "1123px"
  iframe.style.height = "794px"
  iframe.style.border = "0"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  doc.open()
  doc.write(`<!DOCTYPE html><html><head><title>${title}</title><style>
    @page { size: A4 landscape; margin: 8mm 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
    body { margin: 0; padding: 0; background: #fff; color: #000; font-size: 10px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #475569; padding: 3px 5px; }
    th { background: #f1f5f9 !important; font-weight: bold; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .font-bold { font-weight: bold; }
    .sub-row td { background: #f8fafc !important; font-weight: bold; }
    .tot-row td { background: #f1f5f9 !important; font-weight: bold; border-top: 2px solid #0f172a; }
    .sig-box { margin-top: 18px; page-break-inside: avoid; }
  </style></head><body>${area.innerHTML}</body></html>`)
  doc.close()

  setTimeout(() => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    setTimeout(() => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe)
    }, 1500)
  }, 350)
}

export function Icr130PrintModal({
  open,
  onClose,
  companyLabel,
  branchLabel,
  periodLabel,
  sortBy,
  items,
  totalQty,
  totalQty2,
  totalAmount,
}: Icr130PrintModalProps) {
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")

  const groupedByDate = useMemo(() => {
    const dateGroups: {
      dateKey: string
      docs: {
        docKey: string
        docLabel: string
        rows: DailyMovementItem[]
        qty1: number
        qty2: number
        amt: number
      }[]
      qty1: number
      qty2: number
      amt: number
    }[] = []
    const dMap = new Map<string, number>()

    for (const r of items) {
      const dk = r.doc_date_formatted || "-"
      if (!dMap.has(dk)) {
        dMap.set(dk, dateGroups.length)
        dateGroups.push({ dateKey: dk, docs: [], qty1: 0, qty2: 0, amt: 0 })
      }
      const dg = dateGroups[dMap.get(dk)!]
      const docKey = `${r.doc_code}-${r.doc_no}-${r.from_whs}-${r.to_whs}`
      let docObj = dg.docs.find((d) => d.docKey === docKey)
      if (!docObj) {
        docObj = {
          docKey,
          docLabel: `${r.doc_code}/${r.doc_no}`,
          rows: [],
          qty1: 0,
          qty2: 0,
          amt: 0,
        }
        dg.docs.push(docObj)
      }
      docObj.rows.push(r)
      docObj.qty1 += r.qty
      docObj.qty2 += r.qty2
      docObj.amt += r.total_amount
      dg.qty1 += r.qty
      dg.qty2 += r.qty2
      dg.amt += r.total_amount
    }
    return dateGroups
  }, [items])

  if (!open) return null

  const pickText = (th: string, en: string) => {
    if (reportLang === "2") return en || th
    if (reportLang === "3") return th && en && th !== en ? `${th} / ${en}` : th || en
    return th || en
  }

  const titleText =
    reportLang === "2"
      ? "Listing Daily Stock Movement"
      : reportLang === "3"
      ? "รายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (Listing Daily Stock Movement)"
      : "รายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              ตัวอย่างก่อนพิมพ์ — รายงานการเคลื่อนไหวประจำวัน
            </h2>
            <p className="text-[11px] text-slate-500">
              {periodLabel} · {items.length} รายการ · จัดเรียง{sortBy === "1" ? "ตามคลังสินค้า" : "ตามเลขที่เอกสาร"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">รูปแบบภาษา</label>
            <select
              value={reportLang}
              onChange={(e) => setReportLang(e.target.value as "1" | "2" | "3")}
              className="h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="1">1 — ภาษาไทย</option>
              <option value="2">2 — ภาษาอังกฤษ</option>
              <option value="3">3 — ทั้งสองภาษา</option>
            </select>
            <Button
              size="sm"
              className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => printIsolatedIframe("icr130-print-sheet", "รายงานการเคลื่อนไหวประจำวัน")}
            >
              <Printer className="w-3.5 h-3.5" />
              สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr130-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10.5px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10.5px] text-slate-600 mt-0.5">
                สาขา: {branchLabel} | {periodLabel} | การจัดเรียง: {sortBy === "1" ? "ตามคลังสินค้า" : "ตามเลขที่เอกสาร"}
              </div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>เวลา: {new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</div>
              <div>จำนวนรายการ: {items.length}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-center w-20">เลขที่เอกสาร</th>
                <th className="text-left">รายละเอียด / เคลื่อนไหว</th>
                <th className="text-center w-18">วันที่</th>
                <th className="text-center w-24">คลัง (ต้น ➔ ปลาย)</th>
                <th className="text-left w-22">รหัสสินค้า</th>
                <th className="text-left">ชื่อสินค้า</th>
                <th className="text-left w-20">สี</th>
                <th className="text-left w-24">{sortBy === "1" ? "เลขเครื่อง" : "หน่วย"}</th>
                <th className="text-left w-32">เลขตัวถัง / แชสซี</th>
                <th className="text-right w-14">จำนวน#1</th>
                <th className="text-right w-12">จำนวน#2</th>
                <th className="text-right w-24">มูลค่าทุน (บาท)</th>
              </tr>
            </thead>
            <tbody>
              {groupedByDate.map((dg) => (
                <React.Fragment key={`dg-${dg.dateKey}`}>
                  {dg.docs.map((doc) => (
                    <React.Fragment key={`doc-${dg.dateKey}-${doc.docKey}`}>
                      {doc.rows.map((r, idx) => (
                        <tr key={`pr-${r.doc_code}-${r.doc_no}-${r.seq_no}-${idx}`}>
                          <td className="font-mono font-bold text-center">{idx === 0 ? doc.docLabel : ""}</td>
                          <td>
                            {idx === 0 ? (
                              <>
                                <div className="font-medium">{r.description || pickText(r.doc_name, r.doc_name_en)}</div>
                                <div className="text-[9px] text-slate-500">
                                  [{r.mov_type}] {pickText(r.mov_name, r.mov_name_en)}
                                </div>
                              </>
                            ) : (
                              <span className="text-[9px] text-slate-400">
                                [{r.mov_type}] {pickText(r.mov_name, r.mov_name_en)}
                              </span>
                            )}
                          </td>
                          <td className="text-center font-mono">{r.doc_date_formatted}</td>
                          <td className="text-center font-mono font-semibold">
                            {r.from_whs}
                            {r.to_whs ? ` ➔ ${r.to_whs}` : ""}
                          </td>
                          <td className="font-mono font-bold">{r.item_code}</td>
                          <td>{pickText(r.item_name, r.item_name_en)}</td>
                          <td>{pickText(r.color_name, r.color_name_en) || "-"}</td>
                          <td className="font-mono">
                            {sortBy === "1"
                              ? r.engine_no || "-"
                              : `${pickText(r.unit, r.unit_en)}${r.unit2 ? `/${pickText(r.unit2, r.unit2_en)}` : ""}`}
                          </td>
                          <td className="font-mono">{r.frame_no || "-"}</td>
                          <td className="text-right font-mono">{r.qty.toLocaleString()}</td>
                          <td className="text-right font-mono">{r.qty2 ? r.qty2.toLocaleString() : "0"}</td>
                          <td className="text-right font-mono font-semibold">{formatCurrency(r.total_amount)}</td>
                        </tr>
                      ))}
                      <tr className="sub-row">
                        <td colSpan={9} className="text-right">
                          รวมตามเลขที่เอกสาร {doc.docLabel}
                        </td>
                        <td className="text-right font-mono">{doc.qty1.toLocaleString()}</td>
                        <td className="text-right font-mono">{doc.qty2.toLocaleString()}</td>
                        <td className="text-right font-mono">{formatCurrency(doc.amt)}</td>
                      </tr>
                    </React.Fragment>
                  ))}
                  <tr className="tot-row">
                    <td colSpan={9} className="text-right">
                      รวมตามวันที่ {dg.dateKey}
                    </td>
                    <td className="text-right font-mono">{dg.qty1.toLocaleString()}</td>
                    <td className="text-right font-mono">{dg.qty2.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(dg.amt)}</td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="tot-row">
                <td colSpan={9} className="text-right">
                  รวมทั้งสิ้น ({items.length} รายการ)
                </td>
                <td className="text-right font-mono">{totalQty.toLocaleString()}</td>
                <td className="text-right font-mono">{totalQty2.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totalAmount)}</td>
              </tr>
            </tfoot>
          </table>

          <div className="text-center font-mono text-[10px] text-slate-600 mt-3">
            *** สิ้นสุดรายงาน ***
          </div>

          <div className="sig-box grid grid-cols-3 gap-8 pt-6 text-center text-[10px]">
            <div>
              <div className="border-t border-slate-500 pt-1 mx-6">ผู้จัดทำรายงาน</div>
              <div className="text-slate-500 mt-0.5">วันที่ ____/____/____</div>
            </div>
            <div>
              <div className="border-t border-slate-500 pt-1 mx-6">ผู้ตรวจสอบ (คลังสินค้า)</div>
              <div className="text-slate-500 mt-0.5">วันที่ ____/____/____</div>
            </div>
            <div>
              <div className="border-t border-slate-500 pt-1 mx-6">ผู้อนุมัติ (ผู้จัดการ / บัญชี)</div>
              <div className="text-slate-500 mt-0.5">วันที่ ____/____/____</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
