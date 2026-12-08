"use client"

import React, { useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr230Item {
  company_code: string
  branch_code: string
  doc_date: number
  doc_date_formatted: string
  doc_code: string
  doc_no: number
  seq_no: number
  mov_type: string
  mov_name: string
  mov_name_en: string
  item_code: string
  item_name: string
  item_name_en: string
  item_class: string
  color_code: string
  color_name: string
  color_name_en: string
  frame_no: string
  engine_no: string
  style_name: string
  from_wh: string
  from_wh_name: string
  to_wh: string
  to_wh_name: string
  cvt_qty: number
  unit: string
  unit2: string
  transfer_qty1: number
  transfer_qty2: number
  in_qty: number
  in_qty2: number
  in_cost: number
  out_qty: number
  out_qty2: number
  out_cost: number
  balance_qty: number
  balance_qty2: number
  balance_cost: number
  description: string
}

export interface MovSummaryGroup {
  rows: { mov_type: string; sign: string; mov_name: string; mov_name_en: string; qty1: number; qty2: number; cost: number }[]
  carried_qty1: number
  carried_qty2: number
  carried_cost: number
}

interface Icr230PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  periodLabel: string
  selectType: string
  items: Icr230Item[]
  totals: { trQ: number; inQ: number; inC: number; outQ: number; outC: number; balQ: number; balC: number }
  vehSummary: MovSummaryGroup | null
  othSummary: MovSummaryGroup | null
}

