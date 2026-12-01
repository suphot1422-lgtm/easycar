"use client"

import React, { useRef, useEffect, useState } from "react"
import { Printer, X, FileText, ChevronLeft, ChevronRight } from "lucide-react"
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { formatCurrency, thaiBahtText, cn } from "@/lib/utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"

export interface VoucherPrintData {
  voucher_title: string // e.g. "ใบขออนุมัติการจ่ายเงิน (Approval Voucher)"
  doc_no: string | number
  doc_date: string
  ref_doc_no?: string
  due_date?: string
  payment_method?: string
  bank_name?: string
  cheque_no?: string
  cheque_date?: string
  payee_code?: string
  payee_name: string
  tax_id?: string
  payee_address?: string
  invoices?: Array<{
    seq_no?: number
    invoice_no: string
    invoice_date?: string
    department?: string
    amount: number
    wht_amount?: number
    net_amount: number
    narrative?: string
  }>
  gl_entries?: Array<{
    seq_no?: number
    account_code: string
    account_name: string
    debit_credit: string // "D" or "C"
    amount: number
    narrative?: string
  }>
  total_gross: number
  total_wht?: number
  net_amount: number
  narrative?: string
}

interface VoucherPrintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: VoucherPrintData | VoucherPrintData[] | null
}

