"use client"

import React, { useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr240Item {
  company_code: string
  branch_code: string
  from_wh: string
  from_wh_name: string
  to_wh: string
  to_wh_name: string
  item_code: string
  item_name: string
  item_name_en: string
  cvt_qty: number
  unit: string
  unit2: string
  cur_qty1: number
  cur_qty2: number
  cur_amt: number
  last_m_qty1: number
  last_m_qty2: number
  last_m_amt: number
  mom_pct: number
  cur_ytd_amt: number
  last_y_qty1: number
  last_y_qty2: number
  last_y_amt: number
  yoy_pct: number
  last_y_ytd_amt: number
  frame_no: string
  style_name: string
  color_name: string
  qty1: number
  qty2: number
  total_amount: number
}

interface Icr240PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  monthLabel: string
  selectType: string
  items: Icr240Item[]
  totals: { curAmt: number; lastMAmt: number; curYtd: number; lastYAmt: number; qty: number }
}

export function Icr240PrintModal({
  open,
  onClose,
  companyLabel,
  monthLabel,
  selectType,
  items,
  totals,
}: Icr240PrintModalProps) {
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")
  if (!open) return null

  const titleText =
    selectType === "1"
      ? reportLang === "2"
        ? "Listing MTD & YTD Transfer Warehouse"
        : "รายงานสรุปการโอนย้ายสินค้าระหว่างคลัง (รายเดือน / สะสม YTD)"
      : reportLang === "2"
      ? "Listing Raw Material Usage Under Serial No."
      : "รายงานการเบิกใช้วัตถุดิบภายใต้เลขตัวถัง / รหัสงาน"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานเบิกวัตถุดิบ/ตัวถัง</h2>
            <p className="text-[11px] text-slate-500">งวด {monthLabel || "ทั้งหมด"} · {items.length.toLocaleString()} รายการ</p>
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
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr240-print-sheet", "รายงานเบิกวัตถุดิบ_ตัวถัง")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr240-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">งวดเดือน: {monthLabel || "ทั้งหมด"}</div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>จำนวนรายการ: {items.length.toLocaleString()}</div>
            </div>
          </div>

          {selectType === "1" ? (
            <table className="w-full border-collapse text-[9.5px]">
              <thead>
                <tr className="bg-slate-100">
                  <th rowSpan={2} className="w-8">ลำดับ</th>
                  <th rowSpan={2} className="w-22 text-left">ต้นทาง ➔ ปลายทาง</th>
                  <th rowSpan={2} className="w-20 text-left">รหัสสินค้า</th>
                  <th rowSpan={2} className="text-left">ชื่อสินค้า</th>
                  <th colSpan={6} className="text-center">ปีปัจจุบัน</th>
                  <th colSpan={4} className="text-center">ปีก่อน</th>
                </tr>
                <tr className="bg-slate-100">
                  <th className="text-right">จำนวนเดือนนี้</th>
                  <th className="text-right">มูลค่าเดือนนี้</th>
                  <th className="text-right">จำนวนเดือนก่อน</th>
                  <th className="text-right">มูลค่าเดือนก่อน</th>
                  <th className="text-right">% เทียบ</th>
                  <th className="text-right">สะสม YTD</th>
                  <th className="text-right">จำนวนปีก่อน</th>
                  <th className="text-right">มูลค่าปีก่อน</th>
                  <th className="text-right">% เทียบ</th>
                  <th className="text-right">สะสมปีก่อน</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r, i) => (
                  <tr key={i}>
                    <td className="text-center font-mono">{i + 1}</td>
                    <td className="font-mono font-semibold">{r.from_wh} ➔ {r.to_wh}</td>
                    <td className="font-mono font-bold">{r.item_code}</td>
                    <td>{pickLangText(reportLang, r.item_name, r.item_name_en)}</td>
                    <td className="text-right font-mono">{r.cur_qty1.toLocaleString()}</td>
                    <td className="text-right font-mono font-semibold">{formatCurrency(r.cur_amt)}</td>
                    <td className="text-right font-mono">{r.last_m_qty1.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(r.last_m_amt)}</td>
                    <td className="text-right font-mono">{r.mom_pct.toFixed(1)}%</td>
                    <td className="text-right font-mono font-semibold">{formatCurrency(r.cur_ytd_amt)}</td>
                    <td className="text-right font-mono">{r.last_y_qty1.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(r.last_y_amt)}</td>
                    <td className="text-right font-mono">{r.yoy_pct.toFixed(1)}%</td>
                    <td className="text-right font-mono">{formatCurrency(r.last_y_ytd_amt)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="tot-row">
                  <td colSpan={4} className="text-right">รวมทั้งสิ้น</td>
                  <td className="text-right font-mono">{totals.qty.toLocaleString()}</td>
                  <td className="text-right font-mono">{formatCurrency(totals.curAmt)}</td>
                  <td />
                  <td className="text-right font-mono">{formatCurrency(totals.lastMAmt)}</td>
                  <td />
                  <td className="text-right font-mono">{formatCurrency(totals.curYtd)}</td>
                  <td />
                  <td className="text-right font-mono">{formatCurrency(totals.lastYAmt)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="w-full border-collapse text-[9.5px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="w-8">ลำดับ</th>
                  <th className="text-left w-32">เลขตัวถัง</th>
                  <th className="text-left">รุ่น / แบบรถ</th>
                  <th className="text-left w-22">รหัสสินค้า</th>
                  <th className="text-left">ชื่อสินค้า</th>
                  <th className="text-left w-18">สี</th>
                  <th className="text-center w-14">หน่วย</th>
                  <th className="text-right w-14">จำนวน#1</th>
                  <th className="text-right w-14">จำนวน#2</th>
                  <th className="text-right w-24">มูลค่าทุน (บาท)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r, i) => (
                  <tr key={i}>
                    <td className="text-center font-mono">{i + 1}</td>
                    <td className="font-mono font-bold">{r.frame_no}</td>
                    <td>{r.style_name || "-"}</td>
                    <td className="font-mono font-bold">{r.item_code}</td>
                    <td>{pickLangText(reportLang, r.item_name, r.item_name_en)}</td>
                    <td>{r.color_name || "-"}</td>
                    <td className="text-center">{r.unit}</td>
                    <td className="text-right font-mono">{r.qty1.toLocaleString()}</td>
                    <td className="text-right font-mono">{r.qty2.toLocaleString()}</td>
                    <td className="text-right font-mono font-semibold">{formatCurrency(r.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="tot-row">
                  <td colSpan={7} className="text-right">รวมทั้งสิ้น</td>
                  <td className="text-right font-mono">{totals.qty.toLocaleString()}</td>
                  <td />
                  <td className="text-right font-mono">{formatCurrency(totals.curAmt)}</td>
                </tr>
              </tfoot>
            </table>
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
