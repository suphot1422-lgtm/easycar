"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Download, Printer, RefreshCw } from "lucide-react"
import { kbFetch, fmtMoney, todayDmy, exportCsvRows, KbOptionsResponse } from "../_shared/kb-utils"
import { KbReportPrintModal } from "../_shared/KbReportPrintModal"

interface Kbr310Group {
  dcd: string
  label: string
  rows: {
    branch_code: string
    customer_code: string
    customer_name: string
    doc_date_dmy: string
    dept_code: string
    doc_abbr: string
    doc_no: string
    orig_amount: number
    balance_amount: number
    receipt_no: number | null
    receipt_date_dmy: string
    receipt_status: string
  }[]
  invoice_total: number
  advance_total: number
}

export default function Kbr310Page() {
  const router = useRouter()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [asDate, setAsDate] = useState(todayDmy())
  const [tranType, setTranType] = useState("")
  const [receiptStatus, setReceiptStatus] = useState("1")
  const [balanceMode, setBalanceMode] = useState("1")
  const [lang, setLang] = useState("th")
  const [data, setData] = useState<{ as_date_dmy: string; groups: Kbr310Group[]; grand_totals: { invoice_total: number; advance_total: number; row_count: number } } | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  const loadReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        as_date: asDate,
        receipt_status: receiptStatus,
        balance_mode: balanceMode,
        lang,
      })
      if (branchCode) qs.set("branch_code", branchCode)
      if (tranType) qs.set("tran_type", tranType)
      const res = await kbFetch<any>(`/kbr310?${qs.toString()}`)
      setData(res)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถดึงรายงานคงค้างได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, asDate, tranType, receiptStatus, balanceMode, lang])

  useEffect(() => {
    kbFetch<KbOptionsResponse>("/options").then(setOpts).catch(() => null)
    loadReport()
  }, [loadReport])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printOpen) setPrintOpen(false)
        else router.push("/kickback")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [printOpen, router])

  const handleExport = () => {
    if (!data) return
    const rows: (string | number)[][] = []
    for (const g of data.groups) {
      for (const r of g.rows) {
        rows.push([g.label, r.customer_name, r.doc_date_dmy, r.dept_code, r.doc_abbr, r.doc_no, r.orig_amount, r.balance_amount, r.receipt_no || "", r.receipt_date_dmy, r.receipt_status])
      }
    }
    exportCsvRows("kbr310_outstanding.csv", ["ประเภท", "ลูกหนี้", "วันที่ตั้งหนี้", "แผนก", "รหัสเอกสาร", "เลขที่เอกสาร", "ยอดตั้งต้น", "ยอดคงเหลือ", "เลขที่ใบเสร็จ", "วันที่ใบเสร็จ", "สถานะ"], rows)
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <h1 className="text-sm font-bold text-slate-900">รายงานสถานะเงินจ่ายคืนคงค้าง</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">บริษัท</span>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              {(opts?.companies || [{ code: "99", name_th: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name_th}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">สาขา</span>
            <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code.slice(-2)}>{b.code.slice(-2)} — {b.name_th}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ณ วันที่</span>
            <Input value={asDate} onChange={(e) => setAsDate(e.target.value)} className="h-7 w-22 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ประเภท</span>
            <select value={tranType} onChange={(e) => setTranType(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {(opts?.kb_types || []).map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">สถานะใบเสร็จ</span>
            <select value={receiptStatus} onChange={(e) => setReceiptStatus(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="1">ยังไม่ออกใบเสร็จครบ</option>
              <option value="2">ออกใบเสร็จแล้ว</option>
              <option value="">ทั้งหมด</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ยอดคงเหลือ</span>
            <select value={balanceMode} onChange={(e) => setBalanceMode(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="1">เฉพาะไม่เท่ากับศูนย์</option>
              <option value="2">ทั้งหมด</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ภาษา</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="th">ไทย</option>
              <option value="en">อังกฤษ</option>
            </select>
          </div>
          <Button size="sm" onClick={loadReport} disabled={loading} className="h-7 text-xs bg-slate-900 text-white">
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} /> ดึงข้อมูล
          </Button>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white border rounded-md shadow-xs overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 sticky top-0 border-b text-slate-700 font-bold">
              <tr>
                <th className="text-left px-2.5 py-2">ลูกหนี้</th>
                <th className="text-center px-2.5 py-2">วันที่ตั้งหนี้</th>
                <th className="text-center px-2.5 py-2">แผนก</th>
                <th className="text-left px-2.5 py-2">เลขที่เอกสารตั้งหนี้</th>
                <th className="text-right px-2.5 py-2">ยอดตั้งต้น</th>
                <th className="text-right px-2.5 py-2">ยอดคงเหลือ</th>
                <th className="text-left px-2.5 py-2">ใบเสร็จ / สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {!data || data.groups.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">ไม่พบรายการคงค้างในเงื่อนไขที่เลือก</td></tr>
              ) : (
                data.groups.map((g, gi) => (
                  <Kbr310GroupRows key={gi} group={g} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-700 font-semibold">
          <span>ทั้งหมด {data?.grand_totals.row_count || 0} รายการ (ณ วันที่ {data?.as_date_dmy || asDate})</span>
          <div className="flex items-center gap-5 font-mono">
            <span>ยอดใบแจ้งหนี้คงค้าง: <strong className="text-rose-700">{fmtMoney(data?.grand_totals.invoice_total)}</strong></span>
            <span>ยอดใบเสร็จรับเงินล่วงหน้า: <strong>{fmtMoney(data?.grand_totals.advance_total)}</strong></span>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} className="h-7 text-xs"><Download className="w-3.5 h-3.5 mr-1" /> ส่งออก CSV</Button>
          <Button size="sm" onClick={() => setPrintOpen(true)} className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"><Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์รายงาน</Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">ออก (F3)</Button>
        </div>
      </div>

      <KbReportPrintModal open={printOpen} title="รายงานสถานะเงินจ่ายคืนคงค้าง" subtitle={`ณ วันที่ ${asDate}`} onClose={() => setPrintOpen(false)}>
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="border-y border-slate-800 bg-slate-50">
              <th className="text-left py-1 px-1">ลูกหนี้</th>
              <th className="text-center py-1 px-1">วันที่</th>
              <th className="text-left py-1 px-1">เลขที่เอกสาร</th>
              <th className="text-right py-1 px-1">ยอดตั้งต้น</th>
              <th className="text-right py-1 px-1">ยอดคงเหลือ</th>
              <th className="text-left py-1 px-1">สถานะใบเสร็จ</th>
            </tr>
          </thead>
          <tbody>{data?.groups.map((g, gi) => <Kbr310GroupRows key={gi} group={g} compact />)}</tbody>
        </table>
      </KbReportPrintModal>
    </div>
  )
}

function Kbr310GroupRows({ group, compact = false }: { group: Kbr310Group; compact?: boolean }) {
  const pad = compact ? "py-1 px-1" : "px-2.5 py-1.5"
  return (
    <>
      <tr className="bg-slate-50 font-bold text-slate-800 border-t">
        <td colSpan={compact ? 6 : 7} className={pad}>ประเภท {group.dcd} — {group.label}</td>
      </tr>
      {group.rows.map((r, i) => (
        <tr key={i} className="hover:bg-slate-50">
          <td className={pad}>{r.customer_code} {r.customer_name}</td>
          <td className={`${pad} text-center font-mono`}>{r.doc_date_dmy}</td>
          {!compact && <td className={`${pad} text-center font-mono`}>{r.dept_code}</td>}
          <td className={`${pad} font-mono`}>{r.doc_abbr} {r.doc_no}</td>
          <td className={`${pad} text-right font-mono`}>{fmtMoney(r.orig_amount)}</td>
          <td className={`${pad} text-right font-mono font-semibold`}>{fmtMoney(r.balance_amount)}</td>
          <td className={pad}>{r.receipt_no ? `#${r.receipt_no} (${r.receipt_date_dmy})` : r.receipt_status}</td>
        </tr>
      ))}
      <tr className="bg-amber-50/60 font-bold border-b">
        <td colSpan={compact ? 4 : 5} className={`${pad} text-right`}>รวมประเภท {group.label}</td>
        <td className={`${pad} text-right font-mono text-amber-800`}>{fmtMoney(group.invoice_total + group.advance_total)}</td>
        <td className={pad}></td>
      </tr>
    </>
  )
}
