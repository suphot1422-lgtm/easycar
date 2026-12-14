"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Download, Printer, RefreshCw } from "lucide-react"
import { kbFetch, fmtMoney, firstOfMonthDmy, todayDmy, exportCsvRows, KbOptionsResponse } from "../_shared/kb-utils"
import { KbReportPrintModal } from "../_shared/KbReportPrintModal"

interface Kbr320Doc {
  customer_code: string
  customer_name: string
  dept_code: string
  doc_date_dmy: string
  doc_abbr: string
  doc_no: string
  receipt_no: number | null
  receipt_date_dmy: string
  orig_amount: number
  doc_balance: number
  movements: {
    doc_abbr: string
    doc_no: number
    doc_date_dmy: string
    cheque_date_dmy: string
    payin: string
    bank_code: string
    cheque_no: string
    dr_amount: number
    cr_amount: number
  }[]
}

interface Kbr320Section {
  title: string
  docs: Kbr320Doc[]
  total_dr: number
  total_cr: number
  total_balance: number
}

export default function Kbr320Page() {
  const router = useRouter()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [dateFrom, setDateFrom] = useState(firstOfMonthDmy())
  const [dateTo, setDateTo] = useState(todayDmy())
  const [tranType, setTranType] = useState("")
  const [lang, setLang] = useState("th")
  const [data, setData] = useState<{ sections: Record<string, Kbr320Section> } | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  const loadReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams({ company_code: companyCode, date_from: dateFrom, date_to: dateTo, lang })
      if (branchCode) qs.set("branch_code", branchCode)
      if (tranType) qs.set("tran_type", tranType)
      const res = await kbFetch<any>(`/kbr320?${qs.toString()}`)
      setData(res)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถดึงรายงานการเคลื่อนไหวได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, tranType, lang])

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

  const sections = Object.values(data?.sections || {})
  const totalDocs = sections.reduce((s, sec) => s + sec.docs.length, 0)
  const grandBal = sections.reduce((s, sec) => s + sec.total_balance, 0)

  const handleExport = () => {
    const rows: (string | number)[][] = []
    for (const sec of sections) {
      for (const d of sec.docs) {
        rows.push([sec.title, d.customer_name, d.dept_code, d.doc_date_dmy, d.doc_abbr, d.doc_no, d.orig_amount, 0, d.doc_balance])
        for (const m of d.movements) {
          rows.push([sec.title, d.customer_name, d.dept_code, m.doc_date_dmy, m.doc_abbr, m.doc_no, m.dr_amount, m.cr_amount, ""])
        }
      }
    }
    exportCsvRows("kbr320_receipt_movements.csv", ["หมวด", "ลูกหนี้", "แผนก", "วันที่", "รหัส", "เลขที่เอกสาร", "เดบิต", "เครดิต", "คงเหลือ"], rows)
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <h1 className="text-sm font-bold text-slate-900">รายงานการเคลื่อนไหวของการรับเงิน</h1>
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
            <select value={tranType} onChange={(e) => setTranType(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมด</option>
              {(opts?.kb_types || []).map((t) => (
                <option key={t.code} value={t.code}>{t.label}</option>
              ))}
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

      <div className="flex-1 overflow-auto p-3 space-y-3">
        {sections.every((s) => s.docs.length === 0) ? (
          <div className="bg-white border rounded-md p-8 text-center text-xs text-slate-400">
            ไม่พบข้อมูลการเคลื่อนไหวในช่วงวันที่ที่เลือก
          </div>
        ) : (
          sections.map((sec, si) => (
            <div key={si} className="bg-white border rounded-md shadow-xs overflow-hidden">
              <div className="bg-slate-100 px-3 py-1.5 border-b text-xs font-bold text-slate-800 flex justify-between">
                <span>{sec.title} ({sec.docs.length} เอกสาร)</span>
                <span className="font-mono">ยอดคงเหลือสุทธิ {fmtMoney(sec.total_balance)} บาท</span>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
                  <tr>
                    <th className="text-left px-2.5 py-1.5">ลูกหนี้ / แผนก</th>
                    <th className="text-center px-2.5 py-1.5">วันที่</th>
                    <th className="text-left px-2.5 py-1.5">เอกสาร / อ้างอิงเช็ค</th>
                    <th className="text-right px-2.5 py-1.5">เดบิต (ตั้งหนี้)</th>
                    <th className="text-right px-2.5 py-1.5">เครดิต (รับชำระ)</th>
                    <th className="text-right px-2.5 py-1.5">ยอดคงเหลือ</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sec.docs.map((d, di) => (
                    <Kbr320DocRows key={di} doc={d} />
                  ))}
                </tbody>
              </table>
            </div>
          ))
        )}
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-700 font-semibold">
          <span>ทั้งหมด {totalDocs} เอกสาร ({dateFrom} ถึง {dateTo})</span>
          <span className="font-mono text-emerald-700">ยอดคงเหลือสุทธิรวม: <strong>{fmtMoney(grandBal)}</strong> บาท</span>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} className="h-7 text-xs"><Download className="w-3.5 h-3.5 mr-1" /> ส่งออก CSV</Button>
          <Button size="sm" onClick={() => setPrintOpen(true)} className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"><Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์รายงาน</Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">ออก (F3)</Button>
        </div>
      </div>

      <KbReportPrintModal open={printOpen} title="รายงานการเคลื่อนไหวของการรับเงิน" subtitle={`${dateFrom} ถึง ${dateTo}`} onClose={() => setPrintOpen(false)}>
        {sections.map((sec, si) => (
          <div key={si} className="mb-4">
            <h4 className="font-bold text-xs mb-1">{sec.title}</h4>
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-y border-slate-800 bg-slate-50">
                  <th className="text-left py-1 px-1">ลูกหนี้ / แผนก</th>
                  <th className="text-center py-1 px-1">วันที่</th>
                  <th className="text-left py-1 px-1">เอกสาร</th>
                  <th className="text-right py-1 px-1">เดบิต</th>
                  <th className="text-right py-1 px-1">เครดิต</th>
                  <th className="text-right py-1 px-1">คงเหลือ</th>
                </tr>
              </thead>
              <tbody>{sec.docs.map((d, di) => <Kbr320DocRows key={di} doc={d} compact />)}</tbody>
            </table>
          </div>
        ))}
      </KbReportPrintModal>
    </div>
  )
}

