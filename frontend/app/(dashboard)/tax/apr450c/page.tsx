"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LogOut,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react"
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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Apr450Item, Apr450PrintModal } from "./Apr450PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

function getFirstOfMonthDmy(): string {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `01/${m}/${y}`
}

function getTodayDmy(): string {
  const now = new Date()
  const d = String(now.getDate()).padStart(2, "0")
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

interface LookupOption {
  code: string
  name: string
}

export default function APR450CPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([])

  // ตัวกรองตามต้นฉบับ AS/400 APR450S (Inline Criteria Bar มาตรฐาน APM110)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [deptCode, setDeptCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getFirstOfMonthDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [whtType, setWhtType] = useState<"1" | "2" | "3" | "4">("2")
  const [reportType, setReportType] = useState<"1" | "2">("1")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<Apr450Item[]>([])
  const [whtLabel, setWhtLabel] = useState("ภ.ง.ด.53")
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
        wht_type: whtType,
        report_type: reportType,
      })
      if (dateFrom.trim()) qs.set("start_date", dateFrom.trim())
      if (dateTo.trim()) qs.set("end_date", dateTo.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/tax/apr450c?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setItems(Array.isArray(d.items) ? d.items : [])
        setWhtLabel(d.wht_label || "ภ.ง.ด.53")
        setTotalBase(Number(d.total_base || 0))
        setTotalWht(Number(d.total_wht || 0))
        setPage(1)
      }
    } catch (e) {
      console.error("Failed to fetch APR450C:", e)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, deptCode, dateFrom, dateTo, whtType, reportType, searchQuery])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchReport()
    }, 180)
    return () => clearTimeout(timer)
  }, [fetchReport])

  // Function Keys (F3, F8, F12)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
      } else if (e.key === "F8") {
        e.preventDefault()
        setPrintOpen(true)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchReport()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const branchLabel = useMemo(() => {
    if (branchCode === "ALL") return "ทุกสาขา"
    const found = branches.find((b) => b.code === branchCode)
    return found ? `${found.code} — ${found.name}` : branchCode
  }, [branchCode, branches])

  const handleExportExcel = () => {
    const isCheck = reportType === "1"
    const title = isCheck ? `รายงานตรวจสอบ ${whtLabel}` : `ใบแนบแบบฟอร์ม ${whtLabel}`
    const headers = isCheck
      ? ["ลำดับ", "ชื่อผู้มีเงินได้", "ที่อยู่", `เลขที่ ${whtLabel}`, "เลขประจำตัวผู้เสียภาษี", "เลขใบสำคัญ", "วันที่จ่ายภาษี", "ประเภทเงินได้", "เงินที่จ่าย", "ภาษี", "อ้างอิง"]
      : ["ลำดับ", "เลขประจำตัวผู้เสียภาษี", "ชื่อผู้มีเงินได้", "ที่อยู่", "วันเดือนปีที่จ่าย", "ประเภทเงินได้", "อัตรา (%)", "จำนวนเงินที่จ่าย", "ภาษีที่หัก", "เงื่อนไข"]
    const rows = items.map((it) =>
      isCheck
        ? [it.seq_no, it.payee_name, it.address, it.wht_cert_no, it.tax_id, it.voucher_no, it.pay_date, it.income_type_name, it.base_amount, it.wht_amount, it.engine_or_ref]
        : [it.seq_no, it.tax_id, it.payee_name, it.address, it.pay_date, it.income_type_name, it.wht_rate, it.base_amount, it.wht_amount, it.condition]
    )
    exportReportToExcel({
      reportCode: whtLabel,
      reportTitle: title,
      params: {
        "บริษัท": `${companyCode} — ${companies.find((c) => c.code === companyCode)?.name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}`,
        "สาขา": branchLabel,
        "ช่วงวันที่": `${dateFrom} ถึง ${dateTo}`,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "รวมเงินที่จ่าย": formatCurrency(totalBase),
        "รวมภาษีหัก ณ ที่จ่าย": formatCurrency(totalWht),
      },
    })
  }

  const isCheckReport = reportType === "1"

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
              รายงานภาษีเงินได้หัก ณ ที่จ่าย ({whtLabel})
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด {items.length} รายการ · เงินที่จ่ายรวม {formatCurrency(totalBase)} บาท · ภาษีหัก ณ ที่จ่ายรวม{" "}
              <span className="font-bold text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)} บาท</span>
            </p>
          </div>
        </div>
      </div>

      {/* Criteria Bar — Inline 2 แถวมาตรฐาน APM110 ครบทุกตัวกรองตามต้นฉบับ APR450 */}
      <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 space-y-2">
        {/* แถว 1: บริษัท | สาขา | แผนก | ประเภท ภ.ง.ด. */}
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
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภท ภ.ง.ด.</label>
            <select
              value={whtType}
              onChange={(e) => setWhtType(e.target.value as "1" | "2" | "3" | "4")}
              className="h-7 flex-1 min-w-0 rounded-md border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 px-2 text-xs font-bold text-blue-700 dark:text-blue-300"
            >
              <option value="1">1 — ภ.ง.ด.3 (บุคคลธรรมดา)</option>
              <option value="2">2 — ภ.ง.ด.53 (นิติบุคคล)</option>
              <option value="3">3 — ภ.ง.ด.1</option>
              <option value="4">4 — ภ.ง.ด.2</option>
            </select>
          </div>
        </div>

        {/* แถว 2: ช่วงวันที่ | รูปแบบรายงาน | ค้นหา */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ช่วงวันที่</label>
            <div className="w-[122px] shrink-0">
              <AS400DatePicker value={dateFrom} onChange={setDateFrom} placeholder="วว/ดด/ปป" />
            </div>
            <span className="text-slate-400 text-[11px] shrink-0">ถึง</span>
            <div className="w-[122px] shrink-0">
              <AS400DatePicker value={dateTo} onChange={setDateTo} placeholder="วว/ดด/ปป" />
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">รูปแบบรายงาน</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as "1" | "2")}
              className="h-7 flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              <option value="1">1 — รายงานตรวจสอบ</option>
              <option value="2">2 — ใบแนบแบบฟอร์ม ภ.ง.ด.</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อผู้มีเงินได้, เลขผู้เสียภาษี, เลขใบสำคัญ..."
                className="h-7 pl-8 text-xs bg-white dark:bg-slate-900"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ตารางผลลัพธ์ (Scroll ภายในเท่านั้น + บรรทัดสุดท้ายรวมยอด) */}
      <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-border shadow-xs">
            {isCheckReport ? (
              <TableRow className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 divide-x divide-slate-200 dark:divide-slate-700">
                <TableHead className="w-10 text-center px-1.5 py-2">ลำดับ</TableHead>
                <TableHead className="min-w-[220px] px-2 py-2">ชื่อผู้มีเงินได้ / ที่อยู่</TableHead>
                <TableHead className="w-24 text-center px-1.5 py-2">เลขที่ {whtLabel}</TableHead>
                <TableHead className="w-32 text-center px-1.5 py-2">เลขประจำตัวผู้เสียภาษี</TableHead>
                <TableHead className="w-28 text-center px-1.5 py-2">เลขใบสำคัญ</TableHead>
                <TableHead className="w-20 text-center px-1.5 py-2">วันที่จ่ายภาษี</TableHead>
                <TableHead className="w-32 px-2 py-2">ประเภทเงินได้</TableHead>
                <TableHead className="w-28 text-right px-2 py-2">เงินที่จ่าย</TableHead>
                <TableHead className="w-24 text-right px-2 py-2 text-amber-700">ภาษี</TableHead>
                <TableHead className="w-28 text-center px-1.5 py-2">อ้างอิง</TableHead>
              </TableRow>
            ) : (
              <TableRow className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 divide-x divide-slate-200 dark:divide-slate-700">
                <TableHead className="w-10 text-center px-1.5 py-2">ลำดับ</TableHead>
                <TableHead className="w-32 text-center px-1.5 py-2">เลขประจำตัวผู้เสียภาษี</TableHead>
                <TableHead className="min-w-[180px] px-2 py-2">ชื่อผู้มีเงินได้</TableHead>
                <TableHead className="min-w-[200px] px-2 py-2">ที่อยู่</TableHead>
                <TableHead className="w-20 text-center px-1.5 py-2">วันเดือนปีที่จ่าย</TableHead>
                <TableHead className="w-32 px-2 py-2">ประเภทเงินได้</TableHead>
                <TableHead className="w-16 text-right px-1.5 py-2">อัตรา (%)</TableHead>
                <TableHead className="w-28 text-right px-2 py-2">จำนวนเงินที่จ่าย</TableHead>
                <TableHead className="w-24 text-right px-2 py-2 text-amber-700">ภาษีที่หัก</TableHead>
                <TableHead className="w-14 text-center px-1 py-2">เงื่อนไข</TableHead>
              </TableRow>
            )}
          </TableHeader>

          <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-14 text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-500" />
                  กำลังคำนวณรายงานภาษีเงินได้หัก ณ ที่จ่าย...
                </TableCell>
              </TableRow>
            ) : pagedItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-14 text-slate-400">
                  ไม่พบข้อมูลภาษีหัก ณ ที่จ่ายตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              <>
                {pagedItems.map((it) =>
                  isCheckReport ? (
                    <TableRow key={`${it.seq_no}-${it.voucher_no}`} className="hover:bg-blue-50/50 dark:hover:bg-slate-800/50 divide-x divide-slate-100 dark:divide-slate-800/60">
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.seq_no}</TableCell>
                      <TableCell className="py-1.5 px-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{it.payee_name}</div>
                        {it.address && <div className="text-[11px] text-slate-500 truncate max-w-[320px]">{it.address}</div>}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5 px-1.5">{it.wht_cert_no}</TableCell>
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.tax_id || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.voucher_no}</TableCell>
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.pay_date}</TableCell>
                      <TableCell className="py-1.5 px-2">{it.income_type_name}</TableCell>
                      <TableCell className="text-right font-mono py-1.5 px-2">{formatCurrency(it.base_amount)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-700 dark:text-amber-400 py-1.5 px-2">{formatCurrency(it.wht_amount)}</TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1.5 px-1.5">{it.engine_or_ref || "-"}</TableCell>
                    </TableRow>
                  ) : (
                    <TableRow key={`${it.seq_no}-${it.voucher_no}`} className="hover:bg-blue-50/50 dark:hover:bg-slate-800/50 divide-x divide-slate-100 dark:divide-slate-800/60">
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.seq_no}</TableCell>
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.tax_id || "-"}</TableCell>
                      <TableCell className="font-semibold text-slate-800 dark:text-slate-100 py-1.5 px-2">{it.payee_name}</TableCell>
                      <TableCell className="text-[11px] text-slate-600 dark:text-slate-400 py-1.5 px-2">{it.address || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1.5 px-1.5">{it.pay_date}</TableCell>
                      <TableCell className="py-1.5 px-2">{it.income_type_name}</TableCell>
                      <TableCell className="text-right font-mono py-1.5 px-1.5">{Number(it.wht_rate || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono py-1.5 px-2">{formatCurrency(it.base_amount)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-700 dark:text-amber-400 py-1.5 px-2">{formatCurrency(it.wht_amount)}</TableCell>
                      <TableCell className="text-center font-mono py-1.5 px-1">{it.condition || "1"}</TableCell>
                    </TableRow>
                  )
                )}

                {/* แถวรวมยอดสุทธิบรรทัดสุดท้าย */}
                <TableRow className="bg-slate-100/90 dark:bg-slate-800/80 font-bold border-t-2 border-slate-300 dark:border-slate-600">
                  <TableCell colSpan={7} className="text-right py-2 px-3 text-slate-800 dark:text-slate-100">
                    รวมยอดทั้งสิ้น ({items.length} รายการ)
                  </TableCell>
                  <TableCell className="text-right font-mono py-2 px-2 text-slate-900 dark:text-white">
                    {formatCurrency(totalBase)}
                  </TableCell>
                  <TableCell className="text-right font-mono py-2 px-2 text-amber-700 dark:text-amber-400">
                    {formatCurrency(totalWht)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pinned Sticky Footer (Pagination + Function Keys) */}
      <div className="shrink-0 border-t border-border bg-muted/5">
        <div className="px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-4 font-mono">
            <span className="font-sans">ทั้งหมด <strong>{items.length}</strong> รายการ (หน้าละ {PAGE_SIZE} แถว)</span>
            <span>เงินที่จ่ายรวม: <strong className="text-slate-900 dark:text-white">{formatCurrency(totalBase)}</strong></span>
            <span>ภาษีหัก ณ ที่จ่ายรวม: <strong className="text-amber-700 dark:text-amber-400">{formatCurrency(totalWht)}</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>หน้า {page} / {totalPages}</span>
            <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-6 w-6 p-0">
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-6 w-6 p-0">
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Button type="button" size="sm" onClick={() => setPrintOpen(true)} disabled={items.length === 0} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
              <Printer className="w-3.5 h-3.5" /> พิมพ์รายงาน (F8)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={items.length === 0} className="h-7 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 gap-1.5">
              <Download className="w-3.5 h-3.5" /> ส่งออก Excel (.xlsx)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={fetchReport} className="h-7 text-xs gap-1.5">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F12)
            </Button>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => router.push("/tax")} className="h-7 text-xs gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> ออก (F3)
          </Button>
        </div>
      </div>

      <Apr450PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        whtLabel={whtLabel}
        reportType={reportType}
        dateFrom={dateFrom}
        dateTo={dateTo}
        branchLabel={branchLabel}
        items={items}
        totalBase={totalBase}
        totalWht={totalWht}
      />
    </div>
  )
}
