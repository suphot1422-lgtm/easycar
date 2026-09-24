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

interface StatementItem {
  vendor_code: string
  vendor_name: string
  trans_type: string
  doc_code: string
  doc_no: string
  doc_date_formatted: string
  due_date_formatted: string
  po_no: number
  debit_amount: number
  credit_amount: number
  balance_amount: number
  dept_code: string
}

interface LookupOption {
  code: string
  name: string
}

export default function APR350CPage() {
  const router = useRouter()

  const [items, setItems] = useState<StatementItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totDebit, setTotDebit] = useState(0)
  const [totCredit, setTotCredit] = useState(0)
  const [totBalance, setTotBalance] = useState(0)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  const [filterCompany, setFilterCompany] = useState("ALL")
  const [filterBranch, setFilterBranch] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [filterSearch, setFilterSearch] = useState("")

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
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/v1/ap/reports/apr350c?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotDebit(data.total_debit || 0)
        setTotCredit(data.total_credit || 0)
        setTotBalance(data.total_balance || 0)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to fetch APR350C data", err)
    } finally {
      setLoading(false)
    }
  }, [filterCompany, filterBranch, filterDateFrom, filterDateTo, filterSearch])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/ap")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchReport()
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          if (prev === null) return 0
          return Math.min(prev + 1, paginatedItems.length - 1)
        })
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          if (prev === null) return 0
          return Math.max(prev - 1, 0)
        })
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fetchReport, paginatedItems.length, router])

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APR350C",
      reportTitle: "รายงานรายละเอียดความเคลื่อนไหวเจ้าหนี้ (Listing A/P Statement By Vendor)",
      params: {
        "บริษัท": filterCompany === "ALL" ? "ทุกบริษัท" : filterCompany,
        "สาขา": filterBranch === "ALL" ? "ทุกสาขา" : filterBranch,
        "จากวันที่": filterDateFrom,
        "ถึงวันที่": filterDateTo,
      },
      headers: ["ลำดับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "ประเภท", "เลขที่เอกสาร", "วันที่เอกสาร", "วันครบกำหนด", "เลขที่ PO", "เดบิต (ยอดหนี้)", "เครดิต (ยอดจ่าย)", "ยอดคงเหลือ"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.vendor_code,
        it.vendor_name,
        it.trans_type,
        it.doc_no,
        it.doc_date_formatted,
        it.due_date_formatted,
        it.po_no > 0 ? it.po_no : "-",
        it.debit_amount,
        it.credit_amount,
        it.balance_amount,
      ]),
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "รวมยอดเดบิต": totDebit,
        "รวมยอดเครดิต": totCredit,
        "รวมยอดคงค้าง": totBalance,
      },
    })
  }

  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "APR350C",
      reportTitle: "รายงานรายละเอียดความเคลื่อนไหวเจ้าหนี้ (Listing A/P Statement By Vendor)",
      params: {
        "บริษัท": filterCompany === "ALL" ? "ทุกบริษัท" : filterCompany,
        "สาขา": filterBranch === "ALL" ? "ทุกสาขา" : filterBranch,
      },
      headers: ["ลำดับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้", "ประเภท", "เลขที่เอกสาร", "วันที่", "ครบกำหนด", "เดบิต", "เครดิต", "คงเหลือ"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.vendor_code,
        it.vendor_name,
        it.trans_type,
        it.doc_no,
        it.doc_date_formatted,
        it.due_date_formatted,
        it.debit_amount,
        it.credit_amount,
        it.balance_amount,
      ]),
      summary: {
        "รวมคงค้าง": totBalance,
      },
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 text-slate-800 dark:text-slate-100 flex flex-col justify-between">
      <div className="space-y-3 max-w-[1700px] mx-auto w-full">

        {/* Header Card (APM120 Gold Standard) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/ap")}
              className="border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs h-8 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับเมนูหลัก</span>
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800">
                  APR350C
                </span>
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  รายละเอียดความเคลื่อนไหวเจ้าหนี้ (Listing A/P Statement By Vendor)
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                รายการเคลื่อนไหวหนี้ตามช่วงเวลา แยกตามใบแจ้งหนี้และการจ่ายเงิน (iszdta.BIKYM1)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchReport}
              disabled={loading}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* Filter Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">บริษัท (Company):</label>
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
              <label className="font-semibold text-slate-700 dark:text-slate-300">สาขา (Branch):</label>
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
              <label className="font-semibold text-slate-700 dark:text-slate-300">ตั้งแต่วันที่ (DD/MM/YY):</label>
              <AS400DatePicker
                value={filterDateFrom}
                onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                placeholder="DD/MM/YY"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ถึงวันที่ (DD/MM/YY):</label>
              <AS400DatePicker
                value={filterDateTo}
                onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                placeholder="DD/MM/YY"
              />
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
                  <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="py-1 px-2.5 min-w-[200px]">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-center">เลขที่เอกสาร</TableHead>
                  <TableHead className="py-1 px-2 w-24 text-center">วันที่เอกสาร</TableHead>
                  <TableHead className="py-1 px-2 w-24 text-center">วันครบกำหนด</TableHead>
                  <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่ PO</TableHead>
                  <TableHead className="py-1 px-2.5 w-28 text-right">เดบิต (หนี้เพิ่ม)</TableHead>
                  <TableHead className="py-1 px-2.5 w-28 text-right">เครดิต (จ่ายเงิน)</TableHead>
                  <TableHead className="py-1 px-2.5 w-28 text-right">ยอดคงเหลือ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                      กำลังโหลดรายละเอียดความเคลื่อนไหว...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                      ไม่พบรายการเคลื่อนไหวตามเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((it, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow key={idx} className="h-8 hover:bg-slate-50 divide-x divide-slate-100">
                        <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">{rowIdx}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono font-bold text-blue-700">{it.vendor_code}</TableCell>
                        <TableCell className="py-1 px-2.5 truncate max-w-[220px] font-medium">{it.vendor_name}</TableCell>
                        <TableCell className="py-1 px-2 text-center">
                          <Badge variant="outline" className="text-[10px] px-1 py-0 bg-blue-50 text-blue-700 border-blue-200">
                            {it.trans_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono">{it.doc_no}</TableCell>
                        <TableCell className="py-1 px-2 text-center font-mono">{it.doc_date_formatted || "-"}</TableCell>
                        <TableCell className="py-1 px-2 text-center font-mono">{it.due_date_formatted || "-"}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono">{it.po_no > 0 ? it.po_no : "-"}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono font-medium text-slate-900">{formatCurrency(it.debit_amount)}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono text-slate-500">{formatCurrency(it.credit_amount)}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono font-bold text-rose-700">{formatCurrency(it.balance_amount)}</TableCell>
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
              แสดง {items.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด <span className="font-bold">{items.length}</span> รายการ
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
              รวมเดบิต: <span className="font-mono font-bold text-slate-900 text-sm">{formatCurrency(totDebit)}</span> บาท | รวมคงค้าง: <span className="font-mono font-bold text-rose-700 text-sm">{formatCurrency(totBalance)}</span> บาท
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
