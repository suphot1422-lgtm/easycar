"use client"

import React, { useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr260Item {
  company_code: string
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
  warehouse: string
  warehouse_name: string
  lot_no: number
  cvt_qty: number
  unit: string
  unit2: string
  unit_en: string
  unit2_en: string
  qty: number
  qty2: number
  unit_cost: number
  unit_cost2: number
  total_amount: number
  completed_date: string
}

interface Icr260PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  monthYear: string
  selectType: string
  lot: string
  items: Icr260Item[]
  totalQty: number
  totalQty2: number
  totalAmount: number
  classTotals: Record<string, number>
}

export function Icr260PrintModal({
  open,
  onClose,
  companyLabel,
  monthYear,
  selectType,
  lot,
  items,
  totalQty,
  totalQty2,
  totalAmount,
  classTotals,
}: Icr260PrintModalProps) {
  const [lang, setLang] = useState<"1" | "2" | "3">("1")
  if (!open) return null

  const titleTh =
    selectType === "1"
      ? "รายงานสินค้าคงเหลือปลายงวดต่อปี (สรุปตามสินค้า)"
      : selectType === "2"
        ? "รายงานต้นทุนต่อหน่วยสินค้าคงเหลือปลายงวดต่อปี"
        : "รายงานสรุปสินค้าคงเหลือปลายงวดต่อปีแยกกลุ่มสินค้า"

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/70">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — {titleTh}</h2>
            <p className="text-[11px] text-slate-500">ทั้งหมด {items.length.toLocaleString()} รายการ · รูปแบบ A4 แนวนอน</p>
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
            <Button size="sm" className="h-8 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr260-print-area", "รายงานคงเหลือปลายงวดต่อปี")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ทันที
            </Button>
            <Button variant="outline" size="sm" className="h-8 gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6 bg-slate-200/70 dark:bg-slate-950">
          <div id="icr260-print-area" className="bg-white text-black mx-auto p-6 shadow-md max-w-[1060px] text-[11px]">
            <div className="border-b-2 border-black pb-2 mb-3 flex justify-between items-end">
              <div>
                <div className="text-[14px] font-bold">{companyLabel}</div>
                <div className="text-[13px] font-bold">{titleTh}</div>
                <div className="text-[10px]">
                  งวดเดือน/ปี: {monthYear || "ยอดคงเหลือปัจจุบัน"} · การแสดง Lot/ตัวถัง: {lot === "Y" ? "แสดง" : "ไม่แสดง"}
                </div>
              </div>
              <div className="text-right text-[10px]">
                <div>พิมพ์วันที่: {new Date().toLocaleDateString("th-TH")}</div>
                <div>จำนวนรายการ: {items.length.toLocaleString()} รายการ</div>
              </div>
            </div>

            {selectType === "3" && (
              <div className="mb-3 border border-slate-400 p-2 bg-slate-50">
                <div className="font-bold text-[11px] mb-1">สรุปมูลค่าคงเหลือปลายงวดแยกตามกลุ่มสินค้า (Class 1 – 4)</div>
                <div className="grid grid-cols-4 gap-2 text-[10.5px]">
                  <div className="border border-slate-300 px-2 py-1 flex justify-between">
                    <span>กลุ่ม 1:</span>
                    <span className="font-mono font-bold">{formatCurrency(Number(classTotals["1"] || 0))}</span>
                  </div>
                  <div className="border border-slate-300 px-2 py-1 flex justify-between">
                    <span>กลุ่ม 2:</span>
                    <span className="font-mono font-bold">{formatCurrency(Number(classTotals["2"] || 0))}</span>
                  </div>
                  <div className="border border-slate-300 px-2 py-1 flex justify-between">
                    <span>กลุ่ม 3:</span>
                    <span className="font-mono font-bold">{formatCurrency(Number(classTotals["3"] || 0))}</span>
                  </div>
                  <div className="border border-slate-300 px-2 py-1 flex justify-between">
                    <span>กลุ่ม 4:</span>
                    <span className="font-mono font-bold">{formatCurrency(Number(classTotals["4"] || 0))}</span>
                  </div>
                </div>
              </div>
            )}

            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100 text-[10px]">
                  <th className="border border-slate-400 px-1.5 py-1 text-center w-8">ลำดับ</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">รหัสสินค้า</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">ชื่อสินค้า</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-left">สี</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-center">คลัง</th>
                  {lot === "Y" && <th className="border border-slate-400 px-1.5 py-1 text-left">เลขตัวถัง / Lot</th>}
                  {selectType === "3" && <th className="border border-slate-400 px-1.5 py-1 text-center">กลุ่ม</th>}
                  <th className="border border-slate-400 px-1.5 py-1 text-center">หน่วย #1/#2</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-right">จำนวน #1</th>
                  <th className="border border-slate-400 px-1.5 py-1 text-right">จำนวน #2</th>
                  {selectType === "2" && (
                    <>
                      <th className="border border-slate-400 px-1.5 py-1 text-right">ต้นทุน/หน่วย #1</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-right">ต้นทุน/หน่วย #2</th>
                    </>
                  )}
                  <th className="border border-slate-400 px-1.5 py-1 text-right">มูลค่าคงเหลือ (บาท)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r, i) => (
                  <tr key={`${r.item_code}-${r.warehouse}-${r.frame_no}-${i}`}>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">{i + 1}</td>
                    <td className="border border-slate-300 px-1.5 py-1 font-mono">{r.item_code}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{pickLangText(lang, r.item_name, r.item_name_en) || "-"}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.color_code ? `${r.color_code} ${pickLangText(lang, r.color_name, r.color_name_en)}` : "-"}</td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{r.warehouse}</td>
                    {lot === "Y" && (
                      <td className="border border-slate-300 px-1.5 py-1 font-mono">
                        {r.frame_no || "-"}{r.lot_no ? ` (${r.lot_no})` : ""}
                      </td>
                    )}
                    {selectType === "3" && <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{r.item_class || "-"}</td>}
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {pickLangText(lang, r.unit, r.unit_en) || "-"}{r.unit2 ? ` / ${pickLangText(lang, r.unit2, r.unit2_en)}` : ""}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{r.qty.toLocaleString()}</td>
                    <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{r.qty2.toLocaleString()}</td>
                    {selectType === "2" && (
                      <>
                        <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{formatCurrency(r.unit_cost)}</td>
                        <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{formatCurrency(r.unit_cost2)}</td>
                      </>
                    )}
                    <td className="border border-slate-300 px-1.5 py-1 text-right font-mono font-semibold">{formatCurrency(r.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td
                    colSpan={5 + (lot === "Y" ? 1 : 0) + (selectType === "3" ? 1 : 0) + 1}
                    className="border border-slate-400 px-2 py-1.5 text-right"
                  >
                    รวมทั้งหมด ({items.length.toLocaleString()} รายการ):
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{totalQty.toLocaleString()}</td>
                  <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{totalQty2.toLocaleString()}</td>
                  {selectType === "2" && (
                    <>
                      <td className="border border-slate-400 px-1.5 py-1.5 text-right">-</td>
                      <td className="border border-slate-400 px-1.5 py-1.5 text-right">-</td>
                    </>
                  )}
                  <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{formatCurrency(totalAmount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
