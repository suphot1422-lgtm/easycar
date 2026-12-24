"use client"

import React, { useEffect } from "react"
import { Printer } from "lucide-react"
import { fmtMoney } from "./service-utils"

export interface ReceiptDetail {
  year: number
  company_code: string
  company_name: string
  company_address?: string
  company_tax_id?: string
  branch_code: string
  branch_name: string
  branch_abbr: string
  receipt_no: string
  receipt_no_int: number
  print_no: string
  receipt_date: string
  pay_type: string
  pay_type_label: string
  customer_code: string
  customer_name: string
  address_1: string
  address_2: string
  tax_id: string
  phone?: string
  pay_method: string
  pay_method_label: string
  print_pay_label: string
  check_area: string
  bank_code: string
  bank_name: string
  cheque_no: string
  due_date: string
  amount: number
  amount_thai: string
  narration: string
  status: string
  is_editable?: boolean
  is_cancellable: boolean
  gl_entries: {
    seq: number
    account_code: string
    account_name: string
    prefix: string
    dcr: string
    amount: number
    narration: string
  }[]
}

interface Props {
  open: boolean
  detail: ReceiptDetail | null
  title: string
  onClose: () => void
}

function escapeHtml(t: string): string {
  return (t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

export function ServiceReceiptPrintModal({ open, detail, title, onClose }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open || !detail) return null

  const addrText = [detail.address_1, detail.address_2].filter(Boolean).join(" ") || "-"
  const payDesc = [
    detail.print_pay_label,
    detail.bank_name ? `(${detail.bank_name})` : detail.bank_code ? `(${detail.bank_code})` : "",
    detail.cheque_no ? `เลขที่ ${detail.cheque_no}` : "",
    detail.due_date ? `ลว. ${detail.due_date}` : "",
  ]
    .filter(Boolean)
    .join(" ")

  const handlePrint = () => {
    const html = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>ใบเสร็จรับเงิน ${escapeHtml(detail.print_no)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: "Sarabun", "TH Sarabun New", "Tahoma", sans-serif; font-size: 13px; color: #0f172a; margin: 0; }
  .box { border: 1.5px solid #1e293b; padding: 18px; border-radius: 4px; }
  .top { display: flex; justify-content: space-between; border-bottom: 1.5px solid #1e293b; padding-bottom: 10px; margin-bottom: 12px; }
  .title { font-size: 20px; font-weight: 700; text-align: right; }
  .row { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th, td { border: 1px solid #334155; padding: 8px 10px; }
  th { background: #f8fafc; text-align: left; }
  .right { text-align: right; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .footer { margin-top: 14px; border-top: 1px solid #334155; padding-top: 10px; display: flex; justify-content: space-between; gap: 12px; }
  .sig { margin-top: 38px; display: flex; justify-content: space-around; text-align: center; }
</style>
</head>
<body>
  <div class="box">
    <div class="top">
      <div>
        <div style="font-size:16px;font-weight:700;">${escapeHtml(detail.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด")}</div>
        ${detail.company_address ? `<div style="font-size:12px;">${escapeHtml(detail.company_address)}</div>` : ""}
        <div>ออกโดย: ${escapeHtml(detail.branch_abbr || detail.branch_name || detail.branch_code)}</div>
      </div>
      <div>
        <div class="title">ใบเสร็จรับเงิน</div>
        <div>เลขที่: <strong class="mono">${escapeHtml(detail.print_no)}</strong></div>
        <div>วันที่: <strong class="mono">${escapeHtml(detail.receipt_date)}</strong></div>
      </div>
    </div>
    <div class="row">
      <span><strong>ได้รับเงินจาก:</strong> ${escapeHtml(detail.customer_name)} (${escapeHtml(detail.customer_code)})</span>
      <span><strong>เลขผู้เสียภาษี:</strong> <span class="mono">${escapeHtml(detail.tax_id || "-")}</span></span>
    </div>
    <div class="row">
      <span><strong>ที่อยู่:</strong> ${escapeHtml(addrText)}</span>
      ${detail.phone ? `<span><strong>โทร.</strong> <span class="mono">${escapeHtml(detail.phone)}</span></span>` : ""}
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:55px;text-align:center;">ลำดับ</th>
          <th>รายการ</th>
          <th style="width:150px;" class="right">จำนวนเงิน (บาท)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align:center;">1</td>
          <td>${escapeHtml(detail.pay_type_label)}</td>
          <td class="right mono">${escapeHtml(fmtMoney(detail.amount))}</td>
        </tr>
        <tr>
          <td colspan="2"><strong>(${escapeHtml(detail.amount_thai)})</strong></td>
          <td class="right mono"><strong>${escapeHtml(fmtMoney(detail.amount))}</strong></td>
        </tr>
      </tbody>
    </table>
    <div class="footer">
      <span><strong>ชำระโดย:</strong> ${escapeHtml(payDesc)}</span>
      <span><strong>หมายเหตุ:</strong> ${escapeHtml(detail.narration || "-")}</span>
    </div>
    <div class="sig">
      <div>___________________________<br/>ผู้รับเงิน</div>
      <div>___________________________<br/>ผู้ตรวจสอบ</div>
    </div>
  </div>
</body>
</html>`
    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)
    const doc = iframe.contentWindow?.document
    if (doc) {
      doc.open()
      doc.write(html)
      doc.close()
      iframe.contentWindow?.focus()
      setTimeout(() => {
        iframe.contentWindow?.print()
        setTimeout(() => document.body.removeChild(iframe), 1000)
      }, 250)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-slate-100 dark:bg-slate-900 w-full max-w-3xl rounded-lg shadow-2xl border border-slate-300 dark:border-slate-700 flex flex-col overflow-hidden"
      >
        <div className="px-4 py-2.5 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">ตัวอย่างใบเสร็จรับเงิน — {title}</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              เลขที่ {detail.print_no} • วันที่ {detail.receipt_date}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="h-7 px-3.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ใบเสร็จ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-7 px-3.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ปิด (F3)
            </button>
          </div>
        </div>
        <div className="p-6 overflow-auto max-h-[75vh]">
          <div className="bg-white border border-slate-300 shadow p-6 rounded text-xs text-slate-900 space-y-4">
            <div className="flex justify-between border-b border-slate-300 pb-3 gap-4">
              <div>
                <div className="text-base font-bold">{detail.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                {detail.company_address && <div className="text-[11px] text-slate-600">{detail.company_address}</div>}
                <div className="text-slate-600">ออกโดย: {detail.branch_abbr || detail.branch_name || detail.branch_code}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-bold">ใบเสร็จรับเงิน</div>
                <div>เลขที่: <strong className="font-mono">{detail.print_no}</strong></div>
                <div>วันที่: <strong className="font-mono">{detail.receipt_date}</strong></div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between gap-4">
                <span><strong>ได้รับเงินจาก:</strong> {detail.customer_name} ({detail.customer_code})</span>
                <span className="shrink-0"><strong>เลขผู้เสียภาษี:</strong> <span className="font-mono">{detail.tax_id || "-"}</span></span>
              </div>
              <div className="flex justify-between gap-4">
                <span><strong>ที่อยู่:</strong> {addrText}</span>
                {detail.phone && <span className="shrink-0"><strong>โทร.</strong> <span className="font-mono">{detail.phone}</span></span>}
              </div>
            </div>
            <table className="w-full border-collapse border border-slate-300">
              <thead className="bg-slate-50">
                <tr>
                  <th className="border border-slate-300 py-1.5 px-2 w-12 text-center">ลำดับ</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-left">รายการ</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right w-32">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 py-2 px-2 text-center">1</td>
                  <td className="border border-slate-300 py-2 px-2">{detail.pay_type_label}</td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono">{fmtMoney(detail.amount)}</td>
                </tr>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={2} className="border border-slate-300 py-1.5 px-2">({detail.amount_thai})</td>
                  <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">{fmtMoney(detail.amount)}</td>
                </tr>
              </tbody>
            </table>
            <div className="flex justify-between gap-4 text-slate-700 pt-1">
              <span><strong>ชำระโดย:</strong> {payDesc}</span>
              <span><strong>หมายเหตุ:</strong> {detail.narration || "-"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
