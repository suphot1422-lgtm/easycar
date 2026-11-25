"use client"

import React from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { Arm230Detail } from "./types"

interface Arm230PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Arm230Detail | null
}

const LINES_PER_PAGE = 18

export function Arm230PrintModal({
  open,
  onOpenChange,
  data,
}: Arm230PrintModalProps) {
  if (!data) return null

  const items = data.allocations || []
  const pages: typeof items[] = []
  for (let i = 0; i < Math.max(1, items.length); i += LINES_PER_PAGE) {
    pages.push(items.slice(i, i + LINES_PER_PAGE))
  }
  const totalSettled = items.reduce((sum, x) => sum + Number(x.applied_amount || 0), 0)

  const handlePrint = () => {
    printElement("arm230-printable-area", `ใบสำคัญตัดรับเงินล่วงหน้า ${data.year_2d}/${data.advance_no}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-5 py-3 bg-white dark:bg-slate-800 border-b border-border flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            ตัวอย่างก่อนพิมพ์ใบสำคัญตัดรับเงินล่วงหน้าเลขที่ {data.year_2d}/{data.advance_no}
          </DialogTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์เอกสาร
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-7 text-xs gap-1"
            >
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 sm:p-6">
          <div id="arm230-printable-area" className="space-y-6 mx-auto max-w-[794px]">
            {pages.map((pageItems, pageIdx) => {
              const emptyRowsCount = Math.max(0, LINES_PER_PAGE - pageItems.length)
              const isLastPage = pageIdx === pages.length - 1
              return (
                <div
                  key={`page-${pageIdx}`}
                  className="bg-white text-black p-6 shadow-sm border border-slate-300 text-[11px] leading-snug"
                  style={{ pageBreakAfter: isLastPage ? "auto" : "always" }}
                >
                  <div className="flex justify-between items-start gap-4 mb-2">
                    <div className="flex-1">
                      <div className="font-bold text-sm">{data.company_header.company_name_th}</div>
                      {data.company_header.company_name_en && (
                        <div className="text-xs font-medium">{data.company_header.company_name_en}</div>
                      )}
                      {data.company_header.company_address && (
                        <div className="text-[11px] mt-0.5">{data.company_header.company_address}</div>
                      )}
                    </div>
                    <div className="w-60 text-right">
                      <div className="text-[11px] mb-1">หน้าที่ {pageIdx + 1}</div>
                      <div className="border border-black px-3 py-2 text-center font-bold text-sm">
                        ใบสำคัญตัดรับเงินล่วงหน้า / เครดิตโน๊ต
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 border border-black mb-2">
                    <div className="col-span-6 border-r border-black p-2 space-y-0.5">
                      <div className="font-bold">ลูกหนี้ / ที่อยู่</div>
                      <div className="font-semibold">
                        ({data.customer_code_formatted}) {data.customer_name}
                      </div>
                      <div>{data.address1}</div>
                      <div>{data.address2}</div>
                    </div>
                    <div className="col-span-6 p-2 space-y-1">
                      <div className="flex justify-between">
                        <span className="font-bold">ประเภท / เลขที่เอกสาร:</span>
                        <span className="font-mono font-bold">
                          {data.doc_code} — {data.year_2d}/{data.advance_no}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-bold">วันที่รับเงิน / แผนก:</span>
                        <span className="font-mono">
                          {data.receipt_date || "-"} · {data.dept_code} {data.dept_name}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-bold">ธนาคาร / เลขที่เช็ค:</span>
                        <span className="font-mono">
                          {data.bank_code || "-"} / {data.cheque_no || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-bold">ยอดรับเต็ม / คงเหลือ:</span>
                        <span className="font-mono font-bold">
                          {formatCurrency(data.amount)} / {formatCurrency(data.balance)} บาท
                        </span>
                      </div>
                    </div>
                  </div>

                  <table className="w-full border-collapse border border-black text-[10.5px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-black px-1 py-1 w-10 text-center">ลำดับ</th>
                        <th className="border border-black px-1 py-1 w-20 text-center">วันที่ตัดยอด</th>
                        <th className="border border-black px-1 py-1 w-36 text-left">ประเภทรายการตัด</th>
                        <th className="border border-black px-1 py-1 w-36 text-left">เลขที่ใบกำกับภาษี</th>
                        <th className="border border-black px-1 py-1 w-20 text-center">วันที่ใบกำกับ</th>
                        <th className="border border-black px-1 py-1 w-20 text-center">แผนก</th>
                        <th className="border border-black px-1 py-1 w-28 text-right">จำนวนเงินตัด (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems.map((item, idx) => (
                        <tr key={`prt-${pageIdx}-${idx}`} className="h-[19px]">
                          <td className="border-x border-black px-1 text-center font-mono">
                            {pageIdx * LINES_PER_PAGE + idx + 1}
                          </td>
                          <td className="border-x border-black px-1 text-center font-mono">{item.applied_date || "-"}</td>
                          <td className="border-x border-black px-1">{item.apply_doc_code} {item.apply_doc_name}</td>
                          <td className="border-x border-black px-1 font-mono">{item.invoice_doc_code} / {item.invoice_no}</td>
                          <td className="border-x border-black px-1 text-center font-mono">{item.invoice_date || "-"}</td>
                          <td className="border-x border-black px-1 text-center">{item.dept_code}</td>
                          <td className="border-x border-black px-1 text-right font-mono">{formatCurrency(item.applied_amount)}</td>
                        </tr>
                      ))}
                      {Array.from({ length: emptyRowsCount }).map((_, eIdx) => (
                        <tr key={`empty-${pageIdx}-${eIdx}`} className="h-[19px]">
                          <td className="border-x border-black">&nbsp;</td>
                          <td className="border-x border-black"></td>
                          <td className="border-x border-black"></td>
                          <td className="border-x border-black"></td>
                          <td className="border-x border-black"></td>
                          <td className="border-x border-black"></td>
                          <td className="border-x border-black"></td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4} className="border border-black px-2 py-1 font-bold">
                          {isLastPage ? `( ${thaiBahtText(totalSettled)} )` : ""}
                        </td>
                        <td colSpan={2} className="border border-black px-2 py-1 font-bold text-right">
                          รวมยอดตัดชำระทั้งสิ้น
                        </td>
                        <td className="border border-black px-1 py-1 font-mono font-bold text-right">
                          {isLastPage ? formatCurrency(totalSettled) : ""}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  <div className="grid grid-cols-3 gap-8 pt-10 text-center">
                    <div>
                      <div className="border-b border-black mb-1">&nbsp;</div>
                      <div>ผู้จัดทำ</div>
                    </div>
                    <div>
                      <div className="border-b border-black mb-1">&nbsp;</div>
                      <div>ผู้ตรวจสอบ</div>
                    </div>
                    <div>
                      <div className="border-b border-black mb-1">&nbsp;</div>
                      <div>ผู้อนุมัติ</div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
