"use client"

import React from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { Arm240ChequeRow, Arm240DocumentDetail, formatDocNo6 } from "./types"

interface Arm240PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Arm240DocumentDetail | null
  refCheque?: Arm240ChequeRow | null
}

export function Arm240PrintModal({
  open,
  onOpenChange,
  data,
  refCheque,
}: Arm240PrintModalProps) {
  if (!data) return null

  const docNoDisplay = formatDocNo6(data.dn_no)
  const handlePrint = () => {
    printElement("arm240-printable-area", `ใบสำคัญเปลี่ยนเช็ค ${docNoDisplay}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-5 py-3 bg-white dark:bg-slate-800 border-b border-border flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            ตัวอย่างก่อนพิมพ์ใบสำคัญเปลี่ยนเช็ค / ใบแจ้งหนี้เช็คคืน เลขที่ {docNoDisplay}
          </DialogTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              สั่งพิมพ์เอกสาร
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-7 text-xs gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              ปิด
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 sm:p-6">
          <div
            id="arm240-printable-area"
            className="mx-auto max-w-[780px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs leading-relaxed"
          >
            {/* ส่วนหัวบริษัท */}
            <div className="flex justify-between items-start gap-4 pb-3 border-b-2 border-black">
              <div className="space-y-0.5">
                <div className="font-bold text-base">
                  {data.company_header.company_name_th || `บริษัท ${data.company_code}`}
                </div>
                {data.company_header.address1 && <div>{data.company_header.address1}</div>}
                {data.company_header.address2 && <div>{data.company_header.address2}</div>}
              </div>
              <div className="w-60 border border-black p-2.5 text-center space-y-1">
                <div className="font-bold text-sm">ใบสำคัญเปลี่ยนเช็ค / เช็คคืน</div>
                <div className="text-[11px]">
                  สถานะ:{" "}
                  <span className="font-bold">
                    {data.is_active ? "ใช้งาน" : "ยกเลิก"}
                  </span>
                </div>
              </div>
            </div>

            {/* ข้อมูลลูกหนี้และเลขที่เอกสาร */}
            <div className="grid grid-cols-12 border border-black mt-3">
              <div className="col-span-7 border-r border-black p-2.5 space-y-0.5">
                <div className="font-bold">ข้อมูลลูกหนี้</div>
                <div className="font-semibold">
                  {data.customer_code_formatted} — {data.customer_name}
                </div>
                {data.customer_address1 && <div>{data.customer_address1}</div>}
                {data.customer_address2 && <div>{data.customer_address2}</div>}
              </div>
              <div className="col-span-5 p-2.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-bold">เลขที่เอกสาร</span>
                  <span className="font-mono font-bold">{docNoDisplay}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">วันที่ทำรายการ</span>
                  <span className="font-mono font-bold">{data.return_date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">แผนก</span>
                  <span>
                    {data.department_code} — {data.department_name || "-"}
                  </span>
                </div>
              </div>
            </div>

            {/* ตารางเปรียบเทียบรายละเอียดเช็ค */}
            <table className="w-full border-collapse border border-black mt-3 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black px-2 py-1.5 text-left w-36">รายการ</th>
                  <th className="border border-black px-2 py-1.5 text-left">
                    รายละเอียดเช็คเดิมที่รับมา
                  </th>
                  <th className="border border-black px-2 py-1.5 text-left">
                    รายละเอียดเช็คใหม่ / เช็คคืน
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-black px-2 py-1.5 font-bold">เลขที่เช็ค</td>
                  <td className="border border-black px-2 py-1.5 font-mono">
                    {refCheque ? refCheque.cheque_no : "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 font-mono font-bold">
                    {data.cheque_no}
                  </td>
                </tr>
                <tr>
                  <td className="border border-black px-2 py-1.5 font-bold">ธนาคาร</td>
                  <td className="border border-black px-2 py-1.5">
                    {refCheque ? `${refCheque.bank_code} — ${refCheque.bank_name}` : "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5">
                    {data.bank_code} — {data.bank_name || "-"}
                  </td>
                </tr>
                <tr>
                  <td className="border border-black px-2 py-1.5 font-bold">วันที่ครบกำหนดเช็ค</td>
                  <td className="border border-black px-2 py-1.5 font-mono">
                    {refCheque ? refCheque.cheque_due_date : "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 font-mono font-bold">
                    {data.cheque_due_date}
                  </td>
                </tr>
                <tr>
                  <td className="border border-black px-2 py-1.5 font-bold">ประเภทพื้นที่นำฝาก</td>
                  <td className="border border-black px-2 py-1.5">
                    {refCheque ? refCheque.pay_in_type_label : "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5">{data.pay_in_type_label}</td>
                </tr>
                <tr>
                  <td className="border border-black px-2 py-1.5 font-bold">จำนวนเงินตามเช็ค</td>
                  <td className="border border-black px-2 py-1.5 text-right font-mono">
                    {refCheque ? `${formatCurrency(refCheque.amount)} บาท` : "-"}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-right font-mono font-bold">
                    {formatCurrency(data.amount)} บาท
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="border border-black px-2 py-2 font-bold">
                    จำนวนเงินตัวอักษร: ( {thaiBahtText(data.amount)} )
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* ช่องลงนาม */}
            <div className="grid grid-cols-3 gap-8 pt-12 text-center text-[11px]">
              <div>
                <div className="border-b border-black mb-1">&nbsp;</div>
                <div>ผู้ทำรายการ / ผู้รับเรื่อง</div>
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
        </div>
      </DialogContent>
    </Dialog>
  )
}
