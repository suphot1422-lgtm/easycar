"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight,
  FileText, Printer, FileSpreadsheet,
  Building2, Calendar, Filter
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
const PAGE_SIZE = 12

export function as400SortCompare(a: string, b: string): number {
  const cleanA = (a || "").trim()
  const cleanB = (b || "").trim()
  const aIsDigit = /^[0-9]/.test(cleanA)
  const bIsDigit = /^[0-9]/.test(cleanB)
  if (!aIsDigit && bIsDigit) return -1
  if (aIsDigit && !bIsDigit) return 1
  return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: "base" })
}

interface PAR160Item {
  frame_no: string
  item_code: string
  item_name: string
  color_code: string
  vendor_code: string
  vendor_name: string
  receipt_date: number
  receipt_date_formatted: string
  doc_no: number
  invoice_ref: string
  receipt_amount: number
  warehouse: string
}

export default function PAR160CPage() {
  const router = useRouter()

  // ── Filter States (from AS/400 DSPF: PAR160S) ──
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [year, setYear] = useState("26") // YY
  const [searchQuery, setSearchQuery] = useState("")

  // ── Table States ──
  const [items, setItems] = useState<PAR160Item[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── Fetch Data ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (companyCode.trim()) q.set("company_code", companyCode.trim())
      if (branchCode.trim()) q.set("branch_code", branchCode.trim())
      if (year.trim()) q.set("year", year.trim())
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/v1/rec/par160?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to load PAR160 data", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, year, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter & Pagination
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase().trim()
    return items.filter(i =>
      i.frame_no.toLowerCase().includes(q) ||
      i.item_code.toLowerCase().includes(q) ||
      i.item_name.toLowerCase().includes(q) ||
      i.vendor_code.toLowerCase().includes(q) ||
      i.vendor_name.toLowerCase().includes(q) ||
      String(i.doc_no).includes(q)
    )
  }, [items, searchQuery])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const handleSearchChange = (val: string) => {
    setSearchQuery(val)
    setPage(1)
  }

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/purchase-analysis")
      } else if (e.key === "F5" || e.key === "F12") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6" || e.key === "F1") {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Export
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "PAR160C",
      reportTitle: "ยอดรับสินค้าต่อปี ภายใต้รหัสงาน/คัสซี (Listing Yearly Receipt By Serial & Product)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
        "ประจำปี": year,
      },
      headers: ["ลำดับ", "เลขคัสซี/ตัวถัง", "รหัสสินค้า", "รายละเอียดสินค้า/รุ่น", "สี", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "วันที่รับ", "เลขที่ใบรับ", "เลขที่ใบกำกับ", "มูลค่ารับ (บาท)", "คลัง"],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.frame_no,
        r.item_code,
        r.item_name,
        r.color_code || "-",
        r.vendor_code,
        r.vendor_name,
        r.receipt_date_formatted,
        r.doc_no,
        r.invoice_ref || "-",
        r.receipt_amount,
        r.warehouse || "-",
      ]),
      summary: {
        "จำนวนคัสซี": `${filteredItems.length} คัน`,
        "มูลค่ารับสะสมรวมทั้งปี": totalAmount,
      }
    })
  }

  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "PAR160C",
      reportTitle: "ยอดรับสินค้าต่อปี ภายใต้รหัสงาน/คัสซี (Listing Yearly Receipt By Serial & Product)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
        "ประจำปี": year,
      },
      headers: ["เลขคัสซี", "สินค้า/รุ่น", "เจ้าหนี้", "วันที่รับ", "มูลค่ารับ"],
      rows: filteredItems.map(r => [
        r.frame_no,
        r.item_name,
        r.vendor_name,
        r.receipt_date_formatted,
        r.receipt_amount,
      ]),
      summary: {
        "จำนวนคัสซี": `${filteredItems.length} คัน`,
        "มูลค่ารับสะสมรวมทั้งปี": totalAmount,
      }
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* ── APM120 Gold Standard Header Card ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Title & AS/400 Badge */}
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              PAR160C
            </span>
            <span className="text-sm font-bold text-slate-800">
              ยอดรับสินค้าต่อปี ภายใต้รหัสงาน/คัสซี (Listing Yearly Receipt By Serial & Product)
            </span>
            <span className="text-xs text-slate-400 font-mono">
              [AS/400: BIKMP3 - Serial No]
            </span>
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded border border-slate-200">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <span>ประจำปี:</span>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                maxLength={2}
                placeholder="26"
                className="w-10 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs font-mono text-center font-bold text-slate-800 focus:outline-none"
              />
            </div>

            <div className="relative w-48">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="ค้นหาเลขคัสซี, สินค้า, ผู้ขาย..."
                className="h-7 pl-8 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช
            </Button>
          </div>
        </div>
      </div>

      {/* ── Main Data Table ── */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              <TableRow className="h-8">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง (Frame No)</TableHead>
                <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">รายละเอียดสินค้า/รุ่น</TableHead>
                <TableHead className="w-16 text-center font-bold">สี</TableHead>
                <TableHead className="w-20 font-bold">รหัสผู้ขาย</TableHead>
                <TableHead className="min-w-[160px] font-bold">ชื่อเจ้าหนี้การค้า</TableHead>
                <TableHead className="w-20 font-bold">วันที่รับ</TableHead>
                <TableHead className="w-20 text-center font-bold">ใบรับ</TableHead>
                <TableHead className="w-16 text-center font-bold">คลัง</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่ารับ (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังประมวลผลข้อมูลยอดรับตามเลขคัสซี...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลยอดรับสินค้าตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  return (
                    <TableRow
                      key={`${r.frame_no}-${idx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      className={cn(
                        "h-8 py-1 px-2.5 cursor-pointer transition-colors",
                        isSelected
                          ? "bg-blue-50 text-blue-900 border-l-2 border-l-blue-600 font-semibold"
                          : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                        {r.frame_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-medium text-slate-800 py-1">
                        {r.item_code}
                      </TableCell>
                      <TableCell className="py-1 text-slate-900 truncate max-w-[200px]" title={r.item_name}>
                        {r.item_name}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.color_code || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] py-1 text-slate-600">
                        {r.vendor_code}
                      </TableCell>
                      <TableCell className="py-1 text-slate-800 truncate max-w-[180px]" title={r.vendor_name}>
                        {r.vendor_name}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] py-1 text-slate-800">
                        {r.receipt_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] py-1 text-slate-600">
                        {r.doc_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.warehouse || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                        {formatCurrency(r.receipt_amount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ── Locked Single-Row Sticky Footer ── */}
      <div className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 shadow-md">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-4 text-xs">
          <span className="text-slate-500">
            จำนวนคัสซี: <strong className="text-slate-800 font-mono">{filteredItems.length.toLocaleString()}</strong> คัน
          </span>
          <span className="text-slate-500">
            มูลค่าตรวจรับรวมทั้งสิ้น: <strong className="text-rose-700 font-mono text-sm">{formatCurrency(totalAmount)}</strong> บาท
          </span>
        </div>

        {/* Right: Actions & Pagination */}
        <div className="flex items-center gap-2">
          {/* Pagination */}
          <div className="flex items-center gap-1 mr-2 text-xs text-slate-500">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono text-[11px] px-1.5">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPDF}
            className="h-7 px-2.5 text-xs text-slate-700 border-slate-200 hover:bg-slate-100"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์รายงาน
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-2.5 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1" />
            ส่งออก Excel (.xlsx)
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={() => router.push("/purchase-analysis")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
