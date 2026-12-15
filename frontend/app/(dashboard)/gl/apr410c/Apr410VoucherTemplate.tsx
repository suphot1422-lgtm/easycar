"use client"

import React from "react"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { formatGlAccountCode, formatGlPrefix } from "../_shared/glUtils"
import {
  Apr410Voucher,
  getTemplateThaiTitle,
  normalizeChequeList,
} from "./types"

interface Apr410VoucherCardProps {
  voucher: Apr410Voucher
  showPageBreak?: boolean
}

const SIGNATURES_PAY_ROW1 = [
  "ผู้จัดทำ",
  "ผู้ตรวจสอบ",
  "ผู้จัดการแผนกบัญชี",
  "ผู้อนุมัติจ่าย",
]
const SIGNATURES_PAY_ROW2 = ["ผู้จัดการทั่วไป", "ผู้จ่ายเงิน", "ผู้รับเงิน"]

const SIGNATURES_RECEIPT = [
  "ผู้จัดทำ",
  "หัวหน้าสำนักงาน",
  "บัญชีสาขา",
  "ผู้จัดการบัญชี",
  "ผู้จัดการทั่วไป",
]

const SIGNATURES_JOURNAL = ["ผู้จัดทำ", "ผู้จัดการ", "ผู้จัดการบัญชี"]

function SignatureBox({ label }: { label: string }) {
  return (
    <div className="border border-slate-400 rounded-xs px-2 py-2 flex flex-col justify-between min-h-[64px] text-center">
      <div className="h-6 border-b border-dotted border-slate-500 mx-2" />
      <div className="pt-1">
        <div className="text-[11px] font-semibold text-slate-900">{label}</div>
        <div className="text-[10px] text-slate-600 mt-0.5">
          วันที่ ......../......../........
        </div>
      </div>
    </div>
  )
}

