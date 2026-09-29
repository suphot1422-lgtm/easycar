"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, Download, ArrowLeft,
  ChevronLeft, ChevronRight, Filter, Calendar, FileText
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, as400SortCompare } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 10

interface APR200Item {
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  ref_doc_no: string
  ref_doc_date_formatted: string
  vendor_code: string
  vendor_name: string
  dept_code: string
  due_date_formatted: string
  gross_amount: number
  tax_amount: number
  net_amount: number
  remark: string
}

interface ReportSummary {
  total_count: number
  total_gross: number
  total_tax: number
  total_net: number
}

export default function APR200CPage() {
  const router = useRouter()
  const printRef = useRef<HTMLDivElement>(null)

  // ── Filters ──
  const [startDate, setStartDate] = useState("01/01/26")
  const [endDate, setEndDate] = useState("31/12/26")
  const [branchCode, setBranchCode] = useState("00")
  const [deptCode, setDeptCode] = useState("ALL")

  // ── Table States ──
  const [searchQuery, setSearchQuery] = useState("")
  const [items, setItems] = useState<APR200Item[]>([])
  const [summary, setSummary] = useState<ReportSummary>({
    total_count: 0,
    total_gross: 0,
    total_tax: 0,
    total_net: 0,
  })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // ── Fetch Report Data ──
  const fetchReport = useCallback(async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        branch_code: branchCode,
        dept_code: deptCode,
        limit: "1000",
      })

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apr200c/report?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายงานตรวจสอบเอกสารอ้างอิงได้")
      const data = await res.json()
      setItems(data.items || [])
      if (data.summary) {
        setSummary(data.summary)
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดรายงาน")
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, branchCode, deptCode])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  // ── Keyboard Shortcuts (F1, F3, F5) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        window.print()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fetchReport, router])

  // ── Filtered Items ──
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        item =>
          item.voucher_no.toString().includes(q) ||
          item.ref_doc_no.toLowerCase().includes(q) ||
          item.vendor_code.toLowerCase().includes(q) ||
          item.vendor_name.toLowerCase().includes(q) ||
          item.remark.toLowerCase().includes(q)
      )
    }
    return result.sort((a, b) => as400SortCompare(String(b.voucher_no), String(a.voucher_no)))
  }, [items, searchQuery])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // ── Export CSV Function with UTF-8 BOM ──
  const handleExportCSV = () => {
    if (filteredItems.length === 0) {
      alert("ไม่มีข้อมูลสำหรับส่งออก")
      return
    }

    const headers = [
      "เลขที่ใบอนุมัติ",
      "วันที่ขออนุมัติ",
      "เลขที่เอกสารอ้างอิง",
      "วันที่เอกสารอ้างอิง",
      "รหัสเจ้าหนี้",
      "ชื่อเจ้าหนี้",
      "แผนก",
      "วันครบกำหนด",
      "ยอดเงินอ้างอิง",
      "หัก ณ ที่จ่าย",
      "ยอดเงินสุทธิ",
      "หมายเหตุ",
    ]

    const rows = filteredItems.map(item => [
      item.voucher_no,
      item.voucher_date_formatted,
      `"${item.ref_doc_no.replace(/"/g, '""')}"`,
      item.ref_doc_date_formatted,
      `"${item.vendor_code}"`,
      `"${item.vendor_name.replace(/"/g, '""')}"`,
      item.dept_code,
      item.due_date_formatted,
      item.gross_amount.toFixed(2),
      item.tax_amount.toFixed(2),
      item.net_amount.toFixed(2),
      `"${item.remark.replace(/"/g, '""')}"`,
    ])

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\r\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `APR200C_Reference_Documents_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="h-full flex flex-col gap-2.5 max-w-[1600px] mx-auto w-full min-h-0 text-xs font-sans">
      {/* ── Breadcrumb & Top Bar ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-slate-500">
          <button
            onClick={() => router.push("/disbursement")}
            className="hover:text-rose-600 transition-colors font-medium"
          >
            ระบบตั้งเบิกและจ่ายเงิน
          </button>
          <span>&gt;</span>
          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">APR200C</span>
          <span className="text-slate-800 dark:text-slate-200 font-medium">รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน</span>
          <Badge variant="outline" className="text-[10px] font-mono border-rose-200 text-rose-700 bg-rose-50/50">
            PRTF
          </Badge>
        </div>

        {/* Search Input Box */}
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่, เอกสารอ้างอิง, เจ้าหนี้..."
              className="pl-8 h-8 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
              maxLength={50}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReport}
            className="h-8 w-8 p-0"
            title="รีเฟรช (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* ── Subtitle Stats Row ── */}
      <div className="flex items-center justify-between text-xs px-2 shrink-0">
        <div className="text-slate-600 dark:text-slate-400">
          จำนวนเอกสารอ้างอิง: <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">{filteredItems.length.toLocaleString()}</span> รายการ
        </div>
        <div className="text-slate-600 dark:text-slate-400">
          ยอดเงินรวมทั้งสิ้น:{" "}
          <span className="font-bold font-mono text-rose-600 dark:text-rose-400 text-sm">
            {formatCurrency(summary.total_gross)}
          </span>{" "}
          บาท
        </div>
      </div>

      {/* ── Conditions Filter Bar ── */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm text-xs shrink-0">
        <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-400">
          <Filter className="h-3.5 w-3.5" />
          <span>เงื่อนไข:</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">จากวันที่:</span>
          <div className="w-28">
            <AS400DatePicker
              value={startDate}
              onChange={setStartDate}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">ถึงวันที่:</span>
          <div className="w-28">
            <AS400DatePicker
              value={endDate}
              onChange={setEndDate}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">สาขา:</span>
          <select
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            <option value="00">00 (สำนักงานใหญ่)</option>
            <option value="01">01 (สาขา 1)</option>
            <option value="ALL">ทุกสาขา</option>
          </select>
        </div>

        <div className="ml-auto">
          <Button
            size="sm"
            onClick={fetchReport}
            disabled={loading}
            className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium"
          >
            แสดงรายงาน (F5)
          </Button>
        </div>
      </div>

      {/* ── Report Data Table (Rule 12: Viewport Bounded & Inner Scroll) ── */}
      <div className="flex-1 min-h-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col overflow-hidden" ref={printRef}>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table>
            <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 shadow-sm">
              <TableRow className="hover:bg-transparent text-[11px]">
                <TableHead className="w-24 text-slate-700 font-semibold">เลขที่ใบอนุมัติ</TableHead>
                <TableHead className="w-24 text-center text-slate-700 font-semibold">วันที่อนุมัติ</TableHead>
                <TableHead className="w-32 text-slate-700 font-semibold">เลขที่เอกสารอ้างอิง</TableHead>
                <TableHead className="w-24 text-center text-slate-700 font-semibold">วันที่เอกสาร</TableHead>
                <TableHead className="w-24 text-slate-700 font-semibold">รหัสเจ้าหนี้</TableHead>
                <TableHead className="text-slate-700 font-semibold">ชื่อเจ้าหนี้</TableHead>
                <TableHead className="w-16 text-center text-slate-700 font-semibold">แผนก</TableHead>
                <TableHead className="w-24 text-center text-slate-700 font-semibold">วันครบกำหนด</TableHead>
                <TableHead className="w-28 text-right text-slate-700 font-semibold">ยอดเงินอ้างอิง</TableHead>
                <TableHead className="w-24 text-right text-slate-700 font-semibold">หักภาษี</TableHead>
                <TableHead className="w-28 text-right text-slate-700 font-semibold">ยอดเงินสุทธิ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100 text-xs">
              {loading && items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังเรียกรายงานตรวจสอบเอกสารอ้างอิงจากระบบ AS/400...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลเอกสารอ้างอิงตามช่วงวันที่ที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const isSelected = selectedRowIndex === (page - 1) * PAGE_SIZE + idx
                  return (
                    <TableRow
                      key={`${item.voucher_no}-${item.ref_doc_no}-${idx}`}
                      onClick={() => setSelectedRowIndex((page - 1) * PAGE_SIZE + idx)}
                      className={cn(
                        "hover:bg-slate-50 cursor-pointer transition-colors",
                        isSelected ? "bg-blue-600 text-white hover:bg-blue-700" : ""
                      )}
                    >
                      <TableCell className={cn("font-mono font-bold py-2", isSelected ? "text-white" : "text-slate-900")}>
                        {item.voucher_no}
                      </TableCell>
                      <TableCell className={cn("text-center font-mono py-2", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.voucher_date_formatted || "-"}
                      </TableCell>
                      <TableCell className={cn("font-mono py-2 font-medium", isSelected ? "text-white" : "text-rose-700")}>
                        {item.ref_doc_no}
                      </TableCell>
                      <TableCell className={cn("text-center font-mono py-2", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.ref_doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className={cn("font-mono py-2", isSelected ? "text-blue-100" : "text-slate-700")}>
                        {item.vendor_code || "-"}
                      </TableCell>
                      <TableCell className={cn("py-2 truncate max-w-xs", isSelected ? "text-white font-medium" : "text-slate-800")}>
                        {item.vendor_name || "-"}
                      </TableCell>
                      <TableCell className={cn("text-center font-mono py-2", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.dept_code || "-"}
                      </TableCell>
                      <TableCell className={cn("text-center font-mono py-2", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.due_date_formatted || "-"}
                      </TableCell>
                      <TableCell className={cn("text-right font-mono py-2", isSelected ? "text-white" : "text-slate-900")}>
                        {formatCurrency(item.gross_amount)}
                      </TableCell>
                      <TableCell className={cn("text-right font-mono py-2", isSelected ? "text-amber-200" : "text-amber-600")}>
                        {formatCurrency(item.tax_amount)}
                      </TableCell>
                      <TableCell className={cn(
                        "text-right font-mono font-bold py-2",
                        isSelected ? "text-white text-sm" : "text-rose-600"
                      )}>
                        {formatCurrency(item.net_amount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination Indicator (shrink-0) ── */}
        <div className="flex items-center justify-between px-4 py-2 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 shrink-0">
          <div>
            แสดง {paginatedItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} -{" "}
            {Math.min(page * PAGE_SIZE, filteredItems.length)} จาก {filteredItems.length} รายการ
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-6 w-6 p-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono text-xs px-2">
              {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-6 w-6 p-0"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Bottom Action Toolbar (shrink-0) ── */}
      <div className="bg-slate-800 dark:bg-slate-950 text-slate-200 px-4 py-2 rounded-lg flex items-center justify-between text-xs shrink-0 shadow-md">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => window.print()}
            className="h-7 text-xs gap-1.5 bg-slate-700 hover:bg-slate-600 text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>พิมพ์ / PDF (F1)</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="h-7 text-xs gap-1.5 border-emerald-500 text-emerald-300 hover:bg-emerald-950 bg-slate-900"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ส่งออก Excel (.csv)</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReport}
            className="h-7 text-xs gap-1.5 bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>รีเฟรช (F5)</span>
          </Button>
        </div>

        <button
          onClick={() => router.push("/disbursement")}
          className="flex items-center gap-1 text-red-400 hover:text-red-300 font-bold transition-colors"
        >
          <span>ออก (F3)</span>
        </button>
      </div>
    </div>
  )
}
