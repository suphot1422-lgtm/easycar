"use client"

import React from "react"
import { X, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"

export interface Arr430Item {
  seq_no: number
  brn: string
  dep: string
  dept_key: string
  dept_name: string
  voucher_no: string
  doc_date: string
  payee_name: string
  address1: string
  address2: string
  address: string
  cert_date: string
  cert_no: string
  income_type_code: string
  income_type_name: string
  wht_rate: number
  base_amount: number
  wht_amount: number
}

export interface Arr430DeptTotal {
  dept_code: string
  dept_name: string
  count: number
  base_amount: number
  wht_amount: number
}

interface Arr430PrintModalProps {
  open: boolean
  onClose: () => void
  reportType: "1" | "2"
  rateLabel: string
  companyName: string
  branchLabel: string
  dateFrom: string
  dateTo: string
  items: Arr430Item[]
  deptTotals: Arr430DeptTotal[]
  totalBase: number
  totalWht: number
}

function fmtAmt(v: number): string {
  return v.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function Arr430PrintModal({
  open,
  onClose,
  reportType,
  rateLabel,
  companyName,
  branchLabel,
  dateFrom,
  dateTo,
  items,
  deptTotals,
  totalBase,
  totalWht,
}: Arr430PrintModalProps) {
  if (!open) return null
  const showAddress = reportType === "2"
  const deptMap = new Map(deptTotals.map((d) => [d.dept_code, d]))

  // จัดกลุ่มตามแผนกเหมือนต้นฉบับ ARR430PT (DTL1 -> DET -> TTL1)
  const grouped: { deptKey: string; deptName: string; rows: Arr430Item[]; subBase: number; subWht: number }[] = []
  for (const it of items) {
    let grp = grouped.find((g) => g.deptKey === it.dept_key)
    if (!grp) {
      const dt = deptMap.get(it.dept_key)
      grp = {
        deptKey: it.dept_key,
        deptName: it.dept_name,
        rows: [],
        subBase: dt?.base_amount ?? 0,
        subWht: dt?.wht_amount ?? 0,
      }
      grouped.push(grp)
    }
    grp.rows.push(it)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white print:static">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          body * { visibility: hidden !important; }
          #arr430-print-sheet, #arr430-print-sheet * { visibility: visible !important; }
          #arr430-print-sheet {
            position: fixed !important; left: 0 !important; top: 0 !important;
            width: 100% !important; max-height: none !important; overflow: visible !important;
            box-shadow: none !important; border: none !important;
          }
        }
      `}</style>
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 print:hidden">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              ตัวอย่างก่อนพิมพ์ — รายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย ({showAddress ? "แบบแสดงที่อยู่" : "แบบบรรทัดเดียว"})
            </h2>
            <p className="text-[11px] text-slate-500">
              อัตราภาษี: {rateLabel} · ช่วงวันที่ {dateFrom} ถึง {dateTo} · {items.length} รายการ
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ (A4 แนวนอน)
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={onClose}>
              <X className="w-3.5 h-3.5" /> ปิด
            </Button>
          </div>
        </div>

        <div id="arr430-print-sheet" className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-[11px]">
          <div className="text-center mb-3">
            <div className="text-sm font-bold">{companyName}</div>
            <div className="text-xs font-bold mt-0.5">
              รายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย — อัตราภาษี {rateLabel}
            </div>
            <div className="text-[11px] text-slate-600">
              สาขา: {branchLabel} · ช่วงวันที่ {dateFrom} ถึง {dateTo}
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-400">
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-9">ลำดับ</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-left w-24">เลขที่ใบสำคัญ</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-18">วันที่ใบสำคัญ</th>
                <th className="border-r border-slate-300 px-2 py-1.5 text-left">ชื่อผู้จ่ายเงินได้{showAddress ? " / ที่อยู่" : ""}</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-18">วันที่ออกหนังสือ</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-left w-28">เลขที่หนังสือรับรอง</th>
                <th className="border-r border-slate-300 px-1.5 py-1.5 text-center w-12">อัตรา</th>
                <th className="border-r border-slate-300 px-2 py-1.5 text-right w-24">มูลค่าก่อนหักภาษี</th>
                <th className="px-2 py-1.5 text-right w-22">ภาษีหัก ณ ที่จ่าย</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((g) => (
                <React.Fragment key={g.deptKey}>
                  <tr className="bg-slate-50/90 border-b border-slate-300 font-bold text-slate-800">
                    <td colSpan={9} className="px-2 py-1">
                      แผนก {g.deptKey} {g.deptName ? `— ${g.deptName}` : ""} ({g.rows.length} รายการ)
                    </td>
                  </tr>
                  {g.rows.map((it) => (
                    <tr key={`${it.voucher_no}-${it.seq_no}`} className="border-b border-slate-200 align-top">
                      <td className="border-r border-slate-200 px-1.5 py-1 text-center">{it.seq_no}</td>
                      <td className="border-r border-slate-200 px-1.5 py-1 font-mono">{it.voucher_no}</td>
                      <td className="border-r border-slate-200 px-1.5 py-1 text-center">{it.doc_date}</td>
                      <td className="border-r border-slate-200 px-2 py-1">
                        <div className="font-semibold">{it.payee_name}</div>
                        {showAddress && it.address && <div className="text-[10px] text-slate-600">{it.address}</div>}
                      </td>
                      <td className="border-r border-slate-200 px-1.5 py-1 text-center">{it.cert_date}</td>
                      <td className="border-r border-slate-200 px-1.5 py-1 font-mono">{it.cert_no || "-"}</td>
                      <td className="border-r border-slate-200 px-1.5 py-1 text-center">{it.wht_rate}%</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-right font-mono">{fmtAmt(it.base_amount)}</td>
                      <td className="px-2 py-1 text-right font-mono font-semibold">{fmtAmt(it.wht_amount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 border-b border-slate-400 font-semibold">
                    <td colSpan={7} className="border-r border-slate-300 px-2 py-1 text-right">
                      รวมตามแผนก {g.deptKey} {g.deptName ? `(${g.deptName})` : ""}
                    </td>
                    <td className="border-r border-slate-300 px-2 py-1 text-right font-mono">{fmtAmt(g.subBase)}</td>
                    <td className="px-2 py-1 text-right font-mono">{fmtAmt(g.subWht)}</td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-500 font-bold text-[11px]">
                <td colSpan={7} className="border-r border-slate-300 px-2 py-1.5 text-right">
                  รวมทั้งสิ้น ({items.length} รายการ)
                </td>
                <td className="border-r border-slate-300 px-2 py-1.5 text-right font-mono">{fmtAmt(totalBase)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtAmt(totalWht)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}
