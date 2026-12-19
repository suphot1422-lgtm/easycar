"use client"

import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { OtherReceiptDetail } from "./types"

interface Crm280PrintModalProps {
  open: boolean
  detail: OtherReceiptDetail | null
  isReprint?: boolean
  onClose: () => void
}

export function Crm280PrintModal({
  open,
  detail,
  isReprint = true,
  onClose,
}: Crm280PrintModalProps) {
  if (!detail) return null

  const docPrefix =
    detail.branch_code === "00"
      ? "RY-"
      : detail.branch_code === "01"
      ? "PD-"
      : detail.branch_code === "02"
      ? "BP-"
      : ""

  const branchHeader =
    detail.branch_code === "00"
      ? "สำนักงานใหญ่"
      : detail.branch_code === "01"
      ? "สาขาปลวกแดง สาขาที่ 00001"
      : detail.branch_code === "02"
      ? "ศูนย์บริการซ่อมสี สาขาที่ 00002"
      : detail.branch_name || `สาขา ${detail.branch_code}`

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden print:max-w-none print:border-0">
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-row items-center justify-between shrink-0 print:hidden">
          <DialogTitle className="text-sm font-bold">ตัวอย่างก่อนพิมพ์ใบรับเงินอื่นๆ</DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto p-6 bg-slate-100 dark:bg-slate-950 print:p-0 print:bg-white">
          <div className="bg-white text-slate-900 p-8 shadow-sm border border-slate-200 max-w-[740px] mx-auto text-xs space-y-5 print:shadow-none print:border-0">
            {/* Header */}
            <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
              <div>
                <div className="text-base font-bold">
                  {detail.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                </div>
                <div className="text-slate-600 mt-0.5">{branchHeader}</div>
              </div>
              <div className="text-right">
                {isReprint && (
                  <div className="text-[11px] font-bold text-rose-600 mb-0.5">* พิมพ์ซ้ำ (Reprint) *</div>
                )}
                <div className="text-base font-bold">ใบรับเงินอื่นๆ</div>
                <div className="font-mono font-bold text-sm mt-0.5">
                  เลขที่ {docPrefix}{String(detail.doc_no).padStart(6, "0")}
                </div>
                <div className="text-slate-600">วันที่ {detail.receipt_date}</div>
              </div>
            </div>

            {/* Customer & Vehicle Info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <div>
                  <span className="font-bold">ได้รับเงินจาก: </span>
                  <span>{detail.customer_name}</span>
                  {detail.customer_code && (
                    <span className="font-mono text-slate-500 ml-1">({detail.customer_code})</span>
                  )}
                </div>
                {(detail.customer_address1 || detail.customer_address2) && (
                  <div className="text-slate-600">
                    <span className="font-bold text-slate-800">ที่อยู่: </span>
                    {detail.customer_address1} {detail.customer_address2}
                  </div>
                )}
              </div>
              <div className="space-y-1 text-right">
                {detail.booking_order_no ? (
                  <div>
                    <span className="font-bold">ใบสั่งจอง: </span>
                    <span className="font-mono">
                      {detail.order_year_code}/{String(detail.booking_order_no).padStart(6, "0")}
                    </span>
                  </div>
                ) : null}
                {detail.model_name && (
                  <div>
                    <span className="font-bold">แบบรถ: </span>
                    <span>{detail.model_name}</span>
                  </div>
                )}
                {detail.chassis_no && (
                  <div>
                    <span className="font-bold">เลขตัวถัง: </span>
                    <span className="font-mono">{detail.chassis_no}</span>
                  </div>
                )}
                {detail.engine_no && (
                  <div>
                    <span className="font-bold">เลขเครื่อง: </span>
                    <span className="font-mono">{detail.engine_no}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 py-1.5 px-2 w-12 text-center">ลำดับ</th>
                  <th className="border border-slate-400 py-1.5 px-2 text-left">รายการ</th>
                  <th className="border border-slate-400 py-1.5 px-2 w-36 text-right">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 py-3 px-2 text-center align-top">1</td>
                  <td className="border border-slate-400 py-3 px-2 align-top min-h-[80px]">
                    <div className="font-semibold">{detail.narration || "รับเงินอื่นๆ"}</div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      ชำระโดย: {detail.payment_type_name}
                      {detail.bank_name ? ` (${detail.bank_name})` : ""}
                      {detail.cheque_no ? ` เลขที่ ${detail.cheque_no}` : ""}
                      {detail.cheque_date ? ` ลงวันที่ ${detail.cheque_date}` : ""}
                    </div>
                  </td>
                  <td className="border border-slate-400 py-3 px-2 text-right font-mono font-bold align-top">
                    {formatCurrency(detail.amount)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={2} className="border border-slate-400 py-2 px-2">
                    ({thaiBahtText(detail.amount)})
                  </td>
                  <td className="border border-slate-400 py-2 px-2 text-right font-mono text-sm">
                    {formatCurrency(detail.amount)}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 pt-8">
              <div className="text-center space-y-6">
                <div className="border-b border-dotted border-slate-500 w-48 mx-auto pt-4" />
                <div>ผู้จ่ายเงิน / ลูกค้า</div>
              </div>
              <div className="text-center space-y-6">
                <div className="border-b border-dotted border-slate-500 w-48 mx-auto pt-4" />
                <div>ผู้รับเงิน / เจ้าหน้าที่การเงิน</div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 shrink-0 print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            <X className="w-3.5 h-3.5 mr-1" />
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => window.print()}
            className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
          >
            <Printer className="w-3.5 h-3.5 mr-1" />
            พิมพ์เอกสาร
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