function SingleVoucherSheet({ data, isMulti, index, total }: { data: VoucherPrintData; isMulti: boolean; index: number; total: number }) {
  const debitEntries = (data.gl_entries || []).filter(
    (g) => (g.debit_credit || "D").toUpperCase() === "D"
  )
  const creditEntries = (data.gl_entries || []).filter(
    (g) => (g.debit_credit || "").toUpperCase() === "C"
  )
  const totalDebit = debitEntries.reduce((sum, g) => sum + (g.amount || 0), 0)
  const totalCredit = creditEntries.reduce((sum, g) => sum + (g.amount || 0), 0)

  return (
    <div
      className="voucher-sheet w-full max-w-3xl bg-white text-slate-900 p-6 shadow-md border border-slate-200 min-h-[265mm] print:min-h-0 print:shadow-none print:border-none print:p-0 print:m-0 print:w-full"
      style={{ fontFamily: "'Sarabun', 'Inter', sans-serif" }}
    >
      {/* 1. Company Header */}
      <div className="border-b-2 border-slate-800 pb-2 mb-2.5">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              บริษัท ระยองอีซูซุเซลส์ จำกัด
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              RAYONG ISUZU SALES CO., LTD. (สำนักงานใหญ่ / สาขา 00)
            </p>
            <p className="text-[11px] text-slate-500">
              เลขประจำตัวผู้เสียภาษี: 0105517012921
            </p>
          </div>
          <div className="text-right">
            <div className="inline-block border-2 border-slate-800 px-3 py-1 font-bold text-base text-slate-900 bg-slate-50">
              {data.voucher_title}
            </div>
            <div className="text-xs font-mono font-bold mt-1 text-slate-700">
              เลขที่: <span className="text-indigo-900 text-sm">{data.doc_no}</span>
            </div>
            <div className="text-xs text-slate-600">
              วันที่: <span className="font-semibold">{data.doc_date}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Voucher Header Info */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs bg-slate-50/70 p-2.5 rounded border border-slate-200 mb-2.5">
        <div>
          <span className="text-slate-500 font-medium">จ่ายให้ (Pay To): </span>
          <span className="font-bold text-slate-900">
            {data.payee_name} {data.payee_code ? `(${data.payee_code})` : ""}
          </span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">เลขที่อ้างอิง (Ref No): </span>
          <span className="font-semibold text-slate-900">
            {data.ref_doc_no || "-"}
          </span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">เลขประจำตัวผู้เสียภาษี: </span>
          <span className="font-semibold text-slate-800">
            {data.tax_id || "-"}
          </span>
        </div>
        <div>
          <span className="text-slate-500 font-medium">วันครบกำหนด (Due Date): </span>
          <span className="font-semibold text-slate-800">
            {data.due_date || "-"}
          </span>
        </div>
        <div className="col-span-2">
          <span className="text-slate-500 font-medium">วิธีการชำระ: </span>
          <span className="font-semibold text-slate-800">
            {data.payment_method || "เช็ค / เงินฝากธนาคาร"}
            {data.bank_name ? ` • ธนาคาร: ${data.bank_name}` : ""}
            {data.cheque_no ? ` • เช็คเลขที่: ${data.cheque_no}` : ""}
            {data.cheque_date ? ` • วันที่ในเช็ค: ${data.cheque_date}` : ""}
          </span>
        </div>
        {data.narrative && (
          <div className="col-span-2">
            <span className="text-slate-500 font-medium">คำอธิบาย: </span>
            <span className="text-slate-800">{data.narrative}</span>
          </div>
        )}
      </div>

      {/* 3. Invoices / Slips Table (If present) */}
      {data.invoices && data.invoices.length > 0 && (
        <div className="mb-2.5">
          <div className="text-xs font-bold text-slate-700 mb-1">
            รายการใบแจ้งหนี้ / ใบกำกับภาษีที่ชำระ:
          </div>
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                <th className="py-1 px-2 border-r border-slate-300 w-10 text-center">ลำดับ</th>
                <th className="py-1 px-2 border-r border-slate-300 text-left">เลขที่ใบแจ้งหนี้</th>
                <th className="py-1 px-2 border-r border-slate-300 w-20 text-center">วันที่</th>
                <th className="py-1 px-2 border-r border-slate-300 text-left">รายละเอียด</th>
                <th className="py-1 px-2 border-r border-slate-300 w-24 text-right">ยอดก่อนภาษี</th>
                <th className="py-1 px-2 border-r border-slate-300 w-20 text-right">หัก ณ ที่จ่าย</th>
                <th className="py-1 px-2 w-24 text-right">ยอดสุทธิ</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((inv, idx) => (
                <tr key={idx} className="border-b border-slate-200">
                  <td className="py-1 px-2 border-r border-slate-200 text-center font-mono text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 font-mono font-semibold text-slate-800">
                    {inv.invoice_no}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 text-center font-mono text-slate-600">
                    {inv.invoice_date || "-"}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 text-slate-700 truncate max-w-[200px]">
                    {inv.narrative || "-"}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 text-right font-mono">
                    {formatCurrency(inv.amount)}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 text-right font-mono text-amber-700">
                    {formatCurrency(inv.wht_amount || 0)}
                  </td>
                  <td className="py-1 px-2 text-right font-mono font-bold text-slate-900">
                    {formatCurrency(inv.net_amount)}
                  </td>
                </tr>
              ))}
              {/* Invoice Totals */}
              <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
                <td colSpan={4} className="py-1 px-2 border-r border-slate-300 text-right">
                  รวมยอดใบแจ้งหนี้ ({data.invoices.length} รายการ)
                </td>
                <td className="py-1 px-2 border-r border-slate-300 text-right font-mono">
                  {formatCurrency(data.total_gross)}
                </td>
                <td className="py-1 px-2 border-r border-slate-300 text-right font-mono text-amber-700">
                  {formatCurrency(data.total_wht || 0)}
                </td>
                <td className="py-1 px-2 text-right font-mono text-slate-900">
                  {formatCurrency(data.net_amount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* 4. Accounting Entries (GL Distribution) */}
      <div className="mb-2.5">
        <div className="text-xs font-bold text-slate-700 mb-1">
          การบันทึกบัญชี (General Ledger Distribution):
        </div>
        <table className="w-full text-xs border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
              <th className="py-1 px-2 border-r border-slate-300 w-28 text-left">รหัสบัญชี</th>
              <th className="py-1 px-2 border-r border-slate-300 text-left">ชื่อผังบัญชี</th>
              <th className="py-1 px-2 border-r border-slate-300 text-left">คำอธิบายรายการ</th>
              <th className="py-1 px-2 border-r border-slate-300 w-28 text-right">เดบิต (Dr)</th>
              <th className="py-1 px-2 w-28 text-right">เครดิต (Cr)</th>
            </tr>
          </thead>
          <tbody>
            {(data.gl_entries || []).map((gl, idx) => {
              const isDr = (gl.debit_credit || "D").toUpperCase() === "D"
              return (
                <tr key={idx} className="border-b border-slate-200">
                  <td className="py-1 px-2 border-r border-slate-200 font-mono font-bold text-slate-800">
                    {gl.account_code}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200">
                    <span className={isDr ? "" : "pl-4 text-slate-700"}>
                      {gl.account_name}
                    </span>
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 text-slate-500 text-[11px]">
                    {gl.narrative || "-"}
                  </td>
                  <td className="py-1 px-2 border-r border-slate-200 text-right font-mono">
                    {isDr ? formatCurrency(gl.amount) : ""}
                  </td>
                  <td className="py-1 px-2 text-right font-mono">
                    {!isDr ? formatCurrency(gl.amount) : ""}
                  </td>
                </tr>
              );
            })}
            {/* Totals Row */}
            <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
              <td colSpan={3} className="py-1 px-2 border-r border-slate-300 text-right">
                รวมยอดเดบิต / เครดิต
              </td>
              <td className="py-1 px-2 border-r border-slate-300 text-right font-mono text-indigo-900">
                {formatCurrency(totalDebit || data.net_amount)}
              </td>
              <td className="py-1 px-2 text-right font-mono text-indigo-900">
                {formatCurrency(totalCredit || data.net_amount)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 5. Summary & Thai Baht Text */}
      <div className="summary-container border border-slate-300 rounded p-2.5 bg-slate-50/50 mb-3">
        <div className="flex justify-between items-center text-xs">
          <div>
            <span className="text-slate-500 font-medium">จำนวนเงินตัวอักษร: </span>
            <span className="font-bold text-slate-900 text-sm ml-1">
              ( {thaiBahtText(data.net_amount)} )
            </span>
          </div>
          <div className="text-right">
            <span className="text-slate-500 font-medium mr-2">ยอดเงินสุทธิ:</span>
            <span className="font-mono font-bold text-base text-indigo-950">
              {formatCurrency(data.net_amount)} บาท
            </span>
          </div>
        </div>
      </div>

      {/* 6. Official Signature Boxes (7 Positions from AS/400 APR260PT) */}
      <div className="signature-container border border-slate-300 rounded p-2.5 space-y-2">
        {/* Row 1: Prepared By & Checked By (3 Columns) */}
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="flex flex-col justify-between h-16 border-r border-slate-200 pr-2">
            <span className="font-bold text-slate-700">ผู้จัดทำ (ผู้จัดการฝ่ายจัดซื้อ/บุคคล)</span>
            <div className="border-b border-dashed border-slate-400 mx-2"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
          <div className="flex flex-col justify-between h-16 border-r border-slate-200 pr-2">
            <span className="font-bold text-slate-700">ผู้ตรวจสอบ (ฝ่ายบัญชี/การเงิน)</span>
            <div className="border-b border-dashed border-slate-400 mx-2"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
          <div className="flex flex-col justify-between h-16">
            <span className="font-bold text-slate-700">ผู้ตรวจสอบ (ผู้จัดการบัญชี/การเงิน)</span>
            <div className="border-b border-dashed border-slate-400 mx-2"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
        </div>
        {/* Row 2: Approved By (4 Columns) */}
        <div className="grid grid-cols-4 gap-2 text-center text-xs pt-1.5 border-t border-slate-200">
          <div className="flex flex-col justify-between h-16 border-r border-slate-200 pr-1">
            <span className="font-bold text-slate-700 text-[11px]">ผู้อนุมัติ (ผู้จัดการศูนย์บริการ)</span>
            <div className="border-b border-dashed border-slate-400 mx-1"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
          <div className="flex flex-col justify-between h-16 border-r border-slate-200 pr-1">
            <span className="font-bold text-slate-700 text-[11px]">ผู้อนุมัติ (ผู้จัดการฝ่ายขาย)</span>
            <div className="border-b border-dashed border-slate-400 mx-1"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
          <div className="flex flex-col justify-between h-16 border-r border-slate-200 pr-1">
            <span className="font-bold text-slate-700 text-[11px]">ผู้อนุมัติ (ผู้จัดการทั่วไป)</span>
            <div className="border-b border-dashed border-slate-400 mx-1"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
          <div className="flex flex-col justify-between h-16">
            <span className="font-bold text-slate-800 text-[11px]">คุณเศรษฐาจ เตชะพะกุล<br/><span className="text-[10px] font-normal text-slate-600">กรรมการผู้จัดการ</span></span>
            <div className="border-b border-dashed border-slate-400 mx-1"></div>
            <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
          </div>
        </div>
      </div>

      {/* 7. Footer Notice */}
      <div className="mt-2.5 text-[10px] text-slate-400 flex justify-between">
        <span>พิมพ์โดยระบบ OpenSoft ERP (IBM AS/400 Modernized)</span>
        <span>{isMulti ? `เอกสารชุดที่ ${index} / ${total}` : "หน้า 1 / 1"}</span>
      </div>
    </div>
  )
}

export function VoucherPrintDialog({
  open,
  onOpenChange,
  data,
}: VoucherPrintDialogProps) {
  const printRef = useRef<HTMLDivElement>(null)
  const [activeSheetIndex, setActiveSheetIndex] = useState(0)
  const [viewMode, setViewMode] = useState<"single" | "all">("single")
  const [printTab, setPrintTab] = useState<"voucher" | "gl">("voucher")

  const voucherList: VoucherPrintData[] = React.useMemo(() => {
    if (!data) return []
    return Array.isArray(data) ? data : [data]
  }, [data])

  const hasAnyGl = voucherList.some((v) => (v.gl_entries || []).length > 0)
  const isMulti = voucherList.length > 1
  const titleText = isMulti
    ? `ตัวอย่างการพิมพ์แบบฟอร์มเอกสาร — ใบขออนุมัติการจ่ายเงิน (${voucherList.length} รายการ)`
    : voucherList.length > 0
    ? `ตัวอย่างการพิมพ์แบบฟอร์มเอกสาร — ${voucherList[0].voucher_title}`
    : "ตัวอย่างการพิมพ์แบบฟอร์มเอกสาร"

  // Reset index and view mode on open
  useEffect(() => {
    if (open) {
      setActiveSheetIndex(0)
      setPrintTab("voucher")
      setViewMode(voucherList.length > 3 ? "single" : "all")
    }
  }, [open, voucherList.length])

  // Hotkeys: Escape or F3 to close preview; Arrow keys to navigate sheets
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F3") {
        e.preventDefault()
        e.stopPropagation()
        onOpenChange(false)
      } else if (isMulti && (e.key === "ArrowLeft" || e.key === "PageUp")) {
        e.preventDefault()
        setActiveSheetIndex((prev) => Math.max(0, prev - 1))
      } else if (isMulti && (e.key === "ArrowRight" || e.key === "PageDown")) {
        e.preventDefault()
        setActiveSheetIndex((prev) => Math.min(voucherList.length - 1, prev + 1))
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, onOpenChange, isMulti, voucherList.length])

  if (!open || voucherList.length === 0) return null

  const handlePrint = () => {
    const content = printRef.current
    if (!content) {
      window.print()
      return
    }

    try {
      // Position iframe off-screen with standard A4 canvas dimensions
      const iframe = document.createElement("iframe")
      iframe.style.position = "fixed"
      iframe.style.left = "-9999px"
      iframe.style.top = "-9999px"
      iframe.style.width = "794px"
      iframe.style.height = "1123px"
      iframe.style.border = "0"
      document.body.appendChild(iframe)

      const doc = iframe.contentWindow?.document
      if (!doc) {
        window.print()
        return
      }

      // Collect all active styles
      const styles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
        .map((el) => el.outerHTML)
        .join("\n")

      doc.open()
      doc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>${isMulti ? `พิมพ์ใบขออนุมัติการจ่ายเงิน (${voucherList.length} รายการ)` : `${voucherList[0].voucher_title} - ${voucherList[0].doc_no}`}</title>
            ${styles}
            <style>
              @page {
                size: A4 portrait;
                margin: 8mm 10mm;
              }
              * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                box-sizing: border-box;
              }
              html, body {
                background: #ffffff !important;
                color: #000000 !important;
                padding: 0 !important;
                margin: 0 !important;
                font-family: 'Sarabun', 'Inter', -apple-system, sans-serif !important;
              }
              #printable-area {
                display: block !important;
                width: 100% !important;
                max-width: 100% !important;
                padding: 0 !important;
                margin: 0 !important;
                border: none !important;
                box-shadow: none !important;
                background: transparent !important;
              }
              .print-page-break {
                display: block !important;
                page-break-before: always !important;
                break-before: page !important;
                clear: both !important;
                height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                visibility: hidden !important;
              }
              .voucher-print-item {
                display: block !important;
                width: 100% !important;
                page-break-after: always !important;
                break-after: page !important;
                clear: both !important;
              }
              .voucher-print-item:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }
              .voucher-sheet {
                width: 100% !important;
                max-width: 100% !important;
                min-height: auto !important;
                height: auto !important;
                padding: 0 !important;
                margin: 0 !important;
                box-shadow: none !important;
                border: none !important;
                background: #ffffff !important;
              }
              table {
                page-break-inside: auto;
              }
              thead {
                display: table-header-group !important;
              }
              tfoot {
                display: table-footer-group !important;
              }
              tr {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
              .summary-container,
              .signature-container {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
            </style>
          </head>
          <body>
            <div id="printable-area">
              ${content.innerHTML}
            </div>
          </body>
        </html>
      `)
      doc.close()

      setTimeout(() => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
        setTimeout(() => {
          document.body.removeChild(iframe)
        }, 1500)
      }, 350)
    } catch (e) {
      console.warn("Iframe print fallback to window.print", e)
      window.print()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-2xl">
        {/* Modal Actions Bar (Not Printed) */}
        <div className="print:hidden px-6 py-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              {titleText}
            </span>
            {isMulti && (
              <Badge className="bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[11px] px-2 py-0.5 font-bold">
                รวม {voucherList.length} ใบ
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {hasAnyGl && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "voucher" ? "default" : "outline"}
                  onClick={() => setPrintTab("voucher")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> ใบสำคัญ
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "gl" ? "default" : "outline"}
                  onClick={() => setPrintTab("gl")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> รายการลงบัญชี
                </Button>
              </div>
            )}
            {isMulti && (
              <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md p-0.5 shadow-sm text-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={activeSheetIndex === 0}
                  onClick={() => setActiveSheetIndex((prev) => Math.max(0, prev - 1))}
                  className="h-7 w-7 p-0 cursor-pointer disabled:opacity-30"
                  title="ใบก่อนหน้า (ลูกศรซ้าย / PageUp)"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 font-semibold text-slate-700 dark:text-slate-200 text-xs select-none whitespace-nowrap">
                  ใบที่ {activeSheetIndex + 1} / {voucherList.length}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={activeSheetIndex === voucherList.length - 1}
                  onClick={() => setActiveSheetIndex((prev) => Math.min(voucherList.length - 1, prev + 1))}
                  className="h-7 w-7 p-0 cursor-pointer disabled:opacity-30"
                  title="ใบถัดไป (ลูกศรขวา / PageDown)"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setViewMode((m) => (m === "single" ? "all" : "single"))}
                  className="h-7 px-2 text-[11px] text-slate-600 dark:text-slate-300 font-medium cursor-pointer"
                >
                  {viewMode === "single" ? "ดูต่อเนื่องทั้งหมด" : "ดูทีละใบ"}
                </Button>
              </div>
            )}

            <Button
              size="sm"
              onClick={handlePrint}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs flex items-center gap-1.5 h-8 px-4 shadow cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>{isMulti ? `พิมพ์ทั้งหมด (${voucherList.length} ใบ)` : "พิมพ์เอกสาร"}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4 mr-1" /> ปิด (F3)
            </Button>
          </div>
        </div>

        {/* Printable Voucher Paper */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-950 flex flex-col items-center print:p-0 print:m-0 print:bg-white print:overflow-visible scrollbar-thin scrollbar-thumb-slate-300">
          <div
            id="printable-area"
            ref={printRef}
            className="w-full flex flex-col items-center"
          >
            {voucherList.map((vData, idx) => {
              const isCurrent = idx === activeSheetIndex
              return (
                <React.Fragment key={idx}>
                  {idx > 0 && (
                    <div
                      className="print-page-break print:block hidden"
                      style={{
                        pageBreakBefore: "always",
                        breakBefore: "page",
                        clear: "both",
                        height: "0px",
                        lineHeight: "0px"
                      }}
                    />
                  )}
                  <div
                    className={cn(
                      "voucher-print-item w-full max-w-3xl mb-8 print:mb-0",
                      viewMode === "single" && !isCurrent ? "hidden print:block" : "block"
                    )}
                  >
                    {isMulti && (
                      <div className="print:hidden mb-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-800 px-3.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-[10px]">
                            ใบที่ {idx + 1} / {voucherList.length}
                          </Badge>
                          <span>เลขที่ {vData.doc_no} — {vData.payee_name}</span>
                        </div>
                        <span className="font-mono text-indigo-900 dark:text-indigo-400 font-bold">
                          {formatCurrency(vData.net_amount)} บาท
                        </span>
                      </div>
                    )}
                    {printTab === "gl" ? (
                      <StandardGlPrintView
                        id={`voucher-print-gl-${idx}`}
                        voucherTitle={`${vData.voucher_title} และรายการลงบัญชีแยกประเภท`}
                        docNo={String(vData.doc_no)}
                        docDate={vData.doc_date}
                        metaLines={[
                          {
                            label: "ผู้รับเงิน / เจ้าหนี้",
                            value: `${vData.payee_code ? `${vData.payee_code} — ` : ""}${vData.payee_name}`,
                          },
                          {
                            label: "วิธีชำระเงิน",
                            value: [
                              vData.payment_method,
                              vData.bank_name ? `(${vData.bank_name})` : "",
                              vData.cheque_no ? `เลขที่เช็ค ${vData.cheque_no}` : "",
                            ]
                              .filter(Boolean)
                              .join(" "),
                          },
                          { label: "คำอธิบาย", value: vData.narrative },
                        ]}
                        lines={vData.gl_entries || []}
                      />
                    ) : (
                      <SingleVoucherSheet
                        data={vData}
                        isMulti={isMulti}
                        index={idx + 1}
                        total={voucherList.length}
                      />
                    )}
                  </div>
                </React.Fragment>
              )
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
