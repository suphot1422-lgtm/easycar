"use client"

import React, { useEffect } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatDocNo } from "@/lib/utils"
import { fmtThaiMoney } from "../_shared/redUtils"
import { PrintCancelData, PrintPayload, PrintReceiptData } from "./types"

interface Props {
  open: boolean
  data: PrintPayload | null
  onClose: () => void
}

function printA4Portrait(elementId: string, title: string): void {
  if (typeof window === "undefined") return
  const element = document.getElementById(elementId)
  if (!element) return

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = "794px"
  iframe.style.height = "1123px"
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
          @page { size: A4 portrait; margin: 10mm 12mm; }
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

function ReceiptDocumentBody({ data }: { data: PrintReceiptData }) {
  const isVatSplit = data.form_type === "RPM211PT"
  const docCode = data.receipt_no || `${data.receipt_prefix || ""}${data.doc_no_fmt}`

  return (
    <div className="bg-white text-black p-7 border border-slate-300 shadow-sm space-y-4 text-xs leading-relaxed">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
        <div>
          <div className="text-base font-bold">{data.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
          {data.tax_branch_label ? (
            <div className="text-xs text-slate-700">{data.tax_branch_label}</div>
          ) : data.branch_tax_title ? (
            <div className="text-xs text-slate-700">{data.branch_tax_title}</div>
          ) : null}
          <div className="text-sm font-bold mt-1">
            {data.title || "ใบรับเงินแทน"}
          </div>
        </div>
        <div className="text-right space-y-0.5">
          {data.is_reprint && (
            <div className="inline-block border border-rose-600 text-rose-700 font-bold px-2 py-0.5 rounded text-[11px] mb-1">
              * พิมพ์ซ้ำ *
            </div>
          )}
          <div className="font-mono font-bold text-sm">เลขที่: {docCode}</div>
          <div className="font-mono">วันที่รับเงิน: {data.receipt_date}</div>
          <div className="font-mono">เลขที่ใบคำขอ: {data.order_no_fmt || data.order_no || "-"}</div>
          {!isVatSplit && (
            <div className="text-[11px] text-slate-600 font-mono">
              พิมพ์วันที่: {data.print_date} {data.print_time}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 border border-slate-300 rounded p-3">
        <div className="space-y-1">
          <div>
            <span className="font-bold">ชื่อลูกค้า: </span>
            <span>{data.customer_name}</span>{" "}
            <span className="font-mono text-slate-600">({data.customer_code})</span>
          </div>
          {isVatSplit && (
            <div>
              <span className="font-bold">เลขประจำตัวผู้เสียภาษี: </span>
              <span className="font-mono">{data.customer_tax_id || "-"}</span>
            </div>
          )}
          <div>
            <span className="font-bold">ที่อยู่ปัจจุบัน: </span>
            <span>{data.present_address || "-"}</span>
            {data.present_phone && <span className="ml-2">โทร. {data.present_phone}</span>}
          </div>
          {data.reg_address && (
            <div>
              <span className="font-bold">ที่อยู่ทะเบียนบ้าน/บริษัท: </span>
              <span>{data.reg_address}</span>
              {data.reg_phone && <span className="ml-2">โทร. {data.reg_phone}</span>}
            </div>
          )}
        </div>
        <div className="space-y-1 border-l border-slate-200 pl-3">
          <div>
            <span className="font-bold">ยี่ห้อ / รุ่นรถ: </span>
            <span>{[data.brand_name, data.product_name].filter(Boolean).join(" ") || "-"}</span>
          </div>
          <div>
            <span className="font-bold">สีรถ: </span>
            <span>{data.color_name || "-"}</span>
          </div>
          <div>
            <span className="font-bold">เลขเครื่องยนต์: </span>
            <span className="font-mono">{data.engine_no || "-"}</span>
          </div>
          <div>
            <span className="font-bold">เลขตัวถัง: </span>
            <span className="font-mono">{data.chassis_no || "-"}</span>
          </div>
          {data.reg_car && (
            <div>
              <span className="font-bold">ทะเบียนรถ: </span>
              <span className="font-mono">{data.reg_car}</span>
            </div>
          )}
        </div>
      </div>

      <table className="w-full border border-slate-400 text-xs">
        <thead className="bg-slate-100">
          <tr>
            <th className="border border-slate-400 px-3 py-2 text-center w-12">ที่</th>
            <th className="border border-slate-400 px-3 py-2 text-left">รายการ</th>
            <th className="border border-slate-400 px-3 py-2 text-right w-36">จำนวนเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((line, idx) => (
            <tr key={idx}>
              <td className="border border-slate-400 px-3 py-2 text-center font-mono">{idx + 1}</td>
              <td className="border border-slate-400 px-3 py-2">{line.description}</td>
              <td className="border border-slate-400 px-3 py-2 text-right font-mono">
                {fmtThaiMoney(line.amount)}
              </td>
            </tr>
          ))}
          {isVatSplit && (
            <>
              <tr className="bg-slate-50">
                <td colSpan={2} className="border border-slate-400 px-3 py-1.5 text-right font-semibold">
                  มูลค่าสินค้า/บริการก่อนภาษีมูลค่าเพิ่ม
                </td>
                <td className="border border-slate-400 px-3 py-1.5 text-right font-mono font-semibold">
                  {fmtThaiMoney(data.subtotal_ex_vat)}
                </td>
              </tr>
              <tr className="bg-slate-50">
                <td colSpan={2} className="border border-slate-400 px-3 py-1.5 text-right font-semibold">
                  ภาษีมูลค่าเพิ่ม 7%
                </td>
                <td className="border border-slate-400 px-3 py-1.5 text-right font-mono font-semibold">
                  {fmtThaiMoney(data.vat_amount)}
                </td>
              </tr>
            </>
          )}
          <tr className="bg-slate-100 font-bold">
            <td colSpan={2} className="border border-slate-400 px-3 py-2">
              <div className="flex justify-between items-center">
                <span>({data.thai_baht_text})</span>
                <span>รวมเงินทั้งสิ้น</span>
              </div>
            </td>
            <td className="border border-slate-400 px-3 py-2 text-right font-mono text-sm">
              {fmtThaiMoney(data.total_amount)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="border border-slate-300 rounded p-3 flex flex-wrap justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <div>
            <span className="font-bold">ชำระโดย: </span>
            <span>{data.payment_method_label}</span>
            {data.bank_code && (
              <span className="ml-2">
                ธนาคาร {data.bank_code} {data.bank_name ? `(${data.bank_name})` : ""}
              </span>
            )}
          </div>
          {data.cheque_no && (
            <div className="font-mono">
              เลขที่เช็ค/อ้างอิง: {data.cheque_no} {data.cheque_date ? `· ลงวันที่ ${data.cheque_date}` : ""}
            </div>
          )}
          {data.remark && (
            <div>
              <span className="font-bold">หมายเหตุ: </span>
              <span>{data.remark}</span>
            </div>
          )}
        </div>
        <div className="text-right text-[11px] text-slate-600 font-mono self-end">
          วันที่พิมพ์: {data.print_date} {data.print_time}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-12 pt-8 text-center text-xs">
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-8" />
          <div className="mt-1.5 font-semibold">ผู้รับเงิน</div>
          <div className="text-[11px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
        <div>
          <div className="border-b border-dotted border-slate-500 h-7 mx-8" />
          <div className="mt-1.5 font-semibold">ผู้มีอำนาจลงนาม / หัวหน้าสำนักงาน</div>
          <div className="text-[11px] text-slate-500">วันที่ ......./......./.......</div>
        </div>
      </div>
    </div>
  )
}

function CancelReportBody({ data }: { data: PrintCancelData }) {
  const sigs = data.signatures?.length >= 3 ? data.signatures : ["ผู้จัดทำ", "หัวหน้าสำนักงาน", "ผู้จัดการสาขา"]

  return (
    <div className="bg-white text-black p-7 border border-slate-300 shadow-sm space-y-4 text-xs leading-relaxed">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
        <div>
          <div className="text-base font-bold">{data.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
          <div className="text-xs text-slate-700">
            สาขา {data.branch_code} {data.branch_name}
          </div>
          <div className="text-sm font-bold text-rose-700 mt-1">
            รายงานยกเลิกใบรับเงินมัดจำป้ายแดง
          </div>
        </div>
        <div className="text-right font-mono space-y-0.5">
          <div className="font-bold text-sm">เลขที่ใบรับเงิน: {data.doc_no_fmt}</div>
          <div>วันที่รับเงินเดิม: {data.receipt_date}</div>
          <div>วันที่ยกเลิก: {data.cancel_date}</div>
          <div className="text-[11px] text-slate-600">
            วันที่พิมพ์: {data.print_date} {data.print_time}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border border-slate-300 rounded p-3">
        <div>
          <span className="font-bold">ลูกค้า: </span>
          <span>
            {data.customer_code} — {data.customer_name}
          </span>
        </div>
        <div>
          <span className="font-bold">ประเภทเงินรับ: </span>
          <span>{data.receipt_type_name || "เงินมัดจำป้ายแดง"}</span>
        </div>
        <div>
          <span className="font-bold">เลขที่ใบคำขอ / วันที่: </span>
          <span className="font-mono">
            {data.order_no_fmt || formatDocNo(data.order_no)} {data.order_date ? `(${data.order_date})` : ""}
          </span>
        </div>
        <div>
          <span className="font-bold">บัญชีธนาคาร: </span>
          <span>
            {data.bank_code} {data.bank_name ? `— ${data.bank_name}` : ""}
            {data.bank_account_no ? ` (${data.bank_account_no})` : ""}
          </span>
        </div>
        {data.remark && (
          <div className="col-span-2">
            <span className="font-bold">หมายเหตุ: </span>
            <span>{data.remark}</span>
          </div>
        )}
      </div>

      <table className="w-full border border-slate-400 text-xs">
        <thead className="bg-slate-100">
          <tr>
            <th className="border border-slate-400 px-2.5 py-2 text-center w-12">ลำดับ</th>
            <th className="border border-slate-400 px-2.5 py-2 text-center w-28">ทะเบียนป้ายแดง</th>
            <th className="border border-slate-400 px-2.5 py-2 text-left w-32">จังหวัด</th>
            <th className="border border-slate-400 px-2.5 py-2 text-left">รายละเอียดการยกเลิก</th>
            <th className="border border-slate-400 px-2.5 py-2 text-right w-32">จำนวนเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((it, idx) => (
            <tr key={idx}>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-mono">{it.seq}</td>
              <td className="border border-slate-400 px-2.5 py-2 text-center font-mono font-bold">
                {it.plate_no}
              </td>
              <td className="border border-slate-400 px-2.5 py-2">{it.province_name}</td>
              <td className="border border-slate-400 px-2.5 py-2">{it.description}</td>
              <td className="border border-slate-400 px-2.5 py-2 text-right font-mono">
                {fmtThaiMoney(it.amount)}
              </td>
            </tr>
          ))}
          <tr className="bg-slate-100 font-bold">
            <td colSpan={4} className="border border-slate-400 px-2.5 py-2">
              <div className="flex justify-between">
                <span>({data.thai_baht_text})</span>
                <span>รวมยอดยกเลิกทั้งสิ้น</span>
              </div>
            </td>
            <td className="border border-slate-400 px-2.5 py-2 text-right font-mono text-sm">
              {fmtThaiMoney(data.total_amount)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs">
        {sigs.slice(0, 3).map((label, i) => (
          <div key={i}>
            <div className="border-b border-dotted border-slate-500 h-7 mx-3" />
            <div className="mt-1.5 font-semibold">{label}</div>
            <div className="text-[11px] text-slate-500">วันที่ ......./......./.......</div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Rpm210PrintModal({ open, data, onClose }: Props) {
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
  const elementId = `rpm210-print-area-${data.doc_no}`
  const titleText =
    data.form_type === "CRM222P"
      ? `รายงานยกเลิกใบรับเงินมัดจำ-${data.doc_no_fmt}`
      : `ใบรับเงินมัดจำป้ายแดง-${data.doc_no_fmt}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="text-sm font-bold">
            ตัวอย่างเอกสารก่อนพิมพ์ —{" "}
            {data.form_type === "CRM222P"
              ? "รายงานยกเลิกใบรับเงินมัดจำป้ายแดง"
              : "ใบรับเงินมัดจำป้ายแดง"}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => printA4Portrait(elementId, titleText)}
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              สั่งพิมพ์เอกสาร (A4)
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto bg-slate-100">
          <div id={elementId} className="max-w-[780px] mx-auto">
            {data.form_type === "CRM222P" ? (
              <CancelReportBody data={data} />
            ) : (
              <ReceiptDocumentBody data={data} />
            )}
          </div>
        </div>

        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </div>
    </div>
  )
}
