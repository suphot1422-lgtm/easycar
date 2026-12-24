"use client"

import React, { useEffect, useState } from "react"
import { FileCheck2, FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { fmtThaiInt, fmtThaiMoney } from "../_shared/redUtils"
import { PrintReturnData, Rpm231pData, Rpr230pData, Rpr230pItem } from "./types"

interface Props {
  open: boolean
  data: PrintReturnData | null
  onClose: () => void
}

function printHtmlElement(
  elementId: string,
  title: string,
  orientation: "landscape" | "portrait"
): void {
  if (typeof window === "undefined") return
  const element = document.getElementById(elementId)
  if (!element) return

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = orientation === "landscape" ? "1123px" : "794px"
  iframe.style.height = orientation === "landscape" ? "794px" : "1123px"
  iframe.style.border = "0"
  iframe.style.opacity = "0"
  iframe.style.pointerEvents = "none"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  const styles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
    .map((el) => el.outerHTML)
    .join("\n")

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${styles}
        <style>
          @page { size: A4 ${orientation}; margin: 10mm; }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: 'Sarabun', 'Inter', -apple-system, sans-serif !important;
          }
          #printable-area { width: 100% !important; margin: 0 !important; padding: 0 !important; }
          table { width: 100% !important; border-collapse: collapse !important; }
        </style>
      </head>
      <body>
        <div id="printable-area">${element.innerHTML}</div>
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }
  }, 400)
}

