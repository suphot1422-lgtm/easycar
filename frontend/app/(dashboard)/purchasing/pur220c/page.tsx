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
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToPDF, exportReportToExcel } from "@/lib/report-exporter"

interface POStatementItem {
  status: string
  company_code: string
  branch_code: string
  order_no: number
  seq: number
  order_date: string
  receipt_no: number | null
  receipt_date: string
  tax_invoice_no: string
  vendor_code: string
  vendor_name: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  warehouse: string
  order_qty: number
  order_amount: number
  received_qty: number
  received_amount: number
  balance_qty: number
  balance_amount: number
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

export default function PUR220CPage() {
  const router = useRouter()
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

  // Filter Parameters from AS/400 DSPF (PUR220S)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [selectBy, setSelectBy] = useState("1") // 1=By PO, 2=By Vendor, 3=By Frame No
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [fromVendor, setFromVendor] = useState("")
  const [toVendor, setToVendor] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Data & State
  const [items, setItems] = useState<POStatementItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalOrderAmount, setTotalOrderAmount] = useState(0)
  const [totalReceivedAmount, setTotalReceivedAmount] = useState(0)
  const [totalBalanceAmount, setTotalBalanceAmount] = useState(0)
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
      q.set("select_by", selectBy)
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (fromVendor.trim()) q.set("from_vendor", fromVendor.trim())
      if (toVendor.trim()) q.set("to_vendor", toVendor.trim())
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("page_size", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/pur220c?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalOrderAmount(data.total_order_amount || 0)
        setTotalReceivedAmount(data.total_received_amount || 0)
        setTotalBalanceAmount(data.total_balance_amount || 0)
      } else {
        setItems([])
        setTotalCount(0)
      }
    } catch (e) {
      console.error("Fetch PUR220C Error:", e)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [API_BASE, companyCode, branchCode, selectBy, fromDate, toDate, fromVendor, toVendor, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Sorting
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      if (selectBy === "2") {
        return as400SortCompare(a.vendor_name, b.vendor_name) || (a.order_no - b.order_no)
      } else if (selectBy === "3") {
        return as400SortCompare(a.frame_no, b.frame_no) || (a.order_no - b.order_no)
      }
      return (a.order_no - b.order_no) || (a.seq - b.seq)
    })
  }, [items, selectBy])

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
      reportCode: "PUR220C",
      reportTitle: "รายงาน การรับสินค้าตามใบสั่งซื้อ (Listing Purchase Order Statement)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
        "จัดกลุ่มตาม": selectBy === "2" ? "ผู้ขาย" : selectBy === "3" ? "เลขตัวถัง" : "เลขที่ P/O",
        "ช่วงวันที่": fromDate ? `${fromDate} ถึง ${toDate || "-"}` : "ทั้งหมด",
      },
      headers: [
        "สถานะ",
        "เลขที่ P/O",
        "วันที่ P/O",
        "เลขที่ใบรับ",
        "วันที่รับ",
        "เลขที่ใบกำกับ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "เลขตัวถัง",
        "คลัง",
        "ยอดสั่งซื้อ (฿)",
        "ยอดรับเข้า (฿)",
        "ยอดคงเหลือ (฿)",
      ],
      rows: sortedItems.map((it) => [
        it.status,
        String(it.order_no),
        it.order_date,
        it.receipt_no ? String(it.receipt_no) : "-",
        it.receipt_date,
        it.tax_invoice_no || "-",
        it.vendor_code,
        it.vendor_name,
        it.frame_no || "-",
        it.warehouse,
        it.order_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        it.received_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        it.balance_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
      ]),
      summary: {
        "จำนวนรายการทั้งสิ้น": `${sortedItems.length} รายการ`,
        "ยอดรับเข้าแล้วทั้งสิ้น": `฿${totalReceivedAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
        "ยอดคงเหลือทั้งสิ้น": `฿${totalBalanceAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
      },
    })
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "PUR220C",
      reportTitle: "รายงาน การรับสินค้าตามใบสั่งซื้อ",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
      },
      headers: [
        "สถานะ",
        "เลขที่ P/O",
        "วันที่ P/O",
        "เลขที่ใบรับ",
        "วันที่รับ",
        "เลขที่ใบกำกับ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "เลขตัวถัง",
        "คลัง",
        "จำนวนสั่ง",
        "มูลค่าสั่ง",
        "จำนวนรับ",
        "มูลค่ารับ",
        "จำนวนคงค้าง",
        "มูลค่าคงค้าง",
      ],
      rows: sortedItems.map((it) => [
        it.status,
        String(it.order_no),
        it.order_date,
        it.receipt_no ? String(it.receipt_no) : "-",
        it.receipt_date,
        it.tax_invoice_no || "-",
        it.vendor_code,
        it.vendor_name,
        it.frame_no || "-",
        it.warehouse,
        it.order_qty,
        it.order_amount,
        it.received_qty,
        it.received_amount,
        it.balance_qty,
        it.balance_amount,
      ]),
      summary: {
        "ยอดรับเข้ารวม": totalReceivedAmount,
        "ยอดคงเหลือรวม": totalBalanceAmount,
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
            <span className="text-sm font-bold text-red-700 dark:text-red-400">PUR220C</span>
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
              รายงาน การรับสินค้าตามใบสั่งซื้อ (Listing Purchase Order Statement)
            </h1>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="text-slate-600 dark:text-slate-300">
              ยอดรับเข้าแล้ว: <span className="font-bold text-emerald-600 dark:text-emerald-400">฿{totalReceivedAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              ยอดคงเหลือ: <span className="font-bold text-red-600 dark:text-red-400">฿{totalBalanceAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
        </div>

        {/* 2. Compact Parameter Bar (ตามมาตรฐาน AS/400 DSPF PUR220S) */}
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
            <span className="text-slate-600 dark:text-slate-400 font-medium">จัดกลุ่มตาม:</span>
            <select
              value={selectBy}
              onChange={(e) => setSelectBy(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs"
            >
              <option value="1">1- ตามเลขที่ P/O</option>
              <option value="2">2- ตามรหัสผู้ขาย</option>
              <option value="3">3- ตามเลขตัวถัง</option>
            </select>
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
                placeholder="ค้นหา P/O, ใบรับ, ใบกำกับ, ผู้ขาย..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                className="h-7 w-48 pl-7 text-xs bg-white dark:bg-slate-900 border-slate-300"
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
              แสดงรายงาน (F5)
            </Button>
          </div>
        </div>
      </div>

      {/* 3. Main Data Table */}
      <div className="p-4 flex-1">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
              <TableRow className="text-slate-700 dark:text-slate-200 text-xs font-semibold">
                <TableHead className="w-12 text-center">สถานะ</TableHead>
                <TableHead className="w-24">เลขที่ P/O</TableHead>
                <TableHead className="w-20 text-center">วันที่ P/O</TableHead>
                <TableHead className="w-24">เลขที่ใบรับ</TableHead>
                <TableHead className="w-20 text-center">วันที่รับ</TableHead>
                <TableHead className="w-28">เลขที่ใบกำกับ</TableHead>
                <TableHead className="w-20">รหัสผู้ขาย</TableHead>
                <TableHead className="min-w-[140px]">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                <TableHead className="w-32">เลขตัวถัง</TableHead>
                <TableHead className="w-14 text-center">คลัง</TableHead>
                <TableHead className="w-20 text-right">จำนวนสั่ง</TableHead>
                <TableHead className="w-28 text-right">มูลค่าสั่ง (฿)</TableHead>
                <TableHead className="w-20 text-right text-emerald-600 font-bold">จำนวนรับ</TableHead>
                <TableHead className="w-28 text-right text-emerald-600 font-bold">มูลค่ารับ (฿)</TableHead>
                <TableHead className="w-20 text-right text-red-600 font-bold">ค้างรับ</TableHead>
                <TableHead className="w-28 text-right text-red-600 font-bold">มูลค่าค้าง (฿)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={16} className="text-center py-12 text-xs text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-5 w-5 animate-spin text-red-600" />
                      <span>กำลังโหลดข้อมูลการรับสินค้าจากแฟ้ม BIKOM3 + BIKOM4...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={16} className="text-center py-12 text-xs text-muted-foreground">
                    ไม่พบรายการข้อมูลการรับสินค้าตามเงื่อนไขที่กำหนด
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={`${item.order_no}-${item.seq}-${item.receipt_no || 0}-${idx}`}
                      onClick={() => setSelectedIdx(idx)}
                      className={`cursor-pointer text-xs transition-colors h-9 ${
                        isSelected
                          ? "bg-blue-50/90 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 font-medium"
                          : idx % 2 === 0
                          ? "bg-white dark:bg-slate-900"
                          : "bg-slate-50/50 dark:bg-slate-800/30"
                      } hover:bg-slate-100 dark:hover:bg-slate-800/60`}
                    >
                      <TableCell className="text-center py-1">
                        <Badge
                          variant="outline"
                          className={
                            item.balance_qty > 0
                              ? "bg-amber-50 text-amber-700 border-amber-300 text-[10px] px-1 py-0"
                              : "bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-1 py-0"
                          }
                        >
                          {item.balance_qty > 0 ? "คงค้าง" : "ครบ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900 dark:text-slate-100 py-1">
                        {item.order_no}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1">
                        {item.order_date}
                      </TableCell>
                      <TableCell className="font-semibold text-blue-700 dark:text-blue-400 py-1">
                        {item.receipt_no || "-"}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1">
                        {item.receipt_date}
                      </TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-300 py-1 font-mono text-[11px]">
                        {item.tax_invoice_no || "-"}
                      </TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-300 py-1 font-mono">
                        {item.vendor_code}
                      </TableCell>
                      <TableCell className="py-1 max-w-[160px] truncate" title={item.vendor_name}>
                        {item.vendor_name}
                      </TableCell>
                      <TableCell className="text-slate-600 dark:text-slate-300 py-1 font-mono text-[11px]">
                        {item.frame_no || "-"}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1 font-mono">
                        {item.warehouse}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono">
                        {item.order_qty.toLocaleString("en-US")}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono">
                        {item.order_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {item.received_qty.toLocaleString("en-US")}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {item.received_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono font-bold text-red-600 dark:text-red-400">
                        {item.balance_qty.toLocaleString("en-US")}
                      </TableCell>
                      <TableCell className="text-right py-1 font-mono font-bold text-red-600 dark:text-red-400">
                        {item.balance_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
