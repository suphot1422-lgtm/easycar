"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertCircle, Download, Printer, RefreshCw } from "lucide-react"
import {
  kbFetch,
  fmtMoney,
  currentMmYy,
  exportCsvRows,
  KbOptionsResponse,
} from "./kb-utils"
import { KbReportPrintModal } from "./KbReportPrintModal"

interface ReportRow {
  product_code: string
  product_name: string
  engine_no: string
  serial_no: string
  unit_name: string
  lc_no: string
  doc_date_dmy: string
  qty: number
  cost_amount: number
  kb_amount: number
}

interface ReportGroup {
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_label: string
  product_code: string
  product_name: string
  rows: ReportRow[]
  subtotal_qty: number
  subtotal_cost: number
  subtotal_kb: number
}

interface MonthlyReportResp {
  mode: string
  period_label: string
  groups: ReportGroup[]
  grand_totals: { row_count: number; qty: number; cost_amount: number; kb_amount: number }
}

export function KbMonthlyReportPage({ mode }: { mode: "before" | "after" }) {
  const router = useRouter()
  const now = currentMmYy()
  const [opts, setOpts] = useState<KbOptionsResponse | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("")
  const [mm, setMm] = useState(String(now.mm).padStart(2, "0"))
  const [yy, setYy] = useState(String(now.yy).padStart(2, "0"))
  const [selType, setSelType] = useState("")
  const [lang, setLang] = useState("th")
  const [data, setData] = useState<MonthlyReportResp | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  const title =
    mode === "before"
      ? "รายงานตรวจสอบข้อมูลระบบเงินจ่ายคืน ก่อนประมวลผล"
      : "รายงานยืนยันข้อมูลระบบเงินจ่ายคืน หลังประมวลผล"

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const mNum = Math.max(1, Math.min(12, Number(mm) || 1))
      const yNum = Number(yy) || now.yy
      const endpoint = mode === "before" ? "/kbr110" : "/kbr120"
      const qs = new URLSearchParams({
        company_code: companyCode,
        mm: String(mNum),
        yy: String(yNum),
        lang,
      })
      if (branchCode) qs.set("branch_code", branchCode)
      if (selType) qs.set("sel_type", selType)
      const res = await kbFetch<MonthlyReportResp>(`${endpoint}?${qs.toString()}`)
      setData(res)
    } catch (e: any) {
      setErrorMsg(e.message || "ไม่สามารถดึงรายงานได้")
    } finally {
      setLoading(false)
    }
  }, [mode, companyCode, branchCode, mm, yy, selType, lang, now.yy])

  useEffect(() => {
    kbFetch<KbOptionsResponse>("/options").then(setOpts).catch(() => null)
    fetchReport()
  }, [fetchReport])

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

  const handleExportCsv = () => {
    if (!data) return
    const rows: (string | number)[][] = []
    for (const g of data.groups) {
      for (const r of g.rows) {
        rows.push([
          g.branch_name, g.doc_label, r.product_code, r.product_name,
          r.engine_no, r.unit_name, r.lc_no, r.doc_date_dmy, r.qty, r.cost_amount, r.kb_amount,
        ])
      }
    }
    exportCsvRows(
      `kickback_${mode}_${mm}${yy}.csv`,
      ["สาขา", "ประเภท", "รหัสสินค้า", "ชื่อสินค้า", "เลขเครื่อง", "หน่วย", "เลขที่เอกสาร", "วันที่เอกสาร", "จำนวน", "มูลค่าสินค้า (ก่อนภาษี)", "ยอดเงินจ่ายคืน"],
      rows
    )
  }

  const branches = opts?.branches.filter((b) => b.code.startsWith(companyCode)) || []
  const kbChoices = opts?.kb_types.filter((t) => t.dcd_kb3) || []

  return (
    <div className="h-[calc(100vh-52px)] flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 py-2.5 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-bold text-slate-900">{title}</h1>
          <span className="text-[11px] font-medium text-slate-500">
            {mode === "before" ? "แสดงเฉพาะรายการที่รอประมวลผล" : "แสดงเฉพาะรายการที่ประมวลผลแล้ว"}
          </span>
        </div>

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
            <span className="font-semibold text-slate-600">งวด (ดด/ปป)</span>
            <Input value={mm} onChange={(e) => setMm(e.target.value)} maxLength={2} className="h-7 w-11 text-xs text-center font-mono" />
            <span>/</span>
            <Input value={yy} onChange={(e) => setYy(e.target.value)} maxLength={2} className="h-7 w-11 text-xs text-center font-mono" />
          </div>

          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">ประเภท</span>
            <select value={selType} onChange={(e) => setSelType(e.target.value)} className="h-7 border rounded px-2 text-xs bg-white">
              <option value="">ทั้งหมดทุกประเภท</option>
              {kbChoices.map((t) => (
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

          <Button size="sm" onClick={fetchReport} disabled={loading} className="h-7 text-xs bg-slate-900 text-white">
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            ดึงข้อมูล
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
                <th className="text-left px-2.5 py-2">รหัสสินค้า</th>
                <th className="text-left px-2.5 py-2">ชื่อสินค้า</th>
                <th className="text-left px-2.5 py-2">เลขเครื่อง</th>
                <th className="text-left px-2.5 py-2">หน่วย</th>
                <th className="text-left px-2.5 py-2">เลขที่เอกสาร</th>
                <th className="text-center px-2.5 py-2">วันที่เอกสาร</th>
                <th className="text-right px-2.5 py-2">จำนวน</th>
                <th className="text-right px-2.5 py-2">มูลค่าสินค้า (ไม่รวมภาษี)</th>
                <th className="text-right px-2.5 py-2">เงินจ่ายคืน</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {!data || data.groups.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">ไม่พบข้อมูลในงวดที่เลือก</td></tr>
              ) : (
                data.groups.map((g, gi) => (
                  <GroupRows key={gi} group={g} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border-t px-4 py-2 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-700 font-semibold">
          <span>ทั้งหมด {data?.grand_totals.row_count || 0} รายการ (จำนวน {data?.grand_totals.qty || 0} คัน)</span>
          <div className="flex items-center gap-5 font-mono">
            <span>รวมมูลค่าสินค้า: <strong>{fmtMoney(data?.grand_totals.cost_amount)}</strong> บาท</span>
            <span className="text-emerald-700">รวมเงินจ่ายคืน: <strong>{fmtMoney(data?.grand_totals.kb_amount)}</strong> บาท</span>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-7 text-xs">
            <Download className="w-3.5 h-3.5 mr-1" />
            ส่งออก CSV
          </Button>
          <Button size="sm" onClick={() => setPrintOpen(true)} className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white">
            <Printer className="w-3.5 h-3.5 mr-1" />
            พิมพ์รายงาน
          </Button>
          <Button variant="outline" size="sm" onClick={() => router.push("/kickback")} className="h-7 text-xs font-semibold">
            ออก (F3)
          </Button>
        </div>
      </div>

      <KbReportPrintModal open={printOpen} title={title} subtitle={`งวด ${mm}/${yy}`} onClose={() => setPrintOpen(false)}>
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="border-y border-slate-800 bg-slate-50">
              <th className="text-left py-1 px-1">รุ่นรถ</th>
              <th className="text-left py-1 px-1">ชื่อรุ่นรถ</th>
              <th className="text-left py-1 px-1">เลขเครื่อง</th>
              <th className="text-left py-1 px-1">เลขที่เอกสาร</th>
              <th className="text-center py-1 px-1">วันที่</th>
              <th className="text-right py-1 px-1">จำนวน</th>
              <th className="text-right py-1 px-1">มูลค่าสินค้า</th>
              <th className="text-right py-1 px-1">เงินจ่ายคืน</th>
            </tr>
          </thead>
          <tbody>
            {data?.groups.map((g, gi) => (
              <GroupRows key={gi} group={g} compact />
            ))}
          </tbody>
        </table>
      </KbReportPrintModal>
    </div>
  )
}


function GroupRows({ group, compact = false }: { group: ReportGroup; compact?: boolean }) {
  const pad = compact ? "py-1 px-1" : "px-2.5 py-1.5"
  return (
    <>
      <tr className="bg-slate-50/90 font-bold text-slate-800 border-t">
        <td colSpan={compact ? 8 : 9} className={pad}>
          สาขา {group.branch_code} ({group.branch_name}) · {group.doc_label} · รุ่น {group.product_code} ({group.product_name})
        </td>
      </tr>
      {group.rows.map((r, ri) => (
        <tr key={ri} className="hover:bg-slate-50/60">
          <td className={`${pad} font-mono`}>{ri === 0 ? r.product_code : ""}</td>
          <td className={pad}>{ri === 0 ? r.product_name : ""}</td>
          <td className={`${pad} font-mono`}>{r.engine_no || r.serial_no}</td>
          {!compact && <td className={pad}>{r.unit_name}</td>}
          <td className={`${pad} font-mono`}>{r.lc_no}</td>
          <td className={`${pad} text-center font-mono`}>{r.doc_date_dmy}</td>
          <td className={`${pad} text-right font-mono`}>{r.qty}</td>
          <td className={`${pad} text-right font-mono`}>{fmtMoney(r.cost_amount)}</td>
          <td className={`${pad} text-right font-mono font-semibold`}>{fmtMoney(r.kb_amount)}</td>
        </tr>
      ))}
      <tr className="bg-amber-50/60 font-bold text-slate-900 border-b">
        <td colSpan={compact ? 5 : 6} className={`${pad} text-right`}>
          รวมรุ่น {group.product_code}
        </td>
        <td className={`${pad} text-right font-mono`}>{group.subtotal_qty}</td>
        <td className={`${pad} text-right font-mono`}>{fmtMoney(group.subtotal_cost)}</td>
        <td className={`${pad} text-right font-mono text-amber-800`}>{fmtMoney(group.subtotal_kb)}</td>
      </tr>
    </>
  )
}
