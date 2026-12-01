"use client"

import React from "react"
import { formatCurrency } from "@/lib/utils"

export interface StandardGlLine {
  seq_no?: number
  sq_no?: number
  prefix_code?: string
  prefix?: string
  department?: string
  pfx?: string
  account_code?: string
  acc_code?: string
  account_name?: string
  acc_name?: string
  description?: string
  narrative?: string
  narration?: string
  debit?: number
  credit?: number
  debit_amount?: number
  credit_amount?: number
  dcr?: string
  dr_cr?: string
  debit_credit?: string
  amount?: number
}

export interface StandardGlMetaItem {
  label: string
  value?: string | number | null
}

interface StandardGlPrintViewProps {
  id?: string
  companyName?: string
  branchName?: string
  voucherTitle: string
  docNo: string
  docDate: string
  metaLines?: StandardGlMetaItem[]
  lines: StandardGlLine[]
}

function normalizeGlLine(line: StandardGlLine) {
  const dept = line.prefix_code ?? line.prefix ?? line.department ?? line.pfx ?? "0000"
  const accCode = line.account_code ?? line.acc_code ?? ""
  const accName = line.account_name ?? line.acc_name ?? ""
  const desc = line.description ?? line.narrative ?? line.narration ?? ""

  let debit = Number(line.debit ?? line.debit_amount ?? 0)
  let credit = Number(line.credit ?? line.credit_amount ?? 0)

  if (debit === 0 && credit === 0 && line.amount) {
    const dc = (line.dcr ?? line.dr_cr ?? line.debit_credit ?? "").toUpperCase().trim()
    const amt = Math.abs(Number(line.amount) || 0)
    if (dc === "C" || dc === "CR") {
      credit = amt
    } else {
      debit = amt
    }
  }

  return { dept, accCode, accName, desc, debit, credit }
}

export function StandardGlPrintView({
  id = "standard-print-gl",
  companyName = "บ.ระยองอีซูซุเซลส์ จก.",
  branchName = "สำนักงานใหญ่",
  voucherTitle,
  docNo,
  docDate,
  metaLines = [],
  lines,
}: StandardGlPrintViewProps) {
  const normalized = (lines || []).map(normalizeGlLine)
  const totalDebit = normalized.reduce((sum, g) => sum + g.debit, 0)
  const totalCredit = normalized.reduce((sum, g) => sum + g.credit, 0)
  const visibleMeta = metaLines.filter((m) => m.value !== undefined && m.value !== null && String(m.value).trim() !== "")

  return (
    <div
      id={id}
      className="bg-white text-black p-7 mx-auto max-w-[760px] shadow-md border border-slate-300 text-xs space-y-4"
    >
      <div className="flex justify-between items-start border-b-2 border-black pb-2">
        <div>
          <div className="text-base font-bold">{companyName}</div>
          <div className="text-[11px]">สาขา: {branchName}</div>
        </div>
        <div className="text-right">
          <div className="text-base font-bold">{voucherTitle}</div>
          <div className="font-mono text-xs">
            เลขที่: {docNo} | วันที่: {docDate}
          </div>
        </div>
      </div>

      {visibleMeta.length > 0 && (
        <div className="text-xs space-y-1">
          {visibleMeta.map((m, i) => (
            <div key={`${m.label}-${i}`}>
              <strong>{m.label}:</strong> {m.value}
            </div>
          ))}
        </div>
      )}

      <table className="w-full border-collapse border border-black text-xs">
        <thead>
          <tr className="bg-slate-100 border-b border-black">
            <th className="border-r border-black px-2 py-1 w-10 text-center">ลำดับ</th>
            <th className="border-r border-black px-2 py-1 w-20 text-center">แผนก</th>
            <th className="border-r border-black px-2 py-1 w-24 text-center">รหัสบัญชี</th>
            <th className="border-r border-black px-2 py-1 text-left">ชื่อบัญชี / คำอธิบาย</th>
            <th className="border-r border-black px-2 py-1 w-28 text-right">เดบิต (บาท)</th>
            <th className="px-2 py-1 w-28 text-right">เครดิต (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {normalized.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-2 py-6 text-center text-slate-500">
                ไม่พบรายการลงบัญชีแยกประเภทสำหรับเอกสารนี้
              </td>
            </tr>
          ) : (
            normalized.map((g, idx) => (
              <tr key={`${g.accCode}-${idx}`} className="border-b border-slate-300">
                <td className="border-r border-black px-2 py-1 text-center font-mono">{idx + 1}</td>
                <td className="border-r border-black px-2 py-1 text-center font-mono">{g.dept || "0000"}</td>
                <td className="border-r border-black px-2 py-1 text-center font-mono">{g.accCode}</td>
                <td className="border-r border-black px-2 py-1">
                  <div className="font-medium">{g.accName || g.desc || "-"}</div>
                  {g.accName && g.desc && g.desc !== g.accName && (
                    <div className="text-[10px] text-slate-600">{g.desc}</div>
                  )}
                </td>
                <td className="border-r border-black px-2 py-1 text-right font-mono">
                  {g.debit > 0 ? formatCurrency(g.debit) : "-"}
                </td>
                <td className="px-2 py-1 text-right font-mono">
                  {g.credit > 0 ? formatCurrency(g.credit) : "-"}
                </td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold border-t-2 border-black">
            <td colSpan={4} className="border-r border-black px-2 py-1.5 text-right">
              รวมทั้งสิ้น
            </td>
            <td className="border-r border-black px-2 py-1.5 text-right font-mono">
              {formatCurrency(totalDebit)}
            </td>
            <td className="px-2 py-1.5 text-right font-mono">
              {formatCurrency(totalCredit)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
