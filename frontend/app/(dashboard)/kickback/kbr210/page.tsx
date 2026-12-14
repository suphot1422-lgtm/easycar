"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Download, Printer, RefreshCw } from "lucide-react"
import { kbFetch, fmtMoney, firstOfMonthDmy, todayDmy, exportCsvRows, KbOptionsResponse } from "../_shared/kb-utils"
import { KbReportPrintModal } from "../_shared/KbReportPrintModal"

interface Kbr210Group {
  rv_no: number
  rv_date_dmy: string
  customer_code: string
  customer_name: string
  payin_type: string
  bank_name: string
  due_date_dmy: string
  items: {
    ref_doc_label: string
    inv_no: string
    inv_date_dmy: string
    product_code: string
    product_name: string
    engine_no: string
    cost_amount: number
    kb_amount: number
  }[]
  subtotal_kb: number
}

export default function Kbr210Page() {
  const router = useRouter()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [dateFrom, setDateFrom] = useState(firstOfMonthDmy())
  const [dateTo, setDateTo] = useState(todayDmy())
  const [selType, setSelType] = useState("")
  const [lang, setLang] = useState("th")
  const [data, setData] = useState<{ groups: Kbr210Group[]; grand_totals: { rv_count: number; row_count: number; kb_amount: number } } | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  const loadReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, date_from: dateFrom, date_to: dateTo, lang })
      if (branchCode) qs.set("branch_code", branchCode)
      if (selType) qs.set("sel_type", selType)
      const res = await kbFetch<any>(`/kbr210?${qs.toString()}`)
      setData(res)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถดึงรายงานได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, selType, lang])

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
      for (const it of g.items) {
        rows.push([g.rv_no, g.rv_date_dmy, g.customer_name, g.bank_name, it.inv_no, it.inv_date_dmy, it.product_code, it.product_name, it.engine_no, it.cost_amount, it.kb_amount])
      }
    }
    exportCsvRows("kbr210_receipt_invoices.csv", ["เลขที่ใบเสร็จ", "วันที่ใบเสร็จ", "ลูกค้า", "ธนาคาร", "เลขที่อ้างอิง", "วันที่อ้างอิง", "รุ่นรถ", "ชื่อสินค้า", "เลขเครื่อง", "มูลค่ารถ", "เงินจ่ายคืน"], rows)
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <h1 className="text-sm font-bold text-slate-900">รายงานประกอบใบเสร็จรับเงิน</h1>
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
            <span className="font-semibold text-slate-600">ช่วงวันที่</span>
            <Input value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-7 w-22 text-xs text-center font-mono" />
            <span>ถึง</span>
            <Input value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-7 w-22 text-xs text-center font-mono" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ประเภท</span>
            <select value={selType} onChange={(e) => setSelType(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {(opts?.kb_types || []).map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ภาษา</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="th">ภาษาไทย</option>
              <option value="en">ภาษาอังกฤษ</option>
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
                <th className="text-left px-2.5 py-2">เลขที่เอกสารตั้งหนี้</th>
                <th className="text-center px-2.5 py-2">วันที่อ้างอิง</th>
                <th className="text-left px-2.5 py-2">ประเภท</th>
                <th className="text-left px-2.5 py-2">รหัส / ชื่อสินค้า</th>
                <th className="text-left px-2.5 py-2">เลขเครื่อง</th>
                <th className="text-right px-2.5 py-2">มูลค่ารถยนต์</th>
                <th className="text-right px-2.5 py-2">ยอดเงินจ่ายคืน</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {!data || data.groups.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">ไม่พบข้อมูลใบเสร็จรับเงินในช่วงวันที่ที่เลือก</td></tr>
              ) : (
                data.groups.map((g, gi) => (
                  <Kbr210GroupRows key={gi} group={g} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-700 font-semibold">
          <span>ทั้งหมด {data?.grand_totals.rv_count || 0} ใบเสร็จ ({data?.grand_totals.row_count || 0} รายการ)</span>
          <span className="font-mono text-emerald-700">ยอดรวมเงินจ่ายคืน: <strong>{fmtMoney(data?.grand_totals.kb_amount)}</strong> บาท</span>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} className="h-7 text-xs"><Download className="w-3.5 h-3.5 mr-1" /> ส่งออก CSV</Button>
          <Button size="sm" onClick={() => setPrintOpen(true)} className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"><Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์รายงาน</Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">ออก (F3)</Button>
        </div>
      </div>

      <KbReportPrintModal open={printOpen} title="รายงานประกอบใบเสร็จรับเงิน" subtitle={`${dateFrom} ถึง ${dateTo}`} onClose={() => setPrintOpen(false)}>
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="border-y border-slate-800 bg-slate-50">
              <th className="text-left py-1 px-1">เลขที่อ้างอิง</th>
              <th className="text-center py-1 px-1">วันที่</th>
              <th className="text-left py-1 px-1">สินค้า</th>
              <th className="text-left py-1 px-1">เลขเครื่อง</th>
              <th className="text-right py-1 px-1">มูลค่ารถ</th>
              <th className="text-right py-1 px-1">เงินจ่ายคืน</th>
            </tr>
          </thead>
          <tbody>{data?.groups.map((g, gi) => <Kbr210GroupRows key={gi} group={g} compact />)}</tbody>
        </table>
      </KbReportPrintModal>
    </div>
  )
}

function Kbr210GroupRows({ group, compact = false }: { group: Kbr210Group; compact?: boolean }) {
  const pad = compact ? "py-1 px-1" : "px-2.5 py-1.5"
  return (
    <>
      <tr className="bg-slate-50 font-bold text-slate-800 border-t">
        <td colSpan={compact ? 6 : 7} className={pad}>
          ใบเสร็จ #{group.rv_no} ({group.rv_date_dmy}) · {group.customer_code} {group.customer_name} · {group.bank_name} · ครบกำหนด {group.due_date_dmy}
        </td>
      </tr>
      {group.items.map((it, i) => (
        <tr key={i} className="hover:bg-slate-50">
          <td className={`${pad} font-mono`}>{it.inv_no}</td>
          <td className={`${pad} text-center font-mono`}>{it.inv_date_dmy}</td>
          {!compact && <td className={pad}>{it.ref_doc_label}</td>}
          <td className={pad}>{it.product_code} {it.product_name}</td>
          <td className={`${pad} font-mono`}>{it.engine_no}</td>
          <td className={`${pad} text-right font-mono`}>{fmtMoney(it.cost_amount)}</td>
          <td className={`${pad} text-right font-mono font-semibold`}>{fmtMoney(it.kb_amount)}</td>
        </tr>
      ))}
      <tr className="bg-amber-50/60 font-bold border-b">
        <td colSpan={compact ? 5 : 6} className={`${pad} text-right`}>รวมใบเสร็จ #{group.rv_no}</td>
        <td className={`${pad} text-right font-mono text-amber-800`}>{fmtMoney(group.subtotal_kb)}</td>
      </tr>
    </>
  )
}
