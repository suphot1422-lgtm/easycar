"use client"

import React, { useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr250Item {
  company_code: string
  item_code: string
  item_name: string
  item_name_en: string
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
  rec_date: string
  age_days: number
  bucket: string
  b1_qty1: number
  b1_qty2: number
  b1_cost: number
  b2_qty1: number
  b2_qty2: number
  b2_cost: number
  b3_qty1: number
  b3_qty2: number
  b3_cost: number
  b4_qty1: number
  b4_qty2: number
  b4_cost: number
  total_qty1: number
  total_qty2: number
  total_cost: number
}

interface Icr250PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  asOfDate: string
  periodDays: number
  lot: string
  items: Icr250Item[]
  bucketsSummary: { b1_qty: number; b1_cost: number; b2_qty: number; b2_cost: number; b3_qty: number; b3_cost: number; b4_qty: number; b4_cost: number }
  totalQty: number
  totalCost: number
}

export function Icr250PrintModal({
  open,
  onClose,
  companyLabel,
  asOfDate,
  periodDays,
  lot,
  items,
  bucketsSummary,
  totalQty,
  totalCost,
}: Icr250PrintModalProps) {
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")
  if (!open) return null

  const titleText =
    reportLang === "2"
      ? "Listing Stock Age Analysis"
      : reportLang === "3"
      ? "รายงานวิเคราะห์อายุสินค้าคงคลัง (Listing Stock Age Analysis)"
      : "รายงานวิเคราะห์อายุสินค้าคงคลัง"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานวิเคราะห์อายุสินค้า</h2>
            <p className="text-[11px] text-slate-500">ณ วันที่ {asOfDate} · ช่วงละ {periodDays} วัน · {items.length.toLocaleString()} รายการ</p>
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
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr250-print-sheet", "รายงานวิเคราะห์อายุสินค้า")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr250-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">ณ วันที่: {asOfDate} | ช่วงละ {periodDays} วัน | {lot === "Y" ? "แยกล็อต" : "ไม่แยกล็อต"}</div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>จำนวนรายการ: {items.length.toLocaleString()}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="w-8">ลำดับ</th>
                <th className="text-left w-20">รหัสสินค้า</th>
                <th className="text-left">ชื่อสินค้า</th>
                <th className="text-left w-16">สี</th>
                <th className="text-left w-28">เลขตัวถัง</th>
                <th className="text-left w-20">เลขเครื่อง</th>
                <th className="text-center w-12">คลัง</th>
                <th className="text-center w-16">วันที่รับ</th>
                <th className="text-right w-12">อายุ(วัน)</th>
                {lot === "N" ? (
                  <>
                    <th className="text-right w-14">0-{periodDays} (จน.)</th>
                    <th className="text-right w-22">0-{periodDays} (มูลค่า)</th>
                    <th className="text-right w-14">&gt;{periodDays} (จน.)</th>
                    <th className="text-right w-22">&gt;{periodDays} (มูลค่า)</th>
                  </>
                ) : (
                  <>
                    <th className="text-right">1-{periodDays}</th>
                    <th className="text-right">{periodDays + 1}-{periodDays * 2}</th>
                    <th className="text-right">{periodDays * 2 + 1}-{periodDays * 3}</th>
                    <th className="text-right">&gt;{periodDays * 3}</th>
                    <th className="text-right">รวม</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {items.map((r, i) => (
                <tr key={i}>
                  <td className="text-center font-mono">{i + 1}</td>
                  <td className="font-mono font-bold">{r.item_code}</td>
                  <td>{pickLangText(reportLang, r.item_name, r.item_name_en)}</td>
                  <td>{r.color_name || "-"}</td>
                  <td className="font-mono">{r.frame_no || "-"}</td>
                  <td className="font-mono">{r.engine_no || "-"}</td>
                  <td className="text-center font-mono">{r.warehouse || "-"}</td>
                  <td className="text-center font-mono">{r.rec_date || "-"}</td>
                  <td className="text-right font-mono">{r.age_days}</td>
                  {lot === "N" ? (
                    <>
                      <td className="text-right font-mono">{r.b1_qty1 ? r.b1_qty1.toLocaleString() : ""}</td>
                      <td className="text-right font-mono">{r.b1_cost ? formatCurrency(r.b1_cost) : ""}</td>
                      <td className="text-right font-mono">{r.b2_qty1 ? r.b2_qty1.toLocaleString() : ""}</td>
                      <td className="text-right font-mono">{r.b2_cost ? formatCurrency(r.b2_cost) : ""}</td>
                    </>
                  ) : (
                    <>
                      <td className="text-right font-mono">{r.b1_qty1 || 0}</td>
                      <td className="text-right font-mono">{r.b2_qty1 || 0}</td>
                      <td className="text-right font-mono">{r.b3_qty1 || 0}</td>
                      <td className="text-right font-mono">{r.b4_qty1 || 0}</td>
                      <td className="text-right font-mono font-bold">{r.total_qty1}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="tot-row">
                <td colSpan={9} className="text-right">รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ · มูลค่ารวม {formatCurrency(totalCost)} บ.)</td>
                {lot === "N" ? (
                  <>
                    <td className="text-right font-mono">{bucketsSummary.b1_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(bucketsSummary.b1_cost)}</td>
                    <td className="text-right font-mono">{bucketsSummary.b2_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(bucketsSummary.b2_cost)}</td>
                  </>
                ) : (
                  <>
                    <td className="text-right font-mono">{bucketsSummary.b1_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{bucketsSummary.b2_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{bucketsSummary.b3_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{bucketsSummary.b4_qty.toLocaleString()}</td>
                    <td className="text-right font-mono">{totalQty.toLocaleString()}</td>
                  </>
                )}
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
