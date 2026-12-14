"use client"

import { useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Printer, XCircle, AlertCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElementContent } from "@/lib/print-utils"

interface Glm330PrintModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  voucher: any | null
  onRequestCancel?: () => void
}

export function Glm330PrintModal({ open, onOpenChange, voucher, onRequestCancel }: Glm330PrintModalProps) {
  const printRef = useRef<HTMLDivElement>(null)
  if (!voucher) return null

  const hdr = voucher.header || {}
  const lines = voucher.lines || []
  const glLines = voucher.gl_lines || []

  const handlePrint = () => {
    if (printRef.current) {
      printElementContent(printRef.current, `ใบขายทรัพย์สิน_${hdr.doc_no || ""}`)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <DialogHeader className="bg-slate-900 text-white px-5 py-3 shrink-0 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-white">ใบกำกับภาษี / ใบสำคัญขายทรัพย์สิน</DialogTitle>
          <span className="text-xs font-mono text-slate-300">เลขที่ 604-{hdr.doc_no}</span>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6">
          <div ref={printRef} className="space-y-5 text-xs text-slate-800 dark:text-slate-200">
            <div className="border-b border-slate-300 pb-3 flex justify-between items-start">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {hdr.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                </h2>
                <p className="text-slate-500">สาขา {hdr.branch_code} — {hdr.branch_name} | ใบส่งของ / ใบกำกับภาษี (ขายทรัพย์สิน)</p>
                <p className="text-slate-700 font-semibold pt-1">
                  ผู้ซื้อ: {hdr.customer_code} — {hdr.customer_name || "-"}
                </p>
                {hdr.customer_address1 && <p className="text-slate-500">{hdr.customer_address1} {hdr.customer_address2}</p>}
                <p className="text-slate-600">
                  รายละเอียด: {[hdr.description, hdr.description1, hdr.description2].filter(Boolean).join(" ") || "-"}
                </p>
              </div>
              <div className="text-right font-mono space-y-0.5 shrink-0">
                <div className="text-sm font-bold text-rose-700">เลขที่: 604-{hdr.doc_no}</div>
                <div>วันที่: {hdr.doc_date}</div>
                <div>งวดบัญชี: {hdr.period}</div>
                <div>สถานะ: {hdr.status === "A" ? "ปกติ" : "ยกเลิก"}</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-1.5">รายการทรัพย์สินที่ขาย ({lines.length} รายการ)</h3>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    <th className="border border-slate-300 p-1.5 w-10">#</th>
                    <th className="border border-slate-300 p-1.5 text-left">รหัสทรัพย์สิน</th>
                    <th className="border border-slate-300 p-1.5 text-left">ชื่อทรัพย์สิน</th>
                    <th className="border border-slate-300 p-1.5 text-right">ราคาทุน</th>
                    <th className="border border-slate-300 p-1.5 text-right">ค่าเสื่อมสะสม</th>
                    <th className="border border-slate-300 p-1.5 text-right">ราคาขายก่อนภาษี</th>
                    <th className="border border-slate-300 p-1.5 text-right">กำไร/(ขาดทุน)</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l: any, idx: number) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{l.barcode}</td>
                      <td className="border border-slate-300 p-1.5">{l.asset_name}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{formatCurrency(l.cost)}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{formatCurrency(l.acc_dep)}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">{formatCurrency(l.sale_price)}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{formatCurrency(l.gain_loss)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex justify-end">
                <div className="w-64 space-y-1 text-xs border border-slate-300 rounded p-2.5 bg-slate-50 dark:bg-slate-800/40">
                  <div className="flex justify-between">
                    <span>รวมราคาขายก่อนภาษี</span>
                    <span className="font-mono font-semibold">{formatCurrency(hdr.total_price || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ภาษีมูลค่าเพิ่ม ({hdr.vat_rate || 7}%)</span>
                    <span className="font-mono font-semibold">{formatCurrency(hdr.total_vat || 0)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-1 font-bold text-rose-700">
                    <span>ยอดเงินรวมทั้งสิ้น</span>
                    <span className="font-mono">{formatCurrency(hdr.grand_total || 0)}</span>
                  </div>
                </div>
              </div>
            </div>

            {glLines.length > 0 && (
              <div>
                <h3 className="font-bold mb-1.5">รายการลงบัญชีแยกประเภท</h3>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="border border-slate-300 p-1.5 w-16">แผนก</th>
                      <th className="border border-slate-300 p-1.5 w-24">รหัสบัญชี</th>
                      <th className="border border-slate-300 p-1.5 text-left">ชื่อบัญชี</th>
                      <th className="border border-slate-300 p-1.5 text-right w-28">เดบิต</th>
                      <th className="border border-slate-300 p-1.5 text-right w-28">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    {glLines.map((g: any, idx: number) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{g.prefix}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{g.account_code}</td>
                        <td className="border border-slate-300 p-1.5">{g.account_name}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{g.debit > 0 ? formatCurrency(g.debit) : "-"}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{g.credit > 0 ? formatCurrency(g.credit) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!hdr.can_cancel && hdr.status === "A" && hdr.cancel_block_reason && (
            <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{hdr.cancel_block_reason}</span>
            </div>
          )}
        </div>

        <DialogFooter className="p-3 bg-slate-50 dark:bg-slate-900 border-t flex items-center justify-between sm:justify-between">
          <div>
            {hdr.status === "A" && hdr.can_cancel && onRequestCancel && (
              <Button type="button" variant="destructive" size="sm" onClick={onRequestCancel} className="h-8 text-xs">
                <XCircle className="h-3.5 w-3.5 mr-1" />
                ยกเลิกเอกสารนี้
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-slate-800 hover:bg-slate-900 text-white">
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์ใบกำกับภาษี / ใบขาย
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
              ปิด (F12)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
