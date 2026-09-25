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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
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

interface PAR110Item {
  status: string | null
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  color_code: string
  frame_no: string
  warehouse: string
  received_qty: number
  unit_cost: number
  cost_amount: number
  total_amount: number
  vat_amount: number
  invoice_ref: string
  department: string
  note: string
}

export default function PAR110CPage() {
  const router = useRouter()

  // ── Filter States (from AS/400 DSPF: PAR110S) ──
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [fromVendor, setFromVendor] = useState("")
  const [toVendor, setToVendor] = useState("")
  const [listingBy, setListingBy] = useState("6") // 1=Product, 2=Date, 3=Frame, 4=Warehouse, 6=All
  const [searchQuery, setSearchQuery] = useState("")

  // ── Table States ──
  const [items, setItems] = useState<PAR110Item[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalQty, setTotalQty] = useState(0)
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
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (fromVendor.trim()) q.set("from_vendor", fromVendor.trim())
      if (toVendor.trim()) q.set("to_vendor", toVendor.trim())
      if (listingBy) q.set("listing_by", listingBy)
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/v1/rec/par110?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalQty(data.total_qty || 0)
        setTotalAmount(data.total_amount || 0)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to load PAR110 data", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, fromDate, toDate, fromVendor, toVendor, listingBy, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter & Pagination
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase().trim()
    return items.filter(i =>
      String(i.doc_no).includes(q) ||
      i.vendor_code.toLowerCase().includes(q) ||
      i.vendor_name.toLowerCase().includes(q) ||
      i.item_code.toLowerCase().includes(q) ||
      i.item_name.toLowerCase().includes(q) ||
      i.frame_no.toLowerCase().includes(q) ||
      i.invoice_ref.toLowerCase().includes(q)
    )
  }, [items, searchQuery])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // Reset to page 1 on filter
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
      reportCode: "PAR110C",
      reportTitle: "รายงานการรับสินค้ารายวัน (Listing Daily Receipt By Product)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
        "จากวันที่": fromDate || "-",
        "ถึงวันที่": toDate || "-",
      },
      headers: ["ลำดับ", "วันที่รับ", "เลขที่ใบรับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "รหัสสินค้า", "รายละเอียดสินค้า", "เลขคัสซี", "คลัง", "จำนวนรับ", "ต้นทุน/หน่วย", "มูลค่ารวม", "เลขที่ใบกำกับ"],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        `${r.doc_code}/${r.doc_no}`,
        r.vendor_code,
        r.vendor_name,
        r.item_code,
        r.item_name,
        r.frame_no || "-",
        r.warehouse || "-",
        r.received_qty,
        r.unit_cost,
        r.total_amount,
        r.invoice_ref || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนรับ": `${totalQty} หน่วย`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      }
    })
  }

  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "PAR110C",
      reportTitle: "รายงานการรับสินค้ารายวัน (Listing Daily Receipt By Product)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
      },
      headers: ["วันที่", "ใบรับของ", "เจ้าหนี้", "สินค้า", "เลขคัสซี", "จำนวน", "มูลค่ารวม"],
      rows: filteredItems.map(r => [
        r.doc_date_formatted,
        `${r.doc_code}/${r.doc_no}`,
        r.vendor_name,
        r.item_name,
        r.frame_no || "-",
        r.received_qty,
        r.total_amount,
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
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
              PAR110C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานการรับสินค้ารายวัน (Listing Daily Receipt By Product)
            </span>
            <span className="text-xs text-slate-400 font-mono">
              [AS/400: BIKMP3]
            </span>
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded border border-slate-200">
              <span>จัดกลุ่ม:</span>
              <select
                value={listingBy}
                onChange={(e) => { setListingBy(e.target.value); setPage(1); }}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="6">ทั้งหมด (All)</option>
                <option value="1">ตามรหัสสินค้า (Product)</option>
                <option value="2">ตามวันที่รับ (Date)</option>
                <option value="3">ตามเลขคัสซี (Chassis)</option>
                <option value="4">ตามคลังสินค้า (Warehouse)</option>
              </select>
            </div>

            <div className="relative w-48">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="ค้นหาเลขที่, ผู้ขาย, สินค้า..."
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
                <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-20 font-bold">วันที่รับ</TableHead>
                <TableHead className="w-24 font-bold">เลขที่ใบรับ</TableHead>
                <TableHead className="w-20 font-bold">รหัสผู้ขาย</TableHead>
                <TableHead className="min-w-[140px] font-bold">ชื่อเจ้าหนี้การค้า</TableHead>
                <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[140px] font-bold">รายการสินค้า</TableHead>
                <TableHead className="w-36 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                <TableHead className="w-14 text-center font-bold">คลัง</TableHead>
                <TableHead className="w-16 text-right font-bold">จำนวนรับ</TableHead>
                <TableHead className="w-24 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                <TableHead className="w-28 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="w-28 font-bold">ใบแจ้งหนี้/กำกับ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลจากระบบ AS/400 (BIKMP3)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลการรับสินค้าตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  return (
                    <TableRow
                      key={`${r.doc_code}-${r.doc_no}-${r.seq_no}-${idx}`}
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
                      <TableCell className="font-mono text-[11px] py-1 text-slate-800">
                        {r.doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-medium text-blue-700 py-1">
                        {r.doc_code}/{r.doc_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] py-1 text-slate-600">
                        {r.vendor_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[180px] py-1" title={r.vendor_name}>
                        {r.vendor_name}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-medium text-slate-900 py-1">
                        {r.item_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[180px] py-1" title={r.item_name}>
                        {r.item_name}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] py-1 text-slate-700">
                        {r.frame_no || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.warehouse || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] py-1 text-slate-900">
                        {r.received_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] py-1 text-slate-700">
                        {formatCurrency(r.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                        {formatCurrency(r.total_amount)}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] py-1 text-slate-600 truncate max-w-[120px]">
                        {r.invoice_ref || "-"}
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
            จำนวน: <strong className="text-slate-800 font-mono">{filteredItems.length.toLocaleString()}</strong> รายการ
          </span>
          <span className="text-slate-500">
            รวมจำนวนรับ: <strong className="text-blue-700 font-mono">{totalQty.toLocaleString()}</strong> หน่วย
          </span>
          <span className="text-slate-500">
            มูลค่าตรวจรับรวม: <strong className="text-rose-700 font-mono text-sm">{formatCurrency(totalAmount)}</strong> บาท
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
