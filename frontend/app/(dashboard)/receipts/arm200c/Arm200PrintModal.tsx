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
import { Arm200BillingNoteDetail, formatCustomerCode } from "./types"

interface Arm200PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Arm200BillingNoteDetail | null
  onPrinted?: (detail: Arm200BillingNoteDetail) => void
}

const LINES_PER_PAGE = 24

export function Arm200PrintModal({
  open,
  onOpenChange,
  data,
  onPrinted,
}: Arm200PrintModalProps) {
  if (!data) return null

  const items = data.items || []
  const pages: typeof items[] = []
  for (let i = 0; i < Math.max(1, items.length); i += LINES_PER_PAGE) {
    pages.push(items.slice(i, i + LINES_PER_PAGE))
  }

  const handlePrint = () => {
    printElement("arm200-printable-area", `ใบวางบิล ${data.display_no}`)
    if (onPrinted) onPrinted(data)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-5 py-3 bg-white dark:bg-slate-800 border-b border-border flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            ตัวอย่างก่อนพิมพ์ใบวางบิลเลขที่ {data.display_no}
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
          <div id="arm200-printable-area" className="space-y-6 mx-auto max-w-[794px]">
            {pages.map((pageItems, pageIdx) => {
              const emptyRowsCount = Math.max(0, LINES_PER_PAGE - pageItems.length)
              const isLastPage = pageIdx === pages.length - 1
              return (
                <div
                  key={`page-${pageIdx}`}
                  className="bg-white text-black p-6 shadow-sm border border-slate-300 text-[11px] leading-snug"
                  style={{ pageBreakAfter: isLastPage ? "auto" : "always" }}
                >
                  {/* หัวเอกสาร */}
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
                    <div className="w-56 text-right">
                      <div className="text-[11px] mb-1">หน้าที่ {pageIdx + 1}</div>
                      <div className="border border-black px-3 py-2 text-center font-bold text-sm">
                        เอกสารใบวางบิล
                      </div>
                    </div>
                  </div>

                  {/* กล่องข้อมูลลูกค้า + เลขที่/วันที่ */}
                  <div className="grid grid-cols-12 border border-black mb-2">
                    <div className="col-span-6 border-r border-black p-2 space-y-0.5">
                      <div className="font-bold">ชื่อ / ที่อยู่</div>
                      <div className="font-semibold">{data.customer_print.customer_name}</div>
                      <div>{data.customer_print.address1}</div>
                      <div>{data.customer_print.address2}</div>
                    </div>
                    <div className="col-span-2 border-r border-black p-2 flex flex-col justify-between text-center">
                      <div className="font-bold">รหัสลูกค้า</div>
                      <div className="font-mono font-semibold">{formatCustomerCode(data.customer_code)}</div>
                      <div className="font-mono text-[10px]">{data.customer_print.cust_ref}</div>
                    </div>
                    <div className="col-span-4 p-2 space-y-2">
                      <div className="flex justify-between">
                        <span className="font-bold">เลขที่</span>
                        <span className="font-mono font-bold">{data.display_no}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-bold">วันที่</span>
                        <span className="font-mono font-bold">{data.billing_date}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-center font-medium my-1.5">
                    ได้รับบิลเครดิตไว้ เพื่อตรวจสอบและพร้อมชำระเงินให้ตามบิลต่อไปนี้
                  </div>

                  {/* ตาราง 8 คอลัมน์ตาม ARR410P */}
                  <table className="w-full border-collapse border border-black text-[10.5px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-black px-1 py-1 w-10 text-center">ลำดับ</th>
                        <th className="border border-black px-1 py-1 w-28 text-center">เลขที่ใบกำกับ</th>
                        <th className="border border-black px-1 py-1 w-24 text-center">ใบสั่งซื้อ</th>
                        <th className="border border-black px-1 py-1 w-16 text-center">วันที่</th>
                        <th className="border border-black px-1 py-1 w-20 text-center">ทะเบียน</th>
                        <th className="border border-black px-1 py-1 w-24 text-center">ส่งอู่ / เลขที่เคลม</th>
                        <th className="border border-black px-1 py-1 w-24 text-center">เลขที่ใบสั่งซื้อ / กรมธรรม์</th>
                        <th className="border border-black px-1 py-1 w-24 text-right">จำนวนเงิน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems.map((item, idx) => (
                        <tr key={`prt-${pageIdx}-${idx}`} className="h-[19px]">
                          <td className="border-x border-black px-1 text-center font-mono">
                            {pageIdx * LINES_PER_PAGE + idx + 1}
                          </td>
                          <td className="border-x border-black px-1 font-mono">{item.invoice_no}</td>
                          <td className="border-x border-black px-1 font-mono">{item.ref_po_no || ""}</td>
                          <td className="border-x border-black px-1 text-center font-mono">{item.invoice_date}</td>
                          <td className="border-x border-black px-1">{item.reg_no || ""}</td>
                          <td className="border-x border-black px-1">{item.whrep_no || ""}</td>
                          <td className="border-x border-black px-1">{item.po_no || ""}</td>
                          <td className="border-x border-black px-1 text-right font-mono">
                            {formatCurrency(item.bill_amount)}
                          </td>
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
                          <td className="border-x border-black"></td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={2} className="border border-black px-2 py-1"></td>
                        <td colSpan={3} className="border border-black px-2 py-1 font-bold text-center">
                          รวมทั้งสิ้น {isLastPage ? data.items_count : ""} ฉบับ
                        </td>
                        <td colSpan={2} className="border border-black px-2 py-1 font-bold text-right">
                          รวมเป็นเงิน
                        </td>
                        <td className="border border-black px-1 py-1 font-mono font-bold text-right">
                          {isLastPage ? formatCurrency(data.total_amount) : ""}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={8} className="border border-black px-2 py-1.5 font-bold">
                          {isLastPage ? `( ${thaiBahtText(data.total_amount)} )` : ""}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* ส่วนรับรองและลายเซ็น (TOT4) */}
                  <div className="mt-2 space-y-6">
                    <div>ข้าพเจ้าได้รับบิลตามรายการข้างต้นไว้ถูกต้องเรียบร้อยแล้ว</div>
                    <div className="grid grid-cols-3 gap-8 pt-4 text-center">
                      <div>
                        <div className="border-b border-black mb-1">&nbsp;</div>
                        <div>ผู้รับบิล / ลูกค้า</div>
                      </div>
                      <div>
                        <div className="border-b border-black mb-1">&nbsp;</div>
                        <div>นัดชำระเงิน</div>
                      </div>
                      <div>
                        <div className="border-b border-black mb-1">&nbsp;</div>
                        <div>ผู้วางบิล</div>
                      </div>
                    </div>
                    <div className="text-[10.5px]">
                      หมายเหตุ เมื่อได้รับเอกสารใบเสร็จรับเงินเรียบร้อยแล้ว รบกวนส่งหนังสือรับรองหัก ณ ที่จ่ายมาให้ด้วยค่ะ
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
