"use client"

import React, { useMemo, useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr270Item {
  company_code: string
  item_code: string
  item_name: string
  item_name_en: string
  color_code: string
  color_name: string
  color_name_en: string
  frame_no: string
  engine_no: string
  doc_no: string
  amount: number
  gd1_date: string
  gd1_date_formatted: string
  w00_date: string
  w00_date_formatted: string
  w01_date: string
  w01_date_formatted: string
  sales_date: string
  sales_date_formatted: string
}

export interface Icr270ProductTotal {
  item_code: string
  item_name: string
  count: number
  amount: number
}

interface Icr270PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  dateFrom: string
  dateTo: string
  items: Icr270Item[]
  productTotals: Icr270ProductTotal[]
  totalVehicles: number
  totalAmount: number
}

export function Icr270PrintModal({
  open,
  onClose,
  companyLabel,
  dateFrom,
  dateTo,
  items,
  totalVehicles,
  totalAmount,
}: Icr270PrintModalProps) {
  const [lang, setLang] = useState<"1" | "2" | "3">("1")

  const grouped = useMemo(() => {
    const map = new Map<string, { item_code: string; item_name: string; item_name_en: string; rows: Icr270Item[]; amount: number }>()
    for (const r of items) {
      const k = r.item_code || "-"
      const cur = map.get(k) || { item_code: k, item_name: r.item_name, item_name_en: r.item_name_en, rows: [], amount: 0 }
      cur.rows.push(r)
      cur.amount += Number(r.amount || 0)
      map.set(k, cur)
    }
    return Array.from(map.values())
  }, [items])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/70">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานยอดรับและเบิกประจำปี</h2>
            <p className="text-[11px] text-slate-500">ทั้งหมด {totalVehicles.toLocaleString()} คัน · รูปแบบ A4 แนวนอน</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as "1" | "2" | "3")}
              className="h-8 rounded-md border border-slate-300 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="1">ภาษาไทย</option>
              <option value="2">English</option>
              <option value="3">ไทย + English</option>
            </select>
            <Button size="sm" className="h-8 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr270-print-area", "รายงานยอดรับและเบิกประจำปี")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ทันที
            </Button>
            <Button variant="outline" size="sm" className="h-8 gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6 bg-slate-200/70 dark:bg-slate-950">
          <div id="icr270-print-area" className="bg-white text-black mx-auto p-6 shadow-md max-w-[1060px] text-[11px]">
            <div className="border-b-2 border-black pb-2 mb-3 flex justify-between items-end">
              <div>
                <div className="text-[14px] font-bold">{companyLabel}</div>
                <div className="text-[13px] font-bold">รายงานยอดรับและเบิกประจำปี (ติดตามสถานะรับเข้า – โอนคลัง – ขาย)</div>
                <div className="text-[10px]">
                  ช่วงวันที่รับเข้า GD1: {dateFrom || "ทั้งหมด"} ถึง {dateTo || "ทั้งหมด"}
                </div>
              </div>
              <div className="text-right text-[10px]">
                <div>พิมพ์วันที่: {new Date().toLocaleDateString("th-TH")}</div>
                <div>จำนวนทั้งหมด: {totalVehicles.toLocaleString()} คัน</div>
              </div>
            </div>

            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100 text-[10px]">
                  <th className="border border-slate-400 px-1.5 py-1 text-center w-8">ลำดับ</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">รหัสสินค้า</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">ชื่อสินค้า</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">สี</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">เลขตัวถัง</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">เลขเครื่องยนต์</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-right">มูลค่าทุน (บาท)</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-center">รับเข้า GD1</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-center">โอนเข้า W00</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-center">โอนเข้า W01</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-center">วันที่ขาย</th>
                </tr>
              </thead>
              <tbody>
                {grouped.map((g) => (
                  <React.Fragment key={g.item_code}>
                    {g.rows.map((r, i) => (
                      <tr key={`${r.item_code}-${r.frame_no}-${i}`}>
                        <td className="border border-slate-300 px-1.5 py-1 text-center">{i + 1}</td>
                        <td className="border border-slate-300 px-1.5 py-1 font-mono">{r.item_code}</td>
                        <td className="border border-slate-300 px-1.5 py-1">{pickLangText(lang, r.item_name, r.item_name_en) || "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1">{r.color_code ? `${r.color_code} ${pickLangText(lang, r.color_name, r.color_name_en)}` : "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1 font-mono">{r.frame_no || "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1 font-mono">{r.engine_no || "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{formatCurrency(r.amount)}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{r.gd1_date_formatted || "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{r.w00_date_formatted || "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{r.w01_date_formatted || "-"}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{r.sales_date_formatted || "-"}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-semibold text-[10.5px]">
                      <td colSpan={6} className="border border-slate-300 px-2 py-1 text-right">
                        รวมตามรุ่น {g.item_code} ({pickLangText(lang, g.item_name, g.item_name_en) || "-"}) : {g.rows.length.toLocaleString()} คัน
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{formatCurrency(g.amount)}</td>
                      <td colSpan={4} className="border border-slate-300 px-1.5 py-1"></td>
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={6} className="border border-slate-400 px-2 py-1.5 text-right">
                    รวมทั้งหมด : {totalVehicles.toLocaleString()} คัน
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{formatCurrency(totalAmount)}</td>
                  <td colSpan={4} className="border border-slate-400 px-1.5 py-1.5"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
