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
import { Printer, XCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElementContent } from "@/lib/print-utils"

interface Glm340PrintModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  voucher: any | null
  onRequestCancel?: () => void
}

export function Glm340PrintModal({ open, onOpenChange, voucher, onRequestCancel }: Glm340PrintModalProps) {
  const printRef = useRef<HTMLDivElement>(null)
  if (!voucher) return null

  const hdr = voucher.header || {}
  const lines = voucher.lines || []

  const handlePrint = () => {
    if (printRef.current) {
      printElementContent(printRef.current, `ใบบริจาคทรัพย์สิน_${hdr.doc_no || ""}`)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <DialogHeader className="bg-slate-900 text-white px-5 py-3 shrink-0 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-white">ใบสำคัญบริจาคทรัพย์สิน</DialogTitle>
          <span className="text-xs font-mono text-slate-300">เลขที่ {hdr.doc_no}</span>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6">
          <div ref={printRef} className="space-y-5 text-xs text-slate-800 dark:text-slate-200">
            <div className="border-b border-slate-300 pb-3 flex justify-between items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {hdr.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                </h2>
                <p className="text-slate-500">สาขา {hdr.branch_code} — {hdr.branch_name} | ใบสำคัญบริจาคทรัพย์สิน</p>
                <p className="text-slate-600 mt-1">หมายเหตุ: {hdr.description || "-"}</p>
              </div>
              <div className="text-right font-mono">
                <div className="text-sm font-bold text-rose-700">เลขที่: {hdr.doc_no}</div>
                <div>วันที่: {hdr.doc_date}</div>
                <div>งวดบัญชี: {hdr.period}</div>
                <div>สถานะ: {hdr.status === "A" ? "ปกติ" : "ยกเลิก"}</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-1.5">รายการทรัพย์สินที่บริจาค ({lines.length} รายการ)</h3>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    <th className="border border-slate-300 p-1.5 w-10">#</th>
                    <th className="border border-slate-300 p-1.5 text-left">รหัสทรัพย์สิน</th>
                    <th className="border border-slate-300 p-1.5 text-left">ชื่อทรัพย์สิน</th>
                    <th className="border border-slate-300 p-1.5 text-right">ราคาทุน</th>
                    <th className="border border-slate-300 p-1.5 text-right">ค่าเสื่อมสะสม</th>
                    <th className="border border-slate-300 p-1.5 text-right">มูลค่าคงเหลือตามบัญชี</th>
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
                      <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">{formatCurrency(l.nbv)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(voucher?.gl_lines || []).length > 0 && (
              <div>
                <h3 className="font-bold mb-1.5">รายการลงบัญชีแยกประเภท ({voucher.gl_lines.length} บรรทัด)</h3>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="border border-slate-300 p-1.5 w-16">หน่วยงาน</th>
                      <th className="border border-slate-300 p-1.5 w-24 text-left">รหัสบัญชี</th>
                      <th className="border border-slate-300 p-1.5 text-left">ชื่อบัญชี</th>
                      <th className="border border-slate-300 p-1.5 text-right w-24">เดบิต</th>
                      <th className="border border-slate-300 p-1.5 text-right w-24">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voucher.gl_lines.map((g: any, i: number) => (
                      <tr key={i}>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{g.prefix}</td>
                        <td className="border border-slate-300 p-1.5 font-mono">{g.account_code}</td>
                        <td className="border border-slate-300 p-1.5">{g.account_name}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{g.debit > 0 ? formatCurrency(g.debit) : "-"}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{g.credit > 0 ? formatCurrency(g.credit) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-600">
              <div className="border-t border-slate-400 pt-1.5">ผู้จัดทำเอกสาร</div>
              <div className="border-t border-slate-400 pt-1.5">ผู้ตรวจสอบ / บัญชี</div>
              <div className="border-t border-slate-400 pt-1.5">ผู้อนุมัติ</div>
            </div>
          </div>
        </div>

        <DialogFooter className="p-3 bg-slate-50 dark:bg-slate-900 border-t flex items-center justify-between sm:justify-between">
          <div>
            {hdr.status === "A" && onRequestCancel && (
              <Button type="button" variant="destructive" size="sm" onClick={onRequestCancel} className="h-8 text-xs">
                <XCircle className="h-3.5 w-3.5 mr-1" />
                ยกเลิกเอกสารนี้
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-slate-800 hover:bg-slate-900 text-white">
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์ใบสำคัญบริจาค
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
