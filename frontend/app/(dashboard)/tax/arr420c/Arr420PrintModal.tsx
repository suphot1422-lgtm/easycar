"use client"

import React from "react"
import { X, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"

export interface Arr420Item {
  seq_no: number
  brn: string
  dep: string
  inv_date: string
  inv_no: string
  customer_code: string
  customer_name: string
  tax_id: string
  branch_flag: string
  vat_period: string
  vat_rate: number
  base_amount: number
  vat_amount: number
  total_amount: number
  voucher_no: string
}

interface Arr420PrintModalProps {
  open: boolean
  onClose: () => void
  companyName: string
  branchLabel: string
  periodLabel: string
  items: Arr420Item[]
  totalBase: number
  totalVat: number
  totalGrand: number
}

function fmtAmt(v: number): string {
  return v.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function Arr420PrintModal({
  open,
  onClose,
  companyName,
  branchLabel,
  periodLabel,
  items,
  totalBase,
  totalVat,
  totalGrand,
}: Arr420PrintModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white print:static">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          body * { visibility: hidden !important; }
          #arr420-print-sheet, #arr420-print-sheet * { visibility: visible !important; }
          #arr420-print-sheet {
            position: fixed !important; left: 0 !important; top: 0 !important;
            width: 100% !important; max-height: none !important; overflow: visible !important;
            box-shadow: none !important; border: none !important;
          }
        }
      `}</style>
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 print:hidden">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตัวอย่างก่อนพิมพ์ — รายงานภาษีขาย</h2>
            <p className="text-[11px] text-slate-500">{periodLabel} · {items.length} รายการ</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="arr420-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[11px]">
          <div className="text-center mb-3">
            <div className="text-sm font-bold">รายงานภาษีขาย</div>
            <div className="text-xs font-semibold mt-0.5">{companyName} ({branchLabel})</div>
            <div className="text-[11px] text-slate-600">
              เลขประจำตัวผู้เสียภาษีอากร 0215546000153 · {periodLabel}
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-400">
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-9">ลำดับ</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-18">วันที่ใบกำกับ</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-left w-28">เลขที่ใบกำกับภาษี</th>
                <th className="border-r border-slate-300 px-2 py-1.5 text-left">ชื่อผู้ซื้อสินค้า / ผู้รับบริการ</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-26">เลขประจำตัวผู้เสียภาษี</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-22">สถานประกอบการ</th>
                <th className="border-r border-slate-300 px-2 py-1.5 text-right w-24">มูลค่าสินค้า/บริการ</th>
                <th className="border-r border-slate-300 px-2 py-1.5 text-right w-22">จำนวนเงินภาษี</th>
                <th className="px-2 py-1.5 text-right w-24">รวมทั้งสิ้น</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={`${it.inv_no}-${it.seq_no}`} className="border-b border-slate-200">
                  <td className="border-r border-slate-200 px-1.5 py-1 text-center">{it.seq_no}</td>
                  <td className="border-r border-slate-200 px-1.5 py-1 text-center">{it.inv_date}</td>
                  <td className="border-r border-slate-200 px-1.5 py-1 font-mono">{it.inv_no}</td>
                  <td className="border-r border-slate-200 px-2 py-1">{it.customer_name}</td>
                  <td className="border-r border-slate-200 px-1.5 py-1 text-center font-mono">{it.tax_id || "-"}</td>
                  <td className="border-r border-slate-200 px-1.5 py-1 text-center text-[10px]">{it.branch_flag}</td>
                  <td className="border-r border-slate-200 px-2 py-1 text-right font-mono">{fmtAmt(it.base_amount)}</td>
                  <td className="border-r border-slate-200 px-2 py-1 text-right font-mono">{fmtAmt(it.vat_amount)}</td>
                  <td className="px-2 py-1 text-right font-mono font-semibold">{fmtAmt(it.total_amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-500 font-bold text-[11px]">
                <td colSpan={6} className="border-r border-slate-300 px-2 py-1.5 text-right">
                  รวมทั้งสิ้น ({items.length} รายการ)
                </td>
                <td className="border-r border-slate-300 px-2 py-1.5 text-right font-mono">{fmtAmt(totalBase)}</td>
                <td className="border-r border-slate-300 px-2 py-1.5 text-right font-mono">{fmtAmt(totalVat)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtAmt(totalGrand)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}
