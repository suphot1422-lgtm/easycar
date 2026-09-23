"use client"

import { useEffect, useState, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Printer,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Receipt,
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToPDF, exportReportToExcel } from "@/lib/report-exporter"

interface TaxInvoiceItem {
  tax_invoice_date: string
  tax_invoice_no: string
  vendor_code: string
  vendor_name: string
  amount: number
  vat: number
  total_amount: number
  branch_code: string
  doc_code: string
  doc_no: number
  doc_date: string
}

export function as400SortCompare(a: string, b: string): number {
  const cleanA = (a || "").trim()
  const cleanB = (b || "").trim()
  const aIsDigit = /^[0-9]/.test(cleanA)
  const bIsDigit = /^[0-9]/.test(cleanB)
  if (!aIsDigit && bIsDigit) return -1
  if (aIsDigit && !bIsDigit) return 1
  return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: "base" })
}

const PAGE_SIZE = 10

export default function VTQ120CPage() {
  const router = useRouter()
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

  // Filter Parameters from AS/400 DSPF (VTQ120S)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [searchInvoice, setSearchInvoice] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Data & State
  const [items, setItems] = useState<TaxInvoiceItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [totalVat, setTotalVat] = useState(0)
  const [totalGrandAmount, setTotalGrandAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(0)

  // Fetch report data from Backend
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const q = new URLSearchParams()
      if (companyCode.trim()) q.set("company_code", companyCode.trim())
      if (branchCode.trim()) q.set("branch_code", branchCode.trim())
      if (searchInvoice.trim()) q.set("search_invoice", searchInvoice.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("page_size", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/vtq120c?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
        setTotalVat(data.total_vat || 0)
        setTotalGrandAmount(data.total_grand_amount || 0)
      } else {
        setItems([])
        setTotalCount(0)
      }
    } catch (e) {
      console.error("Fetch VTQ120C Error:", e)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [API_BASE, companyCode, branchCode, searchInvoice, fromDate, toDate, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Sorting: natural order from AS/400
  const sortedItems = useMemo(() => {
    return items
  }, [items])

  // Pagination (Rule 12: Fixed 10 rows per page)
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  const handlePrevPage = () => {
    if (page > 1) {
      setPage(page - 1)
      setSelectedIdx(0)
    }
  }

  const handleNextPage = () => {
    if (page < totalPages) {
      setPage(page + 1)
      setSelectedIdx(0)
    }
  }

  // Exports
  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "VTQ120C",
      reportTitle: "สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า - ภาษีซื้อ (Inquiry Purchase Tax Invoice - V.A.T.)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
        "ค้นหาเลขที่ใบกำกับ": searchInvoice || "ทั้งหมด",
        "ช่วงวันที่": fromDate ? `${fromDate} ถึง ${toDate || "-"}` : "ทั้งหมด",
      },
      headers: [
        "วันที่ใบกำกับ",
        "เลขที่ใบกำกับ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "มูลค่าสินค้า",
        "ภาษี (VAT)",
        "ยอดรวมทั้งสิ้น",
        "สาขา",
        "รหัสเอกสาร",
        "เลขที่ใบรับ",
        "วันที่ใบรับ",
      ],
      rows: sortedItems.map((it) => [
        it.tax_invoice_date,
        it.tax_invoice_no,
        it.vendor_code,
        it.vendor_name,
        it.amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        it.vat.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        it.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        it.branch_code,
        it.doc_code,
        it.doc_no ? String(it.doc_no) : "-",
        it.doc_date,
      ]),
      summary: {
        "จำนวนรายการทั้งสิ้น": `${sortedItems.length} รายการ`,
        "มูลค่าสินค้ารวม": `฿${totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
        "VAT รวม": `฿${totalVat.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
        "ยอดรวมทั้งสิ้น": `฿${totalGrandAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
      },
    })
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "VTQ120C",
      reportTitle: "สอบถามข้อมูลภาษีซื้อ_VTQ120C",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
      },
      headers: [
        "วันที่ใบกำกับ",
        "เลขที่ใบกำกับ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "มูลค่าสินค้า",
        "ภาษี (VAT)",
        "ยอดรวมทั้งสิ้น",
        "สาขา",
        "รหัสเอกสาร",
        "เลขที่ใบรับ",
        "วันที่ใบรับ",
      ],
      rows: sortedItems.map((it) => [
        it.tax_invoice_date,
        it.tax_invoice_no,
        it.vendor_code,
        it.vendor_name,
        it.amount,
        it.vat,
        it.total_amount,
        it.branch_code,
        it.doc_code,
        it.doc_no,
        it.doc_date,
      ]),
      summary: {
        "มูลค่าสินค้ารวม": totalAmount,
        "VAT รวม": totalVat,
        "ยอดรวมทั้งสิ้น": totalGrandAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 pb-16">
      {/* 1. Header Bar */}
      <div className="border-b bg-white dark:bg-slate-900 px-6 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">ระบบจัดซื้อและรับสินค้า</span>
            <span className="text-xs text-muted-foreground">&gt;</span>
            <span className="text-sm font-bold text-red-700 dark:text-red-400">VTQ120C</span>
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Receipt className="h-4 w-4 text-red-600" />
              สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า (Inquiry Purchase Tax Invoice - V.A.T.)
            </h1>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="text-slate-600 dark:text-slate-300">
              มูลค่าสินค้า: <span className="font-semibold text-slate-900 dark:text-slate-100">฿{totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              VAT รวม: <span className="font-semibold text-blue-600 dark:text-blue-400">฿{totalVat.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              ยอดรวมทั้งสิ้น: <span className="text-base font-bold text-red-600 dark:text-red-400">฿{totalGrandAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
        </div>

        {/* 2. Compact Parameter Bar (ตามมาตรฐาน AS/400 DSPF VTQ120S) */}
        <div className="mt-3 flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-800/60 p-2 rounded border border-slate-200 dark:border-slate-700 text-xs">
          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">บริษัท:</span>
            <Input
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 w-12 text-center text-xs bg-white dark:bg-slate-900 border-slate-300"
              maxLength={2}
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">สาขา:</span>
            <Input
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 w-12 text-center text-xs bg-white dark:bg-slate-900 border-slate-300"
              maxLength={2}
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">เลขที่ใบกำกับ (F2):</span>
            <Input
              value={searchInvoice}
              onChange={(e) => setSearchInvoice(e.target.value)}
              placeholder="ค้นหาเลขที่..."
              className="h-7 w-32 font-mono text-xs bg-white dark:bg-slate-900 border-slate-300"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">จากวันที่:</span>
            <AS400DatePicker
              value={fromDate}
              onChange={setFromDate}
              className="h-7 w-28 text-xs bg-white dark:bg-slate-900 border-slate-300"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">ถึงวันที่:</span>
            <AS400DatePicker
              value={toDate}
              onChange={setToDate}
              className="h-7 w-28 text-xs bg-white dark:bg-slate-900 border-slate-300"
            />
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <div className="relative">
              <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหา ผู้ขาย, เอกสาร..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                className="h-7 w-40 pl-7 text-xs bg-white dark:bg-slate-900 border-slate-300"
              />
            </div>

            <Button
              size="sm"
              onClick={() => {
                setPage(1)
                fetchData()
              }}
              className="h-7 px-3 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs flex items-center gap-1 shadow-sm"
            >
              <Filter className="h-3 w-3" />
              สอบถามข้อมูล (Enter/F2)
            </Button>
          </div>
        </div>
      </div>

      {/* 3. Main Data Table (Subfile SFL05 Structure from AS/400 VTQ120S) */}
      <div className="p-4 flex-1">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
              <TableRow className="text-slate-700 dark:text-slate-200 text-xs font-semibold">
                <TableHead colSpan={7} className="text-center border-r border-slate-300 dark:border-slate-700 py-1 bg-slate-200/60 dark:bg-slate-800">
                  ข้อมูลใบกำกับภาษี (Tax Invoice)
                </TableHead>
                <TableHead colSpan={4} className="text-center py-1 bg-slate-200/40 dark:bg-slate-800/60">
                  อ้างอิงจากใบรับสินค้า (From R.V.)
                </TableHead>
              </TableRow>
              <TableRow className="text-slate-700 dark:text-slate-200 text-xs font-semibold">
                <TableHead className="w-24 text-center">วันที่ใบกำกับ</TableHead>
                <TableHead className="w-32">เลขที่ใบกำกับภาษี</TableHead>
                <TableHead className="w-20">รหัสผู้ขาย</TableHead>
                <TableHead className="min-w-[160px]">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                <TableHead className="w-28 text-right">มูลค่าสินค้า</TableHead>
                <TableHead className="w-24 text-right text-blue-600 dark:text-blue-400">ภาษี (VAT)</TableHead>
                <TableHead className="w-32 text-right text-red-600 font-bold border-r border-slate-200 dark:border-slate-700">ยอดรวมทั้งสิ้น</TableHead>
                <TableHead className="w-14 text-center">สาขา</TableHead>
                <TableHead className="w-16 text-center">รหัสเอกสาร</TableHead>
                <TableHead className="w-24 text-center">เลขที่ใบรับ</TableHead>
                <TableHead className="w-24 text-center">วันที่ใบรับ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-5 w-5 animate-spin text-red-600" />
                      <span>กำลังโหลดข้อมูลภาษีซื้อจากแฟ้ม BIKPV1...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                    ไม่พบรายการภาษีซื้อตามเงื่อนไขที่กำหนด
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={`${item.tax_invoice_no}-${item.doc_no}-${idx}`}
                      onClick={() => setSelectedIdx(idx)}
                      className={`cursor-pointer text-xs transition-colors h-9 ${
                        isSelected
                          ? "bg-blue-50/90 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 font-medium"
                          : idx % 2 === 0
                          ? "bg-white dark:bg-slate-900"
                          : "bg-slate-50/50 dark:bg-slate-800/30"
                      } hover:bg-slate-100 dark:hover:bg-slate-800/60`}
                    >
                      <TableCell className="text-center font-medium text-slate-800 dark:text-slate-200 py-1">
                        {item.tax_invoice_date}
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900 dark:text-slate-100 py-1 font-mono">
                        {item.tax_invoice_no}
                      </TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-300 py-1 font-mono">
                        {item.vendor_code}
                      </TableCell>
                      <TableCell className="py-1 max-w-[200px] truncate" title={item.vendor_name}>
                        {item.vendor_name}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono">
                        {item.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono text-blue-600 dark:text-blue-400 font-semibold">
                        {item.vat.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono font-bold text-red-600 dark:text-red-400 border-r border-slate-200 dark:border-slate-700">
                        {item.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1 font-mono">
                        {item.branch_code}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1 font-mono">
                        {item.doc_code}
                      </TableCell>
                      <TableCell className="text-center font-semibold text-blue-700 dark:text-blue-400 py-1 font-mono">
                        {item.doc_no || "-"}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1">
                        {item.doc_date}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>

          {/* Pagination Controls (Rule 12: Fixed 10 rows per page) */}
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2 text-xs">
            <div className="text-slate-500">
              แสดง {sortedItems.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1} ถึง{" "}
              {Math.min(page * PAGE_SIZE, sortedItems.length)} จาก {sortedItems.length} รายการ
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrevPage}
                disabled={page <= 1}
                className="h-7 px-2 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                ก่อนหน้า
              </Button>
              <span className="text-xs px-2 font-medium text-slate-700 dark:text-slate-300">
                หน้า {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={handleNextPage}
                disabled={page >= totalPages}
                className="h-7 px-2 text-xs"
              >
                ถัดไป
                <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Sticky Action Bar at Bottom (Rule 10: Exit F3 pinned to far right) */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-6 py-2 shadow-lg">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleExportPDF}
            className="h-8 bg-slate-800 hover:bg-slate-900 text-white font-medium text-xs flex items-center gap-1.5 shadow"
          >
            <Printer className="h-3.5 w-3.5" />
            พิมพ์ / บันทึก PDF (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs flex items-center gap-1.5"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.csv)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            className="h-8 border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช (F5)
          </Button>
        </div>

        {/* Exit Button Pinned Far Right (Rule 10) */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/purchasing")}
          className="h-8 border-slate-300 hover:bg-red-50 hover:text-red-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 ml-auto"
        >
          <span>&larr;</span> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
