"use client"

import React, { useState } from "react"
import { FileText, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Arm220PrintPayload, formatDocNo6 } from "./types"

interface Arm220PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Arm220PrintPayload | null
}

export function Arm220PrintModal({
  open,
  onOpenChange,
  data,
}: Arm220PrintModalProps) {
  const [printTab, setPrintTab] = useState<"deposit" | "gl">("deposit")
  if (!data) return null

  const handlePrint = () => {
    if (printTab === "gl") {
      printElement("arm220-print-gl", `รายการลงบัญชี_${data.voucher_nos || data.clear_date || ""}`)
    } else {
      printElement("arm220-printable-area", data.title || "ใบนำฝากเช็คเข้าบัญชี")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-5 py-3 bg-white dark:bg-slate-800 border-b border-border flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            ตัวอย่างก่อนพิมพ์ใบนำฝากเช็คเข้าบัญชี
          </DialogTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={printTab === "deposit" ? "default" : "outline"}
              onClick={() => setPrintTab("deposit")}
              className="h-7 text-xs gap-1"
            >
              <FileText className="w-3.5 h-3.5" /> ใบนำฝากเช็ค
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
          {printTab === "gl" ? (
            <StandardGlPrintView
              id="arm220-print-gl"
              companyName={data.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={data.branch_name || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญนำฝากเช็ค และรายการลงบัญชีแยกประเภท"
              docNo={data.voucher_nos || "-"}
              docDate={data.clear_date || "-"}
              metaLines={[
                { label: "จำนวนเช็คที่นำฝาก", value: `${data.cheques.length} ฉบับ` },
              ]}
              lines={data.gl_lines || []}
            />
          ) : (
          <div
            id="arm220-printable-area"
            className="mx-auto max-w-[794px] bg-white text-black p-6 shadow-sm border border-slate-300 text-[11px] leading-snug space-y-4"
          >
            {/* หัวเอกสาร */}
            <div className="flex justify-between items-start border-b border-black pb-3">
              <div>
                <div className="font-bold text-sm">{data.company_name}</div>
                <div className="text-xs mt-0.5">สาขา: {data.branch_name}</div>
              </div>
              <div className="text-right space-y-1">
                <div className="border border-black px-3 py-1.5 font-bold text-sm text-center">
                  {data.title}
                </div>
                <div className="text-[11px]">
                  วันที่นำฝาก: <strong className="font-mono">{data.clear_date || "-"}</strong>
                  {data.voucher_nos && (
                    <span className="ml-3">
                      เลขที่ใบสำคัญ: <strong className="font-mono">{data.voucher_nos}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* ตารางรายการเช็ครับ */}
            <div>
              <div className="font-bold mb-1">รายการเช็คที่นำฝากเข้าบัญชี</div>
              <table className="w-full border-collapse border border-black text-[11px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black px-2 py-1 text-center w-8">ลำดับ</th>
                    <th className="border border-black px-2 py-1 text-center">เลขที่เช็ค</th>
                    <th className="border border-black px-2 py-1 text-center">วันที่เช็คเดิม</th>
                    <th className="border border-black px-2 py-1 text-center">วันที่นำฝาก</th>
                    <th className="border border-black px-2 py-1 text-left">ธนาคาร</th>
                    <th className="border border-black px-2 py-1 text-center">ประเภท</th>
                    <th className="border border-black px-2 py-1 text-left">ลูกค้า</th>
                    <th className="border border-black px-2 py-1 text-center">ใบเสร็จ</th>
                    <th className="border border-black px-2 py-1 text-right">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cheques.map((c, idx) => (
                    <tr key={`${c.cheque_no}-${c.doc_no}-${idx}`}>
                      <td className="border border-black px-2 py-1 text-center font-mono">{idx + 1}</td>
                      <td className="border border-black px-2 py-1 text-center font-mono font-bold">{c.cheque_no}</td>
                      <td className="border border-black px-2 py-1 text-center font-mono">{c.orig_cheque_date || "-"}</td>
                      <td className="border border-black px-2 py-1 text-center font-mono">{c.clear_date || "-"}</td>
                      <td className="border border-black px-2 py-1">{c.bank_code} {c.bank_name}</td>
                      <td className="border border-black px-2 py-1 text-center">{c.payin_label}</td>
                      <td className="border border-black px-2 py-1">{c.customer_code} {c.customer_name}</td>
                      <td className="border border-black px-2 py-1 text-center font-mono">{formatDocNo6(c.doc_no)}</td>
                      <td className="border border-black px-2 py-1 text-right font-mono font-semibold">
                        {formatCurrency(c.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={6} className="border border-black px-2 py-1.5">
                      จำนวนเงินตัวอักษร: ({thaiBahtText(data.total_amount)})
                    </td>
                    <td colSpan={2} className="border border-black px-2 py-1.5 text-right">
                      รวมทั้งสิ้น ({data.cheques.length} ฉบับ)
                    </td>
                    <td className="border border-black px-2 py-1.5 text-right font-mono text-xs">
                      {formatCurrency(data.total_amount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* ตารางรายการบัญชีแยกประเภท */}
            {data.gl_lines.length > 0 && (
              <div>
                <div className="font-bold mb-1">รายการบันทึกบัญชีแยกประเภท</div>
                <table className="w-full border-collapse border border-black text-[11px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-black px-2 py-1 text-center w-10">ลำดับ</th>
                      <th className="border border-black px-2 py-1 text-center w-24">เลขที่ใบสำคัญ</th>
                      <th className="border border-black px-2 py-1 text-center w-24">รหัสบัญชี</th>
                      <th className="border border-black px-2 py-1 text-left">ชื่อบัญชี</th>
                      <th className="border border-black px-2 py-1 text-left">คำอธิบาย</th>
                      <th className="border border-black px-2 py-1 text-right w-24">เดบิต</th>
                      <th className="border border-black px-2 py-1 text-right w-24">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.gl_lines.map((g, idx) => (
                      <tr key={`${g.voucher_no}-${g.seq_no}-${idx}`}>
                        <td className="border border-black px-2 py-1 text-center font-mono">{idx + 1}</td>
                        <td className="border border-black px-2 py-1 text-center font-mono">{formatDocNo6(g.voucher_no)}</td>
                        <td className="border border-black px-2 py-1 text-center font-mono">{g.account_code}</td>
                        <td className="border border-black px-2 py-1">{g.account_name}</td>
                        <td className="border border-black px-2 py-1">{g.narrative}</td>
                        <td className="border border-black px-2 py-1 text-right font-mono">
                          {g.debit_amount > 0 ? formatCurrency(g.debit_amount) : "-"}
                        </td>
                        <td className="border border-black px-2 py-1 text-right font-mono">
                          {g.credit_amount > 0 ? formatCurrency(g.credit_amount) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ช่องลงนาม */}
            <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
              <div className="space-y-6">
                <div className="border-b border-dotted border-black pb-1 mx-4" />
                <div>ผู้จัดทำรายการ</div>
              </div>
              <div className="space-y-6">
                <div className="border-b border-dotted border-black pb-1 mx-4" />
                <div>ผู้ตรวจสอบ</div>
              </div>
              <div className="space-y-6">
                <div className="border-b border-dotted border-black pb-1 mx-4" />
                <div>ผู้อนุมัติ</div>
              </div>
            </div>
          </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