export function Apr410VoucherCard({
  voucher,
  showPageBreak = false,
}: Apr410VoucherCardProps) {
  const tpl = voucher.template_type || "APR410P"
  const isPay = tpl === "APR410P"
  const isReceipt = tpl === "APR411P"
  const isGeneral = tpl === "APR412P"

  const docNoDisplay =
    voucher.doc_no_formatted || formatDocNo(voucher.doc_no) || "-"
  const voucherFullNo = `${voucher.voucher_prefix || ""}${voucher.doc_code}-${docNoDisplay}`
  const chequeText = normalizeChequeList(voucher.cheque_nos)
  const mainTitle = getTemplateThaiTitle(tpl)
  const subTitle =
    voucher.doc_name && voucher.doc_name !== mainTitle ? voucher.doc_name : ""

  const totalDr = Number(voucher.total_debit || 0)
  const totalCr = Number(voucher.total_credit || 0)

  return (
    <div
      className="bg-white text-slate-900 border border-slate-300 rounded p-5 text-[12px] leading-snug"
      style={
        showPageBreak
          ? { pageBreakAfter: "always", breakAfter: "page" }
          : undefined
      }
    >
      {/* Document Header */}
      <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-2.5">
        <div className="space-y-0.5">
          <div className="text-sm font-bold text-slate-950">
            {voucher.company_name || `บริษัท ${voucher.company_code}`}
          </div>
          <div className="text-xs text-slate-700">
            สาขา: {voucher.branch_code}
            {voucher.branch_name ? ` — ${voucher.branch_name}` : ""}
          </div>
        </div>

        <div className="text-center flex-1">
          <div className="text-base font-bold tracking-wide text-slate-950">
            {mainTitle}
          </div>
          {subTitle && (
            <div className="text-xs font-medium text-slate-700">{subTitle}</div>
          )}
        </div>

        <div className="text-right space-y-0.5 min-w-[180px]">
          <div className="text-xs">
            <span className="text-slate-600">เลขที่ใบสำคัญ: </span>
            <span className="font-mono font-bold text-slate-950">
              {voucherFullNo}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-slate-600">วันที่: </span>
            <span className="font-mono font-semibold text-slate-900">
              {voucher.doc_date_formatted || "-"}
            </span>
          </div>
        </div>
      </div>

      {/* Template-Specific Partner / Reference Info */}
      <div className="mt-2.5 mb-3 p-2.5 bg-slate-50 border border-slate-300 rounded-xs grid grid-cols-12 gap-x-4 gap-y-1 text-xs">
        {isPay && (
          <>
            <div className="col-span-7">
              <span className="font-semibold text-slate-700">
                จ่ายให้ / เจ้าหนี้:{" "}
              </span>
              <span className="text-slate-950">
                {voucher.partner_code ? `${voucher.partner_code} ` : ""}
                {voucher.partner_name || "-"}
              </span>
            </div>
            <div className="col-span-5">
              <span className="font-semibold text-slate-700">
                เลขประจำตัวผู้เสียภาษี:{" "}
              </span>
              <span className="font-mono text-slate-950">
                {voucher.partner_tax_id || "-"}
              </span>
            </div>
            <div className="col-span-7">
              <span className="font-semibold text-slate-700">
                เลขที่เอกสารอ้างอิง / ใบสั่งซื้อ:{" "}
              </span>
              <span className="font-mono text-slate-950">
                {voucher.ref_doc_no || "-"}
              </span>
            </div>
            <div className="col-span-5">
              <span className="font-semibold text-slate-700">เลขที่เช็ค: </span>
              <span className="font-mono text-slate-950">
                {chequeText || "-"}
              </span>
            </div>
          </>
        )}

        {isReceipt && (
          <>
            <div className="col-span-7">
              <span className="font-semibold text-slate-700">
                รับจาก / ลูกหนี้:{" "}
              </span>
              <span className="text-slate-950">
                {voucher.partner_code ? `${voucher.partner_code} ` : ""}
                {voucher.partner_name || "-"}
              </span>
            </div>
            <div className="col-span-5">
              <span className="font-semibold text-slate-700">
                เลขประจำตัวผู้เสียภาษี:{" "}
              </span>
              <span className="font-mono text-slate-950">
                {voucher.partner_tax_id || "-"}
              </span>
            </div>
            <div className="col-span-12">
              <span className="font-semibold text-slate-700">
                เลขที่เอกสารอ้างอิง:{" "}
              </span>
              <span className="font-mono text-slate-950">
                {voucher.ref_doc_no || "-"}
              </span>
            </div>
          </>
        )}

        {isGeneral && (
          <>
            <div className="col-span-6">
              <span className="font-semibold text-slate-700">
                คู่ค้า / ผู้เกี่ยวข้อง:{" "}
              </span>
              <span className="text-slate-950">
                {voucher.partner_code ? `${voucher.partner_code} ` : ""}
                {voucher.partner_name || "-"}
              </span>
            </div>
            <div className="col-span-6">
              <span className="font-semibold text-slate-700">
                เลขที่เอกสารอ้างอิง:{" "}
              </span>
              <span className="font-mono text-slate-950">
                {voucher.ref_doc_no || "-"}
              </span>
            </div>
            {voucher.chassis_model && (
              <div className="col-span-12">
                <span className="font-semibold text-slate-700">
                  รหัส / รุ่นรถ:{" "}
                </span>
                <span className="font-mono text-slate-950">
                  {voucher.chassis_model}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Journal Entry Lines Table */}
      <table className="w-full border-collapse border border-slate-400 text-xs">
        <thead>
          <tr className="bg-slate-100 text-slate-900">
            <th className="border border-slate-400 px-1.5 py-1.5 text-center w-10">
              ลำดับ
            </th>
            <th className="border border-slate-400 px-1.5 py-1.5 text-center w-20">
              หน่วยงาน
            </th>
            {isGeneral && (
              <th className="border border-slate-400 px-1.5 py-1.5 text-center w-24">
                รหัสอ้างอิง
              </th>
            )}
            <th className="border border-slate-400 px-1.5 py-1.5 text-center w-24">
              รหัสบัญชี
            </th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">
              ชื่อบัญชี / คำอธิบายรายการ
            </th>
            {isPay && (
              <th className="border border-slate-400 px-1.5 py-1.5 text-center w-24">
                เลขที่เช็ค
              </th>
            )}
            {isReceipt && (
              <th className="border border-slate-400 px-1.5 py-1.5 text-center w-24">
                รหัสอ้างอิง
              </th>
            )}
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">
              เดบิต
            </th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">
              เครดิต
            </th>
          </tr>
        </thead>
        <tbody>
          {(voucher.lines || []).length === 0 ? (
            <tr>
              <td
                colSpan={7}
                className="border border-slate-400 px-2 py-6 text-center text-slate-500"
              >
                ไม่มีรายการลงบัญชี
              </td>
            </tr>
          ) : (
            voucher.lines.map((line, idx) => (
              <tr key={`${line.seq_no}-${idx}`} className="align-top">
                <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                  {line.seq_no || idx + 1}
                </td>
                <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                  {formatGlPrefix(line.prefix_code) || line.prefix_code || "-"}
                </td>
                {isGeneral && (
                  <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                    {line.ref_code || "-"}
                  </td>
                )}
                <td className="border border-slate-300 px-1.5 py-1 text-center font-mono font-semibold">
                  {line.full_account_code ||
                    formatGlAccountCode(line.account_code) ||
                    "-"}
                </td>
                <td className="border border-slate-300 px-2 py-1">
                  {line.account_name && (
                    <div className="font-semibold text-slate-900">
                      {line.account_name}
                    </div>
                  )}
                  {line.narration && (
                    <div className="text-[11px] text-slate-700">
                      {line.narration}
                    </div>
                  )}
                </td>
                {isPay && (
                  <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                    {line.cheque_no || "-"}
                  </td>
                )}
                {isReceipt && (
                  <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                    {line.ref_code || "-"}
                  </td>
                )}
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                  {Number(line.debit || 0) > 0
                    ? formatCurrency(line.debit)
                    : ""}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                  {Number(line.credit || 0) > 0
                    ? formatCurrency(line.credit)
                    : ""}
                </td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold text-slate-950">
            <td
              colSpan={5}
              className="border border-slate-400 px-2 py-1.5 text-right"
            >
              รวมยอดทั้งสิ้น
            </td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">
              {formatCurrency(totalDr)}
            </td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">
              {formatCurrency(totalCr)}
            </td>
          </tr>
        </tfoot>
      </table>

      {/* Signature Blocks — Exact 3 PRTF Layouts */}
      <div className="signature-container mt-4 space-y-2">
        {isPay && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {SIGNATURES_PAY_ROW1.map((lbl) => (
                <SignatureBox key={lbl} label={lbl} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SIGNATURES_PAY_ROW2.map((lbl) => (
                <SignatureBox key={lbl} label={lbl} />
              ))}
            </div>
          </>
        )}

        {isReceipt && (
          <div className="grid grid-cols-5 gap-2">
            {SIGNATURES_RECEIPT.map((lbl) => (
              <SignatureBox key={lbl} label={lbl} />
            ))}
          </div>
        )}

        {isGeneral && (
          <div className="grid grid-cols-3 gap-3">
            {SIGNATURES_JOURNAL.map((lbl) => (
              <SignatureBox key={lbl} label={lbl} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

interface Apr410VoucherTemplateProps {
  vouchers: Apr410Voucher[]
  containerId?: string
}

export function Apr410VoucherTemplate({
  vouchers,
  containerId = "printable-area",
}: Apr410VoucherTemplateProps) {
  return (
    <div id={containerId} className="space-y-4">
      {vouchers.map((v, idx) => (
        <Apr410VoucherCard
          key={`${v.company_code}-${v.branch_code}-${v.doc_code}-${v.doc_no}-${idx}`}
          voucher={v}
          showPageBreak={idx < vouchers.length - 1}
        />
      ))}
    </div>
  )
}
