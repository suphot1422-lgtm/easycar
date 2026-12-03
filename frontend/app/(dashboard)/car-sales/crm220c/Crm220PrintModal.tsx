"use client"

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { DepositDetail } from "./types"

interface Crm220PrintModalProps {
  open: boolean
  onClose: () => void
  detail: DepositDetail | null
}

export function Crm220PrintModal({ open, onClose, detail }: Crm220PrintModalProps) {
  if (!detail) return null

  const docPrefix = detail.branch_code === "01" ? "PD-" : "RY-"
  const companyTitle =
    detail.company_code === "88"
      ? "บัญชีผู้บริหาร"
      : "บริษัท ระยองอีซูซุเซลส์ จำกัด"

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 bg-slate-800 text-white flex flex-row items-center justify-between print:hidden">
          <DialogTitle className="text-sm font-bold">พิมพ์ใบสำคัญรับเงิน / ใบรับเงินล่วงหน้า</DialogTitle>
        </DialogHeader>

        <div className="p-6 bg-white text-slate-900 text-xs space-y-4 print:p-2" id="crm220-print-area">
          <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
            <div>
              <div className="text-base font-bold">{companyTitle}</div>
              <div className="text-slate-600">สาขา: {detail.branch_code} {detail.branch_name}</div>
              <div className="text-slate-600 mt-1">
                ได้รับเงินจาก: <strong className="text-slate-900">{detail.customer_code} — {detail.customer_name}</strong>
              </div>
              {detail.customer_address1 && (
                <div className="text-slate-600">{detail.customer_address1} {detail.customer_address2}</div>
              )}
              {detail.customer_tax_id && (
                <div className="text-slate-600">เลขประจำตัวผู้เสียภาษี: {detail.customer_tax_id}</div>
              )}
            </div>
            <div className="text-right space-y-0.5">
              <div className="text-base font-bold text-blue-900">ใบสำคัญรับเงิน</div>
              {detail.status === "I" && (
                <div className="text-rose-600 font-bold text-sm">*** ยกเลิก ***</div>
              )}
              <div>เลขที่: <strong className="font-mono">{docPrefix}{detail.doc_no}</strong></div>
              <div>วันที่: <strong className="font-mono">{detail.doc_date_formatted}</strong></div>
              {detail.order_no > 0 && (
                <div>เลขที่ใบจอง/ขาย: <strong className="font-mono">{detail.order_no}</strong></div>
              )}
              {detail.chassis_no && <div>เลขคัสซี: <strong className="font-mono">{detail.chassis_no}</strong></div>}
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-400 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1.5 w-10 text-center">ลำดับ</th>
                <th className="border border-slate-400 px-2 py-1.5 text-left">รายการ</th>
                <th className="border border-slate-400 px-2 py-1.5 w-28 text-center">อ้างอิง</th>
                <th className="border border-slate-400 px-2 py-1.5 w-32 text-right">จำนวนเงิน (บาท)</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((it, idx) => (
                <tr key={idx}>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {it.receipt_type} — {it.receipt_type_name || detail.voucher_type_name}
                    {it.is_coupon ? " (หักส่วนลด)" : ""}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                    {it.ref_doc_no > 0 ? `${it.ref_doc_code}-${it.ref_doc_no}` : "-"}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                    {it.is_coupon ? `(${formatCurrency(it.amount)})` : formatCurrency(it.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold">
                <td colSpan={3} className="border border-slate-400 px-2 py-1.5">
                  ตัวอักษร: ({thaiBahtText(detail.amount)})
                </td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono text-sm">
                  {formatCurrency(detail.amount)}
                </td>
              </tr>
            </tfoot>
          </table>

          <div className="border border-slate-300 rounded p-2.5 bg-slate-50 space-y-1">
            <div>
              <strong>ชำระโดย:</strong> {detail.payment_type_name}
              {detail.bank_code && ` · ธนาคาร/บัญชี: ${detail.bank_code} ${detail.bank_name}`}
              {detail.cheque_no && ` · เลขที่เช็ค/อ้างอิง: ${detail.cheque_no}`}
              {detail.due_date_formatted && ` · วันที่: ${detail.due_date_formatted}`}
              {detail.ref_no && ` · อ้างอิงโอน: ${detail.ref_no}`}
            </div>
            {detail.narration && <div><strong>หมายเหตุ:</strong> {detail.narration}</div>}
          </div>

          <div className="grid grid-cols-3 gap-6 pt-8 text-center">
            <div className="border-t border-slate-400 pt-1">ผู้รับเงิน</div>
            <div className="border-t border-slate-400 pt-1">ผู้ตรวจสอบ</div>
            <div className="border-t border-slate-400 pt-1">ผู้อนุมัติ</div>
          </div>
        </div>

        <DialogFooter className="px-4 py-2.5 bg-slate-50 border-t print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            <X className="w-3.5 h-3.5 mr-1" /> ปิด
          </Button>
          <Button type="button" size="sm" onClick={() => window.print()} className="bg-blue-700 hover:bg-blue-800 text-white">
            <Printer className="w-3.5 h-3.5 mr-1" /> สั่งพิมพ์
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
