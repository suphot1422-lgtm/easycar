"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  FileText,
  Printer,
  Download,
  RefreshCw,
  ArrowLeft,
  Search,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import Arr430PrintModal, { Arr430Item, Arr430DeptTotal } from "./Arr430PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface LookupOption {
  code: string
  name: string
}

function getFirstOfMonthDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export default function Arr430cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
    { code: "01", name: "สาขาแกลง" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [deptCode, setDeptCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getFirstOfMonthDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [rateGroup, setRateGroup] = useState<"ALL" | "1" | "2">("ALL")
  const [reportType, setReportType] = useState<"1" | "2">("2")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Arr430Item[]>([])
  const [deptTotals, setDeptTotals] = useState<Arr430DeptTotal[]>([])
  const [rateLabel, setRateLabel] = useState("ทั้งหมด (1–10%)")
  const [totalBase, setTotalBase] = useState(0)
  const [totalWht, setTotalWht] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [printOpen, setPrintOpen] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/tax/apr450c/lookups`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
        if (Array.isArray(d.branches) && d.branches.length > 0) setBranches(d.branches)
        if (Array.isArray(d.departments)) setDepartments(d.departments)
      })
      .catch(() => {})
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        dept_code: deptCode,
        start_date: dateFrom,
        end_date: dateTo,
        rate_group: rateGroup,
        report_type: reportType,
      })
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())
      const res = await fetch(`${API_BASE}/api/v1/tax/arr430c?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setItems(Array.isArray(d.items) ? d.items : [])
        setDeptTotals(Array.isArray(d.dept_totals) ? d.dept_totals : [])
        setRateLabel(d.rate_label || "ทั้งหมด (1–10%)")
        setTotalBase(Number(d.total_base || 0))
        setTotalWht(Number(d.total_wht || 0))
        setPage(1)
      }
    } catch {
      // ignore network error
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, deptCode, dateFrom, dateTo, rateGroup, reportType, searchQuery])

  useEffect(() => {
    const t = setTimeout(() => { fetchReport() }, 180)
    return () => clearTimeout(t)
  }, [fetchReport])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") { e.preventDefault(); router.push("/") }
      else if (e.key === "F8") { e.preventDefault(); setPrintOpen(true) }
      else if (e.key === "F12") { e.preventDefault(); fetchReport() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const companyName = useMemo(
    () => companies.find((c) => c.code === companyCode)?.name || "บริษัท ระยองอีซูซุเซลส์ จำกัด",
    [companies, companyCode]
  )
  const branchLabel = useMemo(() => {
    if (branchCode === "ALL") return "ทุกสาขา"
    const found = branches.find((b) => b.code === branchCode)
    return found ? `${found.code} — ${found.name}` : branchCode
  }, [branchCode, branches])

  const handleExportExcel = () => {
    const headers = [
      "ลำดับ", "แผนก", "เลขที่ใบสำคัญ", "วันที่ใบสำคัญ", "ชื่อผู้จ่ายเงินได้",
      "ที่อยู่", "วันที่ออกหนังสือ", "เลขที่หนังสือรับรอง", "อัตรา (%)",
      "มูลค่าก่อนหักภาษี", "ภาษีหัก ณ ที่จ่าย",
    ]
    const rows = items.map((it) => [
      it.seq_no, it.dept_key, it.voucher_no, it.doc_date, it.payee_name,
      it.address, it.cert_date, it.cert_no, it.wht_rate, it.base_amount, it.wht_amount,
    ])
    exportReportToExcel({
      reportCode: "รายงานหนังสือรับรองหัก ณ ที่จ่าย",
      reportTitle: `รายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย (${rateLabel})`,
      params: {
        "บริษัท": `${companyCode} — ${companyName}`,
        "สาขา": branchLabel,
        "ช่วงวันที่": `${dateFrom} ถึง ${dateTo}`,
        "อัตราภาษี": rateLabel,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "รวมมูลค่าก่อนหักภาษี": formatCurrency(totalBase),
        "รวมภาษีหัก ณ ที่จ่าย": formatCurrency(totalWht),
      },
    })
  }

  const showAddress = reportType === "2"

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Header มาตรฐานกลาง (ภาษาไทยสะอาด ไม่มีปุ่มบนหัวหน้าจอ) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              รายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย ({rateLabel})
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length} รายการ · มูลค่าก่อนหักภาษีรวม {formatCurrency(totalBase)} บาท · ภาษีหัก ณ ที่จ่ายรวม{" "}
              <span className="font-bold text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)} บาท</span>
            </p>
          </div>
        </div>
      </div>

      {/* Criteria Bar — Inline 2 แถวครบทุกตัวกรองตามต้นฉบับ ARR43001 */}
      <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="ALL">ทุกสาขา</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">แผนก</label>
            <select
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium"
            >
              <option value="ALL">ทุกแผนก</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">อัตราภาษี</label>
            <select
              value={rateGroup}
              onChange={(e) => setRateGroup(e.target.value as "ALL" | "1" | "2")}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-blue-700 dark:text-blue-300"
            >
              <option value="ALL">ทั้งหมด (1–10%)</option>
              <option value="1">1 — อัตรา 1–2%</option>
              <option value="2">2 — อัตรา 3–10%</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">ช่วงวันที่</label>
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="h-7 text-xs w-28" />
              <span className="text-slate-400 text-[11px]">ถึง</span>
              <AS400DatePicker value={dateTo} onChange={setDateTo} className="h-7 text-xs w-28" />
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">รูปแบบรายงาน</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as "1" | "2")}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <option value="1">1 — แบบบรรทัดเดียว</option>
              <option value="2">2 — แบบหลายบรรทัด (แสดงที่อยู่)</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อผู้จ่ายเงิน, เลขหนังสือรับรอง, เลขใบสำคัญ..."
                className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ตารางข้อมูลหลัก */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 border-b border-border text-[11px] text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2 px-2 text-center font-semibold w-10">ลำดับ</th>
              <th className="py-2 px-2 text-center font-semibold w-16">แผนก</th>
              <th className="py-2 px-2 text-left font-semibold w-28">เลขที่ใบสำคัญ</th>
              <th className="py-2 px-2 text-center font-semibold w-22">วันที่ใบสำคัญ</th>
              <th className="py-2 px-2 text-left font-semibold">ชื่อผู้จ่ายเงินได้{showAddress ? " / ที่อยู่" : ""}</th>
              <th className="py-2 px-2 text-center font-semibold w-22">วันที่ออกหนังสือ</th>
              <th className="py-2 px-2 text-left font-semibold w-32">เลขที่หนังสือรับรอง</th>
              <th className="py-2 px-2 text-center font-semibold w-14">อัตรา</th>
              <th className="py-2 px-2 text-right font-semibold w-28">มูลค่าก่อนหักภาษี</th>
              <th className="py-2 px-2 text-right font-semibold w-24 text-amber-700 dark:text-amber-400">ภาษีหัก ณ ที่จ่าย</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                  กำลังประมวลผลรายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย...
                </td>
              </tr>
            ) : pagedItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400">
                  ไม่พบข้อมูลหนังสือรับรองการหักภาษี ณ ที่จ่ายตามเงื่อนไขที่ระบุ
                </td>
              </tr>
            ) : (
              pagedItems.map((it) => (
                <tr key={`${it.voucher_no}-${it.seq_no}`} className="hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors">
                  <td className="py-1.5 px-2 text-center text-slate-500">{it.seq_no}</td>
                  <td className="py-1.5 px-2 text-center font-mono text-[11px] text-slate-600">{it.dept_key}</td>
                  <td className="py-1.5 px-2 font-mono text-slate-700 dark:text-slate-300">{it.voucher_no}</td>
                  <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-400">{it.doc_date}</td>
                  <td className="py-1.5 px-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">{it.payee_name}</div>
                    {showAddress && it.address && (
                      <div className="text-[10.5px] text-slate-500 truncate max-w-md">{it.address}</div>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-400">{it.cert_date}</td>
                  <td className="py-1.5 px-2 font-mono font-semibold text-rose-700 dark:text-rose-400">{it.cert_no || "-"}</td>
                  <td className="py-1.5 px-2 text-center text-slate-600">{it.wht_rate}%</td>
                  <td className="py-1.5 px-2 text-right font-mono font-medium">{formatCurrency(it.base_amount)}</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold text-amber-700 dark:text-amber-400">{formatCurrency(it.wht_amount)}</td>
                </tr>
              ))
            )}
          </tbody>
          {!loading && items.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs">
              <tr>
                <td colSpan={8} className="py-2 px-3 text-right text-slate-700 dark:text-slate-200">
                  รวมทั้งสิ้น ({items.length} รายการ)
                </td>
                <td className="py-2 px-2 text-right font-mono text-slate-900 dark:text-white">{formatCurrency(totalBase)}</td>
                <td className="py-2 px-2 text-right font-mono text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Footer Action Bar */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
          <span>ทั้งหมด <b>{items.length}</b> รายการ (หน้าละ {PAGE_SIZE} แถว)</span>
          <span className="hidden sm:inline">มูลค่าก่อนหักภาษี: <b className="font-mono text-slate-900 dark:text-white">{formatCurrency(totalBase)}</b></span>
          <span className="hidden sm:inline">ภาษีหัก ณ ที่จ่าย: <b className="font-mono text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)}</b></span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">หน้า {page} / {totalPages}</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div className="shrink-0 bg-slate-50 dark:bg-slate-950 border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button size="sm" className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => setPrintOpen(true)} disabled={items.length === 0}>
            <Printer className="w-3.5 h-3.5" /> พิมพ์รายงาน (F8)
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={handleExportExcel} disabled={items.length === 0}>
            <Download className="w-3.5 h-3.5 text-emerald-600" /> ส่งออก Excel (.csv)
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={fetchReport} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F12)
          </Button>
        </div>
        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => router.push("/")}>
          <ArrowLeft className="w-3.5 h-3.5" /> ออก (F3)
        </Button>
      </div>

      <Arr430PrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        reportType={reportType}
        rateLabel={rateLabel}
        companyName={companyName}
        branchLabel={branchLabel}
        dateFrom={dateFrom}
        dateTo={dateTo}
        items={items}
        deptTotals={deptTotals}
        totalBase={totalBase}
        totalWht={totalWht}
      />
    </div>
  )
}
