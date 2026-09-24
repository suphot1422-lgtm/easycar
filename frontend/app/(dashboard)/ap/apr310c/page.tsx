"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight,
  FileText, Printer, FileSpreadsheet,
  Calendar, Building2, Filter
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

interface APItem {
  status: string
  company_code: string
  branch_code: string
  vendor_code: string
  vendor_name: string
  doc_code: string
  doc_no: string
  doc_date: number
  due_date: number
  doc_date_formatted: string
  due_date_formatted: string
  doc_amount: number
  balance_amount: number
  paid_amount: number
  vendor_type?: string
  dept_code?: string
}

interface LookupOption {
  code: string
  name: string
}

export default function APR310CPage() {
  const router = useRouter()

  // ── States ──
  const [items, setItems] = useState<APItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [totalPaid, setTotalPaid] = useState(0)
  const [totalBalance, setTotalBalance] = useState(0)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── Filter Controls (AS/400 APR310S Standard) ──
  const [filterCompany, setFilterCompany] = useState("ALL")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("01/01/26")
  const [filterDateTo, setFilterDateTo] = useState("31/12/26")
  const [filterVendorType, setFilterVendorType] = useState("ALL")
  const [filterBalanceOnly, setFilterBalanceOnly] = useState(true)
  const [filterSortBy, setFilterSortBy] = useState("1") // 1: Due Date, 2: Doc Date, 3: Vendor Code, 4: Doc No
  const [filterSearch, setFilterSearch] = useState("")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [vendorTypes, setVendorTypes] = useState<LookupOption[]>([])

  // ── Load Lookups ──
  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const [cRes, bRes, vRes] = await Promise.all([
          fetch(`${API_BASE}/api/v1/ap/lookups/companies`),
          fetch(`${API_BASE}/api/v1/ap/lookups/branches`),
          fetch(`${API_BASE}/api/v1/ap/lookups/vendor-types`),
        ])
        if (cRes.ok) setCompanies(await cRes.json())
        if (bRes.ok) setBranches(await bRes.json())
        if (vRes.ok) setVendorTypes(await vRes.json())
      } catch (err) {
        console.error("Failed to load AP lookups", err)
      }
    }
    fetchLookups()
  }, [])

  // ── Fetch Report Data (From iszdta.BIKYM1) ──
  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterCompany && filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterVendorType && filterVendorType !== "ALL") params.append("vendor_type", filterVendorType)
      params.append("balance_only", filterBalanceOnly ? "true" : "false")
      params.append("sort_by", filterSortBy)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/v1/ap/reports/apr310c?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
        setTotalPaid(data.total_paid || 0)
        setTotalBalance(data.total_balance || 0)
        setSelectedRowIndex(0)
      } else {
        console.error("API returned error", res.status)
      }
    } catch (err) {
      console.error("Failed to fetch APR310C data", err)
    } finally {
      setLoading(false)
    }
  }, [filterCompany, filterBranch, filterDateFrom, filterDateTo, filterVendorType, filterBalanceOnly, filterSortBy, filterSearch])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  // ── Pagination Calculation ──
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  // ── Filter Change Handlers (Reset page to 1 per Rule 7) ──
  const handleCompanyChange = (val: string) => { setFilterCompany(val); setPage(1); }
  const handleBranchChange = (val: string) => { setFilterBranch(val); setPage(1); }
  const handleDateFromChange = (val: string) => { setFilterDateFrom(val); setPage(1); }
  const handleDateToChange = (val: string) => { setFilterDateTo(val); setPage(1); }
  const handleVendorTypeChange = (val: string) => { setFilterVendorType(val); setPage(1); }
  const handleBalanceOnlyToggle = () => { setFilterBalanceOnly(p => !p); setPage(1); }
  const handleSortChange = (val: string) => { setFilterSortBy(val); setPage(1); }
  const handleSearchChange = (val: string) => { setFilterSearch(val); setPage(1); }

  // ── Export Handlers ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APR310C",
      reportTitle: "รายงานเจ้าหนี้คงค้าง (Listing A/P Outstanding Vendor)",
      params: {
        "บริษัท": filterCompany === "ALL" ? "ทุกบริษัท" : filterCompany,
        "สาขา": filterBranch === "ALL" ? "ทุกสาขา" : filterBranch,
        "จากวันที่": filterDateFrom,
        "ถึงวันที่": filterDateTo,
        "ประเภทเจ้าหนี้": filterVendorType === "ALL" ? "ทุกประเภท" : filterVendorType,
        "เฉพาะคงค้าง": filterBalanceOnly ? "ใช่" : "ไม่ใช่",
      },
      headers: ["ลำดับ", "สถานะ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "เลขที่ใบกำกับ", "วันที่ใบกำกับ", "วันครบกำหนด", "ยอดหนี้ตามใบกำกับ", "ชำระแล้ว", "ยอดหนี้คงค้าง"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.status === "A" ? "ปกติ" : "ยกเลิก",
        it.vendor_code,
        it.vendor_name,
        it.doc_no,
        it.doc_date_formatted,
        it.due_date_formatted,
        it.doc_amount,
        it.paid_amount,
        it.balance_amount
      ]),
      summary: {
        "จำนวนรายการทั้งหมด": `${items.length} รายการ`,
        "ยอดหนี้รวมทั้งหมด": totalAmount,
        "ยอดชำระแล้วรวม": totalPaid,
        "ยอดหนี้คงค้างรวมทั้งหมด": totalBalance
      }
    })
  }

  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "APR310C",
      reportTitle: "รายงานเจ้าหนี้คงค้าง (Listing A/P Outstanding Vendor)",
      params: {
        "บริษัท": filterCompany === "ALL" ? "ทุกบริษัท" : filterCompany,
        "สาขา": filterBranch === "ALL" ? "ทุกสาขา" : filterBranch,
        "จากวันที่": filterDateFrom,
        "ถึงวันที่": filterDateTo,
        "เฉพาะคงค้าง": filterBalanceOnly ? "ใช่" : "ไม่ใช่",
      },
      headers: ["ลำดับ", "สถานะ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "เลขที่ใบกำกับ", "วันที่ใบกำกับ", "วันครบกำหนด", "ยอดหนี้", "ชำระแล้ว", "ยอดคงค้าง"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.status === "A" ? "ปกติ" : "ยกเลิก",
        it.vendor_code,
        it.vendor_name,
        it.doc_no,
        it.doc_date_formatted,
        it.due_date_formatted,
        it.doc_amount,
        it.paid_amount,
        it.balance_amount
      ]),
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "ยอดหนี้รวม": totalAmount,
        "ยอดชำระแล้ว": totalPaid,
        "ยอดคงค้างรวม": totalBalance
      }
    })
  }

  // ── Keyboard Shortcuts (F1, F3, F5, F12) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/ap")
      }
      if (e.key === "F12" || e.key === "F5") {
        e.preventDefault()
        fetchReport()
      }
      if (e.key === "F1") {
        e.preventDefault()
        handleExportPDF()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchReport, handleExportPDF])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-200">
      <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full pb-16">

        {/* ========================================================================= */}
        {/* Section 1: Title Header Bar (APM120 Gold Standard)                         */}
        {/* ========================================================================= */}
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
                รายงานเจ้าหนี้คงค้าง
              </h1>
              <span className="text-xs text-slate-500 font-mono">[APR310C]</span>
              <Badge variant="outline" className="text-[10px] font-mono border-indigo-200 text-indigo-700 bg-indigo-50">
                PRTF
              </Badge>
              <span className="text-xs text-slate-400 font-normal ml-2 hidden sm:inline">
                (Listing A/P Outstanding Vendor)
              </span>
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

        {/* ========================================================================= */}
        {/* Section 2: Compact Inline Filter Bar (AS/400 APR310S Standard)            */}
        {/* ========================================================================= */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-3 items-end text-xs">
            
            {/* บริษัท */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">บริษัท:</label>
              <select
                value={filterCompany}
                onChange={(e) => handleCompanyChange(e.target.value)}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกบริษัท --</option>
                {companies.map(c => (
                  <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                ))}
              </select>
            </div>

            {/* สาขา */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">สาขา:</label>
              <select
                value={filterBranch}
                onChange={(e) => handleBranchChange(e.target.value)}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกสาขา --</option>
                {branches.map(b => (
                  <option key={b.code} value={b.code}>{b.code} {b.name}</option>
                ))}
              </select>
            </div>

            {/* จากวันที่ (DD/MM/YY) */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">จากวันที่:</label>
              <AS400DatePicker
                value={filterDateFrom}
                onChange={handleDateFromChange}
                className="h-8 text-xs"
              />
            </div>

            {/* ถึงวันที่ (DD/MM/YY) */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ถึงวันที่:</label>
              <AS400DatePicker
                value={filterDateTo}
                onChange={handleDateToChange}
                className="h-8 text-xs"
              />
            </div>

            {/* ประเภทเจ้าหนี้ */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ประเภทเจ้าหนี้:</label>
              <select
                value={filterVendorType}
                onChange={(e) => handleVendorTypeChange(e.target.value)}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกประเภท --</option>
                {vendorTypes.map(v => (
                  <option key={v.code} value={v.code}>{v.code} {v.name}</option>
                ))}
              </select>
            </div>

            {/* เรียงลำดับ */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">เรียงตาม:</label>
              <select
                value={filterSortBy}
                onChange={(e) => handleSortChange(e.target.value)}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="1">ตามวันครบกำหนด</option>
                <option value="2">ตามวันที่ใบกำกับ</option>
                <option value="3">ตามรหัสเจ้าหนี้</option>
                <option value="4">ตามเลขที่ใบกำกับ</option>
              </select>
            </div>

            {/* ค้นหาเลขที่ / ชื่อเจ้าหนี้ */}
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ค้นหาข้อมูล:</label>
              <div className="relative">
                <Input
                  value={filterSearch}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="เลขที่ / รหัส / ชื่อ..."
                  className="h-8 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
                  maxLength={50}
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              </div>
            </div>

            {/* ปุ่มแสดงรายงาน (F5) & สลับเฉพาะคงค้าง */}
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                onClick={handleBalanceOnlyToggle}
                variant={filterBalanceOnly ? "default" : "outline"}
                className={cn(
                  "h-8 text-xs flex-1 border-slate-300 font-medium",
                  filterBalanceOnly ? "bg-amber-600 hover:bg-amber-700 text-white" : "text-slate-600"
                )}
                title="คลิกเพื่อสลับแสดงเฉพาะที่มีหนี้คงค้าง หรือ ทั้งหมด"
              >
                {filterBalanceOnly ? "เฉพาะคงค้าง" : "ทั้งหมด"}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={fetchReport}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3 font-medium shadow-sm"
              >
                ค้นหา (F5)
              </Button>
            </div>

          </div>
        </div>

        {/* ========================================================================= */}
        {/* Section 3: Data Table (10 Rows per Page per Rule 12)                       */}
        {/* ========================================================================= */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="py-1 px-2.5 w-12 text-center">ลำดับ</TableHead>
                  <TableHead className="py-1 px-2 w-20 text-center">สถานะ</TableHead>
                  <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="py-1 px-2.5 min-w-[200px]">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="py-1 px-2.5 w-36 text-center">เลขที่ใบกำกับภาษี</TableHead>
                  <TableHead className="py-1 px-2 w-24 text-center">วันที่ใบกำกับ</TableHead>
                  <TableHead className="py-1 px-2 w-24 text-center">วันครบกำหนด</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">ยอดหนี้ตามใบกำกับ</TableHead>
                  <TableHead className="py-1 px-2.5 w-28 text-right">ชำระแล้ว</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">ยอดหนี้คงค้าง</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-10 text-slate-500">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-600" />
                      กำลังโหลดข้อมูลรายงานเจ้าหนี้คงค้างจาก iszdta.BIKYM1...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-10 text-slate-500">
                      ไม่พบข้อมูลเจ้าหนี้คงค้างตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((it, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isSelected = selectedRowIndex === rowIdx
                    const isOverdue = it.due_date > 0 && it.due_date < 260110 && it.balance_amount > 0

                    return (
                      <TableRow
                        key={`${it.vendor_code}-${it.doc_no}-${idx}`}
                        onClick={() => setSelectedRowIndex(rowIdx)}
                        className={cn(
                          "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 h-8",
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/50"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        )}
                      >
                        <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">
                          {rowIdx}
                        </TableCell>

                        {/* สถานะ */}
                        <TableCell className="py-1 px-2 text-center">
                          {it.balance_amount === 0 ? (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300">
                              ชำระครบ
                            </Badge>
                          ) : isOverdue ? (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0.5 bg-rose-100 text-rose-800 border-rose-300">
                              เกินกำหนด
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-amber-50 text-amber-700 border-amber-300">
                              คงค้าง
                            </Badge>
                          )}
                        </TableCell>

                        {/* รหัสเจ้าหนี้ */}
                        <TableCell className="py-1 px-2.5 text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {it.vendor_code}
                        </TableCell>

                        {/* ชื่อเจ้าหนี้ */}
                        <TableCell className="py-1 px-2.5 truncate max-w-[220px] font-medium" title={it.vendor_name}>
                          {it.vendor_name}
                        </TableCell>

                        {/* เลขที่ใบกำกับภาษี */}
                        <TableCell className="py-1 px-2.5 text-center font-mono text-slate-800 dark:text-slate-200">
                          {it.doc_no}
                        </TableCell>

                        {/* วันที่ใบกำกับ (DD/MM/YY) */}
                        <TableCell className="py-1 px-2 text-center font-mono">
                          {it.doc_date_formatted || "-"}
                        </TableCell>

                        {/* วันครบกำหนด (DD/MM/YY) */}
                        <TableCell className={cn("py-1 px-2 text-center font-mono", isOverdue && "text-rose-600 font-semibold")}>
                          {it.due_date_formatted || "-"}
                        </TableCell>

                        {/* ยอดหนี้ตามใบกำกับ */}
                        <TableCell className="py-1 px-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatCurrency(it.doc_amount)}
                        </TableCell>

                        {/* ชำระแล้ว */}
                        <TableCell className="py-1 px-2.5 text-right font-mono text-slate-500">
                          {formatCurrency(it.paid_amount)}
                        </TableCell>

                        {/* ยอดหนี้คงค้าง */}
                        <TableCell className={cn(
                          "py-1 px-2.5 text-right font-mono font-bold",
                          it.balance_amount > 0 ? "text-rose-700 dark:text-rose-400" : "text-emerald-600"
                        )}>
                          {formatCurrency(it.balance_amount)}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Controls */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-600 dark:text-slate-400">
              แสดง {items.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด <span className="font-bold text-slate-900 dark:text-slate-100">{items.length}</span> รายการ
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="h-7 text-xs border-slate-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>ก่อนหน้า</span>
              </Button>
              <span className="px-2 font-medium font-mono text-slate-700 dark:text-slate-300">
                หน้า {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="h-7 text-xs border-slate-300"
              >
                <span>ถัดไป</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* Section 4: Locked Sticky Footer Bar (ตามกฎ AGENTS.md Rule 10 & ภาพที่ 2)    */}
        {/* ========================================================================= */}
        <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="text-slate-600 dark:text-slate-400">
              ยอดหนี้คงค้างรวมทั้งหมด:{" "}
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">
                {formatCurrency(totalBalance)}
              </span>{" "}
              บาท
              <span className="text-slate-400 ml-2 text-[11px] font-mono">
                (ยอดหนี้รวม {formatCurrency(totalAmount)} | ชำระแล้ว {formatCurrency(totalPaid)})
              </span>
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-500 text-[11px] font-mono hidden md:inline">
              [F1] พิมพ์ PDF | [F5] แสดงรายงาน | [F12] รีเฟรช
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleExportPDF}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3 flex items-center gap-1.5 font-medium shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ / บันทึก PDF (F1)</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium h-8 px-3 text-xs flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>ส่งออก Excel (.csv)</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/ap")}
              className="border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium h-8 px-4 text-xs"
            >
              ออก (F3)
            </Button>
          </div>
        </div>

      </div>
    </div>
  )
}
