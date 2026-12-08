"use client"

import React, { useMemo, useState } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency, cn } from "@/lib/utils"
import { CHECK_COLUMN_LABELS, ReconciliationItem } from "./types"

interface Icr120PrintModalProps {
  open: boolean
  onClose: () => void
  companyLabel: string
  checkType: string
  warehouseLabel: string
  items: ReconciliationItem[]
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
    th, td { border: 1px solid #475569; padding: 3px 4px; }
    th { background: #f1f5f9 !important; font-weight: bold; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .font-bold { font-weight: bold; }
    .var-row td { background: #fff1f2 !important; }
    .text-rose { color: #be123c !important; font-weight: bold; }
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

export function Icr120PrintModal({
  open,
  onClose,
  companyLabel,
  checkType,
  warehouseLabel,
  items,
}: Icr120PrintModalProps) {
  const [onlyVariance, setOnlyVariance] = useState(true)
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")

  const printRows = useMemo(
    () => (onlyVariance ? items.filter((r) => r.audit_status === "VARIANCE") : items),
    [items, onlyVariance]
  )

  if (!open) return null

  const colLabels = CHECK_COLUMN_LABELS[checkType] || CHECK_COLUMN_LABELS["1"]
  const isAll = checkType === "ALL"

  const pickText = (th: string, en: string) => {
    if (reportLang === "2") return en || th
    if (reportLang === "3") return th && en && th !== en ? `${th} / ${en}` : th || en
    return th || en
  }

  const titleText =
    reportLang === "2"
      ? "Day End Cross Check Stock For Unequal Balance"
      : reportLang === "3"
      ? "รายงานเปรียบเทียบแฟ้มต่างๆในระบบสินค้า (Day End Cross Check Stock)"
      : "รายงานเปรียบเทียบแฟ้มต่างๆในระบบสินค้า"

  const sumLeftQty = printRows.reduce((s, x) => s + x.left_qty1, 0)
  const sumLeftCost = printRows.reduce((s, x) => s + x.left_cost, 0)
  const sumRightQty = printRows.reduce((s, x) => s + x.right_qty1, 0)
  const sumRightCost = printRows.reduce((s, x) => s + x.right_cost, 0)
  const sumDiffQty = printRows.reduce((s, x) => s + x.diff_qty1, 0)
  const sumDiffCost = printRows.reduce((s, x) => s + x.diff_cost, 0)

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              ตัวอย่างก่อนพิมพ์ — รายงานเปรียบเทียบแฟ้มต่างๆ
            </h2>
            <p className="text-[11px] text-slate-500">
              {colLabels.title} · {printRows.length.toLocaleString()} รายการ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyVariance}
                onChange={(e) => setOnlyVariance(e.target.checked)}
                className="rounded border-slate-300"
              />
              พิมพ์เฉพาะรายการที่มีผลต่าง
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
            <Button
              size="sm"
              className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => printIsolatedIframe("icr120-print-sheet", "รายงานเปรียบเทียบแฟ้มต่างๆ")}
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="icr120-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[10px]">
          <div className="flex justify-between items-start pb-2 border-b-2 border-slate-800 mb-2">
            <div>
              <div className="text-sm font-bold">{companyLabel}</div>
              <div className="text-xs font-semibold mt-0.5">{titleText}</div>
              <div className="text-[10px] text-slate-600 mt-0.5">
                คู่แฟ้ม: {colLabels.title} | คลังสินค้า: {warehouseLabel} | แสดง:{" "}
                {onlyVariance ? "เฉพาะรายการที่มีผลต่าง" : "ทุกรายการ"}
              </div>
            </div>
            <div className="text-right text-[10px] font-mono space-y-0.5">
              <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
              <div>เวลา: {new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</div>
              <div>จำนวนรายการ: {printRows.length.toLocaleString()}</div>
            </div>
          </div>

          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th rowSpan={2} className="text-center w-8">ลำดับ</th>
                {isAll && <th rowSpan={2} className="text-left w-28">คู่แฟ้ม</th>}
                <th rowSpan={2} className="text-left w-20">รหัสสินค้า</th>
                <th rowSpan={2} className="text-left">ชื่อสินค้า</th>
                <th rowSpan={2} className="text-left w-16">สี</th>
                <th rowSpan={2} className="text-center w-16">หน่วย</th>
                <th rowSpan={2} className="text-left w-28">เลขตัวถัง</th>
                <th rowSpan={2} className="text-center w-12">คลัง</th>
                <th colSpan={3} className="text-center">{colLabels.leftTitle}</th>
                <th colSpan={3} className="text-center">{colLabels.rightTitle}</th>
                <th rowSpan={2} className="text-right w-14">ผลต่างจำนวน</th>
                <th rowSpan={2} className="text-right w-20">ผลต่างมูลค่า</th>
                <th rowSpan={2} className="text-center w-10">สถานะ</th>
              </tr>
              <tr className="bg-slate-100">
                <th className="text-right w-12">จำนวน#1</th>
                <th className="text-right w-10">จำนวน#2</th>
                <th className="text-right w-20">มูลค่าทุน</th>
                <th className="text-right w-12">จำนวน#1</th>
                <th className="text-right w-10">จำนวน#2</th>
                <th className="text-right w-20">มูลค่าทุน</th>
              </tr>
            </thead>
            <tbody>
              {printRows.length === 0 ? (
                <tr>
                  <td colSpan={isAll ? 17 : 16} className="py-8 text-center text-slate-500">
                    ไม่พบรายการที่ต้องแสดง
                  </td>
                </tr>
              ) : (
                printRows.map((r, idx) => {
                  const isVar = r.audit_status === "VARIANCE"
                  return (
                    <tr key={`pr-${r.check_type}-${r.item_code}-${r.frame_no}-${r.warehouse}-${idx}`} className={isVar ? "var-row" : ""}>
                      <td className="text-center font-mono">{idx + 1}</td>
                      {isAll && <td className="text-[9px]">{r.check_label}</td>}
                      <td className="font-mono font-bold">{r.item_code}</td>
                      <td>{pickText(r.item_name, r.item_name_en)}</td>
                      <td>{pickText(r.color_name, r.color_name_en) || "-"}</td>
                      <td className="text-center">
                        {pickText(r.unit1, r.unit1_en)}
                        {r.unit2 ? `/${pickText(r.unit2, r.unit2_en)}` : ""}
                      </td>
                      <td className="font-mono">{r.frame_no || "-"}</td>
                      <td className="text-center font-mono font-semibold">{r.warehouse}</td>
                      <td className="text-right font-mono">{r.left_qty1.toLocaleString()}</td>
                      <td className="text-right font-mono">{r.left_qty2.toLocaleString()}</td>
                      <td className="text-right font-mono">{formatCurrency(r.left_cost)}</td>
                      <td className="text-right font-mono font-bold">{r.right_qty1.toLocaleString()}</td>
                      <td className="text-right font-mono">{r.right_qty2.toLocaleString()}</td>
                      <td className="text-right font-mono">{formatCurrency(r.right_cost)}</td>
                      <td className={cn("text-right font-mono", isVar && "text-rose")}>
                        {r.diff_qty1 > 0 ? `+${r.diff_qty1}` : r.diff_qty1}
                      </td>
                      <td className={cn("text-right font-mono", isVar && "text-rose")}>
                        {formatCurrency(r.diff_cost)}
                      </td>
                      <td className={cn("text-center font-mono font-bold", isVar && "text-rose")}>
                        {isVar ? "***" : "ตรง"}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            <tfoot>
              <tr className="tot-row">
                <td colSpan={isAll ? 8 : 7} className="text-right">
                  รวมทั้งสิ้น ({printRows.length.toLocaleString()} รายการ)
                </td>
                <td className="text-right font-mono">{sumLeftQty.toLocaleString()}</td>
                <td />
                <td className="text-right font-mono">{formatCurrency(sumLeftCost)}</td>
                <td className="text-right font-mono">{sumRightQty.toLocaleString()}</td>
                <td />
                <td className="text-right font-mono">{formatCurrency(sumRightCost)}</td>
                <td className="text-right font-mono">{sumDiffQty > 0 ? `+${sumDiffQty}` : sumDiffQty}</td>
                <td className="text-right font-mono">{formatCurrency(sumDiffCost)}</td>
                <td />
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
