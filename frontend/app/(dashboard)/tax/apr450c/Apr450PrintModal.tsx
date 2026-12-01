"use client"

import React from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"

export interface Apr450Item {
  seq_no: number
  source: string
  vendor_code: string
  payee_name: string
  address: string
  tax_id: string
  wht_cert_no: string
  voucher_no: string
  pay_date: string
  income_type_code: string
  income_type_name: string
  wht_rate: number
  base_amount: number
  wht_amount: number
  condition: string
  engine_or_ref: string
  form_label: string
}

interface Apr450PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  whtLabel: string
  reportType: "1" | "2"
  dateFrom: string
  dateTo: string
  branchLabel: string
  items: Apr450Item[]
  totalBase: number
  totalWht: number
}

export function Apr450PrintModal({
  open,
  onOpenChange,
  whtLabel,
  reportType,
  dateFrom,
  dateTo,
  branchLabel,
  items,
  totalBase,
  totalWht,
}: Apr450PrintModalProps) {
  const isCheckReport = reportType === "1"
  const titleText = isCheckReport
    ? `รายงานตรวจสอบ ${whtLabel}`
    : `ใบแนบแบบฟอร์ม ${whtLabel}`

  const handlePrint = () => {
    const el = document.getElementById("apr450-print-sheet")
    if (!el) return
    const win = window.open("", "_blank", "width=1100,height=850")
    if (!win) {
      window.print()
      return
    }
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((n) => n.outerHTML)
      .join("\n")
    win.document.write(`<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8" /><title>${titleText}</title>${styles}
<style>
  @page { size: A4 landscape; margin: 8mm; }
  html, body { background: #fff !important; color: #000 !important; margin: 0; padding: 0; }
  #apr450-print-sheet { box-shadow: none !important; border: none !important; max-width: 100% !important; margin: 0 !important; padding: 4px !important; }
</style></head><body>${el.outerHTML}</body></html>`)
    win.document.close()
    setTimeout(() => {
      win.focus()
      win.print()
      win.close()
    }, 350)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[96vw] h-[90vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-950">
        <DialogHeader className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-3 flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            <span>ตัวอย่างก่อนพิมพ์ — {titleText}</span>
          </DialogTitle>
          <span className="text-xs text-slate-500 mr-6">ทั้งหมด {items.length} รายการ</span>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          <div id="apr450-print-sheet" className="bg-white text-black p-6 mx-auto max-w-[1060px] shadow-md border border-slate-300 text-[11px] space-y-3">
            <div className="text-center border-b-2 border-black pb-2 space-y-0.5">
              <div className="text-base font-bold">{titleText}</div>
              <div className="text-xs font-semibold">บริษัท ระยองอีซูซุเซลส์ จำกัด ({branchLabel}) | เลขประจำตัวผู้เสียภาษีอากร: 0215532000181</div>
              <div className="text-[11px] text-slate-700">ช่วงวันที่จ่ายภาษี: {dateFrom || "-"} ถึง {dateTo || "-"}</div>
            </div>

            {isCheckReport ? (
              <table className="w-full border-collapse border border-black text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-black">
                    <th className="border-r border-black px-1.5 py-1.5 w-10 text-center">ลำดับ</th>
                    <th className="border-r border-black px-2 py-1.5 text-left">ชื่อผู้มีเงินได้ / ที่อยู่</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-20 text-center">เลขที่ {whtLabel}</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-28 text-center">เลขประจำตัวผู้เสียภาษี</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-24 text-center">เลขใบสำคัญ</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-20 text-center">วันที่จ่ายภาษี</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-28 text-left">ประเภทเงินได้</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-24 text-right">เงินที่จ่าย</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-20 text-right">ภาษี</th>
                    <th className="px-1.5 py-1.5 w-24 text-center">อ้างอิง</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={`${it.seq_no}-${it.voucher_no}`} className="border-b border-slate-300">
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.seq_no}</td>
                      <td className="border-r border-black px-2 py-1">
                        <div className="font-semibold">{it.payee_name}</div>
                        {it.address && <div className="text-[10px] text-slate-600">{it.address}</div>}
                      </td>
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.wht_cert_no}</td>
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.tax_id || "-"}</td>
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.voucher_no}</td>
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.pay_date}</td>
                      <td className="border-r border-black px-1.5 py-1">{it.income_type_name}</td>
                      <td className="border-r border-black px-1.5 py-1 text-right font-mono">{formatCurrency(it.base_amount)}</td>
                      <td className="border-r border-black px-1.5 py-1 text-right font-mono font-semibold">{formatCurrency(it.wht_amount)}</td>
                      <td className="px-1.5 py-1 text-center font-mono text-[10px]">{it.engine_or_ref || "-"}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-black bg-slate-100 font-bold">
                    <td colSpan={7} className="border-r border-black px-2 py-1.5 text-right">รวมยอดทั้งสิ้น ({items.length} รายการ)</td>
                    <td className="border-r border-black px-1.5 py-1.5 text-right font-mono">{formatCurrency(totalBase)}</td>
                    <td className="border-r border-black px-1.5 py-1.5 text-right font-mono">{formatCurrency(totalWht)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            ) : (
              <table className="w-full border-collapse border border-black text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-black">
                    <th className="border-r border-black px-1.5 py-1.5 w-10 text-center">ลำดับ</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-28 text-center">เลขประจำตัวผู้เสียภาษี</th>
                    <th className="border-r border-black px-2 py-1.5 text-left">ชื่อผู้มีเงินได้</th>
                    <th className="border-r border-black px-2 py-1.5 text-left">ที่อยู่</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-20 text-center">วันเดือนปีที่จ่าย</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-28 text-left">ประเภทเงินได้</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-14 text-right">อัตรา %</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-24 text-right">จำนวนเงินที่จ่าย</th>
                    <th className="border-r border-black px-1.5 py-1.5 w-20 text-right">ภาษีที่หัก</th>
                    <th className="px-1.5 py-1.5 w-12 text-center">เงื่อนไข</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={`${it.seq_no}-${it.voucher_no}`} className="border-b border-slate-300">
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.seq_no}</td>
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.tax_id || "-"}</td>
                      <td className="border-r border-black px-2 py-1 font-semibold">{it.payee_name}</td>
                      <td className="border-r border-black px-2 py-1 text-[10px]">{it.address || "-"}</td>
                      <td className="border-r border-black px-1.5 py-1 text-center font-mono">{it.pay_date}</td>
                      <td className="border-r border-black px-1.5 py-1">{it.income_type_name}</td>
                      <td className="border-r border-black px-1.5 py-1 text-right font-mono">{Number(it.wht_rate || 0).toFixed(2)}</td>
                      <td className="border-r border-black px-1.5 py-1 text-right font-mono">{formatCurrency(it.base_amount)}</td>
                      <td className="border-r border-black px-1.5 py-1 text-right font-mono font-semibold">{formatCurrency(it.wht_amount)}</td>
                      <td className="px-1.5 py-1 text-center font-mono">{it.condition || "1"}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-black bg-slate-100 font-bold">
                    <td colSpan={7} className="border-r border-black px-2 py-1.5 text-right">รวมยอดเงินได้และภาษีที่หักนำส่งทั้งสิ้น ({items.length} รายการ)</td>
                    <td className="border-r border-black px-1.5 py-1.5 text-right font-mono">{formatCurrency(totalBase)}</td>
                    <td className="border-r border-black px-1.5 py-1.5 text-right font-mono">{formatCurrency(totalWht)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>

        <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-5 py-2.5 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
            <Printer className="w-3.5 h-3.5" />
            <span>สั่งพิมพ์เอกสาร</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
