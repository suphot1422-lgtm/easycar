"use client"

import React from "react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"

export interface Apm270PrintInvoiceLine {
  seq_no: number
  reserved_no: number
  reserved_date: string
  invoice_no: string
  invoice_date: string
  department: string
  amount: number
  wht_amount: number
  net_amount: number
}

export interface Apm270PrintGlLine {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  debit_credit: string
  amount: number
  cheque_no?: string
  narrative: string
}

export interface Apm270PrintPayload {
  payment_no: number
  doc_no: string
  payment_date: string
  payment_type: string
  payment_type_name: string
  payin_type: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  vendor_code: string
  payee_name: string
  tax_id: string
  address: string
  narrative: string
  gross_amount: number
  wht_amount: number
  net_amount: number
  tax_model: string // A=ภ.ง.ด.3, B=ภ.ง.ด.53, C=ภ.ง.ด.1, D=ภ.ง.ด.2
  wht_type_code: string
  wht_type_name: string
  wht_rate: number
  wht_base_amount: number
  invoices: Apm270PrintInvoiceLine[]
  gl_entries: Apm270PrintGlLine[]
}

export function Apm270VoucherForm({ data }: { data: Apm270PrintPayload }) {
  const payinLabel = data.payin_type === "U" ? "U — ต่างจังหวัด (Up Country)" : "L — ในเขต (Local)"
  return (
    <div id="apm270-print-voucher" className="bg-white text-black p-7 mx-auto max-w-[780px] shadow-md border border-slate-300 text-xs space-y-4">
      {/* Header matching APR270PT */}
      <div className="flex justify-between items-start border-b-2 border-black pb-2.5">
        <div className="space-y-0.5">
          <div className="text-[11px] font-mono text-slate-600">Purchase - APR270</div>
          <div className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
          <div className="text-[11px] text-slate-700">Rayong Isuzu Sales Co.,Ltd.</div>
        </div>
        <div className="text-center">
          <div className="text-base font-bold tracking-wide">ใบสำคัญจ่าย</div>
          <div className="text-[11px] font-semibold text-slate-700">Payment Voucher</div>
        </div>
        <div className="text-right space-y-0.5 text-[11px]">
          <div><span className="font-semibold">เลขที่ (No.): </span><span className="font-mono font-bold">{data.doc_no}</span></div>
          <div><span className="font-semibold">วันที่ (Date): </span><span className="font-mono">{data.payment_date}</span></div>
          <div><span className="font-semibold">วันที่เช็ค (Cheque Date): </span><span className="font-mono">{data.cheque_date || "-"}</span></div>
        </div>
      </div>

      {/* Payee & Bank Info matching APR270PT */}
      <div className="grid grid-cols-12 gap-2 border border-black p-2.5 text-[11px]">
        <div className="col-span-7 space-y-1">
          <div>
            <span className="font-bold">จ่ายให้ (Pay To): </span>
            <span className="font-mono font-bold mr-1.5">{data.vendor_code}</span>
            <span className="font-semibold">{data.payee_name}</span>
          </div>
          {data.address && (
            <div className="text-slate-700"><span className="font-bold">ที่อยู่: </span>{data.address}</div>
          )}
          <div>
            <span className="font-bold">คำอธิบาย (Narration): </span>
            <span>{data.narrative || "-"}</span>
          </div>
        </div>
        <div className="col-span-5 space-y-1 border-l border-slate-300 pl-2.5">
          <div><span className="font-bold">ประเภทการจ่าย: </span><span>{data.payment_type_name}</span></div>
          <div><span className="font-bold">ธนาคาร (Bank): </span><span className="font-mono">{data.bank_code}</span> {data.bank_name}</div>
          <div><span className="font-bold">สถานะเช็ค: </span><span>{payinLabel}</span></div>
          <div><span className="font-bold">เลขที่เช็ค (Cheque No.): </span><span className="font-mono font-bold">{data.cheque_no || "-"}</span></div>
        </div>
      </div>

      {/* Approved Payment Table matching APR270PT */}
      <table className="w-full border-collapse border border-black text-xs">
        <thead>
          <tr className="bg-slate-100 border-b border-black text-[11px]">
            <th colSpan={2} className="border-r border-black px-2 py-1 text-center font-bold">ใบอนุมัติจ่าย (Approved Payment)</th>
            <th rowSpan={2} className="border-r border-black px-2 py-1.5 text-center font-bold">เลขที่ใบกำกับ / วันที่</th>
            <th rowSpan={2} className="border-r border-black px-2 py-1.5 w-28 text-right font-bold">จำนวนเงิน (Amount)</th>
            <th rowSpan={2} className="px-2 py-1.5 w-28 text-right font-bold">ยอดจ่าย (Payment)</th>
          </tr>
          <tr className="bg-slate-100 border-b border-black text-[11px]">
            <th className="border-r border-black px-2 py-1 w-24 text-center font-semibold">เลขที่ (No.)</th>
            <th className="border-r border-black px-2 py-1 w-24 text-center font-semibold">วันที่ (Date)</th>
          </tr>
        </thead>
        <tbody>
          {data.invoices.length > 0 ? (
            data.invoices.map((inv, idx) => (
              <tr key={`${inv.reserved_no}-${inv.invoice_no}-${idx}`} className="border-b border-slate-300">
                <td className="border-r border-black px-2 py-1.5 text-center font-mono font-semibold">{inv.reserved_no || "-"}</td>
                <td className="border-r border-black px-2 py-1.5 text-center font-mono">{inv.reserved_date || data.payment_date}</td>
                <td className="border-r border-black px-2 py-1.5 text-center font-mono">
                  {inv.invoice_no}{inv.invoice_date ? ` (${inv.invoice_date})` : ""}
                </td>
                <td className="border-r border-black px-2 py-1.5 text-right font-mono">{formatCurrency(inv.amount)}</td>
                <td className="px-2 py-1.5 text-right font-mono font-semibold">{formatCurrency(inv.amount)}</td>
              </tr>
            ))
          ) : (
            <tr className="border-b border-slate-300">
              <td colSpan={3} className="border-r border-black px-2 py-2 text-center text-slate-600">{data.narrative || "รายการจ่ายชำระ"}</td>
              <td className="border-r border-black px-2 py-2 text-right font-mono">{formatCurrency(data.gross_amount)}</td>
              <td className="px-2 py-2 text-right font-mono font-semibold">{formatCurrency(data.gross_amount)}</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t border-black bg-slate-50 font-semibold">
            <td colSpan={3} className="border-r border-black px-2 py-1 text-right">รวมยอดจ่าย (Total Payment)</td>
            <td className="border-r border-black px-2 py-1 text-right font-mono">{formatCurrency(data.gross_amount)}</td>
            <td className="px-2 py-1 text-right font-mono">{formatCurrency(data.gross_amount)}</td>
          </tr>
          {data.wht_amount > 0 && (
            <tr className="border-t border-slate-300 bg-slate-50">
              <td colSpan={4} className="border-r border-black px-2 py-1 text-right">หัก ภาษีเงินได้ ณ ที่จ่าย ({data.wht_rate ? `${data.wht_rate}%` : "ภ.ง.ด."})</td>
              <td className="px-2 py-1 text-right font-mono text-rose-700 font-semibold">-{formatCurrency(data.wht_amount)}</td>
            </tr>
          )}
          <tr className="border-t-2 border-black bg-slate-100 font-bold">
            <td colSpan={4} className="border-r border-black px-2 py-1.5">
              ยอดจ่ายสุทธิ (ตัวอักษร): ({thaiBahtText(data.net_amount)})
            </td>
            <td className="px-2 py-1.5 text-right font-mono text-sm">{formatCurrency(data.net_amount)}</td>
          </tr>
        </tfoot>
      </table>

      {/* GL Summary */}
      {data.gl_entries.length > 0 && (
        <div className="space-y-1">
          <div className="text-[11px] font-bold">รายการลงบัญชีแยกประเภท (G/L Distribution)</div>
          <table className="w-full border-collapse border border-black text-[11px]">
            <thead>
              <tr className="bg-slate-100 border-b border-black">
                <th className="border-r border-black px-1.5 py-1 w-16 text-center">แผนก</th>
                <th className="border-r border-black px-1.5 py-1 w-24 text-center">รหัสบัญชี</th>
                <th className="border-r border-black px-1.5 py-1 text-left">ชื่อบัญชี / คำอธิบาย</th>
                <th className="border-r border-black px-1.5 py-1 w-24 text-right">เดบิต</th>
                <th className="px-1.5 py-1 w-24 text-right">เครดิต</th>
              </tr>
            </thead>
            <tbody>
              {data.gl_entries.map((g, idx) => (
                <tr key={`${g.account_code}-${idx}`} className="border-b border-slate-300">
                  <td className="border-r border-black px-1.5 py-1 text-center font-mono">{g.prefix_code || "00-00"}</td>
                  <td className="border-r border-black px-1.5 py-1 text-center font-mono font-semibold">{g.account_code}</td>
                  <td className="border-r border-black px-1.5 py-1">{g.narrative || g.account_name}</td>
                  <td className="border-r border-black px-1.5 py-1 text-right font-mono">{g.debit_credit === "D" ? formatCurrency(g.amount) : ""}</td>
                  <td className="px-1.5 py-1 text-right font-mono">{g.debit_credit === "C" ? formatCurrency(g.amount) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Signatures */}
      <div className="grid grid-cols-4 gap-4 pt-8 text-center text-[11px]">
        {["ผู้จัดทำ / การเงิน", "ผู้ตรวจสอบ", "ผู้อนุมัติจ่าย", "ผู้รับเงิน"].map((lbl) => (
          <div key={lbl}>
            <div className="border-b border-dotted border-black mb-1 h-6" />
            <div className="font-semibold">{lbl}</div>
            <div className="text-[10px] text-slate-500">วันที่ ____/____/____</div>
          </div>
        ))}
      </div>
    </div>
  )
}