function ClearingRowsTable({
  items,
  emptyText,
}: {
  items: Rpr230pItem[]
  emptyText: string
}) {
  return (
    <table className="w-full border border-slate-400 text-[10px]">
      <thead className="bg-slate-100">
        <tr>
          <th className="border border-slate-400 px-1 py-1.5 text-center w-8">ลำดับ</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-left">รุ่นรถ</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขใบจอง</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขเครื่อง</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขตัวถัง</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-left">ชื่อลูกค้า</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขใบกำกับภาษี</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">วันที่ใบกำกับ</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">เลขใบรับมัดจำ</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">วันที่รับ</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-center">ป้ายแดง</th>
          <th className="border border-slate-400 px-1.5 py-1.5 text-right">จำนวนเงิน</th>
        </tr>
      </thead>
      <tbody>
        {items.length === 0 ? (
          <tr>
            <td colSpan={12} className="border border-slate-400 px-2 py-3 text-center text-slate-500">
              {emptyText}
            </td>
          </tr>
        ) : (
          items.map((it, idx) => (
            <tr key={idx}>
              <td className="border border-slate-400 px-1 py-1 text-center font-mono">{it.seq || idx + 1}</td>
              <td className="border border-slate-400 px-1.5 py-1">{it.product_name || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.cust_order || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.engine_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.chassis_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1">{it.customer_name || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.tax_inv_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.tax_inv_date || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.adv_rec_no || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">{it.adv_rec_date || "-"}</td>
              <td className="border border-slate-400 px-1.5 py-1 text-center font-mono font-bold">
                {it.red_plate || "-"}
              </td>
              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                {fmtThaiMoney(it.amount)}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  )
}

function ClearingVoucherBody({ data }: { data: Rpr230pData }) {
  const grandTotal = Number(data.clearing_total || 0) + Number(data.balance_total || 0)
  return (
    <div className="bg-white text-black p-6 border border-slate-300 shadow-sm space-y-4 text-[11px] leading-snug">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-2.5">
        <div>
          <div className="text-sm font-bold">{data.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
          <div className="text-xs text-slate-700">
            สาขา {data.branch_code} {data.branch_name}
          </div>
          <div className="text-sm font-bold mt-1">
            {data.report_title || "รายงานเคลียร์เงินทดรองจ่าย ค่ามัดจำป้ายแดง"}
          </div>
        </div>
        <div className="text-right font-mono space-y-0.5 text-[11px]">
          <div className="font-bold text-xs">เลขที่ใบสำคัญคืนทดรอง: {data.doc_no_fmt}</div>
          <div>อ้างอิงใบเบิกทดรอง: {data.adv_doc_no_fmt || data.adv_doc_no || "-"}</div>
          <div>วันที่เอกสาร: {data.as_date}</div>
          <div className="text-slate-600">
            พิมพ์วันที่: {data.print_date} {data.print_time}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-xs bg-slate-100 border border-slate-300 px-2.5 py-1 flex justify-between">
          <span>ส่วนที่ 1 : รายการคืนเงินทดรองจ่าย</span>
          <span className="font-mono">{fmtThaiInt(data.clearing_items.length)} คัน</span>
        </div>
        <ClearingRowsTable
          items={data.clearing_items}
          emptyText="* ไม่มีรายการคืนเงินทดรองจ่าย *"
        />
        <div className="flex justify-between items-center border border-slate-400 bg-slate-50 px-2.5 py-1.5 font-bold text-[11px]">
          <span>({data.thai_baht_text})</span>
          <span>
            รวมรายการคืนเงินทดรองจ่าย ({fmtThaiInt(data.clearing_items.length)} คัน) :{" "}
            <span className="font-mono text-xs">{fmtThaiMoney(data.clearing_total)} บาท</span>
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-xs bg-slate-100 border border-slate-300 px-2.5 py-1 flex justify-between">
          <span>ส่วนที่ 2 : รายการเงินทดรองจ่ายคงเหลือในใบเบิกเดียวกัน</span>
          <span className="font-mono">{fmtThaiInt(data.balance_items.length)} คัน</span>
        </div>
        <ClearingRowsTable
          items={data.balance_items}
          emptyText="* ไม่มีรายการเงินทดรองจ่ายคงเหลือในใบเบิกนี้ *"
        />
        <div className="flex justify-between items-center border border-slate-400 bg-slate-50 px-2.5 py-1.5 font-bold text-[11px]">
          <span>
            รวมเงินทดรองจ่ายคงเหลือ ({fmtThaiInt(data.balance_items.length)} คัน) :{" "}
            <span className="font-mono">{fmtThaiMoney(data.balance_total)} บาท</span>
          </span>
          <span>
            ยอดรวมตามใบเบิกทดรองทั้งสิ้น :{" "}
            <span className="font-mono text-xs">{fmtThaiMoney(grandTotal)} บาท</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-10 pt-7 text-center text-xs">
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-4" />
          <div className="mt-1.5 font-semibold">ผู้จัดทำ / ผู้ขอเคลียร์</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-4" />
          <div className="mt-1.5 font-semibold">ผู้ตรวจสอบ / บัญชี</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-4" />
          <div className="mt-1.5 font-semibold">ผู้อนุมัติ</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
      </div>
    </div>
  )
}

function CreditNoteBody({ cn }: { cn: Rpm231pData }) {
  const { totals } = cn
  return (
    <div className="bg-white text-black p-7 border border-slate-300 shadow-sm space-y-4 text-[11.5px] leading-snug">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
        <div className="space-y-0.5 max-w-[65%]">
          <div className="text-sm font-bold">{cn.company_name_th}</div>
          <div className="text-[11px] text-slate-700">{cn.company_address_th}</div>
          <div className="text-[11px] text-slate-700">
            {cn.branch_label} · เลขประจำตัวผู้เสียภาษี {cn.company_tax_id}
          </div>
        </div>
        <div className="text-right space-y-0.5">
          <div className="text-base font-bold text-slate-900">
            {cn.title_th || "ใบลดหนี้คืนเงินมัดจำป้ายแดง"}
          </div>
          <div className="text-xs font-mono font-bold">เลขที่: {cn.doc_no_display}</div>
          <div className="text-xs font-mono">วันที่: {cn.doc_date}</div>
          {cn.warehouse && <div className="text-[11px] text-slate-600">คลัง/สาขา: {cn.warehouse}</div>}
        </div>
      </div>

      <div className="border border-slate-400 rounded p-3 bg-slate-50/70 space-y-1">
        <div className="flex justify-between gap-4">
          <div>
            <span className="text-slate-600">นามลูกค้า: </span>
            <strong className="text-slate-900">{cn.customer_name || "-"}</strong>
          </div>
          <div className="font-mono">
            <span className="text-slate-600">รหัสลูกค้า: </span>
            <strong>{cn.customer_code || "-"}</strong>
          </div>
        </div>
        <div>
          <span className="text-slate-600">ที่อยู่: </span>
          <span>{cn.customer_address || "-"}</span>
        </div>
        <div className="font-mono">
          <span className="text-slate-600">เลขประจำตัวผู้เสียภาษี: </span>
          <span>{cn.customer_tax_id || "-"}</span>
        </div>
      </div>

      <table className="w-full border border-slate-400 text-[11px]">
        <thead className="bg-slate-100">
          <tr>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center w-10">ลำดับ</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">รายการ</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">เลขตัวถัง / เลขเครื่อง</th>
            <th className="border border-slate-400 px-2 py-1.5 text-center">ใบกำกับภาษีเดิม</th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center w-12">จำนวน</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">จำนวนเงิน (ก่อนภาษี)</th>
          </tr>
        </thead>
        <tbody>
          {cn.items.map((it, idx) => (
            <tr key={idx}>
              <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono">
                {it.seq || idx + 1}
              </td>
              <td className="border border-slate-400 px-2 py-1.5">{it.description}</td>
              <td className="border border-slate-400 px-2 py-1.5 font-mono text-[10.5px]">
                <div>ตัวถัง: {it.chassis_no || it.frame_no || "-"}</div>
                <div className="text-slate-600">เครื่อง: {it.engine_no || "-"}</div>
                {it.serial_no && (
                  <div className="text-slate-600">หมายเลขเครื่อง/รุ่น: {it.serial_no}</div>
                )}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                {it.ref_invoice || "-"}
              </td>
              <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono">
                {fmtThaiInt(it.qty || 1)}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-right font-mono font-semibold">
                {fmtThaiMoney(it.amount_ex_vat)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-12 gap-4 items-start">
        <div className="col-span-7 border border-slate-400 rounded p-3 space-y-2">
          <div>
            <div className="text-slate-600 font-semibold">เหตุผลในการออกใบลดหนี้:</div>
            <div className="mt-0.5 font-medium text-slate-900">{cn.reason || "-"}</div>
          </div>
          <div className="pt-2 border-t border-slate-300 font-semibold text-slate-900">
            จำนวนเงินตัวอักษร: ({totals.thai_baht_text})
          </div>
        </div>

        <div className="col-span-5 border border-slate-400 rounded overflow-hidden text-[11px]">
          <div className="flex justify-between px-3 py-1.5 border-b border-slate-300">
            <span className="text-slate-700">มูลค่าตามใบกำกับภาษีเดิม</span>
            <span className="font-mono font-semibold">{fmtThaiMoney(totals.orig_invoice_amount)}</span>
          </div>
          <div className="flex justify-between px-3 py-1.5 border-b border-slate-300">
            <span className="text-slate-700">มูลค่าที่ถูกต้อง</span>
            <span className="font-mono font-semibold">{fmtThaiMoney(totals.correct_amount)}</span>
          </div>
          <div className="flex justify-between px-3 py-1.5 border-b border-slate-300">
            <span className="text-slate-700">ผลต่าง</span>
            <span className="font-mono font-semibold">{fmtThaiMoney(totals.diff_amount)}</span>
          </div>
          <div className="flex justify-between px-3 py-1.5 border-b border-slate-300">
            <span className="text-slate-700">ภาษีมูลค่าเพิ่ม {totals.vat_rate || 7}%</span>
            <span className="font-mono font-semibold">{fmtThaiMoney(totals.vat_amount)}</span>
          </div>
          <div className="flex justify-between px-3 py-2 bg-slate-100 font-bold text-xs">
            <span>รวมทั้งสิ้น</span>
            <span className="font-mono">{fmtThaiMoney(totals.grand_total)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-16 pt-10 text-center text-xs">
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-6" />
          <div className="mt-1.5 font-semibold">ผู้จัดทำ</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-6" />
          <div className="mt-1.5 font-semibold">ผู้อนุมัติ</div>
          <div className="text-[10px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
      </div>
    </div>
  )
}

export function Rpm230PrintModal({ open, data, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<"clearing" | "credit_note">("clearing")

  useEffect(() => {
    if (open && data) {
      setActiveTab("clearing")
    }
  }, [open, data])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open || !data) return null

  const { rpr230p, rpm231p } = data
  const effectiveTab = activeTab === "credit_note" && rpm231p ? "credit_note" : "clearing"
  const elementId =
    effectiveTab === "clearing"
      ? `rpm230-print-clearing-${rpr230p.doc_no}`
      : `rpm230-print-cn-${rpr230p.doc_no}`
  const printTitle =
    effectiveTab === "clearing"
      ? `ใบเคลียร์เงินทดรองจ่าย-${rpr230p.doc_no_fmt}`
      : `ใบลดหนี้คืนเงินมัดจำป้ายแดง-${rpm231p?.doc_no_display || rpr230p.doc_no_fmt}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold">
            พิมพ์เอกสารคืนเงินทดรองจ่าย — เลขที่ {rpr230p.doc_no_fmt}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() =>
                printHtmlElement(
                  elementId,
                  printTitle,
                  effectiveTab === "clearing" ? "landscape" : "portrait"
                )
              }
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              {effectiveTab === "clearing"
                ? "สั่งพิมพ์ใบเคลียร์เงินทดรอง (แนวนอน A4)"
                : "สั่งพิมพ์ใบลดหนี้ (แนวตั้ง A4)"}
            </Button>
          </div>
        </div>

        <div className="px-5 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("clearing")}
              className={cn(
                "px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 border transition-colors",
                effectiveTab === "clearing"
                  ? "bg-rose-700 text-white border-rose-700"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              1. ใบเคลียร์เงินทดรองจ่าย
            </button>
            {rpm231p && (
              <button
                type="button"
                onClick={() => setActiveTab("credit_note")}
                className={cn(
                  "px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 border transition-colors",
                  effectiveTab === "credit_note"
                    ? "bg-rose-700 text-white border-rose-700"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                )}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                2. ใบลดหนี้คืนเงินมัดจำป้ายแดง ({rpm231p.doc_no_display})
              </button>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            ยอดรวมคืนทดรอง:{" "}
            <strong className="font-mono text-rose-700">{fmtThaiMoney(rpr230p.clearing_total)} บาท</strong>
          </div>
        </div>

        <div className="p-5 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex-1">
          <div
            id={elementId}
            className={effectiveTab === "clearing" ? "max-w-[1060px] mx-auto" : "max-w-[760px] mx-auto"}
          >
            {effectiveTab === "clearing" ? (
              <ClearingVoucherBody data={rpr230p} />
            ) : (
              rpm231p && <CreditNoteBody cn={rpm231p} />
            )}
          </div>
        </div>

        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </div>
    </div>
  )
}
