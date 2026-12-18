"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  RefreshCw,
  LogOut,
  Printer,
  FileSpreadsheet,
  Search,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { OrgLookupModal, OrgLookupItem } from "../components/OrgLookupModal"

interface TrialBalanceRow {
  company_code: string
  company_name: string
  account_code: string
  account_name_th: string
  account_name_en: string
  prefix_code: string
  prefix_formatted: string
  org_name_th: string
  org_name_en: string
  cur_dr: number
  cur_cr: number
  cur_budget: number
  cur_var_pct: number
  ytd_dr: number
  ytd_cr: number
  ytd_budget: number
  ytd_var_pct: number
}

interface TrialBalanceTotals {
  cur_dr: number
  cur_cr: number
  cur_budget: number
  ytd_dr: number
  ytd_cr: number
  ytd_budget: number
}

interface CompanyItem {
  code: string
  name: string
}

const PAGE_SIZE = 10

export default function FNR220CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [companyCode, setCompanyCode] = useState("")
  const [prefixCode, setPrefixCode] = useState("")
  const [year, setYear] = useState("26")
  const [period, setPeriod] = useState(1)
  const [lang, setLang] = useState("3")
  const [option, setOption] = useState("1")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<TrialBalanceRow[]>([])
  const [totals, setTotals] = useState<TrialBalanceTotals>({
    cur_dr: 0,
    cur_cr: 0,
    cur_budget: 0,
    ytd_dr: 0,
    ytd_cr: 0,
    ytd_budget: 0,
  })
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({ start: "", end: "" })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [orgLookupOpen, setOrgLookupOpen] = useState(false)

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const res = await fetch("/api/v1/finance/companies")
        if (res.ok) {
          const list = await res.json()
          if (Array.isArray(list)) setCompanies(list)
        }
      } catch {
        // ignore
      }
    }
    loadCompanies()
  }, [])

  const fetchReport = useCallback(async () => {
    const yrNum = parseInt(year, 10)
    if (isNaN(yrNum)) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        year: String(yrNum),
        period: String(period),
        lang,
        option,
      })
      if (companyCode) params.set("company_code", companyCode)
      if (prefixCode.trim()) params.set("prefix_code", prefixCode.trim().replace(/-/g, ""))

      const res = await fetch(`/api/v1/finance/working-paper/trial-balance-report?${params.toString()}`)
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถโหลดรายงานงบทดลองได้")
      }
      const json = await res.json()
      setItems(json.items || [])
      setTotals(
        json.totals || {
          cur_dr: 0,
          cur_cr: 0,
          cur_budget: 0,
          ytd_dr: 0,
          ytd_cr: 0,
          ytd_budget: 0,
        }
      )
      setDateRange({ start: json.start_date || "", end: json.end_date || "" })
      setPage(1)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดรายงานงบทดลอง")
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, prefixCode, year, period, lang, option])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items
    const q = search.toLowerCase().trim()
    return items.filter(
      (r) =>
        (r.account_code || "").toLowerCase().includes(q) ||
        (r.account_name_th || "").toLowerCase().includes(q) ||
        (r.account_name_en || "").toLowerCase().includes(q) ||
        (r.prefix_formatted || "").toLowerCase().includes(q) ||
        (r.org_name_th || "").toLowerCase().includes(q)
    )
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredItems, safePage]
  )

  const formatAccountName = (r: TrialBalanceRow) => {
    if (lang === "1") return r.account_name_th || r.account_name_en || "-"
    if (lang === "2") return r.account_name_en || r.account_name_th || "-"
    if (r.account_name_th && r.account_name_en) return `${r.account_name_th} / ${r.account_name_en}`
    return r.account_name_th || r.account_name_en || "-"
  }

  const handlePrint = useCallback(() => {
    printElement("fnr220-printable-area", "รายงานงบทดลองภายหลังปรับปรุง")
  }, [])

  const handleExportExcel = useCallback(() => {
    if (filteredItems.length === 0) return
    exportReportToExcel({
      reportCode: "รายงานงบทดลองภายหลังปรับปรุง",
      reportTitle: "รายงานงบทดลองภายหลังปรับปรุงเทียบงบประมาณ",
      params: {
        "บริษัท": companyCode || "ทั้งหมด",
        "หน่วยงาน": prefixCode || "ทั้งหมด",
        "ปีบัญชี": year,
        "งวดที่": String(period),
        "รูปแบบ": option === "1" ? "รายละเอียด" : "สรุป",
      },
      headers: [
        "บริษัท",
        "รหัสบัญชี",
        "ชื่อบัญชี",
        "หน่วยงาน",
        "งวดนี้ เดบิต",
        "งวดนี้ เครดิต",
        "งบประมาณงวดนี้",
        "% ผลต่างงวดนี้",
        "สะสม เดบิต",
        "สะสม เครดิต",
        "งบประมาณสะสม",
        "% ผลต่างสะสม",
      ],
      rows: filteredItems.map((r) => [
        r.company_code,
        r.account_code,
        formatAccountName(r),
        r.prefix_formatted,
        r.cur_dr,
        r.cur_cr,
        r.cur_budget,
        r.cur_var_pct,
        r.ytd_dr,
        r.ytd_cr,
        r.ytd_budget,
        r.ytd_var_pct,
      ]),
    })
  }, [filteredItems, companyCode, prefixCode, year, period, option, lang])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (orgLookupOpen) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrint()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, orgLookupOpen, fetchReport, handlePrint])

  const handleSelectOrg = (org: OrgLookupItem) => {
    setPrefixCode((org.prefix_code || "").slice(0, 6))
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              รายงานงบทดลองภายหลังปรับปรุง
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              งบทดลองประจำงวดและยอดสะสมเปรียบเทียบงบประมาณ
              {dateRange.start && dateRange.end ? ` • ระหว่างวันที่ ${dateRange.start} ถึง ${dateRange.end}` : ""}
            </p>
          </div>
          <div className="hidden lg:flex items-center gap-3 text-[11px] font-mono bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded border border-slate-200 dark:border-slate-700">
            <span>งวดนี้ เดบิต: <strong className="text-blue-700">{formatCurrency(totals.cur_dr)}</strong></span>
            <span>เครดิต: <strong className="text-purple-700">{formatCurrency(totals.cur_cr)}</strong></span>
            <span>สะสม เดบิต: <strong className="text-blue-700">{formatCurrency(totals.ytd_dr)}</strong></span>
            <span>เครดิต: <strong className="text-purple-700">{formatCurrency(totals.ytd_cr)}</strong></span>
          </div>
        </div>
      </div>

      {/* Inline Horizontal Filter Bar (2 Balanced Rows, h-7) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-medium"
            >
              <option value="">ทั้งหมด (ทุกบริษัท)</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">รหัสหน่วยงาน</label>
            <Input
              value={prefixCode}
              onChange={(e) => setPrefixCode(e.target.value)}
              placeholder="ทั้งหมด"
              className="h-7 flex-1 min-w-0 text-xs font-mono"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => setOrgLookupOpen(true)}
              className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
            </Button>
            {prefixCode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrefixCode("")}
                className="h-7 px-1.5 text-xs shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ปีบัญชี</label>
            <Input
              value={year}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 2))}
              maxLength={2}
              className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">งวดบัญชี</label>
            <select
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-mono font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {String(m).padStart(2, "0")} — งวดที่ {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center pt-1.5 border-t border-slate-100">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ภาษาพิมพ์</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
            >
              <option value="1">1 — ภาษาไทย</option>
              <option value="2">2 — ภาษาอังกฤษ</option>
              <option value="3">3 — ทั้งภาษาไทยและอังกฤษ</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">รูปแบบรายงาน</label>
            <select
              value={option}
              onChange={(e) => setOption(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
            >
              <option value="1">1 — แสดงรายละเอียด (แยกหน่วยงาน)</option>
              <option value="2">2 — แสดงแบบสรุป (รวมตามรหัสบัญชี)</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="รหัสบัญชี หรือชื่อบัญชี..."
                className="h-7 pl-8 text-xs bg-white"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Table & Pagination */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-auto shadow-sm">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-7 border-b border-slate-200 dark:border-slate-700">
                <TableHead rowSpan={2} className="w-12 text-center text-[11px] font-bold text-slate-700 border-r border-slate-200 py-1">บริษัท</TableHead>
                <TableHead rowSpan={2} className="w-24 text-[11px] font-bold text-slate-700 border-r border-slate-200 py-1">รหัสบัญชี</TableHead>
                <TableHead rowSpan={2} className="text-[11px] font-bold text-slate-700 border-r border-slate-200 py-1">ชื่อบัญชี</TableHead>
                <TableHead rowSpan={2} className="w-28 text-[11px] font-bold text-slate-700 border-r border-slate-200 py-1">หน่วยงาน</TableHead>
                <TableHead colSpan={4} className="text-center text-[11px] font-bold text-blue-800 bg-blue-50/70 border-r border-b border-slate-200 py-1">
                  ประจำงวดปัจจุบัน
                </TableHead>
                <TableHead colSpan={4} className="text-center text-[11px] font-bold text-emerald-800 bg-emerald-50/70 border-b border-slate-200 py-1">
                  ยอดสะสมตั้งแต่ต้นปี
                </TableHead>
              </TableRow>
              <TableRow className="h-7 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-24 text-right text-[10px] font-bold text-blue-700 py-1">เดบิต</TableHead>
                <TableHead className="w-24 text-right text-[10px] font-bold text-purple-700 py-1">เครดิต</TableHead>
                <TableHead className="w-24 text-right text-[10px] font-bold text-slate-600 py-1">งบประมาณ</TableHead>
                <TableHead className="w-20 text-right text-[10px] font-bold text-slate-600 border-r border-slate-200 py-1 whitespace-nowrap">% ผลต่าง</TableHead>
                <TableHead className="w-24 text-right text-[10px] font-bold text-blue-700 py-1">เดบิต</TableHead>
                <TableHead className="w-24 text-right text-[10px] font-bold text-purple-700 py-1">เครดิต</TableHead>
                <TableHead className="w-24 text-right text-[10px] font-bold text-slate-600 py-1">งบประมาณ</TableHead>
                <TableHead className="w-20 text-right text-[10px] font-bold text-slate-600 py-1 whitespace-nowrap">% ผลต่าง</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังประมวลผลรายงานงบทดลอง...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลงบทดลองตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((r, idx) => (
                  <TableRow
                    key={`${r.company_code}-${r.account_code}-${r.prefix_code}-${idx}`}
                    className="h-8 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs"
                  >
                    <TableCell className="text-center font-mono font-bold text-slate-700 py-1">{r.company_code}</TableCell>
                    <TableCell className="font-mono font-bold text-red-700 py-1 whitespace-nowrap">{r.account_code}</TableCell>
                    <TableCell className="py-1 text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                      {formatAccountName(r)}
                    </TableCell>
                    <TableCell className="py-1 text-slate-600 whitespace-nowrap">
                      <span className="font-mono text-[11px]">{r.prefix_formatted}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-blue-700 py-1">{r.cur_dr ? formatCurrency(r.cur_dr) : "-"}</TableCell>
                    <TableCell className="text-right font-mono text-purple-700 py-1">{r.cur_cr ? formatCurrency(r.cur_cr) : "-"}</TableCell>
                    <TableCell className="text-right font-mono text-slate-600 py-1">{r.cur_budget ? formatCurrency(r.cur_budget) : "-"}</TableCell>
                    <TableCell className="text-right font-mono text-slate-600 border-r border-slate-100 py-1">{r.cur_var_pct.toFixed(2)}%</TableCell>
                    <TableCell className="text-right font-mono text-blue-700 py-1">{r.ytd_dr ? formatCurrency(r.ytd_dr) : "-"}</TableCell>
                    <TableCell className="text-right font-mono text-purple-700 py-1">{r.ytd_cr ? formatCurrency(r.ytd_cr) : "-"}</TableCell>
                    <TableCell className="text-right font-mono text-slate-600 py-1">{r.ytd_budget ? formatCurrency(r.ytd_budget) : "-"}</TableCell>
                    <TableCell className="text-right font-mono text-slate-600 py-1">{r.ytd_var_pct.toFixed(2)}%</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <span>
            แสดง {filteredItems.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} ถึง{" "}
            {Math.min(safePage * PAGE_SIZE, filteredItems.length)} จากทั้งหมด {filteredItems.length.toLocaleString()} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> ก่อนหน้า
            </Button>
            <span className="font-mono text-[11px] px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Hidden Printable Area */}
      <div id="fnr220-printable-area" className="hidden">
        <div style={{ marginBottom: "8px" }}>
          <h2 style={{ fontSize: "14px", fontWeight: "bold", margin: 0 }}>
            รายงานงบทดลองภายหลังปรับปรุง — ปี {year} งวดที่ {period}
          </h2>
          <p style={{ fontSize: "10px", margin: "2px 0" }}>
            บริษัท: {companyCode || "ทั้งหมด"} | หน่วยงาน: {prefixCode || "ทั้งหมด"}
            {dateRange.start && dateRange.end ? ` | วันที่ ${dateRange.start} - ${dateRange.end}` : ""}
          </p>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px" }}>
          <thead>
            <tr style={{ backgroundColor: "#f1f5f9", borderBottom: "1px solid #94a3b8" }}>
              <th style={{ padding: "3px", border: "1px solid #cbd5e1" }}>บริษัท</th>
              <th style={{ padding: "3px", border: "1px solid #cbd5e1" }}>รหัสบัญชี</th>
              <th style={{ padding: "3px", border: "1px solid #cbd5e1" }}>ชื่อบัญชี</th>
              <th style={{ padding: "3px", border: "1px solid #cbd5e1" }}>หน่วยงาน</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>งวดนี้ Dr</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>งวดนี้ Cr</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>งบฯ งวดนี้</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>% ต่าง</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>สะสม Dr</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>สะสม Cr</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>งบฯ สะสม</th>
              <th style={{ padding: "3px", textAlign: "right", border: "1px solid #cbd5e1" }}>% ต่าง</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((r, i) => (
              <tr key={i}>
                <td style={{ padding: "2px 3px", textAlign: "center", border: "1px solid #e2e8f0" }}>{r.company_code}</td>
                <td style={{ padding: "2px 3px", border: "1px solid #e2e8f0" }}>{r.account_code}</td>
                <td style={{ padding: "2px 3px", border: "1px solid #e2e8f0" }}>{formatAccountName(r)}</td>
                <td style={{ padding: "2px 3px", border: "1px solid #e2e8f0" }}>{r.prefix_formatted}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.cur_dr)}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.cur_cr)}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.cur_budget)}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{r.cur_var_pct.toFixed(2)}%</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.ytd_dr)}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.ytd_cr)}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.ytd_budget)}</td>
                <td style={{ padding: "2px 3px", textAlign: "right", border: "1px solid #e2e8f0" }}>{r.ytd_var_pct.toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            disabled={loading || filteredItems.length === 0}
            className="h-7 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={loading || filteredItems.length === 0}
            className="h-7 px-3 text-xs font-semibold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchReport}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>

      <OrgLookupModal
        open={orgLookupOpen}
        onOpenChange={setOrgLookupOpen}
        onSelect={handleSelectOrg}
        companyCode={companyCode}
      />
    </div>
  )
}
