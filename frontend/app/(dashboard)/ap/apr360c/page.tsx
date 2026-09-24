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
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel, exportReportToPDF } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface SummaryItem {
  vendor_code: string
  vendor_name: string
  account_type: string
  bf_invoice: number
  mtd_invoice: number
  mtd_payment: number
  mtd_debit_note: number
  mtd_credit_note: number
  mtd_cash_pay: number
  pdc_balance: number
  unclear_balance: number
  cheque_ret_balance: number
  advance_cn: number
  advance_pay: number
  net_balance: number
}

export default function APR360CPage() {
  const router = useRouter()

  const [items, setItems] = useState<SummaryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totBf, setTotBf] = useState(0)
  const [totInv, setTotInv] = useState(0)
  const [totPay, setTotPay] = useState(0)
  const [totPdc, setTotPdc] = useState(0)
  const [totNet, setTotNet] = useState(0)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  const [filterSearch, setFilterSearch] = useState("")

  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/v1/ap/reports/apr360c?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotBf(data.total_bf || 0)
        setTotInv(data.total_invoice || 0)
        setTotPay(data.total_payment || 0)
        setTotPdc(data.total_pdc || 0)
        setTotNet(data.total_net || 0)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to fetch APR360C data", err)
    } finally {
      setLoading(false)
    }
  }, [filterSearch])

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
      reportCode: "APR360C",
      reportTitle: "รายงานสรุปความเคลื่อนไหวเจ้าหนี้ (Listing A/P Summary Control Sheet)",
      params: {
        "ค้นหา": filterSearch || "ทั้งหมด",
      },
      headers: ["ลำดับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "ประเภทบัญชี", "ยอดยกมา", "ตั้งหนี้งวดนี้ (+)", "ชำระงวดนี้ (-)", "เช็คล่วงหน้า (+)", "ยอดคงค้างสุทธิ"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.vendor_code,
        it.vendor_name,
        it.account_type,
        it.bf_invoice,
        it.mtd_invoice,
        it.mtd_payment,
        it.pdc_balance,
        it.net_balance,
      ]),
      summary: {
        "จำนวนรายการ": `${items.length} รายการ`,
        "รวมยอดยกมา": totBf,
        "รวมตั้งหนี้งวดนี้": totInv,
        "รวมชำระงวดนี้": totPay,
        "รวมเช็คล่วงหน้า": totPdc,
        "รวมคงค้างสุทธิ": totNet,
      },
    })
  }

  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "APR360C",
      reportTitle: "รายงานสรุปความเคลื่อนไหวเจ้าหนี้ (Listing A/P Summary Control Sheet)",
      params: {
        "ค้นหา": filterSearch || "ทั้งหมด",
      },
      headers: ["ลำดับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้", "บัญชี", "ยอดยกมา", "ตั้งหนี้", "ชำระเงิน", "เช็คล่วงหน้า", "ยอดสุทธิ"],
      rows: items.map((it, idx) => [
        idx + 1,
        it.vendor_code,
        it.vendor_name,
        it.account_type,
        it.bf_invoice,
        it.mtd_invoice,
        it.mtd_payment,
        it.pdc_balance,
        it.net_balance,
      ]),
      summary: {
        "รวมคงค้างสุทธิ": totNet,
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
                  APR360C
                </span>
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  สรุปความเคลื่อนไหวเจ้าหนี้ (Listing A/P Summary Control Sheet)
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                รายงานสรุปภาพรวมยอดเคลื่อนไหวบัญชีเจ้าหนี้ประจำงวด (iszdta.BIKYM3)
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2 flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ค้นหารหัส / ชื่อเจ้าหนี้การค้า:</label>
              <div className="relative">
                <Input
                  value={filterSearch}
                  onChange={(e) => { setFilterSearch(e.target.value); setPage(1); }}
                  placeholder="พิมพ์รหัสเจ้าหนี้ หรือ ชื่อบริษัทเจ้าหนี้..."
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
                  <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="py-1 px-2.5 min-w-[220px]">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="py-1 px-2 w-20 text-center">ประเภทบัญชี</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">ยอดยกมา</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">ตั้งหนี้งวดนี้ (+)</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">ชำระงวดนี้ (-)</TableHead>
                  <TableHead className="py-1 px-2.5 w-32 text-right">เช็คล่วงหน้า (+)</TableHead>
                  <TableHead className="py-1 px-2.5 w-36 text-right">ยอดคงค้างสุทธิ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                      กำลังโหลดข้อมูลสรุปการเคลื่อนไหว...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                      ไม่พบข้อมูลสรุปความเคลื่อนไหวตามเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((it, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow key={idx} className="h-8 hover:bg-slate-50 divide-x divide-slate-100">
                        <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">{rowIdx}</TableCell>
                        <TableCell className="py-1 px-2.5 text-center font-mono font-bold text-blue-700">{it.vendor_code}</TableCell>
                        <TableCell className="py-1 px-2.5 truncate max-w-[240px] font-medium">{it.vendor_name}</TableCell>
                        <TableCell className="py-1 px-2 text-center font-mono text-slate-600">{it.account_type || "-"}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono text-slate-600">{formatCurrency(it.bf_invoice)}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono text-slate-900 font-medium">{formatCurrency(it.mtd_invoice)}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono text-slate-500">{formatCurrency(it.mtd_payment)}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono text-blue-600">{formatCurrency(it.pdc_balance)}</TableCell>
                        <TableCell className="py-1 px-2.5 text-right font-mono font-bold text-rose-700">{formatCurrency(it.net_balance)}</TableCell>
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
              รวมตั้งหนี้งวดนี้: <span className="font-mono font-bold text-slate-900 text-sm">{formatCurrency(totInv)}</span> บาท | สุทธิคงค้างรวม: <span className="font-mono font-bold text-rose-700 text-sm">{formatCurrency(totNet)}</span> บาท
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
