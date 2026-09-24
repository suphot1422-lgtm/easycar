"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight,
  FileText, Printer, FileSpreadsheet
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel, exportReportToPDF } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface ChequeItem {
  status: string
  company_code: string
  branch_code: string
  bank_code: string
  cheque_no: string
  cheque_date: number
  cheque_date_formatted: string
  vendor_code: string
  vendor_name: string
  doc_code: string
  doc_no: string
  doc_date: number
  doc_date_formatted: string
  due_date: number
  due_date_formatted: string
  cheque_amount: number
  balance_amount: number
}

interface LookupOption {
  code: string
  name: string
}

export default function APR320CPage() {
  const router = useRouter()

  // ── States ──
  const [items, setItems] = useState<ChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── Filters ──
  const [filterCompany, setFilterCompany] = useState("ALL")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("01/01/26")
  const [filterDateTo, setFilterDateTo] = useState("31/12/26")
  const [filterBank, setFilterBank] = useState("ALL")
  const [filterSearch, setFilterSearch] = useState("")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])

  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const [cRes, bRes] = await Promise.all([
          fetch(`${API_BASE}/api/v1/ap/lookups/companies`),
          fetch(`${API_BASE}/api/v1/ap/lookups/branches`),
        ])
        if (cRes.ok) setCompanies(await cRes.json())
        if (bRes.ok) setBranches(await bRes.json())
      } catch (err) {
        console.error("Failed to load lookups", err)
      }
    }
    fetchLookups()
  }, [])

  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterCompany && filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterBank && filterBank !== "ALL") params.append("bank_code", filterBank)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/v1/ap/reports/apr320c?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to fetch APR320C data", err)
    } finally {
      setLoading(false)
    }
  }, [filterCompany, filterBranch, filterDateFrom, filterDateTo, filterBank, filterSearch])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APR320C",
      reportTitle: "รายงานเช็คลงวันที่ล่วงหน้าคงค้าง (Outstanding Post-dated Cheques)",
      params: {
        "บริษัท": filterCompany === "ALL" ? "ทุกบริษัท" : filterCompany,
        "สาขา": filterBranch === "ALL" ? "ทุกสาขา" : filterBranch,
        "จากวันที่": filterDateFrom,
        "ถึงวันที่": filterDateTo,
      },
      headers: ["ลำดับ", "ธนาคาร", "เลขที่เช็ค", "วันที่เช็คถึงกำหนด", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "เลขที่ใบกำกับ", "วันที่ใบกำกับ", "จำนวนเงินเช็ค"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.bank_code,
        it.cheque_no,
        it.cheque_date_formatted,
        it.vendor_code,
        it.vendor_name,
        it.doc_no,
        it.doc_date_formatted,
        it.cheque_amount
      ]),
      summary: {
        "จำนวนเช็คทั้งหมด": `${items.length} ฉบับ`,
        "ยอดเงินเช็ครวมทั้งหมด": totalAmount
      }
    })
  }

  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "APR320C",
      reportTitle: "รายงานเช็คลงวันที่ล่วงหน้าคงค้าง (Outstanding Post-dated Cheques)",
      params: {
        "บริษัท": filterCompany === "ALL" ? "ทุกบริษัท" : filterCompany,
        "สาขา": filterBranch === "ALL" ? "ทุกสาขา" : filterBranch,
      },
      headers: ["ลำดับ", "ธนาคาร", "เลขที่เช็ค", "วันที่เช็ค", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้", "เลขที่ใบกำกับ", "ยอดเงิน"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.bank_code,
        it.cheque_no,
        it.cheque_date_formatted,
        it.vendor_code,
        it.vendor_name,
        it.doc_no,
        it.cheque_amount
      ]),
      summary: {
        "จำนวนเช็ค": `${items.length} ฉบับ`,
        "ยอดเงินรวม": totalAmount
      }
    })
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") { e.preventDefault(); router.push("/ap"); }
      if (e.key === "F12" || e.key === "F5") { e.preventDefault(); fetchReport(); }
      if (e.key === "F1") { e.preventDefault(); handleExportPDF(); }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchReport, handleExportPDF])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-200">
      <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full pb-16">

        {/* Header Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/ap")}
              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับเมนูหลัก</span>
            </Button>
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-600" />
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                รายงานเช็คลงวันที่ล่วงหน้าคงค้าง
              </h1>
              <span className="text-xs text-slate-500 font-mono">[APR320C]</span>
              <Badge variant="outline" className="text-[10px] font-mono border-indigo-200 text-indigo-700 bg-indigo-50">
                PRTF
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchReport}
              variant="outline"
              disabled={loading}
              className="text-xs h-8 px-3 flex items-center gap-1.5 border-slate-300"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* Inline Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 items-end text-xs">
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">บริษัท:</label>
              <select
                value={filterCompany}
                onChange={(e) => { setFilterCompany(e.target.value); setPage(1); }}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกบริษัท --</option>
                {companies.map(c => <option key={c.code} value={c.code}>{c.code} {c.name}</option>)}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">สาขา:</label>
              <select
                value={filterBranch}
                onChange={(e) => { setFilterBranch(e.target.value); setPage(1); }}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกสาขา --</option>
                {branches.map(b => <option key={b.code} value={b.code}>{b.code} {b.name}</option>)}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">จากวันที่:</label>
              <AS400DatePicker value={filterDateFrom} onChange={(val) => { setFilterDateFrom(val); setPage(1); }} className="h-8 text-xs" />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ถึงวันที่:</label>
              <AS400DatePicker value={filterDateTo} onChange={(val) => { setFilterDateTo(val); setPage(1); }} className="h-8 text-xs" />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ค้นหาเช็ค/เจ้าหนี้:</label>
              <div className="relative">
                <Input
                  value={filterSearch}
                  onChange={(e) => { setFilterSearch(e.target.value); setPage(1); }}
                  placeholder="เลขที่เช็ค / ชื่อ..."
                  className="h-8 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              </div>
            </div>

            <div>
              <Button type="button" size="sm" onClick={fetchReport} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 font-medium">
                ค้นหา (F5)
              </Button>
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="py-1 px-2.5 w-12 text-center">ลำดับ</TableHead>
                  <TableHead className="py-1 px-2.5 w-20 text-center">ธนาคาร</TableHead>
                  <TableHead className="py-1 px-2.5 w-28 text-center">เลขที่เช็ค</TableHead>
                  <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เช็ค</TableHead>
                  <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="py-1 px-2.5 min-w-[200px]">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-center">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="py-1 px-2.5 w-24 text-center">วันที่ใบกำกับ</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">จำนวนเงินเช็ค</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                      กำลังโหลดข้อมูลเช็คคงค้าง...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                      ไม่พบข้อมูลเช็คคงค้างตามเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((it, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow key={idx} className="h-8 hover:bg-slate-50 divide-x divide-slate-100">
                        <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">{rowIdx}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono">{it.bank_code || "-"}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono font-bold text-blue-700">{it.cheque_no}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono text-rose-600 font-medium">{it.cheque_date_formatted || "-"}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono">{it.vendor_code}</TableCell>
                        <TableCell className="py-1 px-2.5 truncate max-w-[220px] font-medium">{it.vendor_name}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono">{it.doc_no}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono">{it.doc_date_formatted || "-"}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono font-bold text-slate-900">{formatCurrency(it.cheque_amount)}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-600">
              แสดง {items.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด <span className="font-bold">{items.length}</span> ฉบับ
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} className="h-7 text-xs">
                <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
              </Button>
              <span className="px-2 font-medium font-mono text-slate-700">หน้า {page} / {totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} className="h-7 text-xs">
                ถัดไป <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Locked Sticky Footer (Rule 10) */}
        <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="text-slate-600">
              ยอดเงินเช็ครวมทั้งหมด: <span className="font-mono font-bold text-rose-700 text-sm">{formatCurrency(totalAmount)}</span> บาท ({items.length} ฉบับ)
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-500 text-[11px] font-mono hidden md:inline">[F1] พิมพ์ PDF | [F5] แสดงรายงาน | [F12] รีเฟรช</span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handleExportPDF} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3 flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" /> <span>พิมพ์ PDF (F1)</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} className="border-slate-300 text-xs h-8 px-3 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> <span>ส่งออก Excel</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => router.push("/ap")} className="border-slate-300 text-xs h-8 px-4">
              ออก (F3)
            </Button>
          </div>
        </div>

      </div>
    </div>
  )
}
