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
const PAGE_SIZE = 15

interface APR220Item {
  status: string
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  vendor_code: string
  payee_name: string
  dept_code: string
  payin_type: string
  bank_code: string
  bank_name: string
  cheque_no: string
  total_amount: number
  total_tax: number
  net_amount: number
  transfer_flag: string
  remark: string
}

interface ReportSummary {
  total_count: number
  total_gross: number
  total_tax: number
  total_net: number
}

export default function APR220CPage() {
  const router = useRouter()
  const printRef = useRef<HTMLDivElement>(null)

  // ── Filter States (AS/400 APR220S defaults) ──
  const [startDate, setStartDate] = useState("01/01/26")
  const [endDate, setEndDate] = useState("31/12/26")
  const [branchCode, setBranchCode] = useState("00")
  const [deptCode, setDeptCode] = useState("ALL")
  const [sortBy, setSortBy] = useState<"code" | "date">("code")

  // ── Search & Table States ──
  const [searchQuery, setSearchQuery] = useState("")
  const [items, setItems] = useState<APR220Item[]>([])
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
        sort_by: sortBy === "code" ? "voucher_no" : "date",
        limit: "1000",
      })

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apr220c/report?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายงานตรวจสอบใบขออนุมัติจ่ายได้")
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
  }, [startDate, endDate, branchCode, deptCode, sortBy])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  // ── Keyboard Shortcuts (F1: Print, F3: Exit, F5: Refresh) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handlePrint()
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

  // ── Filtered & Sorted Items (Rule 6: EBCDIC Sort) ──
  const filteredItems = useMemo(() => {
    let result = [...items]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        item =>
          item.voucher_no.toString().includes(q) ||
          item.vendor_code.toLowerCase().includes(q) ||
          item.payee_name.toLowerCase().includes(q) ||
          item.bank_name.toLowerCase().includes(q) ||
          item.cheque_no.toLowerCase().includes(q) ||
          item.remark.toLowerCase().includes(q)
      )
    }

    if (sortBy === "code") {
      result.sort((a, b) => b.voucher_no - a.voucher_no)
    } else {
      result.sort((a, b) => b.voucher_date - a.voucher_date || b.voucher_no - a.voucher_no)
    }

    return result
  }, [items, searchQuery, sortBy])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // ── Print Function (F1) ──
  const handlePrint = () => {
    window.print()
  }

  // ── Export CSV Function with UTF-8 BOM for Thai Excel ──
  const handleExportCSV = () => {
    if (filteredItems.length === 0) {
      alert("ไม่มีข้อมูลสำหรับส่งออก")
      return
    }

    const headers = [
      "สถานะ",
      "เลขที่ใบอนุมัติจ่าย",
      "วันที่ขออนุมัติ",
      "รหัสเจ้าหนี้",
      "ชื่อเจ้าหนี้/ผู้รับเงิน",
      "แผนก",
      "ประเภทจ่าย",
      "ธนาคาร",
      "เลขที่เช็ค",
      "ยอดเงินก่อนภาษี",
      "หัก ณ ที่จ่าย",
      "ยอดเงินอนุมัติจ่าย",
      "หมายเหตุ",
    ]

    const rows = filteredItems.map(item => [
      item.status === "A" ? "ปกติ" : "ยกเลิก",
      item.voucher_no,
      item.voucher_date_formatted,
      `"${item.vendor_code}"`,
      `"${item.payee_name.replace(/"/g, '""')}"`,
      item.dept_code,
      item.payin_type,
      `"${item.bank_name.replace(/"/g, '""')}"`,
      `"${item.cheque_no}"`,
      item.total_amount.toFixed(2),
      item.total_tax.toFixed(2),
      item.net_amount.toFixed(2),
      `"${item.remark.replace(/"/g, '""')}"`,
    ])

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\r\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `APR220C_Approval_Vouchers_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="p-6 space-y-4 max-w-7xl mx-auto">
      {/* ── Breadcrumb & Top Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-500">
          <button
            onClick={() => router.push("/disbursement")}
            className="hover:text-rose-600 transition-colors"
          >
            ระบบตั้งเบิกและจ่ายเงิน
          </button>
          <span>&gt;</span>
          <span className="font-mono font-bold text-slate-900">APR220C</span>
          <span className="text-slate-800 font-medium">รายงาน ตรวจสอบใบขออนุมัติจ่ายประจำวัน</span>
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
              className="pl-8 h-8 text-xs bg-white"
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
      <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
        <div className="text-slate-600">
          จำนวนข้อมูล: <span className="font-bold text-slate-900 font-mono">{filteredItems.length.toLocaleString()}</span> รายการ
        </div>
        <div className="text-slate-600">
          ยอดรวมในรายงาน:{" "}
          <span className="font-bold font-mono text-rose-600 text-sm">
            {formatCurrency(summary.total_net || summary.total_gross)}
          </span>{" "}
          บาท
        </div>
      </div>

      {/* ── Conditions Filter Bar (Matching AS/400 Header Standard) ── */}
      <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-xs">
        <div className="flex items-center gap-1.5 font-bold text-rose-700">
          <Filter className="h-3.5 w-3.5" />
          <span>เงื่อนไข:</span>
        </div>

        {/* Date Range with AS400DatePicker */}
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

        {/* Branch */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">สาขา:</span>
          <select
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-7 px-2 text-xs rounded border border-slate-200 bg-white"
          >
            <option value="00">00 (สำนักงานใหญ่)</option>
            <option value="01">01 (สาขา 1)</option>
            <option value="ALL">ทุกสาขา</option>
          </select>
        </div>

        {/* Sort Options */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">เรียง:</span>
          <div className="flex rounded-md border border-slate-200 overflow-hidden bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSortBy("code")}
              className={cn(
                "px-2 py-0.5 rounded text-[11px] font-medium transition-colors",
                sortBy === "code" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              )}
            >
              ตามรหัส
            </button>
            <button
              type="button"
              onClick={() => setSortBy("date")}
              className={cn(
                "px-2 py-0.5 rounded text-[11px] font-medium transition-colors",
                sortBy === "date" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              )}
            >
              ตามวันที่
            </button>
          </div>
        </div>

        {/* Run Report Button */}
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

      {/* ── Report Data Table (Authentic iszdta Data) ── */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden" ref={printRef}>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-100/90 border-b border-slate-200">
              <TableRow className="hover:bg-transparent text-[11px]">
                <TableHead className="w-12 text-center text-slate-700 font-semibold">สถานะ</TableHead>
                <TableHead className="w-28 text-slate-700 font-semibold">เลขที่ใบอนุมัติจ่าย</TableHead>
                <TableHead className="w-24 text-center text-slate-700 font-semibold">วันที่ขออนุมัติ</TableHead>
                <TableHead className="w-24 text-slate-700 font-semibold">รหัสเจ้าหนี้</TableHead>
                <TableHead className="text-slate-700 font-semibold">ชื่อเจ้าหนี้/ผู้รับเงิน</TableHead>
                <TableHead className="w-28 text-slate-700 font-semibold">ประเภทจ่าย</TableHead>
                <TableHead className="w-36 text-slate-700 font-semibold">ธนาคาร</TableHead>
                <TableHead className="w-24 text-slate-700 font-semibold">เลขที่เช็ค</TableHead>
                <TableHead className="w-28 text-right text-slate-700 font-semibold">ยอดเงินอนุมัติจ่าย</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100 text-xs">
              {loading && items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังเรียกรายงานตรวจสอบใบขออนุมัติจ่ายจากระบบ AS/400...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลตามช่วงวันที่และเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const isSelected = selectedRowIndex === (page - 1) * PAGE_SIZE + idx
                  return (
                    <TableRow
                      key={`${item.voucher_no}-${idx}`}
                      onClick={() => setSelectedRowIndex((page - 1) * PAGE_SIZE + idx)}
                      className={cn(
                        "hover:bg-slate-50 cursor-pointer transition-colors",
                        isSelected ? "bg-blue-600 text-white hover:bg-blue-700" : ""
                      )}
                    >
                      <TableCell className="text-center py-2">
                        {item.status === "A" ? (
                          <span className={cn(
                            "inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold font-mono",
                            isSelected ? "bg-white text-blue-600" : "bg-emerald-100 text-emerald-700"
                          )}>
                            A
                          </span>
                        ) : (
                          <span className={cn(
                            "inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold font-mono",
                            isSelected ? "bg-white text-rose-600" : "bg-rose-100 text-rose-700"
                          )}>
                            I
                          </span>
                        )}
                      </TableCell>
                      <TableCell className={cn("font-mono font-bold py-2", isSelected ? "text-white" : "text-slate-900")}>
                        {item.voucher_no}
                      </TableCell>
                      <TableCell className={cn("text-center font-mono py-2", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.voucher_date_formatted || "-"}
                      </TableCell>
                      <TableCell className={cn("font-mono py-2", isSelected ? "text-blue-100" : "text-slate-700")}>
                        {item.vendor_code || "-"}
                      </TableCell>
                      <TableCell className={cn("py-2 truncate max-w-xs", isSelected ? "text-white font-medium" : "text-slate-800")}>
                        {item.payee_name || "-"}
                      </TableCell>
                      <TableCell className="py-2">
                        <span className={cn(
                          "px-1.5 py-0.5 rounded text-[10px] font-mono",
                          isSelected ? "bg-blue-500 text-white" : "bg-slate-100 text-slate-700"
                        )}>
                          {item.payin_type || "01"}
                        </span>
                      </TableCell>
                      <TableCell className={cn("py-2 truncate max-w-[140px]", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.bank_name || item.bank_code || "-"}
                      </TableCell>
                      <TableCell className={cn("font-mono py-2", isSelected ? "text-blue-100" : "text-slate-600")}>
                        {item.cheque_no || "-"}
                      </TableCell>
                      <TableCell className={cn(
                        "text-right font-mono font-bold py-2",
                        isSelected ? "text-white text-sm" : "text-rose-600"
                      )}>
                        {formatCurrency(item.net_amount || item.total_amount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination Indicator ── */}
        <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
          <div>
            แสดง {paginatedItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} -{" "}
            {Math.min(page * PAGE_SIZE, filteredItems.length)} จาก {filteredItems.length} รายการ
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono text-xs px-2">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Bottom Action Toolbar (F1, Excel, F5, F3) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handlePrint}
            className="text-xs gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            พิมพ์ / บันทึก PDF (F1)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก Excel (.csv)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReport}
            className="text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/disbursement")}
          className="text-xs gap-1.5 text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
