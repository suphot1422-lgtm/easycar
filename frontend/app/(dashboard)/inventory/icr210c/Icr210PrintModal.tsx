"use client"

import React, { useMemo, useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { pickLangText, printIsolatedIframe } from "../_shared/report-utils"

export interface Icr210Item {
  status: string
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
  rec_date: string
  so_no: number
  so_date: string
  cust_no: string
  cust_name: string
  sales_name: string
}

interface Icr210PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  monthYear: string
  selectType: string
  lot: string
  items: Icr210Item[]
  totalQty: number
  totalQty2: number
  totalAmount: number
  classTotals: Record<string, number>
}

export function Icr210PrintModal({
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
}: Icr210PrintModalProps) {
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")

  const grouped = useMemo(() => {
    const groups: { key: string; label: string; rows: Icr210Item[]; qty1: number; qty2: number; amt: number }[] = []
    const idxMap = new Map<string, number>()
    for (const r of items) {
      const gk =
        selectType === "1"
          ? r.item_code
          : selectType === "3"
          ? r.frame_no || r.item_code
          : `${r.warehouse}${r.warehouse_name ? ` — ${r.warehouse_name}` : ""}`
      if (!idxMap.has(gk)) {
        idxMap.set(gk, groups.length)
        groups.push({ key: gk, label: gk, rows: [], qty1: 0, qty2: 0, amt: 0 })
      }
      const g = groups[idxMap.get(gk)!]
      g.rows.push(r)
      g.qty1 += r.qty
      g.qty2 += r.qty2
      g.amt += r.total_amount
    }
    return groups
  }, [items, selectType])

  if (!open) return null

  const titleText =
    reportLang === "2"
      ? "Listing Stock On Hand"
      : reportLang === "3"
      ? "รายงานสินค้าคงเหลือ (Listing Stock On Hand)"
      : "รายงานสินค้าคงเหลือ"

  const modeLabel =
    selectType === "1"
      ? "เรียงตามรหัสสินค้า"
      : selectType === "3"
      ? "เรียงตามเลขตัวถัง"
      : selectType === "4"
      ? "เรียงตามคลัง / ใบสั่งขาย"
      : "เรียงตามคลังสินค้า"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานสินค้าคงเหลือ</h2>
            <p className="text-[11px] text-slate-500">
              {modeLabel} · {lot === "Y" ? "แยกล็อต" : "ไม่แยกล็อต"} · {items.length.toLocaleString()} รายการ
            </p>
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
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => printIsolatedIframe("icr210-print-sheet", "รายงานสินค้าคงเหลือ")}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr210-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">
                {monthYear ? `งวดเดือน: ${monthYear} | ` : ""}รูปแบบ: {modeLabel} | {lot === "Y" ? "แยกล็อต" : "ไม่แยกล็อต"}
              </div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>เวลา: {new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</div>
              <div>จำนวนรายการ: {items.length.toLocaleString()}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-center w-8">ลำดับ</th>
                <th className="text-left w-22">รหัสสินค้า</th>
                <th className="text-left">ชื่อสินค้า</th>
                <th className="text-left w-18">สี</th>
                <th className="text-center w-16">หน่วย</th>
                <th className="text-left w-28">เลขตัวถัง</th>
                <th className="text-left w-20">เลขเครื่อง</th>
                <th className="text-center w-12">คลัง</th>
                {lot === "Y" && <th className="text-center w-12">ล็อต</th>}
                {selectType === "2" && <th className="text-right w-20">ต้นทุน/หน่วย</th>}
                <th className="text-right w-14">จำนวน#1</th>
                <th className="text-right w-12">จำนวน#2</th>
                <th className="text-right w-22">มูลค่าทุน (บาท)</th>
                <th className="text-center w-16">วันที่รับ</th>
                {selectType === "4" && <th className="text-left w-36">ใบสั่งขาย / ลูกค้า</th>}
              </tr>
            </thead>
            <tbody>
              {grouped.map((g) => (
                <React.Fragment key={`grp-${g.key}`}>
                  {g.rows.map((r, idx) => (
                    <tr key={`pr-${r.item_code}-${r.frame_no}-${r.warehouse}-${r.lot_no}-${idx}`}>
                      <td className="text-center font-mono">{idx + 1}</td>
                      <td className="font-mono font-bold">{r.item_code}</td>
                      <td>{pickLangText(reportLang, r.item_name, r.item_name_en)}</td>
                      <td>{pickLangText(reportLang, r.color_name, r.color_name_en) || "-"}</td>
                      <td className="text-center">
                        {pickLangText(reportLang, r.unit, r.unit_en)}
                        {r.unit2 ? `/${pickLangText(reportLang, r.unit2, r.unit2_en)}` : ""}
                      </td>
                      <td className="font-mono">{r.frame_no || "-"}</td>
                      <td className="font-mono">{r.engine_no || "-"}</td>
                      <td className="text-center font-mono font-semibold">{r.warehouse}</td>
                      {lot === "Y" && <td className="text-center font-mono">{r.lot_no || "-"}</td>}
                      {selectType === "2" && <td className="text-right font-mono">{formatCurrency(r.unit_cost)}</td>}
                      <td className="text-right font-mono font-bold">{r.qty.toLocaleString()}</td>
                      <td className="text-right font-mono">{r.qty2.toLocaleString()}</td>
                      <td className="text-right font-mono font-semibold">{formatCurrency(r.total_amount)}</td>
                      <td className="text-center font-mono">{r.rec_date || "-"}</td>
                      {selectType === "4" && (
                        <td className="text-[9px]">
                          {r.so_no ? `${r.so_no} (${r.so_date}) ${r.cust_name}` : "-"}
                        </td>
                      )}
                    </tr>
                  ))}
                  <tr className="sub-row">
                    <td colSpan={8 + (lot === "Y" ? 1 : 0) + (selectType === "2" ? 1 : 0)} className="text-right">
                      รวมกลุ่ม {g.label} ({g.rows.length} รายการ)
                    </td>
                    <td className="text-right font-mono">{g.qty1.toLocaleString()}</td>
                    <td className="text-right font-mono">{g.qty2.toLocaleString()}</td>
                    <td className="text-right font-mono">{formatCurrency(g.amt)}</td>
                    <td colSpan={selectType === "4" ? 2 : 1} />
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="tot-row">
                <td colSpan={8 + (lot === "Y" ? 1 : 0) + (selectType === "2" ? 1 : 0)} className="text-right">
                  รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)
                </td>
                <td className="text-right font-mono">{totalQty.toLocaleString()}</td>
                <td className="text-right font-mono">{totalQty2.toLocaleString()}</td>
                <td className="text-right font-mono">{formatCurrency(totalAmount)}</td>
                <td colSpan={selectType === "4" ? 2 : 1} />
              </tr>
            </tfoot>
          </table>

          {selectType === "3" && (
            <div className="mt-2 flex flex-wrap gap-4 text-[10px] font-mono bg-slate-50 border border-slate-300 px-3 py-1.5">
              <span>กลุ่ม 1: {formatCurrency(classTotals["1"] || 0)}</span>
              <span>กลุ่ม 2: {formatCurrency(classTotals["2"] || 0)}</span>
              <span>กลุ่ม 3: {formatCurrency(classTotals["3"] || 0)}</span>
              <span>กลุ่ม 4: {formatCurrency(classTotals["4"] || 0)}</span>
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
