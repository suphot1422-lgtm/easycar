"use client"

import React, { useRef } from "react"
import { Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GlEntryLine, SelectedInvoiceLine, formatDocNo, formatMoney } from "./types"

interface PrintModalProps {
  open: boolean
  header: {
    company_name?: string
    company_code: string
    payment_no: number
    payment_date: string
    vendor_code: string
    payee_name: string
    narrative: string
    credit_days?: number
    amount: number
  } | null
  invoices: SelectedInvoiceLine[]
  glEntries: GlEntryLine[]
  onClose: () => void
}

export function Apm210PrintModal({ open, header, invoices, glEntries, onClose }: PrintModalProps) {
  const printRef = useRef<HTMLDivElement>(null)

  if (!open || !header) return null

  const handlePrint = () => {
    window.print()
  }

  const totalPay = invoices.reduce((s, x) => s + Number(x.pay_amount || 0), 0) || Number(header.amount || 0)
  const totalDr = glEntries.reduce((s, x) => s + Number(x.debit_amount || 0), 0)
  const totalCr = glEntries.reduce((s, x) => s + Number(x.credit_amount || 0), 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:bg-white print:p-0">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden print:max-h-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 print:hidden">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            <Printer className="h-4 w-4 text-blue-600" />
            <span>ตัวอย่างก่อนพิมพ์ใบจ่ายเงินสด</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handlePrint} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white">
              <Printer className="h-3.5 w-3.5 mr-1" /> พิมพ์เอกสาร
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
              <X className="h-3.5 w-3.5 mr-1" /> ปิด
            </Button>
          </div>
        </div>

        <div ref={printRef} className="flex-1 overflow-y-auto p-6 bg-white text-slate-900 text-xs space-y-4 print:p-2 print:overflow-visible">
          {/* Header Block (APM211PT HDT1) */}
          <div className="border-b-2 border-slate-800 pb-3">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-base font-bold">{header.company_name || `บริษัท ${header.company_code}`}</div>
                <div className="text-sm font-bold mt-0.5">ใบจ่ายเงินสด</div>
              </div>
              <div className="text-right space-y-0.5">
                <div>เลขที่เอกสาร: <span className="font-mono font-bold text-sm">{formatDocNo(header.payment_no)}</span></div>
                <div>วันที่: <span className="font-mono font-semibold">{header.payment_date}</span></div>
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 mt-2 pt-2 border-t border-slate-300">
              <div className="col-span-8">
                <span className="font-semibold">จ่ายให้: </span>
                <span className="font-mono font-semibold">{header.vendor_code}</span>{" "}
                <span>{header.payee_name}</span>
              </div>
              <div className="col-span-4 text-right">
                <span className="font-semibold">เครดิต: </span>
                <span>{header.credit_days ?? 0} วัน</span>
              </div>
              <div className="col-span-12">
                <span className="font-semibold">คำอธิบายรายการ: </span>
                <span>{header.narrative || "-"}</span>
              </div>
            </div>
          </div>

          {/* Top Table: Invoice / Payment Details (APM211PT HDT2 / DTL2 / TTL2) */}
          <div>
            <div className="font-bold mb-1 text-slate-800">รายการใบกำกับภาษี / เอกสารอ้างอิงการจ่าย</div>
            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1 text-left">เลขที่ใบกำกับ</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-20">วันที่ใบกำกับ</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-24">เลขที่ใบสั่งซื้อ</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-20">วันครบกำหนด</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">ยอดตามบิล</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">ยอดจ่ายสุทธิ</th>
                </tr>
              </thead>
              <tbody>
                {invoices.length === 0 ? (
                  <tr>
                    <td className="border border-slate-400 px-2 py-1.5">จ่ายเงินสดไม่ระบุใบกำกับ</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">{header.payment_date}</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center">-</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center">-</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(header.amount)}</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-right font-mono font-semibold">{formatMoney(header.amount)}</td>
                  </tr>
                ) : (
                  invoices.map((inv, i) => (
                    <tr key={`${inv.invoice_no}-${i}`}>
                      <td className="border border-slate-400 px-2 py-1 font-mono">{inv.invoice_no || "จ่ายล่วงหน้า"}</td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono">{inv.invoice_date || header.payment_date}</td>
                      <td className="border border-slate-400 px-2 py-1 text-center">-</td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono">{inv.due_date || "-"}</td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(inv.invoice_balance || inv.pay_amount)}</td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono font-semibold">{formatMoney(inv.pay_amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">รวมยอดจ่ายสุทธิ</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(totalPay)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Bottom Table: GL Accounting Entries (APM211PT HDT3 / DTL3 / TTL3) */}
          <div>
            <div className="font-bold mb-1 text-slate-800">รายการบันทึกบัญชีแยกประเภท</div>
            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1 text-left">คำอธิบายบัญชี</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-20">สาขา/แผนก</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-28">รหัสบัญชี</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">เดบิต</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">เครดิต</th>
                </tr>
              </thead>
              <tbody>
                {glEntries.map((gl, i) => (
                  <tr key={`${gl.account_code}-${i}`}>
                    <td className="border border-slate-400 px-2 py-1">{gl.account_name || gl.narrative}</td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">{gl.prefix_code}</td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">{gl.account_code}</td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">{gl.debit_amount > 0 ? formatMoney(gl.debit_amount) : ""}</td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">{gl.credit_amount > 0 ? formatMoney(gl.credit_amount) : ""}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={3} className="border border-slate-400 px-2 py-1 text-right">รวมทั้งสิ้น</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(totalDr)}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(totalCr)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 4 Signature Boxes (APM211PT TTL3) */}
          <div className="grid grid-cols-4 gap-4 pt-8 text-center text-[11px]">
            <div>
              <div className="border-b border-slate-500 h-8"></div>
              <div className="mt-1 font-semibold">ผู้จัดทำ</div>
            </div>
            <div>
              <div className="border-b border-slate-500 h-8"></div>
              <div className="mt-1 font-semibold">ผู้ตรวจสอบ</div>
            </div>
            <div>
              <div className="border-b border-slate-500 h-8"></div>
              <div className="mt-1 font-semibold">ผู้อนุมัติ</div>
            </div>
            <div>
              <div className="border-b border-slate-500 h-8"></div>
              <div className="mt-1 font-semibold">ผู้รับเงิน</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