export function Icr230PrintModal({
  open,
  onClose,
  companyLabel,
  periodLabel,
  selectType,
  items,
  totals,
  vehSummary,
  othSummary,
}: Icr230PrintModalProps) {
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")

  if (!open) return null

  const titleText =
    reportLang === "2"
      ? "Listing MTD Stock Movement In Detail"
      : reportLang === "3"
      ? "รายงานความเคลื่อนไหวสินค้าประจำเดือน (Listing MTD Stock Movement In Detail)"
      : "รายงานความเคลื่อนไหวสินค้าประจำเดือน"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานเคลื่อนไหวประจำเดือน</h2>
            <p className="text-[11px] text-slate-500">{periodLabel} · {items.length.toLocaleString()} รายการ</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reportLang}
              onChange={(e) => setReportLang(e.target.value as "1" | "2" | "3")}
              className="h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="1">1 — ภาษาไทย</option>
              <option value="2">2 — ภาษาอังกฤษ</option>
              <option value="3">3 — ทั้งสองภาษา</option>
            </select>
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr230-print-sheet", "รายงานเคลื่อนไหวประจำเดือน")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr230-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">{periodLabel}</div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>จำนวนรายการ: {items.length.toLocaleString()}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-center w-16">วันที่</th>
                <th className="text-left w-18">เอกสาร</th>
                <th className="text-left w-28">เคลื่อนไหว</th>
                <th className="text-left w-20">รหัสสินค้า</th>
                <th className="text-left">ชื่อสินค้า</th>
                <th className="text-left w-26">เลขตัวถัง</th>
                <th className="text-center w-14">{selectType === "2" ? "คลังคู่" : "คลัง"}</th>
                {selectType !== "2" && <th className="text-right w-12">โอนย้าย</th>}
                <th className="text-right w-12">รับเข้า</th>
                <th className="text-right w-18">มูลค่ารับ</th>
                <th className="text-right w-12">เบิกออก</th>
                <th className="text-right w-18">มูลค่าเบิก</th>
                <th className="text-right w-12">คงเหลือ</th>
                <th className="text-right w-20">มูลค่าคงเหลือ</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r, idx) => (
                <tr key={`pr-${r.doc_code}-${r.doc_no}-${r.seq_no}-${idx}`}>
                  <td className="text-center font-mono">{r.doc_date_formatted}</td>
                  <td className="font-mono">{r.doc_code}/{r.doc_no}</td>
                  <td>[{r.mov_type}] {pickLangText(reportLang, r.mov_name, r.mov_name_en)}</td>
                  <td className="font-mono font-bold">{r.item_code}</td>
                  <td>{pickLangText(reportLang, r.item_name, r.item_name_en)}</td>
                  <td className="font-mono">{r.frame_no || "-"}</td>
                  <td className="text-center font-mono">
                    {selectType === "2" ? `${r.from_wh}${r.to_wh ? `➔${r.to_wh}` : ""}` : r.from_wh || r.to_wh || "-"}
                  </td>
                  {selectType !== "2" && <td className="text-right font-mono">{r.transfer_qty1 || 0}</td>}
                  <td className="text-right font-mono">{r.in_qty || 0}</td>
                  <td className="text-right font-mono">{formatCurrency(r.in_cost)}</td>
                  <td className="text-right font-mono">{r.out_qty || 0}</td>
                  <td className="text-right font-mono">{formatCurrency(r.out_cost)}</td>
                  <td className="text-right font-mono font-bold">{r.balance_qty.toLocaleString()}</td>
                  <td className="text-right font-mono font-bold">{formatCurrency(r.balance_cost)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="tot-row">
                <td colSpan={7} className="text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)</td>
                {selectType !== "2" && <td className="text-right font-mono">{totals.trQ.toLocaleString()}</td>}
                <td className="text-right font-mono">{totals.inQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.inC)}</td>
                <td className="text-right font-mono">{totals.outQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.outC)}</td>
                <td className="text-right font-mono">{totals.balQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.balC)}</td>
              </tr>
            </tfoot>
          </table>

          {selectType === "2" && (vehSummary || othSummary) && (
            <div className="grid grid-cols-2 gap-4 mt-4">
              {[
                { title: "สรุปรถยนต์แยกตามรหัสเคลื่อนไหว", data: vehSummary },
                { title: "สรุปสินค้าอื่นแยกตามรหัสเคลื่อนไหว", data: othSummary },
              ].map((blk, bi) =>
                blk.data ? (
                  <div key={bi} className="border border-slate-400">
                    <div className="bg-slate-100 font-bold px-2 py-1 border-b border-slate-400 text-[9.5px]">{blk.title}</div>
                    <table className="w-full text-[9px]">
                      <tbody>
                        {blk.data.rows.filter((x) => x.qty1 !== 0 || x.cost !== 0).map((x) => (
                          <tr key={x.mov_type}>
                            <td className="font-mono w-10 text-center">{x.mov_type}</td>
                            <td>{pickLangText(reportLang, x.mov_name, x.mov_name_en)}</td>
                            <td className="text-right font-mono w-14">{x.sign === "OUT" ? -x.qty1 : x.qty1}</td>
                            <td className="text-right font-mono w-24">{formatCurrency(x.sign === "OUT" ? -x.cost : x.cost)}</td>
                          </tr>
                        ))}
                        <tr className="tot-row">
                          <td colSpan={2} className="text-right">ยอดคงเหลือยกไป</td>
                          <td className="text-right font-mono">{blk.data.carried_qty1.toLocaleString()}</td>
                          <td className="text-right font-mono">{formatCurrency(blk.data.carried_cost)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : null
              )}
            </div>
          )}

          <div className="text-center font-mono text-[10px] text-slate-600 mt-3">*** สิ้นสุดรายงาน ***</div>
          <div className="sig-box grid grid-cols-3 gap-8 pt-6 text-center text-[10px]">
            <div><div className="border-t border-slate-500 pt-1 mx-6">ผู้จัดทำรายงาน</div><div className="text-slate-500 mt-0.5">วันที่ ____/____/____</div></div>
            <div><div className="border-t border-slate-500 pt-1 mx-6">ผู้ตรวจสอบ (คลังสินค้า)</div><div className="text-slate-500 mt-0.5">วันที่ ____/____/____</div></div>
            <div><div className="border-t border-slate-500 pt-1 mx-6">ผู้อนุมัติ (ผู้จัดการ / บัญชี)</div><div className="text-slate-500 mt-0.5">วันที่ ____/____/____</div></div>
          </div>
        </div>
      </div>
    </div>
  )
}