function Kbr320DocRows({ doc, compact = false }: { doc: Kbr320Doc; compact?: boolean }) {
  const pad = compact ? "py-1 px-1" : "px-2.5 py-1.5"
  return (
    <>
      <tr className="bg-slate-50/70 font-semibold">
        <td className={pad}>{doc.customer_code} {doc.customer_name} (แผนก {doc.dept_code})</td>
        <td className={`${pad} text-center font-mono`}>{doc.doc_date_dmy}</td>
        <td className={`${pad} font-mono`}>
          {doc.doc_abbr} {doc.doc_no} {doc.receipt_no ? `· ใบเสร็จ #${doc.receipt_no}` : ""}
        </td>
        <td className={`${pad} text-right font-mono`}>{fmtMoney(doc.orig_amount)}</td>
        <td className={`${pad} text-right font-mono`}>0.00</td>
        <td className={`${pad} text-right font-mono font-bold`}>{fmtMoney(doc.doc_balance)}</td>
      </tr>
      {doc.movements.map((m, mi) => (
        <tr key={mi} className="text-slate-600">
          <td className={`${pad} pl-6`}>↳ รับชำระ/ปรับปรุง</td>
          <td className={`${pad} text-center font-mono`}>{m.doc_date_dmy}</td>
          <td className={`${pad} font-mono`}>
            {m.doc_abbr} #{m.doc_no} {m.cheque_no ? `เช็ค ${m.cheque_no} (${m.cheque_date_dmy})` : ""}
          </td>
          <td className={`${pad} text-right font-mono`}>{m.dr_amount ? fmtMoney(m.dr_amount) : ""}</td>
          <td className={`${pad} text-right font-mono`}>{m.cr_amount ? fmtMoney(m.cr_amount) : ""}</td>
          <td className={pad}></td>
        </tr>
      ))}
    </>
  )
}
