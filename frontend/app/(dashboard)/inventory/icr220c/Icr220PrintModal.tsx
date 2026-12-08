"use client"

import React, { useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr220MovementLine {
  mov_type: string
  mov_name: string
  mov_name_en: string
  frame_no: string
  engine_no: string
  warehouse: string
  sign: string
  qty1: number
  qty2: number
  cost: number
}

export interface Icr220Item {
  company_code: string
  item_code: string
  item_name: string
  item_name_en: string
  color_code: string
  color_name: string
  color_name_en: string
  frame_no: string
  style_name: string
  warehouse: string
  warehouse_name: string
  cvt_qty: number
  unit: string
  unit2: string
  unit_en: string
  unit2_en: string
  opening_qty: number
  opening_qty2: number
  opening_cost: number
  in_qty: number
  in_qty2: number
  in_cost: number
  out_qty: number
  out_qty2: number
  out_cost: number
  balance_qty: number
  balance_qty2: number
  balance_cost: number
  movements: Icr220MovementLine[]
}

interface Icr220PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  period: string
  selectType: string
  items: Icr220Item[]
  totals: { openQ: number; inQ: number; outQ: number; balQ: number; openC: number; inC: number; outC: number; balC: number }
}

export function Icr220PrintModal({
  open,
  onClose,
  companyLabel,
  period,
  selectType,
  items,
  totals,
}: Icr220PrintModalProps) {
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")
  const [showMovDetail, setShowMovDetail] = useState(true)

  if (!open) return null

  const titleText =
    reportLang === "2"
      ? "Listing MTD Stock Movement Summary"
      : reportLang === "3"
      ? "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน (Listing MTD Stock Movement Summary)"
      : "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานสรุปเคลื่อนไหวประจำเดือน</h2>
            <p className="text-[11px] text-slate-500">{period ? `งวด ${period}` : "ทุกงวด"} · {items.length.toLocaleString()} รายการ</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" checked={showMovDetail} onChange={(e) => setShowMovDetail(e.target.checked)} className="rounded border-slate-300" />
              แสดงรหัสเคลื่อนไหวแยกย่อย
            </label>
            <select
              value={reportLang}
              onChange={(e) => setReportLang(e.target.value as "1" | "2" | "3")}
              className="h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="1">1 — ภาษาไทย</option>
              <option value="2">2 — ภาษาอังกฤษ</option>
              <option value="3">3 — ทั้งสองภาษา</option>
            </select>
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr220-print-sheet", "รายงานสรุปเคลื่อนไหวประจำเดือน")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr220-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">
                งวด: {period || "ทั้งหมด"} | รูปแบบ: {selectType === "1" ? "ตามรหัสสินค้า" : selectType === "3" ? "ตามเลขตัวถัง" : "ตามคลังสินค้า"}
              </div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>จำนวนรายการ: {items.length.toLocaleString()}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-center w-8">ลำดับ</th>
                {selectType === "2" && <th className="text-center w-14">คลัง</th>}
                {selectType === "3" && <th className="text-left w-28">เลขตัวถัง</th>}
                <th className="text-left w-22">รหัสสินค้า</th>
                <th className="text-left">ชื่อสินค้า / รายละเอียดเคลื่อนไหว</th>
                <th className="text-left w-16">สี</th>
                <th className="text-center w-14">หน่วย</th>
                <th className="text-right w-14">ยกมา</th>
                <th className="text-right w-20">มูลค่ายกมา</th>
                <th className="text-right w-14">รับเข้า</th>
                <th className="text-right w-20">มูลค่ารับ</th>
                <th className="text-right w-14">เบิกออก</th>
                <th className="text-right w-20">มูลค่าเบิก</th>
                <th className="text-right w-14">คงเหลือ</th>
                <th className="text-right w-22">มูลค่าคงเหลือ</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r, idx) => (
                <React.Fragment key={`pr-${r.warehouse}-${r.frame_no}-${r.item_code}-${r.color_code}-${idx}`}>
                  <tr className="font-semibold">
                    <td className="text-center font-mono">{idx + 1}</td>
                    {selectType === "2" && <td className="text-center font-mono">{r.warehouse}</td>}
                    {selectType === "3" && <td className="font-mono">{r.frame_no || "-"}</td>}
                    <td className="font-mono font-bold">{r.item_code}</td>
                    <td>{pickLangText(reportLang, r.item_name, r.item_name_en)}</td>
                    <td>{pickLangText(reportLang, r.color_name, r.color_name_en) || "-"}</td>
                    <td className="text-center">{pickLangText(reportLang, r.unit, r.unit_en)}</td>
                    <td className="text-right font-mono">{r.opening_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(r.opening_cost)}</td>
                    <td className="text-right font-mono">{r.in_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(r.in_cost)}</td>
                    <td className="text-right font-mono">{r.out_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(r.out_cost)}</td>
                    <td className="text-right font-mono font-bold">{r.balance_qty.toLocaleString()}</td>
                    <td className="text-right font-mono font-bold">{formatCurrency(r.balance_cost)}</td>
                  </tr>
                  {showMovDetail &&
                    r.movements.map((mv, mi) => (
                      <tr key={`mv-${idx}-${mi}`} className="text-[9px] text-slate-600">
                        <td />
                        {selectType === "2" && <td className="text-center font-mono">{mv.warehouse}</td>}
                        {selectType === "3" && <td className="font-mono">{mv.frame_no || "-"}</td>}
                        <td className="font-mono text-right">[{mv.mov_type}]</td>
                        <td colSpan={3}>
                          {pickLangText(reportLang, mv.mov_name, mv.mov_name_en)}
                          {mv.frame_no && selectType !== "3" ? ` · ตัวถัง: ${mv.frame_no}` : ""}
                        </td>
                        <td colSpan={2} />
                        <td className="text-right font-mono">{mv.sign === "IN" ? mv.qty1.toLocaleString() : ""}</td>
                        <td className="text-right font-mono">{mv.sign === "IN" ? formatCurrency(mv.cost) : ""}</td>
                        <td className="text-right font-mono">{mv.sign === "OUT" ? mv.qty1.toLocaleString() : ""}</td>
                        <td className="text-right font-mono">{mv.sign === "OUT" ? formatCurrency(mv.cost) : ""}</td>
                        <td colSpan={2} />
                      </tr>
                    ))}
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="tot-row">
                <td colSpan={selectType === "1" ? 5 : 6} className="text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)</td>
                <td className="text-right font-mono">{totals.openQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.openC)}</td>
                <td className="text-right font-mono">{totals.inQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.inC)}</td>
                <td className="text-right font-mono">{totals.outQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.outC)}</td>
                <td className="text-right font-mono">{totals.balQ.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totals.balC)}</td>
              </tr>
            </tfoot>
          </table>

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
